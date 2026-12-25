import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Role } from '@common/enums';
import { SubscriptionSource } from '@modules/subscriptions/subscription-source.enum';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { GiftStatus } from '@modules/gifts/gift-status.enum';
import {
  AnalyticsRangeQueryDto,
  RetentionInterval,
  RetentionQueryDto,
} from './dto/analytics-query.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const TZ = 'Asia/Tashkent';
/** Hisobot davrining yuqori chegarasi — og'ir so'rovdan himoya. */
const MAX_RANGE_DAYS = 400;
/** Obuna tugaganidan keyin shu kun ichida yangilansa — "uzaytirdi" (B17). */
export const RENEWAL_GRACE_DAYS = 7;
const RETENTION_DAYS = [1, 7, 30] as const;

/** Toshkent kalendar kuni `YYYY-MM-DD`. */
function tashkentDay(date: Date): string {
  return new Date(date.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** `2026-02-31` kabi mavjud bo'lmagan sanani rad etadi (`Date.parse` uni martga o'tkazardi). */
function isRealDay(day: string): boolean {
  const time = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day;
}

/** Kunni oy/hafta (dushanba) boshiga suradi — birinchi guruh chala chiqmasin. */
function snapToStart(day: string, unit: RetentionInterval): string {
  if (unit === 'month') return `${day.slice(0, 7)}-01`;
  if (unit === 'week') {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = yakshanba
    return addDays(day, -((weekday + 6) % 7));
  }
  return day;
}

function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Davr: Toshkent kuni (`to` ham kiradi). Sana ifodasi SQL'da shu kunlardan quriladi. */
const RANGE_START = (param: string) => `((${param}::date)::timestamp AT TIME ZONE '${TZ}')`;
const RANGE_END = (param: string) => `(((${param}::date) + 1)::timestamp AT TIME ZONE '${TZ}')`;
const TODAY = `(now() AT TIME ZONE '${TZ}')::date`;

/** Pulli foydalanuvchilar: obuna, kitob xaridi yoki sovg'a xaridi (qaytarilganlar emas). */
const PAYER_EXISTS = (userIdSql: string) => `(
  EXISTS (SELECT 1 FROM user_subscriptions s
           WHERE s."userId" = ${userIdSql}
             AND s.source = '${SubscriptionSource.PAYMENT}'
             AND s.status IN ('${SubscriptionStatus.ACTIVE}', '${SubscriptionStatus.EXPIRED}')
             AND s.deleted_at IS NULL)
  OR EXISTS (SELECT 1 FROM purchases p
              WHERE p."userId" = ${userIdSql} AND p.status = '${PurchaseStatus.PAID}')
  OR EXISTS (SELECT 1 FROM subscription_gifts g
              WHERE g.buyer_id = ${userIdSql}
                AND g.status IN ('${GiftStatus.PAID}', '${GiftStatus.REDEEMED}'))
)`;

export interface ActiveUsersPoint {
  date: string;
  /** Shu kuni ilovani ochganlar. */
  active: number;
  /** Shu kuni haqiqatan o'qigan/tinglaganlar (gamifikatsiya, kun 03:00 dan). */
  readers: number;
}

export interface ActiveUsersReport {
  /** Hisob qaysi kunga (Toshkent) nisbatan: bugun — kun hali tugamagan. */
  asOf: string;
  dau: number;
  /** Kecha — to'liq kun, taqqoslash uchun. */
  dauYesterday: number;
  wau: number;
  mau: number;
  /** DAU / MAU — "yopishqoqlik", 0..1. */
  stickiness: number | null;
  readers: { dau: number; wau: number; mau: number };
  series: ActiveUsersPoint[];
}

export type FunnelStepKey = 'SIGNUP' | 'FIRST_BOOK' | 'TRIAL' | 'PAID';

export interface FunnelStep {
  key: FunnelStepKey;
  count: number;
  /** Ro'yxatdan o'tganlarga nisbatan. */
  rate: number | null;
}

export interface FunnelReport {
  from: string;
  to: string;
  steps: FunnelStep[];
}

export interface RetentionCell {
  /** Shu kun to'liq o'tgan a'zolar (maxraj). */
  eligible: number;
  retained: number;
  rate: number | null;
}

export interface RetentionRow {
  cohort: string;
  size: number;
  d1: RetentionCell;
  d7: RetentionCell;
  d30: RetentionCell;
}

export interface ChurnRow {
  month: string;
  /** Pulli obunasi shu oyda tugaganlar (foydalanuvchi soni). */
  ending: number;
  renewed: number;
  churned: number;
  /** Tugaganiga hali `RENEWAL_GRACE_DAYS` o'tmagan va uzaytirmagan. */
  pending: number;
  /** `churned / (renewed + churned)`; hal bo'lganlar yo'q bo'lsa `null`. */
  churnRate: number | null;
}

const ratio = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : null;

/**
 * Mahsulot hisobotlari (B14–B17, taqdimot 3.8). Hammasi faqat oddiy
 * foydalanuvchilar (`role = USER`) bo'yicha, kunlar Toshkent vaqtida.
 * O'chirilgan akkauntlar kogortada qoladi — ular ham ro'yxatdan o'tgan
 * va ketgan (retention'ni sun'iy oshirmaslik uchun).
 */
@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly dataSource: DataSource) {}

  /** B14: DAU / WAU / MAU — ilovani ochganlar va o'quvchilar. */
  async activeUsers(query: AnalyticsRangeQueryDto): Promise<ActiveUsersReport> {
    const { from, to } = this.range(query, 30);

    const [[current], [readers], series] = await Promise.all([
      this.dataSource.query(
        `SELECT ${TODAY}::text AS as_of,
                count(DISTINCT d.user_id) FILTER (WHERE d.day = ${TODAY})::int AS dau,
                count(DISTINCT d.user_id) FILTER (WHERE d.day = ${TODAY} - 1)::int AS dau_yesterday,
                count(DISTINCT d.user_id) FILTER (WHERE d.day > ${TODAY} - 7)::int AS wau,
                count(DISTINCT d.user_id)::int AS mau
           FROM user_activity_days d
           JOIN users u ON u.id = d.user_id AND u.role = $1
          WHERE d.day > ${TODAY} - 30`,
        [Role.USER],
      ),
      this.dataSource.query(
        `SELECT count(DISTINCT a.user_id) FILTER (WHERE a.day_key::date = ${TODAY})::int AS dau,
                count(DISTINCT a.user_id) FILTER (WHERE a.day_key::date > ${TODAY} - 7)::int AS wau,
                count(DISTINCT a.user_id)::int AS mau
           FROM daily_activity a
           JOIN users u ON u.id = a.user_id AND u.role = $1
          WHERE a.day_key >= to_char(${TODAY} - 29, 'YYYY-MM-DD') AND a.valid_minutes > 0`,
        [Role.USER],
      ),
      this.dataSource.query(
        `SELECT g.day::date::text AS date,
                (SELECT count(*) FROM user_activity_days d
                   JOIN users u ON u.id = d.user_id AND u.role = $3
                  WHERE d.day = g.day::date)::int AS active,
                (SELECT count(*) FROM daily_activity a
                   JOIN users u ON u.id = a.user_id AND u.role = $3
                  WHERE a.day_key = to_char(g.day, 'YYYY-MM-DD') AND a.valid_minutes > 0)::int AS readers
           FROM generate_series($1::date, $2::date, interval '1 day') AS g(day)
          ORDER BY 1`,
        [from, to, Role.USER],
      ),
    ]);

    return {
      asOf: current.as_of,
      dau: current.dau,
      dauYesterday: current.dau_yesterday,
      wau: current.wau,
      mau: current.mau,
      stickiness: ratio(current.dau_yesterday, current.mau),
      readers: { dau: readers.dau, wau: readers.wau, mau: readers.mau },
      series,
    };
  }

  /** B15: ro'yxat → birinchi kitob → sinov → to'lov (davrda ro'yxatdan o'tganlar). */
  async funnel(query: AnalyticsRangeQueryDto): Promise<FunnelReport> {
    const { from, to } = this.range(query, 30);
    const [row] = await this.dataSource.query(
      `SELECT count(*)::int AS signup,
              count(*) FILTER (WHERE
                EXISTS (SELECT 1 FROM activity_sessions a
                         WHERE a.user_id = c.id AND a.accepted_seconds > 0)
                OR EXISTS (SELECT 1 FROM reading_progress rp
                            WHERE rp."userId" = c.id AND rp.percent > 0))::int AS first_book,
              count(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM user_subscriptions s
                 WHERE s."userId" = c.id AND s.source = $4
                   AND s.status <> $5 AND s.deleted_at IS NULL))::int AS trial,
              count(*) FILTER (WHERE ${PAYER_EXISTS('c.id')})::int AS paid
         FROM users c
        WHERE c.role = $3
          AND c.created_at >= ${RANGE_START('$1')}
          AND c.created_at < ${RANGE_END('$2')}`,
      [from, to, Role.USER, SubscriptionSource.TRIAL, SubscriptionStatus.PENDING],
    );

    const step = (key: FunnelStepKey, count: number): FunnelStep => ({
      key,
      count,
      rate: ratio(count, row.signup),
    });
    return {
      from,
      to,
      steps: [
        step('SIGNUP', row.signup),
        step('FIRST_BOOK', row.first_book),
        step('TRIAL', row.trial),
        step('PAID', row.paid),
      ],
    };
  }

  /**
   * B16: N-kun retention — ro'yxatdan o'tgan kundan aynan N kun keyin
   * ilovani ochganlar. Maxraj — N-kuni to'liq o'tgan a'zolar, shuning
   * uchun yangi kogortalar ham noto'g'ri past ko'rinmaydi.
   */
  async retention(query: RetentionQueryDto): Promise<RetentionRow[]> {
    const interval: RetentionInterval = query.interval ?? 'week';
    const { from, to } = this.range(query, 84, interval);

    const cells = RETENTION_DAYS.map(
      (n) => `
        count(*) FILTER (WHERE c.d0 + ${n} < t.today)::int AS e${n},
        count(*) FILTER (WHERE c.d0 + ${n} < t.today AND EXISTS (
          SELECT 1 FROM user_activity_days a WHERE a.user_id = c.id AND a.day = c.d0 + ${n}
        ))::int AS r${n}`,
    ).join(',');

    const rows: Record<string, any>[] = await this.dataSource.query(
      `WITH cohort AS (
         SELECT u.id, (u.created_at AT TIME ZONE '${TZ}')::date AS d0
           FROM users u
          WHERE u.role = $3
            AND u.created_at >= ${RANGE_START('$1')}
            AND u.created_at < ${RANGE_END('$2')}
       ), t AS (SELECT ${TODAY} AS today)
       SELECT date_trunc($4::text, c.d0::timestamp)::date::text AS cohort,
              count(*)::int AS size,${cells}
         FROM cohort c CROSS JOIN t
        GROUP BY 1
        ORDER BY 1`,
      [from, to, Role.USER, interval],
    );

    const cell = (row: Record<string, any>, n: number): RetentionCell => ({
      eligible: row[`e${n}`],
      retained: row[`r${n}`],
      rate: ratio(row[`r${n}`], row[`e${n}`]),
    });
    return rows.map((row) => ({
      cohort: row.cohort,
      size: row.size,
      d1: cell(row, 1),
      d7: cell(row, 7),
      d30: cell(row, 30),
    }));
  }

  /**
   * B17: oyma-oy churn. Har foydalanuvchining shu oyda tugagan **oxirgi**
   * pulli davri olinadi: tugashidan keyin `RENEWAL_GRACE_DAYS` ichida
   * yangi pulli davr boshlangan bo'lsa (yoki muddatidan oldin uzaytirgan
   * bo'lsa) — uzaytirdi, aks holda ketdi; oyna hali yopilmagan — kutilmoqda.
   */
  async churn(query: AnalyticsRangeQueryDto): Promise<ChurnRow[]> {
    const { from, to } = this.range(query, 180, 'month');
    const rows: Record<string, any>[] = await this.dataSource.query(
      `WITH periods AS (
         SELECT s.id, s."userId" AS uid, s."startsAt" AS st, s."expiresAt" AS ex
           FROM user_subscriptions s
           JOIN users u ON u.id = s."userId" AND u.role = $3
          WHERE s.source = $4 AND s.status IN ($5, $6) AND s.deleted_at IS NULL
            AND s."startsAt" IS NOT NULL AND s."expiresAt" IS NOT NULL
       ), ending AS (
         SELECT DISTINCT ON (p.uid, month)
                p.uid,
                date_trunc('month', p.ex AT TIME ZONE '${TZ}')::date AS month,
                EXISTS (SELECT 1 FROM periods n
                         WHERE n.uid = p.uid AND n.id <> p.id
                           AND n.st > p.st
                           AND n.st <= p.ex + make_interval(days => $7)) AS renewed,
                p.ex + make_interval(days => $7) > now() AS open
           FROM periods p
          WHERE p.ex >= ${RANGE_START('$1')} AND p.ex < ${RANGE_END('$2')}
          ORDER BY p.uid, month, p.ex DESC
       ), months AS (
         SELECT generate_series(date_trunc('month', $1::date), date_trunc('month', $2::date),
                                interval '1 month')::date AS month
       )
       SELECT to_char(m.month, 'YYYY-MM') AS month,
              count(e.uid)::int AS ending,
              count(e.uid) FILTER (WHERE e.renewed)::int AS renewed,
              count(e.uid) FILTER (WHERE NOT e.renewed AND e.open)::int AS pending,
              count(e.uid) FILTER (WHERE NOT e.renewed AND NOT e.open)::int AS churned
         FROM months m
         LEFT JOIN ending e ON e.month = m.month
        GROUP BY m.month
        ORDER BY m.month`,
      [
        from,
        to,
        Role.USER,
        SubscriptionSource.PAYMENT,
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.EXPIRED,
        RENEWAL_GRACE_DAYS,
      ],
    );

    return rows.map((row) => ({
      month: row.month,
      ending: row.ending,
      renewed: row.renewed,
      churned: row.churned,
      pending: row.pending,
      churnRate: ratio(row.churned, row.renewed + row.churned),
    }));
  }

  /**
   * Standart davr — bugundan orqaga `defaultDays` kun. Guruhlanadigan
   * hisobotda (`snap`) boshlanish oy/hafta boshiga suriladi: aks holda
   * birinchi qator chala oyni to'liq oy deb ko'rsatardi.
   * Mavjud bo'lmagan sana, `from > to` va juda uzun davr — 400.
   */
  private range(query: AnalyticsRangeQueryDto, defaultDays: number, snap?: RetentionInterval) {
    const today = tashkentDay(new Date());
    const to = query.to ?? today;
    let from = query.from ?? addDays(to, -(defaultDays - 1));
    if (!isRealDay(from) || !isRealDay(to)) {
      throw new BadRequestException('admin.stats_range_invalid');
    }
    if (snap) from = snapToStart(from, snap);
    const span = (Date.parse(to) - Date.parse(from)) / DAY_MS;
    if (Number.isNaN(span) || span < 0 || span > MAX_RANGE_DAYS) {
      throw new BadRequestException('admin.stats_range_invalid');
    }
    return { from, to };
  }
}
