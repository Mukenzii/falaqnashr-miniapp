import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { CelebrationType } from '@modules/gamification/celebration.enum';
import { CelebrationsService } from '@modules/gamification/celebrations.service';
import { RewardGrantService } from '@modules/gamification/reward-grant.service';
import { RewardSource, RewardStatus } from '@modules/gamification/user-reward.entity';
import { toDayKey } from '@modules/gamification/day-key';
import { AuditService } from '@modules/audit/audit.service';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { AwardRewardView, AwardStatus, LeaderboardAward } from './leaderboard-award.entity';
import { LeaderboardPeriodRow, LeaderboardPeriodStatus } from './leaderboard-period.entity';
import { LeaderboardWinner, WinnerStatus } from './leaderboard-winner.entity';
import { PrizeKind, PrizeReward } from './prize-settings';
import { effectiveRanks } from './admin-leaderboard.service';
import { REASON_CODES } from '@modules/gamification/anti-cheat-flags';

/** Davr yopilgandagi jadval nusxasidagi bosqich. */
interface StoredTier {
  rankFrom: number | null;
  rankTo: number | null;
  topN: number | null;
  kind: PrizeKind;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  rewards: PrizeReward[];
}

export interface AnnounceResult {
  approvedNow: number;
  awardsCreated: number;
  notified: number;
}

/**
 * Sovrinlarni e'lon qilish va berish (BACKEND_API.md §3.15,
 * social.md §8.5).
 *
 * Sovrin **davr yopilgandagi jadval nusxasidan** beriladi:
 * shablon keyin o'zgarsa ham g'olib o'ziga va'da qilingan
 * narsani oladi.
 *
 * Avtomatik beriladiganlar (nishon, ramka, bonus yong'oq) e'lon
 * paytida, obuna va jismoniy sovg'alar esa foydalanuvchi
 * "Sovg'ani olish" bosganda — §3.15 p.5.
 */
@Injectable()
export class LeaderboardAwardService {
  private readonly logger = new Logger(LeaderboardAwardService.name);

  constructor(
    @InjectRepository(LeaderboardAward)
    private readonly awards: Repository<LeaderboardAward>,
    private readonly dataSource: DataSource,
    private readonly ledger: AcornLedgerService,
    private readonly celebrations: CelebrationsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly rewards: RewardGrantService,
    private readonly audit: AuditService,
  ) {}

  /**
   * G'oliblarni e'lon qiladi (§8.5).
   *
   * Hammasi **bitta tranzaksiyada** va davr qulfi ostida:
   * yarim e'lon qilingan davr — ba'zi g'oliblarda sovrin bor,
   * ba'zilarida yo'q — qo'lda tuzatib bo'lmaydigan holat.
   */
  async announce(
    periodId: string,
    adminId: string,
    approvePending: boolean,
  ): Promise<AnnounceResult> {
    const result = await this.dataSource.transaction(async (em) => {
      const period = await em.findOne(LeaderboardPeriodRow, {
        where: { id: periodId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!period) {
        throw new NotFoundException('social.period_not_found');
      }
      if (period.status !== LeaderboardPeriodStatus.IN_REVIEW) {
        throw new BadRequestException('social.period_not_in_review');
      }

      const candidates = await em.find(LeaderboardWinner, {
        where: { periodId },
        order: { snapshotRank: 'ASC' },
      });
      const flaggedPending = await this.flaggedPending(em, period, candidates);
      if (flaggedPending.length > 0) {
        // Signalli nomzod avval alohida qaror talab qiladi:
        // aks holda "hammasini tasdiqlash" shubhali g'olibni
        // ham o'tkazib yuborardi.
        throw new BadRequestException('social.flagged_winner_pending');
      }

      const ranks = effectiveRanks(candidates);
      const tiers = (period.tiers ?? []) as StoredTier[];

      if (!approvePending) {
        // Qarorsiz nomzod o'rinni **egallab turadi**, lekin
        // sovrin olmaydi — davr esa `ANNOUNCED` bo'lgach boshqa
        // qaror qabul qilib bo'lmaydi. Ya'ni o'sha o'rindagi
        // sovrin abadiy berilmay qolardi.
        const stranded = candidates.some((row) => {
          if (row.status !== WinnerStatus.PENDING) return false;
          const rank = ranks.get(row.id);
          return rank !== null && rank !== undefined && tiersForRank(tiers, rank).length > 0;
        });
        if (stranded) {
          throw new BadRequestException('social.pending_winner_blocks_announce');
        }
      }

      let approvedNow = 0;
      if (approvePending) {
        const pending = candidates.filter((row) => row.status === WinnerStatus.PENDING);
        for (const row of pending) {
          row.status = WinnerStatus.APPROVED;
          row.decidedBy = adminId;
          row.decidedAt = new Date();
        }
        if (pending.length) {
          await em.update(
            LeaderboardWinner,
            { periodId, status: WinnerStatus.PENDING },
            { status: WinnerStatus.APPROVED, decidedBy: adminId, decidedAt: new Date() },
          );
          approvedNow = pending.length;
        }
      }

      let awardsCreated = 0;

      for (const winner of candidates) {
        if (winner.status !== WinnerStatus.APPROVED) continue;

        const rank = ranks.get(winner.id);
        if (!rank) continue;

        const matched = tiersForRank(tiers, rank);
        if (!matched.length) continue;

        const created = await this.createAward(
          em,
          period,
          winner,
          rank,
          matched,
          period.participants,
        );
        if (created) awardsCreated += 1;
      }

      // Hammasi rad etilgan bo'lsa ham davr yopiladi: aks holda
      // u abadiy `IN_REVIEW` bo'lib qolar va boshqa chiqish yo'li
      // yo'q edi. Nomzod umuman bo'lmagan davr esa — e'lon
      // qiladigan narsasi yo'q.
      if (!candidates.length) {
        throw new BadRequestException('social.no_winners_to_announce');
      }

      await em.update(
        LeaderboardPeriodRow,
        { id: periodId },
        {
          status: LeaderboardPeriodStatus.ANNOUNCED,
          announcedAt: new Date(),
          announcedBy: adminId,
        },
      );

      return { approvedNow, awardsCreated, notified: awardsCreated, periodKey: period.periodKey };
    });

    // Bir harakat bilan o'nlab g'olibga yillik Gold va jismoniy
    // sovg'a beriladi — jurnalsiz qolmasin.
    await this.audit.record({
      actorId: adminId,
      action: 'LEADERBOARD_ANNOUNCE',
      entityType: 'LEADERBOARD_PERIOD',
      entityId: periodId,
      entityLabel: result.periodKey,
      after: {
        approvedNow: result.approvedNow,
        awardsCreated: result.awardsCreated,
      },
    });

    return {
      approvedNow: result.approvedNow,
      awardsCreated: result.awardsCreated,
      notified: result.notified,
    };
  }

  /**
   * Avtomatik e'lon: `requiresReview: false` jadval (§5.4).
   *
   * Davr yopilishi bilan **o'sha tranzaksiyada** chaqiriladi,
   * shuning uchun `em` tashqaridan beriladi: o'z tranzaksiyasini
   * ochsa, davr qatori qulflanib turganda ikkinchi ulanish
   * olinar va deadlock paydo bo'lardi.
   *
   * Operator aralashmaydi, shuning uchun `announcedBy: null`
   * (tizim). Signali bor nomzod bu yo'ldan **o'tmaydi** — buni
   * chaqiruvchi oldindan tekshirib, davrni ko'rib chiqishga
   * yuboradi (`LeaderboardCloseService`).
   *
   * `rankOf` — do'stlar reytingi uchun: u yerda har kimning
   * o'z ro'yxati bor, ya'ni bir nechta g'olib bir vaqtda
   * **1-o'rinda** turadi. Berilmasa global mantiq ishlaydi:
   * o'rin rad etilganlarsiz qayta hisoblanadi.
   */
  async announceAutomatic(
    em: EntityManager,
    period: LeaderboardPeriodRow,
    candidates: readonly LeaderboardWinner[],
    opts: { rankOf?: (winner: LeaderboardWinner) => number | null } = {},
  ): Promise<number> {
    if (!candidates.length) return 0;

    const decidedAt = new Date();
    await em.update(
      LeaderboardWinner,
      { periodId: period.id, status: WinnerStatus.PENDING },
      { status: WinnerStatus.APPROVED, decidedBy: null, decidedAt },
    );

    const created = await this.grantWinners(em, period, candidates, opts);

    await em.update(
      LeaderboardPeriodRow,
      { id: period.id },
      {
        status: LeaderboardPeriodStatus.ANNOUNCED,
        announcedAt: decidedAt,
        announcedBy: null,
      },
    );
    return created;
  }

  /**
   * Tasdiqlangan g'oliblarga sovrin yozadi (davr holatiga
   * tegmaydi).
   *
   * Alohida metod, chunki do'stlar reytingida chempionlar ko'p
   * bo'lishi mumkin va ular **bo'laklab**, har biri o'z
   * tranzaksiyasida beriladi: hammasini bitta tranzaksiyaga
   * yig'sak, minglab chempionli haftada u juda uzoq turar va
   * uzilsa butun hafta boshidan qaytarilardi. Sovrin qatori
   * unikal (`period_id`, `user_id`) — takroriy yurish
   * qo'shimcha sovrin yaratmaydi.
   */
  async grantWinners(
    em: EntityManager,
    period: LeaderboardPeriodRow,
    candidates: readonly LeaderboardWinner[],
    opts: { rankOf?: (winner: LeaderboardWinner) => number | null } = {},
  ): Promise<number> {
    const ranks = opts.rankOf ? null : effectiveRanks(candidates);
    const tiers = (period.tiers ?? []) as StoredTier[];
    let created = 0;

    for (const winner of candidates) {
      const rank = opts.rankOf ? opts.rankOf(winner) : ranks?.get(winner.id);
      if (!rank) continue;

      const matched = tiersForRank(tiers, rank);
      if (!matched.length) continue;

      // G'olib qatorida o'z raqami bo'lsa (do'stlar reytingi) —
      // o'shasi; global davrda ustun `null` va davr qatoridagi
      // umumiy son ishlatiladi.
      const participants = winner.participants ?? period.participants;
      if (await this.createAward(em, period, winner, rank, matched, participants)) {
        created += 1;
      }
    }
    return created;
  }

  /**
   * Bitta g'olibga sovrin yozadi va avtomatik qismini beradi.
   *
   * `false` — sovrin allaqachon bor (e'lon takrorlangan).
   */
  private async createAward(
    em: EntityManager,
    period: LeaderboardPeriodRow,
    winner: LeaderboardWinner,
    rank: number,
    tiers: readonly StoredTier[],
    // Do'stlar reytingida har kimning o'z ro'yxati bor, ya'ni
    // ishtirokchilar soni ham har g'olibda boshqacha — davr
    // qatoridagi yagona raqam bu yerda to'g'ri bo'lmaydi.
    participants: number,
  ): Promise<boolean> {
    const rewards: AwardRewardView[] = tiers.map((tier) => ({
      kind: tier.kind,
      title: tier.title,
      subtitle: tier.subtitle,
    }));
    const specs = tiers.flatMap((tier) => tier.rewards ?? []);

    const inserted = await em
      .createQueryBuilder()
      .insert()
      .into(LeaderboardAward)
      .values({
        periodId: period.id,
        userId: winner.userId,
        scope: period.scope,
        period: period.period,
        periodKey: period.periodKey,
        rank,
        points: winner.points,
        participants,
        rewards,
        rewardSpecs: specs,
      })
      .orIgnore()
      .returning('id')
      .execute();

    const rows = inserted.raw as { id: string }[];
    if (!Array.isArray(rows) || rows.length === 0) return false;

    await this.grantAutomatic(
      em,
      winner.userId,
      specs,
      `PRIZE:${rows[0].id}`,
      rewards[0]?.title ?? { uz: 'Sovrin' },
    );

    await this.celebrations.emit(em, {
      userId: winner.userId,
      type: CelebrationType.LEADERBOARD_WIN,
      idempotencyKey: `LBWIN:${rows[0].id}`,
      payload: {
        id: rows[0].id,
        scope: period.scope.toLowerCase(),
        period: period.period.toLowerCase(),
        periodKey: period.periodKey,
        rank,
        points: winner.points,
        participants,
        status: AwardStatus.PENDING_CLAIM,
        rewards,
      },
    });
    return true;
  }

  /**
   * Darhol beriladigan sovrinlar (§3.15 p.6).
   *
   * Nishon, ramka va bonus yong'oq — foydalanuvchining
   * harakatisiz. Obuna va jismoniy sovg'a "Sovg'ani olish"
   * bosilganda.
   */
  private async grantAutomatic(
    em: EntityManager,
    userId: string,
    specs: readonly PrizeReward[],
    key: string,
    title: LocalizedText,
  ): Promise<void> {
    for (const [index, spec] of specs.entries()) {
      const rewardKey = `${key}:${index}`;
      switch (spec.type) {
        case 'ACORN_BONUS':
          await this.ledger.award(
            {
              userId,
              code: AcornCode.LEADERBOARD_PRIZE,
              amount: spec.amount as number,
              idempotencyKey: rewardKey,
              // Sovrin yong'og'i keyingi davr reytingini
              // buzmasligi kerak (§3.15).
              countsForLeaderboard: false,
            },
            em,
          );
          break;
        case 'BADGE':
          // `source: PRIZE` — panel nishon qoidadan kelganmi,
          // admin bermi yoki sovrinmi, farqlay olishi kerak.
          await em.query(
            `INSERT INTO user_badges (user_id, code, reward_acorns, source)
             VALUES ($1::uuid, $2::varchar, 0, 'PRIZE')
             ON CONFLICT (user_id, code) DO NOTHING`,
            [userId, spec.badgeCode],
          );
          break;
        case 'PROFILE_FRAME':
          await this.insertInventory(em, userId, spec, rewardKey, RewardStatus.CLAIMED, title);
          break;
        default:
          break;
      }
    }
  }

  /** `GET /me/leaderboard-awards` (§3.15). */
  async listMine(userId: string, unclaimedOnly: boolean) {
    const rows = await this.awards.find({
      where: unclaimedOnly ? { userId, status: AwardStatus.PENDING_CLAIM } : { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return rows.map((row) => this.toView(row));
  }

  /**
   * Sovg'ani olish (§3.15).
   *
   * **Bitta so'rov butun sovrinni oladi**: raqamlilari darhol,
   * jismoniylari operator navbatiga tushadi. Idempotent —
   * takroriy so'rov o'sha natijani qaytaradi.
   */
  async claim(userId: string, id: string) {
    const result = await this.dataSource.transaction(async (em) => {
      const award = await em.findOne(LeaderboardAward, {
        where: { id, userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!award) {
        throw new NotFoundException('social.award_not_found');
      }
      if (award.status === AwardStatus.CLAIMED) {
        // Takroriy so'rov **o'sha natijani** qaytaradi: klient
        // tarmoq uzilishidan keyin qayta urinsa, obuna
        // ma'lumotisiz qolmasin.
        return { award, subscription: await this.activeSubscription(award, userId) };
      }

      let subscription: { tier: string; expiresAt: Date | null } | null = null;
      for (const [index, spec] of (award.rewardSpecs ?? []).entries()) {
        const key = `PRIZE:${award.id}:${index}`;
        if (spec.type === 'SUBSCRIPTION_GRANT') {
          const granted = await this.subscriptions.grantRewardDays(
            userId,
            spec.tier as SubscriptionTier,
            spec.days as number,
            em,
          );
          subscription = { tier: spec.tier as string, expiresAt: granted.expiresAt };
        }
        if (spec.type === 'REWARD_REF') {
          // Katalogdagi sovg'a **o'z yo'li bilan** beriladi: u
          // jismoniy ham, raqamli ham (muzlatgich, avatar
          // to'plami) bo'lishi mumkin. Jismoniy deb yozilsa,
          // muzlatgich operator navbatiga tushib ketardi.
          const granted = await this.rewards.grantCatalogReward(
            em,
            userId,
            spec.rewardCode as string,
            key,
            RewardSource.PRIZE,
            toDayKey(new Date()),
          );
          if (!granted) {
            this.logger.warn(
              `Sovrin sovg'asi berilmadi (katalogda yo'q yoki zaxira tugagan): ${spec.rewardCode}`,
            );
          }
          continue;
        }
        if (spec.type === 'PHYSICAL_ITEM') {
          await this.insertInventory(
            em,
            userId,
            spec,
            key,
            RewardStatus.PENDING_FULFILLMENT,
            spec.title ?? award.rewards[0]?.title ?? { uz: 'Sovrin' },
          );
        }
      }

      await em.update(
        LeaderboardAward,
        { id: award.id },
        { status: AwardStatus.CLAIMED, claimedAt: new Date() },
      );
      award.status = AwardStatus.CLAIMED;
      return { award, subscription };
    });

    return { status: result.award.status, subscription: result.subscription };
  }

  /** Takroriy olishda ko'rsatiladigan joriy obuna. */
  private async activeSubscription(
    award: LeaderboardAward,
    userId: string,
  ): Promise<{ tier: string; expiresAt: Date | null } | null> {
    const spec = (award.rewardSpecs ?? []).find((item) => item.type === 'SUBSCRIPTION_GRANT');
    if (!spec) return null;

    const active = await this.subscriptions.getActive(userId);
    return active ? { tier: spec.tier as string, expiresAt: active.expiresAt } : null;
  }

  /**
   * Inventarga yozadi (`user_rewards`).
   *
   * Jismoniy sovg'alar uchun alohida jadval yasalmaydi: sovg'alar
   * inventari va operator navbati allaqachon shu yerda
   * (§3.11), sovrin esa faqat manbasi bilan farq qiladi.
   */
  private async insertInventory(
    em: EntityManager,
    userId: string,
    spec: PrizeReward,
    key: string,
    status: RewardStatus,
    title: LocalizedText,
  ): Promise<void> {
    await em.query(
      `INSERT INTO user_rewards
         (user_id, reward_code, type, status, source, idempotency_key, count, payload)
       VALUES ($1::uuid, $2::varchar, $3::varchar, $4::varchar, $5::varchar, $6::varchar,
               $7::int, $8::jsonb)
       ON CONFLICT (idempotency_key) WHERE deleted_at IS NULL DO NOTHING`,
      [
        userId,
        spec.frameId ?? 'PRIZE_ITEM',
        spec.type,
        status,
        RewardSource.PRIZE,
        key,
        spec.quantity ?? 1,
        // Sarlavha **har doim** bo'ladi: inventar ko'rinishi
        // `payload.title` bo'lmasa `rewardCode` ni chizadi, ya'ni
        // foydalanuvchi "FRAME_TOP10" degan yozuvni ko'rardi.
        // `frameCode` esa katalogdagi shakl bilan bir xil
        // (`RewardGrantService.insertReward`).
        JSON.stringify({
          title,
          params: spec.frameId ? { frameCode: spec.frameId } : { ...spec },
        }),
      ],
    );
  }

  /** Signali bor va hali qaror qabul qilinmagan nomzodlar. */
  private async flaggedPending(
    em: EntityManager,
    period: LeaderboardPeriodRow,
    candidates: readonly LeaderboardWinner[],
  ): Promise<string[]> {
    const pending = candidates.filter((row) => row.status === WinnerStatus.PENDING);
    if (!pending.length) return [];

    const rows: { user_id: string }[] = await em.query(
      `SELECT DISTINCT user_id
         FROM activity_sessions
        WHERE user_id = ANY($1::uuid[])
          AND started_at >= $2::timestamptz AND started_at < $3::timestamptz
          -- Faqat signal: hisob sababi sovrinni to'xtatmaydi (§3.7).
          AND NOT (flags <@ $4::text[])`,
      [pending.map((row) => row.userId), period.startsAt, period.endsAt, [...REASON_CODES]],
    );
    return rows.map((row) => row.user_id);
  }

  private toView(row: LeaderboardAward) {
    return {
      id: row.id,
      scope: row.scope.toLowerCase(),
      period: row.period.toLowerCase(),
      periodKey: row.periodKey,
      rank: row.rank,
      points: row.points,
      participants: row.participants,
      status: row.status,
      rewards: row.rewards,
    };
  }
}

/**
 * Shu o'ringa tegishli bosqichlar: asosiy oraliq **va**
 * kumulyativ `topN` lar (§5.2).
 */
function tiersForRank(tiers: readonly StoredTier[], rank: number): StoredTier[] {
  return tiers.filter((tier) => {
    if (tier.topN !== null) return rank <= tier.topN;
    return tier.rankFrom !== null && rank >= tier.rankFrom && rank <= (tier.rankTo as number);
  });
}
