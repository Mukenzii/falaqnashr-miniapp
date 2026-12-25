import { LocalizedText } from '@common/localization';

/** Sovg'a turi (BACKEND_API.md §3.11). */
export type RewardType =
  | 'STREAK_FREEZE'
  | 'SUBSCRIPTION_TRIAL'
  | 'SUBSCRIPTION_GRANT'
  | 'PROMO_CODE'
  | 'AVATAR_PACK'
  | 'PROFILE_FRAME'
  | 'PHYSICAL_ITEM'
  | 'ACORN_BONUS'
  | 'BADGE'
  | 'GIFT_BOX';

const REWARD_TYPES: readonly RewardType[] = [
  'STREAK_FREEZE',
  'SUBSCRIPTION_TRIAL',
  'SUBSCRIPTION_GRANT',
  'PROMO_CODE',
  'AVATAR_PACK',
  'PROFILE_FRAME',
  'PHYSICAL_ITEM',
  'ACORN_BONUS',
  'BADGE',
  'GIFT_BOX',
];

/**
 * Foydalanuvchi aralashuvisiz beriladigan turlar (§3.11).
 *
 * Qolganlari inventarga `READY` bo'lib tushadi va "Faollashtirish"
 * tugmasini kutadi.
 */
export const AUTO_GRANTED: readonly RewardType[] = [
  'STREAK_FREEZE',
  'AVATAR_PACK',
  'PROFILE_FRAME',
  'ACORN_BONUS',
  'BADGE',
];

/**
 * Hozircha **berilmaydigan** turlar.
 *
 * `PROMO_CODE` — §3.11 (2026-10-20): ilova checkout'da to'liq
 * tarif narxini ko'rsatadi, Payme esa chegirmali summani
 * yechadi. Ilova `subscribe.amount` ni ko'rsatmaguncha promokod
 * sovg'alari berilmaydi — aks holda ekrandagi va to'lovdagi
 * summa farq qiladi.
 */
const NOT_GRANTED: readonly RewardType[] = ['PROMO_CODE'];

/**
 * Sovg'a umuman berilishi mumkinmi.
 *
 * Ko'rinish tomoni ham, berish tomoni ham **shu** funksiyaga
 * tayanadi: ikkisi ajralsa, ilova hech qachon kelmaydigan
 * sovg'ani "tayyor" deb ko'rsatib turardi.
 */
export function isGrantable(def: RewardDef | undefined): boolean {
  return def !== undefined && def.isActive && !NOT_GRANTED.includes(def.type);
}

/** `catalog` bandi — sovg'a ta'rifi (faqat server). */
export interface RewardDef {
  code: string;
  type: RewardType;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  params: Record<string, unknown>;
  iconUrl: string | null;
  /** `null` — cheklanmagan. */
  stockLimit: number | null;
  isActive: boolean;
  sortOrder: number;
}

/** `road` bandi — yong'oq yo'lidagi qadam. */
export interface RoadStep {
  atAcorns: number;
  rewardCode: string;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  sortOrder: number;
}

/** `streak` bandi — seriya sovg'asi. */
export interface StreakReward {
  streakDays: number;
  /** `rewardCode` yoki `giftBoxCode` dan **bittasi** bo'ladi. */
  rewardCode: string | null;
  giftBoxCode: string | null;
  title: LocalizedText;
  /** `true` — har N kunda qayta beriladi (7, 14, 21 … — Q8). */
  repeatable: boolean;
  sortOrder: number;
}

export interface RewardRules {
  catalog: Map<string, RewardDef>;
  road: RoadStep[];
  streak: StreakReward[];
  /** Ilovadagi "qoidalar" ro'yxati. */
  rules: LocalizedText[];
  /** Tushirib qoldirilgan yozuvlar soni — chaqiruvchi jurnalga yozadi. */
  rejected: number;
}

/**
 * Bo'sh qoidalar — **har chaqiruvda yangisi**.
 *
 * Umumiy konstanta bo'lsa, barcha yaroqsiz-parse natijalari va
 * sozlama o'qilmagandagi zaxira bitta `Map` va massivlarni
 * bo'lishar edi: biror joyda `road.push(...)` qilinsa buzilish
 * butun jarayonga tarqalardi.
 */
export function emptyRewards(): RewardRules {
  return { catalog: new Map(), road: [], streak: [], rules: [], rejected: 0 };
}

/**
 * `rewards` sozlamasini tekshirilgan qoidalarga aylantiradi.
 *
 * Nishonlardagi kabi **band bo'yicha** tiklanadi: sovg'alar
 * bir-biridan mustaqil. Zaxira katalog yo'q — ta'riflar faqat
 * adminda yashaydi va o'ylab topilgani yo'q sovg'ani berib
 * yuborardi.
 *
 * Yo'l va seriya bandlari **katalogdagi faol** koddan foydalanishi
 * shart: aks holda ilova sovg'ani ko'rsatar, server esa berishga
 * urinib har safar yiqilardi.
 */
export function parseRewardRules(raw: unknown): RewardRules {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...emptyRewards(), rejected: raw === undefined || raw === null ? 0 : 1 };
  }
  const entry = raw as Record<string, unknown>;
  let rejected = 0;

  const catalog = new Map<string, RewardDef>();
  if (Array.isArray(entry.catalog)) {
    for (const item of entry.catalog) {
      const def = parseDef(item);
      if (!def || catalog.has(def.code)) {
        rejected += 1;
        continue;
      }
      catalog.set(def.code, def);
    }
  }

  // **Faqat mavjudlik** tekshiriladi, `isActive` emas: arxivlangan
  // sovg'aga ishora qiluvchi qadam ro'yxatdan butunlay yo'qolsa,
  // shartnomadagi "KEYINGI SOVG'A · 1 240 / 1 500" kartasi
  // chiqmay qolardi (`PROMO_10`/`PROMO_50` hozir ataylab
  // `isActive: false`, §3.11 2026-10-20 qarori) va `app-config`
  // ularni baribir ilovaga berib turardi — ikkita server yuzasi
  // bir-biriga zid bo'lardi. Arxivlangan sovg'a **berish**
  // bosqichida filtrlanadi (nishonlardagi naqsh).
  const known = (code: unknown): code is string => typeof code === 'string' && catalog.has(code);

  const road: RoadStep[] = [];
  if (Array.isArray(entry.road)) {
    for (const item of entry.road) {
      const step = parseRoadStep(item, known);
      if (!step) {
        rejected += 1;
        continue;
      }
      road.push(step);
    }
  }

  const streak: StreakReward[] = [];
  if (Array.isArray(entry.streak)) {
    for (const item of entry.streak) {
      const reward = parseStreakReward(item, known);
      if (!reward) {
        rejected += 1;
        continue;
      }
      streak.push(reward);
    }
  }

  // Chegara bo'yicha tartiblanadi — "keyingi sovg'a" shundan
  // topiladi, `sortOrder` esa faqat teng chegaralarni ajratadi.
  road.sort((a, b) => a.atAcorns - b.atAcorns || a.sortOrder - b.sortOrder);
  streak.sort((a, b) => a.streakDays - b.streakDays || a.sortOrder - b.sortOrder);

  const rules = parseTextList(entry.rules);
  return { catalog, road, streak, rules: rules.texts, rejected: rejected + rules.rejected };
}

function parseDef(raw: unknown): RewardDef | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, any>;
  const code = typeof entry.code === 'string' ? entry.code.trim() : '';
  const title = parseText(entry.title);

  if (code === '' || code.length > 64 || !title || !REWARD_TYPES.includes(entry.type)) {
    return null;
  }

  // `GIFT_BOX` sovg'asi `user_rewards` ga emas, `user_gifts` ga
  // yoziladi, ya'ni zaxira sanog'i uni ko'rmaydi va chegara
  // jimgina cheksiz bo'lib qolardi. Noto'g'ri sozlamani jim
  // qabul qilgandan ko'ra rad etilgani ma'qul.
  if (entry.type === 'GIFT_BOX' && Number.isInteger(entry.stockLimit)) {
    return null;
  }
  return {
    code,
    type: entry.type,
    title,
    subtitle: parseText(entry.subtitle),
    params:
      entry.params && typeof entry.params === 'object' && !Array.isArray(entry.params)
        ? (entry.params as Record<string, unknown>)
        : {},
    iconUrl: typeof entry.iconUrl === 'string' && entry.iconUrl !== '' ? entry.iconUrl : null,
    stockLimit:
      Number.isInteger(entry.stockLimit) && entry.stockLimit >= 0 ? entry.stockLimit : null,
    isActive: entry.isActive !== false,
    sortOrder: Number.isInteger(entry.sortOrder) ? entry.sortOrder : 0,
  };
}

function parseRoadStep(raw: unknown, known: (code: unknown) => boolean): RoadStep | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, any>;
  const title = parseText(entry.title);

  // Nol chegara: ro'yxatdagi birinchi qadam darhol "olingan"
  // bo'lib, yangi foydalanuvchiga sovg'a berib yuborardi.
  if (
    entry.isActive === false ||
    !Number.isInteger(entry.atAcorns) ||
    entry.atAcorns < 1 ||
    !title ||
    !known(entry.rewardCode)
  ) {
    return null;
  }
  return {
    atAcorns: entry.atAcorns,
    rewardCode: entry.rewardCode,
    title,
    subtitle: parseText(entry.subtitle),
    sortOrder: Number.isInteger(entry.sortOrder) ? entry.sortOrder : 0,
  };
}

function parseStreakReward(raw: unknown, known: (code: unknown) => boolean): StreakReward | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, any>;
  const title = parseText(entry.title);
  // Mavjudlik va katalogda topilishi **alohida**: arxivlangan
  // kodga ishora qilgan band jimgina "faqat quti" bandiga
  // aylanib ketmasligi kerak.
  const hasRewardCode = typeof entry.rewardCode === 'string' && entry.rewardCode.trim() !== '';
  const giftBoxCode =
    typeof entry.giftBoxCode === 'string' && entry.giftBoxCode.trim() !== ''
      ? entry.giftBoxCode.trim()
      : null;

  // Aynan bittasi: ikkalasi ham bo'lsa qaysi biri beriladi
  // noaniq, hech biri bo'lmasa esa berishga narsa yo'q.
  if (
    entry.isActive === false ||
    !Number.isInteger(entry.streakDays) ||
    entry.streakDays < 1 ||
    !title ||
    hasRewardCode === (giftBoxCode !== null) ||
    (hasRewardCode && !known(entry.rewardCode))
  ) {
    return null;
  }
  return {
    streakDays: entry.streakDays,
    rewardCode: hasRewardCode ? entry.rewardCode.trim() : null,
    giftBoxCode,
    title,
    repeatable: entry.repeatable === true,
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

/** Yaroqsiz bandlar sanaladi — admin xatosi jurnalda ko'rinsin. */
function parseTextList(raw: unknown): { texts: LocalizedText[]; rejected: number } {
  if (!Array.isArray(raw)) {
    return { texts: [], rejected: raw === undefined || raw === null ? 0 : 1 };
  }
  const texts = raw.map(parseText).filter((text): text is LocalizedText => text !== null);
  return { texts, rejected: raw.length - texts.length };
}
