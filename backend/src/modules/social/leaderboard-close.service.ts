import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { LeaderboardPeriodRow, LeaderboardPeriodStatus } from './leaderboard-period.entity';
import { LeaderboardSnapshot } from './leaderboard-snapshot.entity';
import { LeaderboardWinner } from './leaderboard-winner.entity';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { LeaderboardService } from './leaderboard.service';
import { typeKey } from './leaderboard-settings';
import { PrizeTable, maxPrizeRank } from './prize-settings';
import { PrizesService } from './prizes.service';
import {
  LEADERBOARD_PERIODS,
  LeaderboardPeriod,
  PeriodRange,
  periodOf,
  previousPeriod,
} from './period-key';
import { AuditService } from '@modules/audit/audit.service';
import { SocialSettingsService } from './social-settings.service';
import { REASON_CODES } from '@modules/gamification/anti-cheat-flags';

/**
 * Bir yurishda yopiladigan eng ko'p davr (har tur uchun).
 *
 * Ish har kuni ishlaydi, ya'ni odatda nol yoki bitta davr
 * yopiladi. Chegara server bir necha hafta o'chiq turgan
 * holatni qamraydi va cheksiz orqaga ketishdan saqlaydi.
 */
const MAX_PERIODS_PER_RUN = 8;

/**
 * Qancha orqaga qaralади (kun).
 *
 * Bundan eski davr yopilmay qolgan bo'lsa, uni endi yopishning
 * ma'nosi yo'q: sovrin muddati allaqachon o'tgan va snapshot
 * o'sha paytdagi holatni emas, bugungi (tuzatilgan) holatni
 * saqlab qolardi.
 */
const MAX_LOOKBACK_DAYS = 120;

/** Bitta `INSERT` dagi eng ko'p qator (bind-parametr chegarasi). */
const INSERT_CHUNK = 500;

/**
 * Avtomatik e'lon qilinadigan eng ko'p g'olib.
 *
 * `topN: 100000` kabi sozlamada avtomatik e'lon bitta
 * tranzaksiyada yuz mingta sovrin yozishga urinar va kechki ish
 * butunlay yiqilardi. Bunday jadval operator qaroriga qoldiriladi:
 * davr `IN_REVIEW` bo'lib turadi va hech narsa yo'qolmaydi.
 */
const AUTO_ANNOUNCE_MAX = 1000;

export interface CloseResult {
  closed: number;
  snapshots: number;
  /** Ko'rib chiqishga qo'yilgan g'olib nomzodlari. */
  candidates: number;
  /** Avtomatik e'lon qilib berilgan sovrinlar. */
  awards: number;
  /** Signal tufayli ko'rib chiqishga yuborilgan davrlar. */
  escalated: number;
}

/**
 * Davr yopish va snapshot (social.md §8.1).
 *
 * Davr tugagach reyting **muzlatiladi**: o'rin, ochko va
 * tenglik vaqti saqlanadi. Shundan keyin hech qanday hodisa —
 * kechikkan oflayn ma'lumot, admin tuzatishi yoki sessiyani
 * bekor qilish — yopilgan davr natijasini o'zgartirmaydi
 * (BACKEND_API §4.6).
 *
 * Faqat **GLOBAL** davrlar: do'stlar reytingi nisbiy, har
 * foydalanuvchida o'zining ro'yxati bor va umumiy snapshot
 * ma'noga ega emas (social.md §7).
 */
@Injectable()
export class LeaderboardCloseService {
  private readonly logger = new Logger(LeaderboardCloseService.name);

  constructor(
    @InjectRepository(LeaderboardPeriodRow)
    private readonly periods: Repository<LeaderboardPeriodRow>,
    private readonly dataSource: DataSource,
    private readonly leaderboards: LeaderboardService,
    private readonly prizes: PrizesService,
    private readonly settings: SocialSettingsService,
    private readonly awards: LeaderboardAwardService,
    private readonly audit: AuditService,
  ) {}

  /** Tugagan, lekin hali yopilmagan davrlarni yopadi. */
  async closeDue(now: Date = new Date()): Promise<CloseResult> {
    const rules = await this.settings.getLeaderboards();
    const result: CloseResult = {
      closed: 0,
      snapshots: 0,
      candidates: 0,
      awards: 0,
      escalated: 0,
    };
    const horizon = new Date(now.getTime() - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);

    for (const period of LEADERBOARD_PERIODS) {
      let range = previousPeriod(periodOf(period, now, rules.weekStartsOn), rules.weekStartsOn);

      for (let step = 0; step < MAX_PERIODS_PER_RUN; step += 1) {
        if (range.endsAt <= horizon) break;
        if (await this.exists(period, range.periodKey)) break;

        try {
          const closed = await this.close(period, range, rules);
          // Qator yaratilmagan bo'lsa (tur sozlamada yo'q yoki
          // parallel worker ulgurgan) hisoblamaymiz — aks holda
          // jurnalda "24 ta davr yopildi" degan yolg'on yozuv
          // paydo bo'lardi.
          if (!closed.created) break;
          result.snapshots += closed.snapshots;
          result.candidates += closed.candidates;
          result.awards += closed.awards;
          result.escalated += closed.escalated ? 1 : 0;
          result.closed += 1;

          // Jurnal **tranzaksiyadan keyin**: `AuditService` o'z
          // repository'si bilan ishlaydi, ya'ni davr qatori
          // qulflangan paytda ikkinchi ulanish olinardi — bu
          // loyihada allaqachon uchragan deadlock tuzog'i.
          if (closed.announced) {
            await this.audit.record({
              actorId: null,
              action: 'LEADERBOARD_ANNOUNCE',
              entityType: 'LEADERBOARD_PERIOD',
              entityId: closed.announced.periodId,
              entityLabel: closed.announced.periodKey,
              after: { automatic: true, awardsCreated: closed.awards },
            });
          }
        } catch (error) {
          // Bitta davrdagi xato qolganlarini to'xtatmasin: keyingi
          // yurishda yana urinamiz (qator yaratilmagan).
          this.logger.error(`Davr yopilmadi: ${period} ${range.periodKey}`, error as Error);
          break;
        }
        range = previousPeriod(range, rules.weekStartsOn);
      }
    }

    if (result.closed > 0) {
      this.logger.log(
        `Reyting davrlari yopildi: ${result.closed} ta, ${result.snapshots} ta o'rin saqlandi, ` +
          `${result.candidates} ta g'olib nomzodi, ${result.awards} ta sovrin avtomatik berildi` +
          `${result.escalated ? `, ${result.escalated} ta davr signal tufayli ko'rib chiqishga yuborildi` : ''}.`,
      );
    }
    return result;
  }

  /**
   * Sovrinli o'rinlar uchun g'olib nomzodlarini yaratadi (§8.2).
   *
   * **Zaxira olinmaydi**: rad etilganda o'rniga keyingisi
   * snapshotdan qo'shiladi (§8.3). Shu bilan ro'yxat qisqa
   * qoladi va operator faqat haqiqiy nomzodlarni ko'radi.
   */
  private async seedCandidates(
    em: EntityManager,
    periodId: string,
    table: PrizeTable,
  ): Promise<number> {
    const limit = maxPrizeRank(table);
    if (limit < 1) return 0;

    const rows: { user_id: string; rank: number; points: number; minutes: number }[] =
      await em.query(
        `SELECT user_id, rank, points, minutes
           FROM leaderboard_snapshots
          WHERE period_id = $1::uuid AND rank <= $2
          ORDER BY rank`,
        [periodId, limit],
      );
    if (!rows.length) return 0;

    // Bo'laklab: `topN` 100 000 gacha bo'lishi mumkin, bitta
    // `INSERT` esa Postgres'ning bind-parametr chegarasiga
    // (65535) urilib, **butun davr yopishni** yiqitardi.
    for (let from = 0; from < rows.length; from += INSERT_CHUNK) {
      await em.insert(
        LeaderboardWinner,
        rows.slice(from, from + INSERT_CHUNK).map((row) => ({
          periodId,
          userId: row.user_id,
          snapshotRank: row.rank,
          points: row.points,
          minutes: row.minutes,
        })),
      );
    }
    return rows.length;
  }

  private async exists(period: LeaderboardPeriod, periodKey: string): Promise<boolean> {
    const count = await this.periods.countBy({ scope: 'GLOBAL', period, periodKey });
    return count > 0;
  }

  /**
   * Bitta davrni yopadi.
   *
   * Davr qatori va snapshot **bitta tranzaksiyada**: qator
   * yaratilib, o'rinlar yozilmay qolsa, davr "yopilgan" deb
   * hisoblanar, lekin sovrin uchun hech kim bo'lmasdi.
   */
  private async close(
    period: LeaderboardPeriod,
    range: PeriodRange,
    rules: Awaited<ReturnType<SocialSettingsService['getLeaderboards']>>,
  ): Promise<CloseOne> {
    const type = rules.types.get(typeKey('GLOBAL', period));
    if (!type) return NOT_CLOSED;

    // Sovrin jadvali davr yopilgan paytdagi holatida saqlanadi
    // (§5.4): shablon keyin o'zgarsa ham g'olib o'sha paytdagi
    // va'da bo'yicha oladi.
    const prizeTable = await this.prizes.tableFor('GLOBAL', period);
    const rendered = prizeTable ? await this.prizes.renderTiers(prizeTable, range) : [];

    // Tartib adminka ko'rsatadigan ro'yxat bilan **bir xil**
    // manbadan olinadi.
    const { ordered, facts } = await this.leaderboards.rankedGlobal(range, type, rules);

    return this.dataSource.transaction(async (em) => {
      const inserted = await em
        .createQueryBuilder()
        .insert()
        .into(LeaderboardPeriodRow)
        .values({
          scope: 'GLOBAL',
          period,
          periodKey: range.periodKey,
          startDay: range.startDay,
          endDay: range.endDay,
          startsAt: range.startsAt,
          endsAt: range.endsAt,
          closedAt: new Date(),
          // Sovrin jadvali bo'lmasa davr shunchaki yopiladi:
          // ko'rib chiqadigan narsa yo'q.
          status: prizeTable?.requiresReview
            ? LeaderboardPeriodStatus.IN_REVIEW
            : LeaderboardPeriodStatus.CLOSED,
          participants: ordered.length,
          tiers: rendered,
          requiresReview: prizeTable?.requiresReview ?? false,
          reviewDeadline: prizeTable?.requiresReview
            ? new Date(Date.now() + prizeTable.reviewDeadlineDays * 24 * 60 * 60 * 1000)
            : null,
        })
        .orIgnore()
        .returning('id')
        .execute();

      const rows = inserted.raw as { id: string }[];
      // Parallel yurish (ikkita worker) bir davrni ikki marta
      // yopmasin — unikal indeks ushlaydi.
      if (!Array.isArray(rows) || rows.length === 0) {
        return NOT_CLOSED;
      }

      const periodId = rows[0].id;
      if (!ordered.length) return { ...NOT_CLOSED, created: true };

      await em.insert(
        LeaderboardSnapshot,
        ordered.map((row) => ({
          periodId,
          userId: row.userId,
          rank: row.rank as number,
          points: row.points,
          minutes: facts.get(row.userId)?.minutes ?? 0,
          firstReachedAt: row.reachedAt ? new Date(row.reachedAt) : null,
        })),
      );
      const base = { created: true, snapshots: ordered.length };
      // Sovrini yo'q davr shunchaki yopiladi: nomzod ro'yxati
      // ham, e'lon ham ma'nosiz.
      if (!prizeTable || maxPrizeRank(prizeTable) < 1) {
        return { ...base, candidates: 0, awards: 0, escalated: false };
      }

      // Nomzodlar ikkala yo'lda ham yoziladi: ko'rib chiqiladigan
      // jadvalda operator uchun, avtomatik jadvalda esa sovrinni
      // kim olganini (va qanday o'rin bilan) keyin ham ko'rsatish
      // uchun — adminka ro'yxati bitta manbadan o'qiydi.
      const candidates = await this.seedCandidates(em, periodId, prizeTable);
      if (prizeTable.requiresReview || candidates === 0) {
        return { ...base, candidates, awards: 0, escalated: false };
      }

      if (candidates > AUTO_ANNOUNCE_MAX) {
        await this.toReview(em, periodId, prizeTable);
        return { ...base, candidates, awards: 0, escalated: true };
      }

      // Avtomatik jadvalda operator yo'q, shuning uchun anti-cheat
      // signali bor g'olib o'z-o'zidan **o'tib ketmasligi** kerak:
      // butun davr ko'rib chiqishga yuboriladi. Yong'oq haqiqiy
      // sovg'aga ayirboshlanadi, ya'ni shubhali natijaga avtomatik
      // sovrin berish — qaytarib bo'lmaydigan zarar.
      if (await this.hasFlagged(em, periodId, range)) {
        await this.toReview(em, periodId, prizeTable);
        return { ...base, candidates, awards: 0, escalated: true };
      }

      const row = await em.findOneByOrFail(LeaderboardPeriodRow, { id: periodId });
      const winners = await em.find(LeaderboardWinner, {
        where: { periodId },
        order: { snapshotRank: 'ASC' },
      });
      const awards = await this.awards.announceAutomatic(em, row, winners);
      return {
        ...base,
        candidates,
        awards,
        escalated: false,
        announced: { periodId, periodKey: range.periodKey },
      };
    });
  }

  /**
   * Avtomatik jadvalni operator qaroriga qoldiradi.
   *
   * `requiresReview` ustuni jadval nusxasi edi, lekin bu davr
   * endi haqiqatan ko'rib chiqishni talab qiladi — adminka
   * ro'yxati va muddat eslatmasi shu ustunga qarab ishlaydi,
   * shuning uchun u ham yangilanadi.
   */
  private async toReview(em: EntityManager, periodId: string, table: PrizeTable): Promise<void> {
    await em.update(
      LeaderboardPeriodRow,
      { id: periodId },
      {
        status: LeaderboardPeriodStatus.IN_REVIEW,
        requiresReview: true,
        reviewDeadline: new Date(Date.now() + table.reviewDeadlineDays * 24 * 60 * 60 * 1000),
      },
    );
  }

  /** Nomzodlar orasida davr ichida signal olgani bormi. */
  private async hasFlagged(
    em: EntityManager,
    periodId: string,
    range: PeriodRange,
  ): Promise<boolean> {
    const rows: { user_id: string }[] = await em.query(
      `SELECT w.user_id
         FROM leaderboard_winners w
         JOIN activity_sessions s ON s.user_id = w.user_id
        WHERE w.period_id = $1::uuid
          AND s.started_at >= $2::timestamptz
          AND s.started_at < $3::timestamptz
          -- Faqat signal davrni ko'rikka qo'yadi (§3.7).
          AND NOT (s.flags <@ $4::text[])
        LIMIT 1`,
      [periodId, range.startsAt, range.endsAt, [...REASON_CODES]],
    );
    return Array.isArray(rows) && rows.length > 0;
  }
}

interface CloseOne {
  created: boolean;
  snapshots: number;
  candidates: number;
  awards: number;
  escalated: boolean;
  /** Avtomatik e'lon qilingan davr — jurnalga yozish uchun. */
  announced?: { periodId: string; periodKey: string };
}

const NOT_CLOSED: CloseOne = {
  created: false,
  snapshots: 0,
  candidates: 0,
  awards: 0,
  escalated: false,
};
