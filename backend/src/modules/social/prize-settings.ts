import { LocalizedText } from '@common/localization';
import { LEADERBOARD_SCOPES, LeaderboardScope, typeKey } from './leaderboard-settings';
import { LEADERBOARD_PERIODS, LeaderboardPeriod } from './period-key';

/**
 * `prizes` sozlamasi — sovrin jadvallari (social.md §5).
 *
 * Hujjat **joriy shablon**: har `scope + period` uchun bitta
 * jadval, har yangi davrga avtomatik qo'llanadi (qaror §4.3 —
 * oylik nusxalash yo'q). Davr yopilganda jadvalning render
 * qilingan nusxasi saqlanadi va g'oliblar shundan oladi.
 */
export type PrizeKind = 'GOLD' | 'ACORNS' | 'BADGE' | 'BOOK' | 'MEETING';

export type PrizeRewardType =
  | 'SUBSCRIPTION_GRANT'
  | 'ACORN_BONUS'
  | 'BADGE'
  | 'PROFILE_FRAME'
  | 'PROMO_CODE'
  | 'PHYSICAL_ITEM'
  | 'REWARD_REF';

/** Admin faqat turga tegishli maydonlarni yuboradi (§5.3). */
export interface PrizeReward {
  type: PrizeRewardType;
  tier?: 'GOLD' | 'SILVER';
  days?: number;
  amount?: number;
  badgeCode?: string;
  frameId?: string;
  percent?: number;
  validDays?: number;
  title?: LocalizedText;
  quantity?: number;
  requiresAddress?: boolean;
  rewardCode?: string;
}

export interface PrizeTier {
  /** Oddiy oraliq; `topN` bo'lsa `null`. */
  rankFrom: number | null;
  rankTo: number | null;
  /** Kumulyativ bosqich: 1..N o'rindagi **hammaga** qo'shimcha. */
  topN: number | null;
  kind: PrizeKind;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  rewards: PrizeReward[];
}

/** Do'stlar sovrini avtomatik beriladigan shart (D8). */
export interface AutoAward {
  minParticipants: number;
  minPoints: number;
  /**
   * Ishtirokchi deb hisoblanish uchun davrdagi eng kam valid
   * daqiqa.
   *
   * Nega alohida: `leaderboards.types[].minMinutesToAppear`
   * do'stlar reytingida 0 ga tushdi (#29.2 — yangi do'st ro'yxatda
   * ko'rinishi kerak), lekin **sovrin** sharti o'zgarmasligi
   * kerak. Ko'rsatish qoidasi va sovrin qoidasi bitta sondan
   * o'qilsa, ro'yxatni ochish sovrin shartini ham
   * yumshatib yuborardi.
   */
  minMinutes: number;
}

export interface PrizeTable {
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  isEnabled: boolean;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  requiresReview: boolean;
  reviewDeadlineDays: number;
  /** Faqat `FRIENDS` jadvalda. */
  autoAward: AutoAward | null;
  tiers: PrizeTier[];
}

export interface PrizeRules {
  /** Kalit — `${scope}:${period}`. */
  tables: ReadonlyMap<string, PrizeTable>;
  /** Tashlab yuborilgan yozuvlar soni — jurnalga yoziladi. */
  rejected: number;
}

/** Kod formati (§5.3). */
const CODE = /^[A-Za-z0-9_.-]{2,64}$/;

const MAX_RANK = 100_000;
const REVIEW_DEADLINE = { min: 1, max: 30, fallback: 3 };
const AUTO_AWARD_DEFAULT: AutoAward = { minParticipants: 3, minPoints: 50, minMinutes: 10 };

export function parsePrizeRules(raw: unknown): PrizeRules {
  const tables = new Map<string, PrizeTable>();
  let rejected = 0;

  const list = asRecord(raw)?.tables;
  if (!Array.isArray(list)) {
    return { tables, rejected };
  }

  for (const item of list) {
    const parsed = parseTable(item);
    if (!parsed) {
      rejected += 1;
      continue;
    }
    // Juftlik takrorlanmaydi (§5.1) — birinchisi qoladi.
    const key = typeKey(parsed.scope, parsed.period);
    if (tables.has(key)) {
      rejected += 1;
      continue;
    }
    const { rejected: tierRejects, ...table } = parsed;
    rejected += tierRejects;
    tables.set(key, table);
  }

  return { tables, rejected };
}

function parseTable(raw: unknown): (PrizeTable & { rejected: number }) | null {
  const entry = asRecord(raw);
  const scope = oneOf<LeaderboardScope | null>(entry?.scope, LEADERBOARD_SCOPES, null);
  const period = oneOf<LeaderboardPeriod | null>(entry?.period, LEADERBOARD_PERIODS, null);
  const title = parseText(entry?.title);
  if (!scope || !period || !title) return null;

  const parsed = parseTiers(entry?.tiers);
  const tiers = parsed.tiers;
  const isEnabled = entry?.isEnabled === true;

  return {
    rejected: parsed.rejected,
    scope,
    period,
    // Yoqilgan jadvalda kamida bitta o'rin bo'lishi shart (§5.1):
    // bo'sh jadval ilovada sarlavhasi bor, ichi bo'sh ekran
    // bo'lib ko'rinardi.
    isEnabled: isEnabled && tiers.length > 0,
    title,
    subtitle: parseText(entry?.subtitle),
    requiresReview: entry?.requiresReview !== false,
    reviewDeadlineDays:
      intIn(entry?.reviewDeadlineDays, REVIEW_DEADLINE.min, REVIEW_DEADLINE.max) ??
      REVIEW_DEADLINE.fallback,
    // `autoAward` faqat do'stlar jadvalida ma'noga ega: global
    // g'olib admin tasdig'idan o'tadi.
    autoAward: scope === 'FRIENDS' ? parseAutoAward(entry?.autoAward) : null,
    tiers,
  };
}

/**
 * O'rinlar ro'yxati.
 *
 * Oddiy oraliqlar **kesishmaydi** (§5.2): kesishgan yozuv bir
 * g'olibga ikkita "asosiy" sovrin berardi va qaysi biri
 * ustunligi aniqlanmagan bo'lardi. `topN` esa kumulyativ —
 * takrorlanmasligi yetarli.
 */
function parseTiers(raw: unknown): { tiers: PrizeTier[]; rejected: number } {
  if (!Array.isArray(raw)) return { tiers: [], rejected: 0 };

  const tiers: PrizeTier[] = [];
  const topNs = new Set<number>();
  let rejected = 0;

  for (const item of raw) {
    const tier = parseTier(item);
    if (!tier) {
      rejected += 1;
      continue;
    }

    if (tier.topN !== null) {
      if (topNs.has(tier.topN)) {
        rejected += 1;
        continue;
      }
      topNs.add(tier.topN);
      tiers.push(tier);
      continue;
    }

    const overlaps = tiers.some(
      (other) =>
        other.topN === null &&
        (tier.rankFrom as number) <= (other.rankTo as number) &&
        (other.rankFrom as number) <= (tier.rankTo as number),
    );
    if (overlaps) {
      rejected += 1;
      continue;
    }
    tiers.push(tier);
  }

  return { tiers, rejected };
}

function parseTier(raw: unknown): PrizeTier | null {
  const entry = asRecord(raw);
  const title = parseText(entry?.title);
  const kind = oneOf<PrizeKind | null>(
    entry?.kind,
    ['GOLD', 'ACORNS', 'BADGE', 'BOOK', 'MEETING'],
    null,
  );
  if (!title || !kind) return null;

  const rewards = parseRewards(entry?.rewards);
  // **Yopiq rad etish**: bitta sovrin o'qilmasa butun bosqich
  // tashlanadi. Faqat yaroqsizini olib tashlash xavfliroq edi —
  // bosqichning sarlavhasi (`title`) alohida matn va ilovada
  // ko'rinib turardi, ya'ni e'lon qilingan sovrin g'olibga
  // berilmasdi va server bu haqda jim qolardi.
  if (!rewards || !rewards.length) return null;

  const base = { kind, title, subtitle: parseText(entry?.subtitle), rewards };

  // Bosqich **yoki** oraliq, **yoki** `topN` (§5.2). Ikkalasi
  // birga bo'lsa rad etiladi: `topN` kumulyativ, ya'ni "faqat
  // 1-o'rin" deb yozilgan sovrin jimgina 1..N o'rindagi
  // hammaga berilib ketardi.
  const hasTopN = entry?.topN !== undefined && entry?.topN !== null;
  const hasRange = entry?.rankFrom !== undefined || entry?.rankTo !== undefined;
  if (hasTopN && hasRange) return null;

  if (hasTopN) {
    const topN = intIn(entry?.topN, 1, MAX_RANK);
    return topN === null ? null : { ...base, rankFrom: null, rankTo: null, topN };
  }

  const rankFrom = intIn(entry?.rankFrom, 1, MAX_RANK);
  const rankTo = intIn(entry?.rankTo, 1, MAX_RANK);
  if (rankFrom === null || rankTo === null || rankFrom > rankTo) return null;

  return { ...base, rankFrom, rankTo, topN: null };
}

/** Yaroqsiz yozuv bo'lsa `null` — chaqiruvchi butun bosqichni tashlaydi. */
function parseRewards(raw: unknown): PrizeReward[] | null {
  if (!Array.isArray(raw)) return null;

  const rewards: PrizeReward[] = [];
  for (const item of raw) {
    const reward = parseReward(item);
    if (!reward) return null;
    rewards.push(reward);
  }
  return rewards;
}

/**
 * Bitta sovrin.
 *
 * Har tur o'z maydonlarini talab qiladi: yarim to'ldirilgan
 * yozuv (masalan `SUBSCRIPTION_GRANT` kunlarsiz) g'olibga
 * berish paytida xato bo'lardi — unda allaqachon kech.
 */
function parseReward(raw: unknown): PrizeReward | null {
  const entry = asRecord(raw);
  const type = oneOf<PrizeRewardType | null>(
    entry?.type,
    [
      'SUBSCRIPTION_GRANT',
      'ACORN_BONUS',
      'BADGE',
      'PROFILE_FRAME',
      'PROMO_CODE',
      'PHYSICAL_ITEM',
      'REWARD_REF',
    ],
    null,
  );
  if (!type) return null;

  switch (type) {
    case 'SUBSCRIPTION_GRANT': {
      const tier = oneOf<'GOLD' | 'SILVER' | null>(entry?.tier, ['GOLD', 'SILVER'], null);
      const days = intIn(entry?.days, 1, 3650);
      return tier && days !== null ? { type, tier, days } : null;
    }
    case 'ACORN_BONUS': {
      const amount = intIn(entry?.amount, 1, 100_000);
      return amount === null ? null : { type, amount };
    }
    case 'BADGE':
      return isCode(entry?.badgeCode) ? { type, badgeCode: entry.badgeCode } : null;
    case 'PROFILE_FRAME':
      return isCode(entry?.frameId) ? { type, frameId: entry.frameId } : null;
    case 'PROMO_CODE':
      // **Hozircha berilmaydi** (BACKEND_API §3.11, 2026-10-20
      // qarori): ilova checkout'da `subscribe.amount` ni
      // ko'rsatmaguncha promokod sovg'alari o'chirilgan.
      // Shablonda qoldirilsa, ilova uni va'da qilib ko'rsatar,
      // g'olib esa hech narsa olmasdi.
      return null;
    case 'PHYSICAL_ITEM': {
      const title = parseText(entry?.title);
      const quantity = intIn(entry?.quantity, 1, 1000);
      return title && quantity !== null
        ? { type, title, quantity, requiresAddress: entry?.requiresAddress !== false }
        : null;
    }
    default:
      return isCode(entry?.rewardCode) ? { type, rewardCode: entry.rewardCode } : null;
  }
}

function parseAutoAward(raw: unknown): AutoAward {
  const entry = asRecord(raw);
  return {
    minParticipants: intIn(entry?.minParticipants, 2, 100) ?? AUTO_AWARD_DEFAULT.minParticipants,
    minPoints: intIn(entry?.minPoints, 0, 100_000) ?? AUTO_AWARD_DEFAULT.minPoints,
    minMinutes: intIn(entry?.minMinutes, 0, 600) ?? AUTO_AWARD_DEFAULT.minMinutes,
  };
}

function asRecord(raw: unknown): Record<string, any> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, any>)
    : null;
}

function intIn(raw: unknown, min: number, max: number): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : null;
}

function oneOf<T>(raw: unknown, allowed: readonly unknown[], fallback: T): T {
  return typeof raw === 'string' && allowed.includes(raw) ? (raw as T) : fallback;
}

function isCode(raw: unknown): raw is string {
  return typeof raw === 'string' && CODE.test(raw);
}

function parseText(raw: unknown): LocalizedText | null {
  const entry = asRecord(raw);
  if (!entry) return null;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}

/**
 * G'olib oladigan eng katta o'rin (§8.3 `maxPrizeRank`).
 *
 * `topN` ham hisobga olinadi: "Top 100 — nishon" bo'lsa, 100
 * o'ringacha g'olib ro'yxati tuziladi.
 */
export function maxPrizeRank(table: PrizeTable): number {
  return table.tiers.reduce((max, tier) => Math.max(max, tier.topN ?? (tier.rankTo as number)), 0);
}

/**
 * Shu o'rinning **asosiy** bosqichi (oddiy oraliq).
 *
 * `topN` bosqichlari qo'shimcha beriladi va bu yerda
 * qaytarilmaydi.
 */
export function tierForRank(table: PrizeTable, rank: number): PrizeTier | null {
  return (
    table.tiers.find(
      (tier) =>
        tier.topN === null && rank >= (tier.rankFrom as number) && rank <= (tier.rankTo as number),
    ) ?? null
  );
}

/** Shu o'ringa tegishli kumulyativ (`topN`) bosqichlar. */
export function topNTiersForRank(table: PrizeTable, rank: number): PrizeTier[] {
  return table.tiers.filter((tier) => tier.topN !== null && rank <= tier.topN);
}
