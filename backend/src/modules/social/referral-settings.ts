import { CONTENT_LOCALES, ContentLocale, LocalizedText } from '@common/localization';

/**
 * `referral` sozlamasi — do'stlar va taklif (social.md §6).
 *
 * **Mukofot miqdori bu yerda EMAS.** Yagona manba — `earnRules`
 * dagi `INVITE` qoidasi (`amount`, `params.inviteeMinMinutes`,
 * `params.monthlyCap`). Ikkinchi manba paydo bo'lsa, admin
 * ikkitasini sinxron tutishga majbur bo'lardi va ularning
 * farqi jimgina noto'g'ri mukofotga aylanardi.
 */
/**
 * Obunaga bog'langan referal dasturi (B11, taqdimot 3.5) — yong'oq
 * mukofotiga **qo'shimcha** (qaror 2026-12-12: ikkalasi birga).
 *
 * - Taklif bilan kelgan **yangi** foydalanuvchiga `inviteeTrialDays`
 *   kunlik sinov obunasi (kod hisob ochilganidan keyin
 *   `inviteeMaxAccountAgeDays` ichida kiritilsa va hali hech qanday
 *   obunasi bo'lmagan bo'lsa).
 * - Taklif qilganga: har `friendsPerReward` ta do'st **pulli** obuna
 *   olganda `inviterRewardDays` kunlik obuna. Eksklyuziv (sotuvdagi)
 *   kitoblarni obuna baribir ochmaydi.
 *
 * Standartda **o'chiq**: oferta va ilova matnlari tayyor bo'lgach
 * admin yoqadi.
 */
export interface SubscriptionReferralRules {
  enabled: boolean;
  inviteeTrialDays: number;
  inviteeMaxAccountAgeDays: number;
  inviterRewardDays: number;
  friendsPerReward: number;
}

export interface ReferralRules {
  /** Shartni bajargan do'stga ham beriladigan yong'oq (0 — yo'q). */
  inviteeBonusAcorns: number;
  /** Faqat server: bir qurilmadagi akkauntlarga mukofot berilmaydi. */
  sameDeviceBlocks: boolean;
  /** Faqat server: `link = inviteLinkBase + code`. */
  inviteLinkBase: string;
  /** `{link}`, `{code}`, `{amount}` — backend render qiladi. */
  shareText: LocalizedText;
  /** `{amount}` — ilova render qiladi. */
  ctaLabel: LocalizedText;
  bannerTitle: LocalizedText;
  /** `{amount}`, `{minutes}`. */
  bannerHint: LocalizedText;
  subscriptionProgram: SubscriptionReferralRules;
}

export const DEFAULT_REFERRAL_RULES: Readonly<ReferralRules> = Object.freeze({
  inviteeBonusAcorns: 0,
  sameDeviceBlocks: true,
  inviteLinkBase: 'https://falaqnashr.uz/i/',
  shareText: { uz: "Falaq Nashr'da birga o'qiylik! {link}" },
  ctaLabel: { uz: "Do'stni taklif qilish · +{amount}" },
  bannerTitle: { uz: "Do'st taklif qiling · +{amount}" },
  bannerHint: { uz: "Do'stingiz {minutes} daqiqa o'qisa, +{amount} yong'oq olasiz" },
  subscriptionProgram: Object.freeze({
    enabled: false,
    inviteeTrialDays: 3,
    inviteeMaxAccountAgeDays: 7,
    inviterRewardDays: 90,
    friendsPerReward: 5,
  }),
} as ReferralRules);

/** Chegaralar: admin xatosi (masalan 9999 kun) bepul yillarga aylanmasin. */
const SUBSCRIPTION_PROGRAM_LIMITS = {
  inviteeTrialDays: [1, 30],
  inviteeMaxAccountAgeDays: [1, 90],
  inviterRewardDays: [1, 365],
  friendsPerReward: [1, 100],
} as const;

function parseSubscriptionProgram(raw: unknown): SubscriptionReferralRules {
  const result = { ...DEFAULT_REFERRAL_RULES.subscriptionProgram };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  const entry = raw as Record<string, unknown>;
  // Faqat aniq `true` yoqadi: `"true"` satri kabi xato qiymat bepul
  // obuna tarqatishni boshlab yubormasin.
  result.enabled = entry.enabled === true;
  for (const [key, [min, max]] of Object.entries(SUBSCRIPTION_PROGRAM_LIMITS)) {
    const value = entry[key];
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) {
      result[key as keyof typeof SUBSCRIPTION_PROGRAM_LIMITS] = value;
    }
  }
  return result;
}

const MAX_INVITEE_BONUS = 10_000;

/**
 * Sozlamani o'qiydi; har maydon alohida tekshiriladi va yaroqsizi
 * standart bilan almashadi (D4 — qiymat bazada so'zma-so'z saqlanadi).
 */
export function parseReferralRules(raw: unknown): ReferralRules {
  const result: ReferralRules = {
    ...DEFAULT_REFERRAL_RULES,
    shareText: { ...DEFAULT_REFERRAL_RULES.shareText },
    ctaLabel: { ...DEFAULT_REFERRAL_RULES.ctaLabel },
    bannerTitle: { ...DEFAULT_REFERRAL_RULES.bannerTitle },
    bannerHint: { ...DEFAULT_REFERRAL_RULES.bannerHint },
    subscriptionProgram: { ...DEFAULT_REFERRAL_RULES.subscriptionProgram },
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }

  const entry = raw as Record<string, unknown>;

  const bonus = entry.inviteeBonusAcorns;
  if (typeof bonus === 'number' && Number.isInteger(bonus) && bonus >= 0) {
    result.inviteeBonusAcorns = Math.min(bonus, MAX_INVITEE_BONUS);
  }

  if (typeof entry.sameDeviceBlocks === 'boolean') {
    result.sameDeviceBlocks = entry.sameDeviceBlocks;
  }

  if (isLinkBase(entry.inviteLinkBase)) {
    result.inviteLinkBase = entry.inviteLinkBase;
  }

  for (const field of ['shareText', 'ctaLabel', 'bannerTitle', 'bannerHint'] as const) {
    const text = parseText(entry[field]);
    if (text) result[field] = text;
  }

  result.subscriptionProgram = parseSubscriptionProgram(entry.subscriptionProgram);

  return result;
}

/**
 * Havola asosi: faqat `https://` va `/` bilan tugaydi.
 *
 * Sxema tekshiriladi, chunki qiymat ilovaga ulashish matni ichida
 * boradi: `javascript:` yoki `http://` yozuvi foydalanuvchini
 * himoyasiz manzilga olib borardi.
 */
function isLinkBase(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.startsWith('https://') && raw.endsWith('/');
}

function parseText(raw: unknown): LocalizedText | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entry = raw as Record<string, unknown>;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}

/**
 * Shablondagi `{kalit}` larni to'ldiradi — har tilda alohida,
 * lekin **bir xil** qiymatlar bilan.
 *
 * Noma'lum o'zgaruvchi **o'z holicha qoladi**: admin matnidagi
 * xato jimgina bo'sh joyga aylanib ketmasin.
 */
/**
 * Qiymatlarning o'zi tilga bog'liq bo'lganda (oy nomi kabi).
 *
 * Oddiy `renderTemplate` ruscha shablonga ham so'rov tilidagi oy
 * nomini qo'yardi: `{ ru: "ОКТЯБРЬ SOVRINI" }` kabi aralash matn
 * chiqardi. Javob `LocalizedText` bo'lgani uchun har til o'z
 * qiymatini olishi kerak — ilova tilni o'zi tanlaydi.
 */
export function renderTemplateByLocale(
  text: LocalizedText,
  varsFor: (locale: ContentLocale) => Readonly<Record<string, string | number>>,
): LocalizedText {
  const rendered: LocalizedText = {};
  for (const locale of CONTENT_LOCALES) {
    const value = text[locale];
    if (typeof value !== 'string') continue;
    const vars = varsFor(locale);
    rendered[locale] = value.replace(/\{(\w+)\}/g, (match, key: string) =>
      key in vars ? String(vars[key]) : match,
    );
  }
  return rendered;
}

export function renderTemplate(
  text: LocalizedText,
  vars: Readonly<Record<string, string | number>>,
): LocalizedText {
  const rendered: LocalizedText = {};
  for (const locale of CONTENT_LOCALES) {
    const value = text[locale];
    if (typeof value !== 'string') continue;
    rendered[locale] = value.replace(/\{(\w+)\}/g, (match, key: string) =>
      key in vars ? String(vars[key]) : match,
    );
  }
  return rendered;
}
