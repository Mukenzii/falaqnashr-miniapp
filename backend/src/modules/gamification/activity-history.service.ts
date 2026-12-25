import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { DailyActivity } from './daily-activity.entity';
import { DayKey } from './day-key';
import { MonthKey } from './stats-buckets';
import { DayFacts } from './streak-view';

/**
 * Seriya zanjirini qurishda o'qiladigan kunlarning yuqori chegarasi.
 *
 * Bitta foydalanuvchida kuniga ko'pi bilan bitta qator bo'ladi, ya'ni
 * 2000 kun ≈ 5,5 yil — platforma umridan uzun. Chegara **baribir**
 * kerak: aks holda bitta so'rovning hajmi vaqt o'tgani sari o'sib
 * borardi va eng faol foydalanuvchida eng sekin ishlardi.
 */
const MAX_STREAK_DAYS = 2000;

/** Butun tarix bo'yicha yig'indilar (§3.2 `totals`, §3.4 kalendari). */
export interface LifetimeActivity {
  activeSeconds: number;
  /** `GOAL_MET + READ` kunlar soni — `FREEZE` kirmaydi (§3.4). */
  readDays: number;
  firstDayKey: DayKey | null;
}

/** Davr bo'yicha yig'indilar (§3.8 `totals`). */
export interface PeriodTotals {
  minutes: number;
  readingMinutes: number;
  listeningMinutes: number;
  pages: number;
}

/**
 * `daily_activity` va tugatilgan kitoblar bo'yicha o'qish so'rovlari.
 *
 * Uchta ko'rinish servisi (§3.2 xulosa, §3.4 kalendar, §3.8
 * statistika) bir xil jadvalni turli oraliqlarda o'qiydi — so'rovlar
 * shu yerda bir joyda turadi.
 */
@Injectable()
export class ActivityHistoryService {
  constructor(
    @InjectRepository(DailyActivity)
    private readonly days: Repository<DailyActivity>,
  ) {}

  /**
   * Berilgan kunlar bo'yicha faktlar (yozuvi yo'q kun xaritaga
   * tushmaydi).
   *
   * `manager` berilsa so'rov **o'sha tranzaksiyada** bajariladi.
   * Bu `GOAL_REACHED` bayrami uchun shart: payload tranzaksiya
   * ichida yig'iladi va bugungi qator hali commit qilinmagan —
   * tashqi ulanishdan o'qilsa, "maqsad bajarildi" oynasida
   * bugungi kun **bajarilmagan** bo'lib ko'rinardi
   * (`ensure(userId, manager?)` bilan bir xil naqsh).
   */
  async factsByDay(
    userId: string,
    keys: readonly DayKey[],
    manager?: EntityManager,
  ): Promise<Map<DayKey, DayFacts>> {
    if (keys.length === 0) {
      return new Map();
    }
    const rows = await (manager ?? this.days.manager).query(
      `SELECT day_key, valid_minutes, reading_seconds, listening_seconds, goal_met, frozen,
              goal_minutes_snapshot
         FROM daily_activity
        WHERE user_id = $1::uuid AND day_key = ANY($2::varchar[])`,
      [userId, keys],
    );
    return toFactsMap(rows);
  }

  /** Oyning `upTo` (shu kun ham) gacha bo'lgan kunlari — kelajak so'ralmaydi. */
  async factsInMonth(
    userId: string,
    month: MonthKey,
    upTo: DayKey,
  ): Promise<Map<DayKey, DayFacts>> {
    const rows = await this.days.query(
      `SELECT day_key, valid_minutes, reading_seconds, listening_seconds, goal_met, frozen,
              goal_minutes_snapshot
         FROM daily_activity
        WHERE user_id = $1::uuid
          AND day_key LIKE $2::varchar || '-%'
          AND day_key <= $3::varchar
        ORDER BY day_key`,
      [userId, month, upTo],
    );
    return toFactsMap(rows);
  }

  /** Oylar bo'yicha daqiqalar yig'indisi (`year` ustunlari uchun). */
  async minutesByMonth(
    userId: string,
    months: readonly MonthKey[],
  ): Promise<Map<MonthKey, number>> {
    if (months.length === 0) {
      return new Map();
    }
    const rows = await this.days.query(
      `SELECT substring(day_key, 1, 7) AS month, SUM(valid_minutes)::int AS minutes
         FROM daily_activity
        WHERE user_id = $1::uuid AND substring(day_key, 1, 7) = ANY($2::varchar[])
        GROUP BY 1`,
      [userId, months],
    );
    return new Map(rows.map((row: any) => [row.month as MonthKey, Number(row.minutes)]));
  }

  async lifetime(userId: string): Promise<LifetimeActivity> {
    const [row] = await this.days.query(
      `SELECT COALESCE(SUM(reading_seconds + listening_seconds), 0)::int AS active_seconds,
              COUNT(*) FILTER (
                WHERE goal_met OR reading_seconds + listening_seconds > 0
              )::int AS read_days,
              MIN(day_key) AS first_day_key
         FROM daily_activity
        WHERE user_id = $1::uuid`,
      [userId],
    );
    return {
      activeSeconds: Number(row?.active_seconds ?? 0),
      readDays: Number(row?.read_days ?? 0),
      firstDayKey: (row?.first_day_key as DayKey | null) ?? null,
    };
  }

  /** Oraliq bo'yicha yig'indilar (ikki cheti ham kiradi). */
  async periodTotals(userId: string, from: DayKey, to: DayKey): Promise<PeriodTotals> {
    const [row] = await this.days.query(
      `SELECT COALESCE(SUM(valid_minutes), 0)::int AS minutes,
              COALESCE(SUM(reading_seconds), 0)::int AS reading_seconds,
              COALESCE(SUM(listening_seconds), 0)::int AS listening_seconds,
              COALESCE(SUM(pages), 0)::int AS pages
         FROM daily_activity
        WHERE user_id = $1::uuid AND day_key BETWEEN $2::varchar AND $3::varchar`,
      [userId, from, to],
    );
    return {
      minutes: Number(row?.minutes ?? 0),
      // `valid_minutes` ikkisining **yig'indisidan** olinadi, ya'ni
      // alohida bo'lingan daqiqalar jamiga teng chiqmasligi mumkin
      // (har birining qoldig'i tushib qoladi) — ilova ularni faqat
      // nisbat sifatida ko'rsatadi.
      readingMinutes: Math.floor(Number(row?.reading_seconds ?? 0) / 60),
      listeningMinutes: Math.floor(Number(row?.listening_seconds ?? 0) / 60),
      pages: Number(row?.pages ?? 0),
    };
  }

  /**
   * Seriyaga kirgan kunlar (maqsad bajarilgan yoki muzlatilgan).
   *
   * Eng yangilari olinadi: `history` kamayish tartibida va `limit`
   * bilan ko'rsatiladi, chegaraga yetgan holatda esa eng qadimgi
   * seriyalarni yo'qotish kamroq ziyon.
   */
  async streakDays(userId: string): Promise<{ dayKey: DayKey; goalMet: boolean }[]> {
    const rows = await this.days.query(
      `SELECT day_key, goal_met
         FROM (
           SELECT day_key, goal_met
             FROM daily_activity
            WHERE user_id = $1::uuid AND (goal_met OR frozen)
            ORDER BY day_key DESC
            LIMIT $2::int
         ) recent
        ORDER BY day_key`,
      [userId, MAX_STREAK_DAYS],
    );
    return rows.map((row: any) => ({ dayKey: row.day_key as DayKey, goalMet: row.goal_met }));
  }

  /**
   * Tugatilgan kitoblar soni.
   *
   * Manba — **yong'oq ledgeri**: `BOOK:{user}:{kitob}` kaliti
   * faqat `BookProgressService.check()` ikkala shartdan (foiz
   * chegarasi **va** `minFinishShare` vaqt ulushi) o'tgandan
   * keyin yoziladi. `reading_progress.finishedAt` dan
   * sanalmaydi: uni mijoz bitta `PUT /books/:id/progress`
   * so'rovi bilan qo'yadi.
   *
   * **Oraliq berilsa — faqat tasdiqlangan yozuvlar.** Marafon
   * va statistika shu yo'ldan keladi, ya'ni ular nishon va
   * yong'oqqa ta'sir qiladi: `ClaimFinishedBooks`
   * migratsiyasining `ADMIN_ADJUSTMENT` yozuvlari (v2 gacha
   * tugatilganlarni **band qilish** uchun, Q18) tekshirilmagan
   * manbadan keladi va hisobga kirmaydi.
   *
   * **Oraliqsiz (butun tarix) — migratsiya yozuvlari ham
   * sanaladi.** Bu faqat profildagi "N kitob o'qildi" raqami:
   * mukofot ham, nishon ham unga bog'lanmagan. Qat'iy filtr
   * qo'llanilsa, v2 gacha 27 ta kitob o'qigan halol
   * foydalanuvchi deploy kuni "0 kitob" ko'rib qolardi.
   *
   * Bekor qilingan yozuvlar (`SESSION_REVERSAL`) ikkala holatda
   * ham chiqariladi.
   */
  async booksFinished(userId: string, range?: { from: DayKey; to: DayKey }): Promise<number> {
    const verifiedOnly = range !== undefined;
    const [row] = await this.days.query(
      `SELECT COUNT(DISTINCT split_part(l.idempotency_key, ':', 3))::int AS total
         FROM acorn_ledger l
        WHERE l.user_id = $1::uuid
          AND l.idempotency_key LIKE 'BOOK:' || $1::text || ':%'
          AND ($4::boolean = false OR l.code = 'BOOK_FINISHED')
          AND NOT EXISTS (
                SELECT 1 FROM acorn_ledger r
                 WHERE r.reverses_id = l.id
                   AND r.user_id = l.user_id
                   AND r.code = 'SESSION_REVERSAL'
              )
          AND ($2::varchar IS NULL OR l.day_key >= $2::date)
          AND ($3::varchar IS NULL OR l.day_key <= $3::date)`,
      [userId, range?.from ?? null, range?.to ?? null, verifiedOnly],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * v2 launchdan **oldin** tugatilgan kitoblar soni (A2 qarori,
   * 2026-11-05).
   *
   * Eski ilovada (v1) `acorn_ledger` yo'q edi, tugatish esa
   * `reading_progress.finished_at` da qolgan. Marafon soni to'g'ri
   * bo'lishi uchun ular ham sanaladi — lekin **faqat launchgacha**
   * bo'lganlari: keyingisi forjlanishi mumkin
   * (`PUT /books/:id/progress` bir necha so'rovda marafonni
   * yakunlab, `MARATHONER` nishonini berardi).
   *
   * Ledgerda allaqachon sanalgan kitob ikki marta hisoblanmaydi.
   * Yong'oq, nishon va seriya orqaga qarab **berilmaydi** — bu
   * faqat ko'rsatiladigan son.
   */
  async booksFinishedBeforeLaunch(
    userId: string,
    range: { from: DayKey; to: DayKey },
    launchDay: DayKey,
  ): Promise<number> {
    const [row] = await this.days.query(
      `SELECT COUNT(*)::int AS total
         FROM (
           SELECT DISTINCT p."bookId"
             FROM reading_progress p
            WHERE p."userId" = $1::uuid
              AND p.deleted_at IS NULL
              AND p."finishedAt" IS NOT NULL
              -- Kun chegarasi **Toshkent 03:00** bo'yicha, ledger
              -- day_key kabi (ClaimFinishedBooks shu ifodani
              -- ishlatadi). UTC yarim kechasi bilan solishtirilsa,
              -- 31-dekabr 23:00 UTC da tugatilgan kitob ledgerda
              -- keyingi yilga, bu yerda esa o'tgan yilga tushib,
              -- finishedBooks ning ikki yarmi ajralib ketardi.
              AND (((p."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date) >= $2::date
              AND (((p."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date) <= $3::date
              AND (((p."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date) < $4::date
              AND NOT EXISTS (
                    SELECT 1 FROM acorn_ledger l
                     WHERE l.user_id = p."userId"
                       AND l.code = 'BOOK_FINISHED'
                       AND l.idempotency_key = 'BOOK:' || p."userId"::text || ':' || p."bookId"::text
                  )
         ) t`,
      [userId, range.from, range.to, launchDay],
    );
    return Number(row?.total ?? 0);
  }
}

function toFactsMap(rows: any[]): Map<DayKey, DayFacts> {
  return new Map(
    rows.map((row) => [
      row.day_key as DayKey,
      {
        goalMet: row.goal_met as boolean,
        frozen: row.frozen as boolean,
        minutes: Number(row.valid_minutes),
        activeSeconds: Number(row.reading_seconds) + Number(row.listening_seconds),
        goalMinutes: row.goal_minutes_snapshot === null ? null : Number(row.goal_minutes_snapshot),
      },
    ]),
  );
}
