import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Role } from '@common/enums';
import { LocalizedText } from '@common/localization';
import { TopReadersBy, TopReadersQueryDto, UserActivityQueryDto } from './dto/readers-query.dto';

const TZ = 'Asia/Tashkent';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 400;
const RECENT_BOOKS = 10;

/**
 * Kun kaliti — gamifikatsiya kuni (03:00 Toshkent, `daily_activity.day_key`).
 * Daqiqalar shu jadvaldan — ilova "bugun N daqiqa" deb ko'rsatgani bilan bir xil.
 */
const GAME_TODAY = `to_char((now() AT TIME ZONE '${TZ}') - interval '3 hours', 'YYYY-MM-DD')`;

export interface UserActivityCard {
  userId: string;
  /** Oxirgi marta ilovani ochgan kun (Toshkent), hech qachon — `null`. */
  lastActiveDay: string | null;
  /** Oxirgi 30 kunda ilovani ochgan kunlar. */
  appDays30: number;
  /** Oxirgi 30 kunda o'qigan/tinglagan kunlar. */
  readingDays30: number;
  minutes: { today: number; last7: number; last30: number; total: number };
  streak: { current: number; best: number };
  books: { started: number; finished: number; inProgress: number };
  recentBooks: {
    bookId: string;
    title: LocalizedText;
    format: string;
    percent: number;
    lastReadAt: string;
    finishedAt: string | null;
  }[];
  /** Kunlik daqiqalar (gamifikatsiya kuni), eskisidan yangisiga. */
  series: { date: string; minutes: number }[];
}

export interface TopReaderRow {
  userId: string;
  fullName: string | null;
  phone: string | null;
  minutes: number;
  booksFinished: number;
  readingDays: number;
  streakCurrent: number;
}

const ORDER: Record<TopReadersBy, string> = {
  [TopReadersBy.MINUTES]: 'minutes DESC, books_finished DESC',
  [TopReadersBy.BOOKS]: 'books_finished DESC, minutes DESC',
  [TopReadersBy.DAYS]: 'reading_days DESC, minutes DESC',
};

/**
 * Foydalanuvchi kartasidagi faollik va top o'quvchilar (B18, taqdimot 3.8).
 *
 * Daqiqa va kunlar — `daily_activity` (v2, anti-cheat'dan o'tgan vaqt);
 * kitoblar — `reading_progress` (v1 + v2, tugatish `finishedAt`).
 */
@Injectable()
export class AdminReadersService {
  constructor(private readonly dataSource: DataSource) {}

  async userActivity(userId: string, query: UserActivityQueryDto): Promise<UserActivityCard> {
    const days = query.days ?? 30;
    const [user] = await this.dataSource.query(`SELECT id FROM users WHERE id = $1`, [userId]);
    if (!user) {
      throw new NotFoundException('admin.user_not_found');
    }

    const [[summary], [books], recentBooks, series] = await Promise.all([
      this.dataSource.query(
        `SELECT
           (SELECT max(day)::text FROM user_activity_days WHERE user_id = $1) AS last_active_day,
           (SELECT count(*) FROM user_activity_days
             WHERE user_id = $1 AND day > (now() AT TIME ZONE '${TZ}')::date - 30)::int AS app_days_30,
           (SELECT count(*) FROM daily_activity
             WHERE user_id = $1 AND valid_minutes > 0
               AND day_key > to_char(${GAME_TODAY}::date - 30, 'YYYY-MM-DD'))::int AS reading_days_30,
           (SELECT COALESCE(sum(valid_minutes), 0) FROM daily_activity
             WHERE user_id = $1 AND day_key = ${GAME_TODAY})::int AS minutes_today,
           (SELECT COALESCE(sum(valid_minutes), 0) FROM daily_activity
             WHERE user_id = $1
               AND day_key > to_char(${GAME_TODAY}::date - 7, 'YYYY-MM-DD'))::int AS minutes_7,
           (SELECT COALESCE(sum(valid_minutes), 0) FROM daily_activity
             WHERE user_id = $1
               AND day_key > to_char(${GAME_TODAY}::date - 30, 'YYYY-MM-DD'))::int AS minutes_30,
           (SELECT COALESCE(sum(valid_minutes), 0) FROM daily_activity
             WHERE user_id = $1)::int AS minutes_total,
           (SELECT COALESCE(streak_current, 0) FROM user_gamification WHERE user_id = $1) AS streak_current,
           (SELECT COALESCE(streak_best, 0) FROM user_gamification WHERE user_id = $1) AS streak_best`,
        [userId],
      ),
      this.dataSource.query(
        // Kitob bo'yicha (formatlar emas). Tugatilgan — biror formatda
        // `finishedAt` bor (qayta o'qilsa ham saqlanadi); davom etayotgan —
        // boshlangan, lekin hech bir formatda tugatilmagan.
        `WITH per_book AS (
           SELECT "bookId",
                  bool_or(percent > 0 OR "finishedAt" IS NOT NULL) AS started,
                  bool_or("finishedAt" IS NOT NULL) AS finished
             FROM reading_progress
            WHERE "userId" = $1 AND deleted_at IS NULL
            GROUP BY 1
         )
         SELECT count(*) FILTER (WHERE started)::int AS started,
                count(*) FILTER (WHERE finished)::int AS finished,
                count(*) FILTER (WHERE started AND NOT finished)::int AS in_progress
           FROM per_book`,
        [userId],
      ),
      this.dataSource.query(
        `SELECT rp."bookId" AS book_id, b.title, rp.format::text AS format,
                rp.percent::float AS percent, rp.updated_at AS last_read_at,
                rp."finishedAt" AS finished_at
           FROM reading_progress rp
           JOIN books b ON b.id = rp."bookId"
          WHERE rp."userId" = $1 AND rp.deleted_at IS NULL AND rp.percent > 0
          ORDER BY rp.updated_at DESC
          LIMIT ${RECENT_BOOKS}`,
        [userId],
      ),
      this.dataSource.query(
        `SELECT to_char(g.day, 'YYYY-MM-DD') AS date,
                COALESCE(a.valid_minutes, 0)::int AS minutes
           FROM generate_series(${GAME_TODAY}::date - ($2::int - 1), ${GAME_TODAY}::date,
                                interval '1 day') AS g(day)
           LEFT JOIN daily_activity a
             ON a.user_id = $1 AND a.day_key = to_char(g.day, 'YYYY-MM-DD')
          ORDER BY 1`,
        [userId, days],
      ),
    ]);

    return {
      userId,
      lastActiveDay: summary.last_active_day,
      appDays30: summary.app_days_30,
      readingDays30: summary.reading_days_30,
      minutes: {
        today: summary.minutes_today,
        last7: summary.minutes_7,
        last30: summary.minutes_30,
        total: summary.minutes_total,
      },
      streak: {
        current: Number(summary.streak_current ?? 0),
        best: Number(summary.streak_best ?? 0),
      },
      books: { started: books.started, finished: books.finished, inProgress: books.in_progress },
      recentBooks: recentBooks.map((row: Record<string, any>) => ({
        bookId: row.book_id,
        title: row.title,
        format: row.format,
        percent: Number(row.percent),
        lastReadAt: row.last_read_at,
        finishedAt: row.finished_at,
      })),
      series,
    };
  }

  /**
   * Top o'quvchilar davr bo'yicha (standart: oxirgi 30 kun). Faqat
   * `USER`; davrda umuman o'qimaganlar ro'yxatga chiqmaydi.
   */
  async topReaders(query: TopReadersQueryDto): Promise<TopReaderRow[]> {
    const { from, to } = this.range(query);
    const by = query.by ?? TopReadersBy.MINUTES;
    const rows: Record<string, any>[] = await this.dataSource.query(
      `WITH activity AS (
         SELECT user_id, sum(valid_minutes) AS minutes,
                count(*) FILTER (WHERE valid_minutes > 0) AS reading_days
           FROM daily_activity
          WHERE day_key >= $1 AND day_key <= $2
          GROUP BY 1
       ), finished AS (
         SELECT "userId" AS user_id, count(DISTINCT "bookId") AS books_finished
           FROM reading_progress
          WHERE deleted_at IS NULL AND "finishedAt" IS NOT NULL
            AND "finishedAt" >= ($1::date)::timestamp AT TIME ZONE '${TZ}'
            AND "finishedAt" < (($2::date) + 1)::timestamp AT TIME ZONE '${TZ}'
          GROUP BY 1
       ), ranked AS (
         SELECT u.id AS user_id, u."fullName" AS full_name, u.phone,
                COALESCE(a.minutes, 0)::int AS minutes,
                COALESCE(f.books_finished, 0)::int AS books_finished,
                COALESCE(a.reading_days, 0)::int AS reading_days,
                COALESCE(g.streak_current, 0)::int AS streak_current
           FROM users u
           LEFT JOIN activity a ON a.user_id = u.id
           LEFT JOIN finished f ON f.user_id = u.id
           LEFT JOIN user_gamification g ON g.user_id = u.id
          -- O'chirilgan akkaunt yo'q: uning telefoni endi boshqaniki bo'lishi mumkin.
          WHERE u.role = $3 AND u.deleted_at IS NULL
            AND (a.user_id IS NOT NULL OR f.user_id IS NOT NULL)
       )
       SELECT * FROM ranked
        WHERE minutes > 0 OR books_finished > 0
        ORDER BY ${ORDER[by]}
        LIMIT $4`,
      [from, to, Role.USER, query.limit ?? 20],
    );
    return rows.map((row) => ({
      userId: row.user_id,
      fullName: row.full_name,
      phone: row.phone,
      minutes: row.minutes,
      booksFinished: row.books_finished,
      readingDays: row.reading_days,
      streakCurrent: row.streak_current,
    }));
  }

  private range(query: { from?: string; to?: string }) {
    const today = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to = query.to ?? today;
    const from =
      query.from ??
      new Date(Date.parse(`${to}T00:00:00Z`) - 29 * DAY_MS).toISOString().slice(0, 10);
    for (const day of [from, to]) {
      const time = Date.parse(`${day}T00:00:00Z`);
      if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) {
        throw new BadRequestException('admin.stats_range_invalid');
      }
    }
    const span = (Date.parse(to) - Date.parse(from)) / DAY_MS;
    if (span < 0 || span > MAX_RANGE_DAYS) {
      throw new BadRequestException('admin.stats_range_invalid');
    }
    return { from, to };
  }
}
