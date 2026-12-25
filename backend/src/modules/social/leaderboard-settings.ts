import { LocalizedText } from '@common/localization';
import { LEADERBOARD_PERIODS, LeaderboardPeriod, WeekStart } from './period-key';

/**
 * `leaderboards` sozlamasi (social.md §4, BACKEND_API.md §3.14).
 *
 * Qiymatlar bazada so'zma-so'z saqlanadi (D4), shuning uchun har
 * maydon alohida tekshiriladi va yaroqsizi standart bilan
 * almashadi: adminning bitta xato yozuvi butun reytingni
 * o'chirib qo'ymasligi kerak.
 */
export type LeaderboardScope = 'FRIENDS' | 'GLOBAL';

export const LEADERBOARD_SCOPES: readonly LeaderboardScope[] = ['FRIENDS', 'GLOBAL'];

export type NextTargetMode = 'NEXT_USER' | 'TOP_N' | 'TOP_PERCENT' | 'NONE';

export type RowSubtitleMode =
  | 'AUTO'
  | 'REGION_STREAK'
  | 'REGION_BOOKS'
  | 'YESTERDAY_MINUTES'
  | 'NONE';

export type TieBreak = 'FIRST_REACHED' | 'MORE_MINUTES';

export type NameFormat = 'FIRST_NAME_LAST_INITIAL' | 'FIRST_NAME' | 'FULL_NAME';

export type Visibility = 'PUBLIC' | 'ANONYMOUS' | 'HIDDEN';

export interface PrizeBanner {
  isEnabled: boolean;
  /** `{year}`, `{month}`, `{MONTH}`, `{week}` — server to'ldiradi. */
  eyebrow: LocalizedText | null;
  text: LocalizedText | null;
}

export interface NextTarget {
  mode: NextTargetMode;
  /** `TOP_N` — 1…1 000 000, `TOP_PERCENT` — 1…99, qolganida `null`. */
  value: number | null;
}

export interface LeaderboardType {
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  isEnabled: boolean;
  /** Faqat server: `items` uzunligi ("o'zim" qatori alohida). */
  topListSize: number;
  /** Faqat server: shundan kam daqiqasi bor odam ro'yxatda ko'rinmaydi. */
  minMinutesToAppear: number;
  nextTarget: NextTarget;
  rowSubtitleMode: RowSubtitleMode;
  prizeBanner: PrizeBanner;
}

export interface LeaderboardRules {
  /** Kalit — `${scope}:${period}`; har doim oltita yozuv. */
  types: ReadonlyMap<string, LeaderboardType>;
  weekStartsOn: WeekStart;
  /** Faqat server; `gamification.dayBoundaryTime` bilan bir xil bo'lishi kerak. */
  resetTime: string;
  tieBreak: TieBreak;
  nameFormat: NameFormat;
  globalParticipationDefault: Visibility;
  allowUserHideName: boolean;
  /** `{n}` — foydalanuvchiga doimiy biriktirilgan raqam. */
  anonymousNameTemplate: LocalizedText;
  rules: LocalizedText[];
  disclaimer: LocalizedText | null;
}

export function typeKey(scope: LeaderboardScope, period: LeaderboardPeriod): string {
  return `${scope}:${period}`;
}

const TOP_LIST_SIZE = { min: 5, max: 500, fallback: 50 };
const MIN_MINUTES = { min: 0, max: 600, fallback: 10 };
const TOP_N = { min: 1, max: 1_000_000 };
const TOP_PERCENT = { min: 1, max: 99 };

/**
 * Standart turlar (social.md §4).
 *
 * Bannerlilari: do'stlar·hafta, global·oy, global·yil.
 *
 * **Yillik ikki tur o'chiq** (2026-11-05 qarori): ilova faqat
 * yoqilgan davrlarni so'raydi (`app-config.leaderboards.tabs`),
 * ya'ni "Yil" tabi ko'rinmaydi. `global·yil` ning `prizeBanner` i
 * ataylab qoldirilgan — 2027 da tur yoqilganda banner ham
 * qaytadi.
 */
function defaultType(
  scope: LeaderboardScope,
  period: LeaderboardPeriod,
  over: Partial<LeaderboardType> = {},
): LeaderboardType {
  return {
    scope,
    period,
    isEnabled: true,
    topListSize: TOP_LIST_SIZE.fallback,
    // Do'stlar reytingida chegara yo'q (#29.2): ro'yxat o'nlab
    // odamdan iborat va ilovada alohida do'stlar ro'yxati yo'q,
    // ya'ni chegaradan o'tmagan do'st **hech qayerda**
    // ko'rinmaydi — taklif qilgan odam do'sti qo'shilganini
    // bilmaydi. Global reytingda chegara saqlanadi: u shovqinni
    // (bir necha daqiqa kirib chiqqan minglab odam) to'sadi.
    // Ikkalasi ham admin panelidan o'zgartiriladi.
    minMinutesToAppear: scope === 'FRIENDS' ? 0 : MIN_MINUTES.fallback,
    nextTarget: {
      mode: scope === 'FRIENDS' ? 'NEXT_USER' : 'TOP_N',
      value: scope === 'FRIENDS' ? null : 100,
    },
    rowSubtitleMode: 'AUTO',
    prizeBanner: { isEnabled: false, eyebrow: null, text: null },
    ...over,
  };
}

export const DEFAULT_LEADERBOARD_TYPES: readonly LeaderboardType[] = [
  defaultType('FRIENDS', 'WEEK', {
    prizeBanner: {
      isEnabled: true,
      eyebrow: null,
      text: { uz: "Hafta g'olibiga «Do'stlar chempioni» nishoni" },
    },
  }),
  defaultType('FRIENDS', 'MONTH'),
  // Yillik davr **o'chiq** (mahsulot egasi qarori, 2026-11-05):
  // launch oktabr oxirida bo'ldi, ikki oylik ma'lumotdan "yil
  // kitobxoni" tanlash g'olib uchun ham, qolganlar uchun ham
  // halol emas. 2027-yil 1-yanvardan admin paneldan yoqiladi.
  //
  // `isEnabled: false` → `app-config.leaderboards.tabs[].periods`
  // dan `year` tushadi va ilova "Yil" tabini ko'rsatmaydi.
  // Ochko baribir yig'iladi, ya'ni yoqilganda davr to'liq bo'ladi.
  defaultType('FRIENDS', 'YEAR', { isEnabled: false }),
  defaultType('GLOBAL', 'WEEK'),
  defaultType('GLOBAL', 'MONTH', {
    nextTarget: { mode: 'TOP_N', value: 1000 },
    prizeBanner: {
      isEnabled: true,
      eyebrow: { uz: '{MONTH} SOVRINI' },
      text: { uz: "1-o'ringa 1 yillik Gold obuna + imzoli kitoblar to'plami" },
    },
  }),
  defaultType('GLOBAL', 'YEAR', {
    isEnabled: false,
    nextTarget: { mode: 'TOP_PERCENT', value: 10 },
    prizeBanner: {
      isEnabled: true,
      eyebrow: { uz: '{year} · YIL KITOBXONI' },
      text: { uz: 'Muallif bilan uchrashuv + 1 yillik Gold + nashriyot kitoblari' },
    },
  }),
];

export const DEFAULT_LEADERBOARD_RULES: Readonly<LeaderboardRules> = Object.freeze({
  types: new Map(DEFAULT_LEADERBOARD_TYPES.map((type) => [typeKey(type.scope, type.period), type])),
  weekStartsOn: 'MON',
  resetTime: '03:00',
  tieBreak: 'FIRST_REACHED',
  nameFormat: 'FIRST_NAME_LAST_INITIAL',
  globalParticipationDefault: 'PUBLIC',
  allowUserHideName: true,
  anonymousNameTemplate: { uz: 'Kitobxon #{n}' },
  rules: [
    { uz: "Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar." },
    {
      uz: "Faqat haqiqiy o'qish vaqti hisoblanadi — fonda ochiq qoldirilgan kitob yong'oq bermaydi.",
    },
    { uz: "Ochkolar teng bo'lsa — birinchi yetib kelgan oldinda turadi." },
    { uz: 'Global reytingda ishtirok ixtiyoriy: Sozlamalarda ismni yashirish mumkin.' },
  ],
  disclaimer: {
    uz: "Sovrinlar namuna sifatida ko'rsatilgan — aniq ro'yxatni nashriyot tasdiqlaydi.",
  },
} as LeaderboardRules);

export function parseLeaderboardRules(raw: unknown): LeaderboardRules {
  const entry = asRecord(raw);
  const types = new Map(
    DEFAULT_LEADERBOARD_TYPES.map((type) => [typeKey(type.scope, type.period), { ...type }]),
  );

  if (Array.isArray(entry?.types)) {
    for (const item of entry.types) {
      const parsed = parseType(item, types);
      if (parsed) types.set(typeKey(parsed.scope, parsed.period), parsed);
    }
  }

  return {
    types,
    weekStartsOn: entry?.weekStartsOn === 'SUN' ? 'SUN' : DEFAULT_LEADERBOARD_RULES.weekStartsOn,
    resetTime: isTime(entry?.resetTime) ?? DEFAULT_LEADERBOARD_RULES.resetTime,
    tieBreak:
      entry?.tieBreak === 'MORE_MINUTES' ? 'MORE_MINUTES' : DEFAULT_LEADERBOARD_RULES.tieBreak,
    nameFormat: oneOf<NameFormat>(
      entry?.nameFormat,
      ['FIRST_NAME_LAST_INITIAL', 'FIRST_NAME', 'FULL_NAME'],
      DEFAULT_LEADERBOARD_RULES.nameFormat,
    ),
    globalParticipationDefault: oneOf<Visibility>(
      entry?.globalParticipationDefault,
      ['PUBLIC', 'ANONYMOUS', 'HIDDEN'],
      DEFAULT_LEADERBOARD_RULES.globalParticipationDefault,
    ),
    allowUserHideName:
      typeof entry?.allowUserHideName === 'boolean'
        ? entry.allowUserHideName
        : DEFAULT_LEADERBOARD_RULES.allowUserHideName,
    anonymousNameTemplate:
      parseText(entry?.anonymousNameTemplate) ?? DEFAULT_LEADERBOARD_RULES.anonymousNameTemplate,
    // Qoidalar ro'yxati **butunlay** almashadi yoki standart
    // qoladi: yarmi admindan, yarmi standartdan bo'lgan matn
    // foydalanuvchiga qarama-qarshi ko'rinardi.
    rules: parseTextList(entry?.rules) ?? [...DEFAULT_LEADERBOARD_RULES.rules],
    disclaimer:
      entry?.disclaimer === null
        ? null
        : (parseText(entry?.disclaimer) ?? DEFAULT_LEADERBOARD_RULES.disclaimer),
  };
}

function parseType(
  raw: unknown,
  defaults: ReadonlyMap<string, LeaderboardType>,
): LeaderboardType | null {
  const entry = asRecord(raw);
  const scope = oneOf<LeaderboardScope | null>(entry?.scope, LEADERBOARD_SCOPES, null);
  const period = oneOf<LeaderboardPeriod | null>(entry?.period, LEADERBOARD_PERIODS, null);
  if (!scope || !period) return null;

  const base = defaults.get(typeKey(scope, period));
  if (!base) return null;

  return {
    scope,
    period,
    isEnabled: typeof entry?.isEnabled === 'boolean' ? entry.isEnabled : base.isEnabled,
    topListSize:
      intIn(entry?.topListSize, TOP_LIST_SIZE.min, TOP_LIST_SIZE.max) ?? base.topListSize,
    minMinutesToAppear:
      intIn(entry?.minMinutesToAppear, MIN_MINUTES.min, MIN_MINUTES.max) ?? base.minMinutesToAppear,
    nextTarget: parseNextTarget(entry?.nextTarget, scope) ?? base.nextTarget,
    rowSubtitleMode: oneOf<RowSubtitleMode>(
      entry?.rowSubtitleMode,
      ['AUTO', 'REGION_STREAK', 'REGION_BOOKS', 'YESTERDAY_MINUTES', 'NONE'],
      base.rowSubtitleMode,
    ),
    prizeBanner: parseBanner(entry?.prizeBanner) ?? base.prizeBanner,
  };
}

/**
 * `TOP_N` / `TOP_PERCENT` — faqat global reytingda (§4.1).
 *
 * Do'stlar ro'yxatida "Top 1000 gacha" ma'nosiz: u yerda
 * odatda bir necha kishi bo'ladi.
 */
function parseNextTarget(raw: unknown, scope: LeaderboardScope): NextTarget | null {
  const entry = asRecord(raw);
  const allowed: NextTargetMode[] =
    scope === 'FRIENDS' ? ['NEXT_USER', 'NONE'] : ['NEXT_USER', 'TOP_N', 'TOP_PERCENT', 'NONE'];
  const mode = oneOf<NextTargetMode | null>(entry?.mode, allowed, null);
  if (!mode) return null;

  if (mode === 'TOP_N') {
    const value = intIn(entry?.value, TOP_N.min, TOP_N.max);
    return value === null ? null : { mode, value };
  }
  if (mode === 'TOP_PERCENT') {
    const value = intIn(entry?.value, TOP_PERCENT.min, TOP_PERCENT.max);
    return value === null ? null : { mode, value };
  }
  return { mode, value: null };
}

function parseBanner(raw: unknown): PrizeBanner | null {
  const entry = asRecord(raw);
  if (!entry) return null;

  const isEnabled = entry.isEnabled === true;
  const text = parseText(entry.text);
  // Yoqilgan banner matnsiz qolmasin: ilova bo'sh qatorni
  // baribir chizadi. Lekin standartga **qaytarib bo'lmaydi** —
  // global·oy va global·yil standartlarida haqiqiy sovrin va'dasi
  // bor ("1 yillik Gold obuna…"), ya'ni matnni tozalab va'dani
  // to'xtatmoqchi bo'lgan operator uni qaytadan e'lon qilgan
  // bo'lardi. Shuning uchun banner o'chiriladi.
  if (isEnabled && !text) return { isEnabled: false, eyebrow: null, text: null };

  return { isEnabled, eyebrow: parseText(entry.eyebrow), text };
}

function asRecord(raw: unknown): Record<string, any> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, any>)
    : null;
}

/** `HH:mm`; boshqa shakl — standart. */
function isTime(raw: unknown): string | null {
  return typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : null;
}

function intIn(raw: unknown, min: number, max: number): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : null;
}

function oneOf<T>(raw: unknown, allowed: readonly unknown[], fallback: T): T {
  return typeof raw === 'string' && allowed.includes(raw) ? (raw as T) : fallback;
}

function parseText(raw: unknown): LocalizedText | null {
  const entry = asRecord(raw);
  if (!entry) return null;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}

function parseTextList(raw: unknown): LocalizedText[] | null {
  if (!Array.isArray(raw)) return null;
  const texts = raw.map(parseText).filter((text): text is LocalizedText => text !== null);
  return texts.length ? texts : null;
}
