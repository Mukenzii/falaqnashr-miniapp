import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResult } from '@common/dto';
import { currentLang, localize } from '@common/localization';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { flagViews, hasSignal, REASON_CODES } from '@modules/gamification/anti-cheat-flags';
import { actorMap } from '@modules/users/admin-actor';
import { User } from '@modules/users/entities/user.entity';
import { LeaderboardPeriodRow, LeaderboardPeriodStatus } from './leaderboard-period.entity';
import { LeaderboardWinner, WinnerStatus } from './leaderboard-winner.entity';
import { displayName } from './leaderboard-name';
import { SocialSettingsService } from './social-settings.service';
import { RegionsService } from '@modules/settings/regions.service';
import { Region } from '@modules/settings/regions';
import { AdminPeriodFilterDto, AdminWinnerFilterDto } from './dto/admin-leaderboard.dto';

/** Audit amallari (social.md §13). */
const AUDIT = {
  APPROVE: 'LEADERBOARD_WINNER_APPROVE',
  REJECT: 'LEADERBOARD_WINNER_REJECT',
  RESET: 'LEADERBOARD_WINNER_RESET',
} as const;

const AUDIT_ENTITY = 'LEADERBOARD_WINNER';

/** Saqlangan jadval nusxasidagi bitta bosqich (§5.4). */
interface StoredTier {
  rankFrom: number | null;
  rankTo: number | null;
  topN: number | null;
  kind: string;
  title: unknown;
  subtitle: unknown;
}

/** Davrdagi faollik — g'olibni ko'rib chiqishda ko'rsatiladi (§8.3). */
interface WinnerActivity {
  activeDays: number;
  sessions: number;
  devices: number;
  flags: string[];
}

/**
 * G'oliblarni ko'rib chiqish (social.md §8).
 *
 * Qaror **faqat `IN_REVIEW`** davrda qabul qilinadi: e'lon
 * qilingandan keyin sovrinlar berilgan va o'rinni o'zgartirish
 * foydalanuvchida bor narsani qaytarib olishni talab qilardi.
 */
@Injectable()
export class AdminLeaderboardService {
  constructor(
    @InjectRepository(LeaderboardPeriodRow)
    private readonly periods: Repository<LeaderboardPeriodRow>,
    @InjectRepository(LeaderboardWinner)
    private readonly winners: Repository<LeaderboardWinner>,
    private readonly settings: SocialSettingsService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    private readonly regions: RegionsService,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  /** `GET /admin/leaderboard-periods` (§8.2). */
  async periodList(filter: AdminPeriodFilterDto): Promise<PaginatedResult<unknown>> {
    const qb = this.periods
      .createQueryBuilder('period')
      .orderBy('period.closedAt', 'DESC')
      .skip(filter.skip)
      .take(filter.limit);

    if (filter.status) qb.andWhere('period.status = :status', { status: filter.status });
    if (filter.scope) qb.andWhere('period.scope = :scope', { scope: filter.scope });
    if (filter.period) qb.andWhere('period.period = :period', { period: filter.period });

    const [rows, total] = await qb.getManyAndCount();
    const counts = await this.countsByPeriod(rows.map((row) => row.id));
    const actors = await actorMap(
      this.users,
      rows.map((row) => row.announcedBy),
    );

    return new PaginatedResult(
      rows.map((row) => ({
        id: row.id,
        scope: row.scope,
        period: row.period,
        periodKey: row.periodKey,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        closedAt: row.closedAt,
        status: row.status,
        participants: row.participants,
        tiers: row.tiers,
        counts: counts.get(row.id) ?? emptyCounts(),
        reviewDeadline: row.reviewDeadline,
        announcedAt: row.announcedAt,
        // Avtomatik e'lon (§8.5) da `announcedBy` bo'sh bo'ladi —
        // o'sha holatda `null`, "tizim" degani. Qator topilmasa ham
        // ID saqlanadi: `null` qaytarilsa haqiqiy operatorning
        // qarori jurnalda "tizim qildi" bo'lib ko'rinardi.
        announcedBy: row.announcedBy
          ? (actors.get(row.announcedBy) ?? { id: row.announcedBy, fullName: null })
          : null,
      })),
      total,
      filter.page,
      filter.limit,
    );
  }

  /** `GET /admin/leaderboard-periods/:id/winners` (§8.3). */
  async winnerList(
    periodId: string,
    filter: AdminWinnerFilterDto,
  ): Promise<PaginatedResult<unknown>> {
    const all = await this.buildWinners(periodId);

    const matched = all.filter((item) => {
      if (filter.status && item.status !== filter.status) return false;
      // `flagged=true` — **signalli** nomzodlar (davr kartasidagi
      // `flaggedPending` bilan bir xil shart, §8.3).
      if (filter.flagged && !item.flags.some((flag) => flag.kind === 'SIGNAL')) return false;
      return true;
    });

    return new PaginatedResult(
      matched.slice(filter.skip, filter.skip + filter.limit),
      matched.length,
      filter.page,
      filter.limit,
    );
  }

  /**
   * Davrning **barcha** nomzodlari, o'rinlari hisoblangan holda.
   *
   * O'rin butun ro'yxatga bog'liq (rad etilganlar o'tkazib
   * yuboriladi), shuning uchun sahifalashdan **oldin** to'liq
   * ro'yxat quriladi.
   */
  private async buildWinners(periodId: string) {
    const period = await this.period(periodId);
    const rows = await this.winners.find({
      where: { periodId },
      relations: { user: true },
      order: { snapshotRank: 'ASC' },
    });

    const ranks = effectiveRanks(rows, period.scope === 'FRIENDS');
    const activity = await this.activityOf(period, rows);
    const rules = await this.settings.getLeaderboards();
    const regions = await this.regions.all();
    const actors = await actorMap(
      this.users,
      rows.map((row) => row.decidedBy),
    );

    return rows.map((row) => {
      const facts = activity.get(row.userId);
      const rank = ranks.get(row.id) ?? null;
      return {
        id: row.id,
        periodId,
        rank,
        snapshotRank: row.snapshotRank,
        user: {
          id: row.userId,
          fullName: row.user?.fullName ?? null,
          displayName: displayName(row.user?.fullName ?? null, rules.nameFormat),
          phone: row.user?.phone ?? null,
          avatarUrl: row.user?.avatarUrl ?? null,
          // Viloyat **kod va nom** bilan (Qaror Q6): operator
          // sovrinni qayerga yuborishini ko'rishi kerak, panel esa
          // jadvalda nomni ko'rsatadi.
          regionCode: row.user?.regionCode ?? null,
          regionName: regionNameOf(regions, row.user?.regionCode),
          registeredAt: row.user?.createdAt ?? null,
        },
        points: row.points,
        minutes: row.minutes,
        activeDays: facts?.activeDays ?? 0,
        sessions: facts?.sessions ?? 0,
        devices: facts?.devices ?? 0,
        accountAgeDays: accountAgeDays(row.user?.createdAt, period.closedAt),
        flags: flagViews(facts?.flags),
        tier: rank === null ? null : tierForStoredRank(period.tiers as StoredTier[], rank),
        status: row.status,
        reason: row.reason,
        // Avtomatik tasdiq (§8.5, signalsiz g'olib) da `decidedBy`
        // bo'sh qoladi — panel "tizim" deb ko'rsatadi. Qator
        // topilmasa ID saqlanadi (yuqoridagi sabab).
        decidedBy: row.decidedBy
          ? (actors.get(row.decidedBy) ?? { id: row.decidedBy, fullName: null })
          : null,
        decidedAt: row.decidedAt,
      };
    });
  }

  /**
   * Tasdiqlash (§8.4).
   *
   * Signal bo'lsa izoh **majburiy**: operator nega shubhali
   * g'olibni o'tkazganini yozib qoldirishi kerak.
   */
  async approve(id: string, adminId: string, note: string | undefined, context: Context = {}) {
    return this.decide(id, adminId, context, (winner, flagged) => {
      if (winner.status !== WinnerStatus.PENDING) {
        throw new BadRequestException('social.winner_not_pending');
      }
      if (flagged && (note ?? '').trim().length < 5) {
        throw new BadRequestException('social.winner_note_required');
      }
      return { status: WinnerStatus.APPROVED, reason: note ?? null, action: AUDIT.APPROVE };
    });
  }

  /** Rad etish; o'rniga snapshotdan keyingi ishtirokchi qo'shiladi (§8.3). */
  async reject(id: string, adminId: string, reason: string, context: Context = {}) {
    return this.decide(id, adminId, context, (winner) => {
      if (winner.status !== WinnerStatus.PENDING) {
        throw new BadRequestException('social.winner_not_pending');
      }
      return { status: WinnerStatus.REJECTED, reason, action: AUDIT.REJECT, promote: true };
    });
  }

  /** Qarorni bekor qilish — yana `PENDING` (§8.4). */
  async reset(id: string, adminId: string, reason: string, context: Context = {}) {
    return this.decide(id, adminId, context, (winner) => {
      if (winner.status === WinnerStatus.PENDING) {
        throw new BadRequestException('social.winner_already_pending');
      }
      return { status: WinnerStatus.PENDING, reason: null, action: AUDIT.RESET, note: reason };
    });
  }

  /**
   * Qarorni **bitta tranzaksiyada** qo'llaydi.
   *
   * Qator ham, davr ham qulflanadi: ikkita admin bir vaqtda
   * bosganda biri 0 ta qatorni yangilab, "muvaffaqiyatli" javob
   * olar va audit jurnaliga bo'lmagan qarorni yozardi. Davr
   * qulfi esa o'rin almashtirishni ketma-ket qiladi — aks holda
   * ikkita rad etish bitta zaxira nomzodini tanlab, biri unikal
   * indeksga urilib, qarori auditsiz qolardi.
   *
   * Signal tekshiruvi tranzaksiyadan **oldin** bajariladi:
   * tranzaksiya ichidan ikkinchi ulanish olish loyihadagi
   * ma'lum tuzoq (`reverseSession` izohi).
   */
  private async decide(
    id: string,
    adminId: string,
    context: Context,
    rule: (
      winner: LeaderboardWinner,
      flagged: boolean,
    ) => {
      status: WinnerStatus;
      reason: string | null;
      action: string;
      promote?: boolean;
      note?: string;
    },
  ): Promise<unknown> {
    const existing = await this.winners.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('social.winner_not_found');
    }
    const flagged = await this.isFlagged(await this.period(existing.periodId), existing);

    const applied = await this.dataSource.transaction(async (em) => {
      const winner = await em.findOne(LeaderboardWinner, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!winner) {
        throw new NotFoundException('social.winner_not_found');
      }

      // Davr qulfi — shu davrdagi qarorlar ketma-ket bo'lsin.
      const period = await em.findOne(LeaderboardPeriodRow, {
        where: { id: winner.periodId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!period) {
        throw new NotFoundException('social.period_not_found');
      }
      if (period.status !== LeaderboardPeriodStatus.IN_REVIEW) {
        throw new BadRequestException('social.period_not_in_review');
      }

      const decision = rule(winner, flagged);
      const before = winner.status;

      await em.update(
        LeaderboardWinner,
        { id },
        {
          status: decision.status,
          reason: decision.reason,
          decidedBy: decision.status === WinnerStatus.PENDING ? null : adminId,
          decidedAt: decision.status === WinnerStatus.PENDING ? null : new Date(),
        },
      );

      if (decision.promote) {
        await this.promoteNext(em, period);
      }
      // Rad etish bekor qilinganda o'rniga qo'shilgan zaxira
      // ortiqcha bo'lib qoladi: `tier: null` bilan osilib turar
      // va `counts.pending` ni buzardi.
      if (decision.status === WinnerStatus.PENDING && before === WinnerStatus.REJECTED) {
        await this.dropSurplus(em, period);
      }

      return { before, decision, periodId: period.id, snapshotRank: winner.snapshotRank };
    });

    // Audit tranzaksiyadan keyin: qaror va o'rin almashtirish
    // birga qo'llandi, ya'ni yozuv haqiqiy holatni aks ettiradi.
    await this.audit.record({
      actorId: adminId,
      action: applied.decision.action,
      entityType: AUDIT_ENTITY,
      entityId: id,
      before: { status: applied.before, snapshotRank: applied.snapshotRank },
      after: { status: applied.decision.status },
      reason: applied.decision.note ?? applied.decision.reason,
      ...context,
    });

    // Qator **to'liq** ro'yxatdan olinadi: sahifa chegarasi
    // bilan izlansa, uzun jadvalda (katta `topN`) o'zgarish
    // bazaga yozilib, javobda `null` qaytardi.
    const rows = await this.buildWinners(applied.periodId);
    return rows.find((item) => item.id === id) ?? null;
  }

  /**
   * Nomzodda davr ichidagi anti-cheat **signali** bormi.
   *
   * Hisob sababi (`kind: REASON` — kitob fonda qolgan, oraliq
   * allaqachon sanalgan) hisobga olinmaydi: aks holda tasdiqlash
   * har bir nomzodga qo'lda izoh yozishni talab qilardi, holbuki
   * prodda o'qish sessiyasi bo'lgan 13 odamdan 10 tasi aynan
   * shunday "sabab" bayrog'i ko'tarib turadi (§3.7).
   */
  private async isFlagged(
    period: LeaderboardPeriodRow,
    winner: LeaderboardWinner,
  ): Promise<boolean> {
    const activity = await this.activityOf(period, [winner]);
    return hasSignal(activity.get(winner.userId)?.flags);
  }

  /**
   * Rad etilgan g'olib o'rniga snapshotdan keyingi ishtirokchini
   * qo'shadi (§8.3).
   *
   * Zaxira oldindan olinmaydi: ro'yxat qisqa qolsin va operator
   * faqat haqiqiy nomzodlarni ko'rsin.
   */
  private async promoteNext(em: EntityManager, period: LeaderboardPeriodRow): Promise<void> {
    const limit = activeLimit(period.tiers as StoredTier[]);
    if (limit < 1) return;

    const active = await em.count(LeaderboardWinner, {
      where: [
        { periodId: period.id, status: WinnerStatus.PENDING },
        { periodId: period.id, status: WinnerStatus.APPROVED },
      ],
    });
    if (active >= limit) return;

    const [next]: { user_id: string; rank: number; points: number; minutes: number }[] =
      await em.query(
        `SELECT s.user_id, s.rank, s.points, s.minutes
           FROM leaderboard_snapshots s
          WHERE s.period_id = $1::uuid
            AND NOT EXISTS (
              SELECT 1 FROM leaderboard_winners w
               WHERE w.period_id = s.period_id AND w.user_id = s.user_id)
          ORDER BY s.rank
          LIMIT 1`,
        [period.id],
      );
    if (!next) return;

    // `orIgnore` — davr qulfi bilan birga ikkinchi himoya
    // qatlami: takroriy nomzod unikal indeksga urilib, butun
    // qarorni yiqitmasin.
    await em
      .createQueryBuilder()
      .insert()
      .into(LeaderboardWinner)
      .values({
        periodId: period.id,
        userId: next.user_id,
        snapshotRank: next.rank,
        points: next.points,
        minutes: next.minutes,
      })
      .orIgnore()
      .execute();
  }

  /**
   * Sovrinli o'rinlardan ortiqcha qolgan zaxira nomzodni oladi.
   *
   * Faqat **qarorsiz** (`PENDING`) va eng pastdagi nomzod:
   * tasdiqlangan yoki rad etilgan yozuvga tegilmaydi, chunki
   * ularda operator qarori va audit izi bor.
   */
  private async dropSurplus(em: EntityManager, period: LeaderboardPeriodRow): Promise<void> {
    const limit = activeLimit(period.tiers as StoredTier[]);
    if (limit < 1) return;

    const active = await em.count(LeaderboardWinner, {
      where: [
        { periodId: period.id, status: WinnerStatus.PENDING },
        { periodId: period.id, status: WinnerStatus.APPROVED },
      ],
    });
    if (active <= limit) return;

    await em.query(
      `DELETE FROM leaderboard_winners
        WHERE id IN (
          SELECT id FROM leaderboard_winners
           WHERE period_id = $1::uuid AND status = 'PENDING'
           ORDER BY snapshot_rank DESC
           LIMIT $2)`,
      [period.id, active - limit],
    );
  }

  private async period(id: string): Promise<LeaderboardPeriodRow> {
    const period = await this.periods.findOne({ where: { id } });
    if (!period) {
      throw new NotFoundException('social.period_not_found');
    }
    return period;
  }

  private async countsByPeriod(ids: readonly string[]) {
    const counts = new Map<string, ReturnType<typeof emptyCounts>>();
    if (!ids.length) return counts;

    const rows: { period_id: string; status: WinnerStatus; total: string }[] =
      await this.winners.query(
        `SELECT period_id, status, count(*)::bigint AS total
           FROM leaderboard_winners
          WHERE period_id = ANY($1::uuid[])
          GROUP BY period_id, status`,
        [ids],
      );

    for (const row of rows) {
      const entry = counts.get(row.period_id) ?? emptyCounts();
      const total = Number(row.total);
      entry.candidates += total;
      if (row.status === WinnerStatus.PENDING) entry.pending += total;
      if (row.status === WinnerStatus.APPROVED) entry.approved += total;
      if (row.status === WinnerStatus.REJECTED) entry.rejected += total;
      counts.set(row.period_id, entry);
    }

    const flagged: { period_id: string; total: string }[] = await this.winners.query(
      `SELECT w.period_id, count(DISTINCT w.id)::bigint AS total
         FROM leaderboard_winners w
         JOIN leaderboard_periods p ON p.id = w.period_id
         JOIN activity_sessions s ON s.user_id = w.user_id
          AND s.started_at >= p.starts_at AND s.started_at < p.ends_at
        WHERE w.period_id = ANY($1::uuid[])
          AND w.status = 'PENDING'
          -- Faqat **signal** bloklaydi (§3.7): "kitob fonda qolgan"
          -- kabi hisob sababi g'olibni shubhali qilmaydi. Shart
          -- "hamma bayroq ma'lum sabab emasmi" shaklida — noma'lum
          -- kod signal deb qaraladi (REASON_CODES izohiga qarang).
          AND NOT (s.flags <@ $2::text[])
        GROUP BY w.period_id`,
      [ids, [...REASON_CODES]],
    );
    for (const row of flagged) {
      const entry = counts.get(row.period_id) ?? emptyCounts();
      entry.flaggedPending = Number(row.total);
      counts.set(row.period_id, entry);
    }

    return counts;
  }

  /** Davrdagi faollik ko'rsatkichlari (§8.3). */
  private async activityOf(
    period: LeaderboardPeriodRow,
    winners: readonly { userId: string }[],
  ): Promise<Map<string, WinnerActivity>> {
    const result = new Map<string, WinnerActivity>();
    if (!winners.length) return result;

    const ids = winners.map((winner) => winner.userId);
    const rows: {
      user_id: string;
      sessions: string;
      devices: string;
      flags: string[] | null;
    }[] = await this.winners.query(
      // `count(*)` emas: `LATERAL unnest(flags)` har bayroqqa
      // qator qo'shadi, ya'ni ikkita signalli sessiya ikki marta
      // sanalardi — aynan shubhali g'olibda son shishib ketardi.
      `SELECT user_id,
              count(DISTINCT s.id)::bigint AS sessions,
              count(DISTINCT device_id)::bigint AS devices,
              array_agg(DISTINCT f) FILTER (WHERE f IS NOT NULL) AS flags
         FROM activity_sessions s
         LEFT JOIN LATERAL unnest(s.flags) AS f ON true
        WHERE s.user_id = ANY($1::uuid[])
          AND s.started_at >= $2::timestamptz AND s.started_at < $3::timestamptz
        GROUP BY user_id`,
      [ids, period.startsAt, period.endsAt],
    );

    const days: { user_id: string; active_days: string }[] = await this.winners.query(
      `SELECT user_id, count(*)::bigint AS active_days
         FROM daily_activity
        WHERE user_id = ANY($1::uuid[])
          AND day_key BETWEEN $2::text AND $3::text
          AND valid_minutes > 0
        GROUP BY user_id`,
      [ids, period.startDay, period.endDay],
    );
    const activeDays = new Map(days.map((row) => [row.user_id, Number(row.active_days)]));

    for (const id of ids) {
      const row = rows.find((item) => item.user_id === id);
      result.set(id, {
        activeDays: activeDays.get(id) ?? 0,
        sessions: Number(row?.sessions ?? 0),
        devices: Number(row?.devices ?? 0),
        flags: row?.flags ?? [],
      });
    }
    return result;
  }
}

type Context = Pick<AuditRecord, 'ip' | 'userAgent'>;

function emptyCounts() {
  return { candidates: 0, pending: 0, approved: 0, rejected: 0, flaggedPending: 0 };
}

/**
 * Ko'rsatiladigan o'rin: rad etilganlarsiz qayta raqamlangan.
 *
 * Saqlanmaydi — admin qarorini o'zgartirsa o'rinlar darhol
 * siljishi kerak (§8.3).
 *
 * `relative: true` — **do'stlar** davri: u yerda har chempion
 * o'z guruhida 1-o'rinda va hammasining `snapshotRank` i `1`.
 * Qayta raqamlash ularni 1, 2, 3 … deb ko'rsatar, saqlangan
 * bosqich esa faqat 1-o'rinni qamragani uchun qolganlari
 * "sovrinsiz" bo'lib chiqardi — holbuki hammasi aynan
 * 1-o'rin nishonini olgan.
 */
export function effectiveRanks(
  rows: readonly Pick<LeaderboardWinner, 'id' | 'status' | 'snapshotRank'>[],
  relative = false,
): Map<string, number | null> {
  if (relative) {
    return new Map(
      rows.map((row) => [row.id, row.status === WinnerStatus.REJECTED ? null : row.snapshotRank]),
    );
  }

  const ordered = [...rows].sort((a, b) => a.snapshotRank - b.snapshotRank);
  const ranks = new Map<string, number | null>();
  let rank = 0;

  for (const row of ordered) {
    if (row.status === WinnerStatus.REJECTED) {
      ranks.set(row.id, null);
      continue;
    }
    rank += 1;
    ranks.set(row.id, rank);
  }
  return ranks;
}

/** Shu o'rinning asosiy bosqichi (saqlangan nusxadan). */
function tierForStoredRank(tiers: readonly StoredTier[], rank: number): StoredTier | null {
  return (
    tiers.find(
      (tier) =>
        tier.topN === null &&
        tier.rankFrom !== null &&
        rank >= tier.rankFrom &&
        rank <= (tier.rankTo as number),
    ) ?? null
  );
}

/** Sovrin oladigan eng katta o'rin (saqlangan nusxadan). */
function activeLimit(tiers: readonly StoredTier[]): number {
  return tiers.reduce((max, tier) => Math.max(max, tier.topN ?? tier.rankTo ?? 0), 0);
}

function accountAgeDays(createdAt: Date | undefined, closedAt: Date): number | null {
  if (!createdAt) return null;
  return Math.max(0, Math.floor((closedAt.getTime() - createdAt.getTime()) / 86_400_000));
}

/**
 * Viloyat nomi — **joriy** ro'yxatdan (snapshot emas): g'olib
 * yozuvi faqat kodni saqlaydi, nom esa sozlamada tuzatilishi
 * mumkin. Ro'yxatdan chiqarilgan kod ham nomini ko'rsatadi.
 */
function regionNameOf(regions: Region[], code: string | null | undefined): string | null {
  if (!code) return null;
  const region = regions.find((item) => item.code === code);
  // So'rov tili bo'yicha: panel `x-lang` bilan ishlaydi.
  return region ? localize(region.name, currentLang()) || region.code : null;
}
