import { LocalizedText } from '@common/localization';

/**
 * Nishon ochilish sharti (ADMIN_PANEL.md §2.8).
 *
 * `LEADERBOARD_RANK` manbasi hali qurilmagan — u tahlilchida bor,
 * lekin o'lchov tomonida "hali o'lchab bo'lmaydi" deb qaytadi,
 * ya'ni nishon qulfligicha qoladi.
 */
export type BadgeConditionType =
  | 'BOOKS_OPENED'
  | 'BOOKS_FINISHED'
  | 'AUDIOBOOKS_FINISHED'
  | 'STREAK_DAYS'
  | 'SESSIONS_AFTER_TIME'
  | 'SESSIONS_BEFORE_TIME'
  | 'HIGHLIGHTS_COUNT'
  | 'REVIEWS_APPROVED'
  | 'YEARLY_CHALLENGE_DONE'
  | 'MINUTES_TOTAL'
  | 'LEADERBOARD_RANK';

const CONDITION_TYPES: readonly BadgeConditionType[] = [
  'BOOKS_OPENED',
  'BOOKS_FINISHED',
  'AUDIOBOOKS_FINISHED',
  'STREAK_DAYS',
  'SESSIONS_AFTER_TIME',
  'SESSIONS_BEFORE_TIME',
  'HIGHLIGHTS_COUNT',
  'REVIEWS_APPROVED',
  'YEARLY_CHALLENGE_DONE',
  'MINUTES_TOTAL',
  'LEADERBOARD_RANK',
];

/** `AUTO` — server o'zi beradi; `MANUAL`/`PRIZE` — tashqaridan. */
export type BadgeAwardType = 'AUTO' | 'MANUAL' | 'PRIZE';

const AWARD_TYPES: readonly BadgeAwardType[] = ['AUTO', 'MANUAL', 'PRIZE'];

/** Ilova chizadigan uslub. `LOCKED` yo'q — qulflikni `unlockedAt === null` bildiradi. */
export type BadgeStyle = 'GOLD' | 'BLUE';

/** Ilovadagi ikonka kaliti (`iconUrl` bo'lmaganda ishlatiladi). */
const ICONS: readonly string[] = [
  'book',
  'check',
  'flame',
  'moon',
  'quote',
  'star',
  'headphones',
  'spark',
  'trophy',
];

export interface BadgeRule {
  code: string;
  name: LocalizedText;
  description: LocalizedText;
  icon: string | null;
  iconUrl: string | null;
  style: BadgeStyle;
  awardType: BadgeAwardType;
  conditionType: BadgeConditionType;
  conditionParams: Record<string, unknown>;
  target: number;
  rewardAcorns: number;
  /** `false` — qulfli nishonga `progress` berilmaydi (sovrin nishonlari). */
  showProgressWhenLocked: boolean;
  /** `app-config.badges` da yo'q; `/me/badges` da faqat ochilgandan keyin. */
  isHidden: boolean;
  isActive: boolean;
  sortOrder: number;
}

/**
 * `badges` sozlamasini tekshirilgan qoidalarga aylantiradi.
 *
 * Narvondan (`levels`) farqli o'laroq bu yerda **band bo'yicha**
 * tiklanadi: nishonlar bir-biridan mustaqil, ya'ni adminning
 * bitta buzuq yozuvi qolgan o'n beshtasini yo'qotmasligi kerak.
 * Yaroqsizi tushirib qoldiriladi va `rejected` da sanaladi
 * (chaqiruvchi jurnalga yozadi).
 *
 * Takroriy `code` — birinchisi qoladi: `user_badges` kod bo'yicha
 * yozadi, ikkinchi ta'rif esa qaysi biri amal qilishini
 * noaniq qilardi.
 */
export function parseBadgeRules(raw: unknown): { badges: BadgeRule[]; rejected: number } {
  if (!Array.isArray(raw)) {
    return { badges: [], rejected: raw === undefined || raw === null ? 0 : 1 };
  }

  const badges: BadgeRule[] = [];
  const seen = new Set<string>();
  let rejected = 0;

  for (const item of raw) {
    const badge = parseBadge(item);
    if (!badge || seen.has(badge.code)) {
      rejected += 1;
      continue;
    }
    seen.add(badge.code);
    badges.push(badge);
  }

  badges.sort((a, b) => (a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : 0));
  return { badges, rejected };
}

/**
 * `user_badges.code` / `badge_rarity.code` ustun uzunligi.
 *
 * Tahlilchida tekshirilmasa, uzunroq kod `INSERT` ni **heartbeat
 * tranzaksiyasi ichida** yiqitar va shartni bajargan har bir
 * foydalanuvchi uchun heartbeat 500 qaytarardi.
 */
const CODE_MAX = 64;

function parseBadge(raw: unknown): BadgeRule | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, any>;

  const code = typeof entry.code === 'string' ? entry.code.trim() : '';
  const name = parseText(entry.name);
  const description = parseText(entry.description);
  // `name` va `description` qulfli nishonda ham **majburiy**:
  // ilova "Barcha nishonlar" sahifasida shart matnini
  // `description` dan oladi, bo'sh bo'lsa bo'sh joy chizardi.
  if (
    code === '' ||
    code.length > CODE_MAX ||
    !name ||
    !description ||
    !CONDITION_TYPES.includes(entry.conditionType)
  ) {
    return null;
  }

  // `target` — nechta kerak. Nolga teng maqsad nishonni hamma
  // uchun darhol ochib yuborardi.
  const target = Number.isInteger(entry.target) && entry.target >= 1 ? entry.target : null;
  if (target === null) {
    return null;
  }

  return {
    code,
    name,
    description,
    icon: ICONS.includes(entry.icon) ? entry.icon : null,
    iconUrl: typeof entry.iconUrl === 'string' && entry.iconUrl !== '' ? entry.iconUrl : null,
    style: entry.style === 'BLUE' ? 'BLUE' : 'GOLD',
    awardType: AWARD_TYPES.includes(entry.awardType) ? entry.awardType : 'AUTO',
    conditionType: entry.conditionType,
    conditionParams:
      entry.conditionParams && typeof entry.conditionParams === 'object'
        ? (entry.conditionParams as Record<string, unknown>)
        : {},
    target,
    // Mukofot yo'qligi (`0`) yaroqli holat — nishon bersa ham
    // yong'oq bermaydigan qilib qo'yish mumkin.
    rewardAcorns:
      Number.isInteger(entry.rewardAcorns) && entry.rewardAcorns >= 0 ? entry.rewardAcorns : 0,
    showProgressWhenLocked: entry.showProgressWhenLocked !== false,
    isHidden: entry.isHidden === true,
    isActive: entry.isActive !== false,
    sortOrder: Number.isInteger(entry.sortOrder) ? entry.sortOrder : 0,
  };
}

function parseText(raw: unknown): LocalizedText | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, unknown>;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}

/** `HH:mm` — `SESSIONS_AFTER_TIME` / `SESSIONS_BEFORE_TIME` parametri. */
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Shart parametridagi vaqt; yaroqsiz bo'lsa `null`. */
export function conditionTime(params: Record<string, unknown>): string | null {
  const time = params.time;
  return typeof time === 'string' && TIME_PATTERN.test(time) ? time : null;
}
