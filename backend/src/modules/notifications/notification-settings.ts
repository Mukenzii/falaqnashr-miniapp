import { LocalizedText } from '@common/localization';
import { isAllowedDeepLink } from './deep-link';
import { NotificationCategory, NotificationType, categoryOf } from './notification-type.enum';

/**
 * `notificationTemplates` sozlamasi
 * (`commerce-notifications-support.md` §4).
 *
 * Parser **hech qachon xato tashlamaydi**: noto'g'ri yozuv
 * tashlab yuboriladi va standart ishlaydi. Bildirishnoma —
 * yon oqim: sozlama buzuq bo'lgani uchun kitob o'qish yoki
 * sovrin berish to'xtab qolmasligi kerak.
 */

/** Ilovadagi ikonkalar ro'yxati (§4.1). */
const ICON_KEYS = new Set([
  'book',
  'headphones',
  'bell',
  'gift',
  'trophy',
  'tag',
  'calendar',
  'message',
  'info',
]);

/** Rasm manbai (§4.2). */
export type ImageSource = 'NONE' | 'BOOK_COVER' | 'BADGE_ICON' | 'AVATAR' | 'CUSTOM';
const IMAGE_SOURCES = new Set<ImageSource>([
  'NONE',
  'BOOK_COVER',
  'BADGE_ICON',
  'AVATAR',
  'CUSTOM',
]);

/**
 * Shablon kodlari — qat'iy ro'yxat (§4.2).
 *
 * Har kodning turi **o'zgarmas**: admin uni almashtira olmaydi,
 * aks holda foydalanuvchi o'chirgan tur boshqa nom ostida
 * yetib borardi.
 */
export const TEMPLATE_TYPES: Readonly<Record<string, NotificationType>> = Object.freeze({
  REMINDER_GOAL: NotificationType.REMINDER,
  GIFT_READY: NotificationType.ACHIEVEMENT,
  NEW_AUDIO_EDITION: NotificationType.NEW_BOOK,
  NEW_BOOK: NotificationType.NEW_BOOK,
  APP_UPDATE: NotificationType.SYSTEM,
  LEVEL_UP: NotificationType.ACHIEVEMENT,
  BADGE: NotificationType.ACHIEVEMENT,
  LEADERBOARD_WIN: NotificationType.ACHIEVEMENT,
  INVITE_QUALIFIED: NotificationType.ACHIEVEMENT,
  SUBSCRIPTION_EXPIRY: NotificationType.SUBSCRIPTION_EXPIRY,
  REVIEW_REPLY: NotificationType.REVIEW_REPLY,
  BOOK_REQUEST_FULFILLED: NotificationType.NEW_BOOK,

  // ── Avtomatik yangilash (2026-11-05) ──
  SUBSCRIPTION_RENEW_SOON: NotificationType.SUBSCRIPTION_EXPIRY,
  // `SYSTEM` — o'chirib bo'lmaydi: kartadan pul yechilgani va kirish
  // huquqi yo'qolishi haqidagi xabarni jim qilib qo'yish mumkin emas.
  SUBSCRIPTION_RENEWED: NotificationType.SYSTEM,
  SUBSCRIPTION_RENEW_FAILED: NotificationType.SYSTEM,

  // ── Ro'yxatda tushib qolganlar (2026-11-05 da topildi) ──
  //
  // Bu shablonlar sozlama defaultlarida bor va kod ularni **yuboradi**
  // (`celebration-notifier.service.ts`, `reviews.service.ts`,
  // `invites.service.ts`), lekin ro'yxatda yo'q edi — `parseTemplates`
  // noma'lum kodni **jimgina tashlab yuboradi**, ya'ni bu olti xabar
  // hech qachon yetib bormagan. Turlar defaultlardagi bilan bir xil.
  STREAK_MILESTONE: NotificationType.ACHIEVEMENT,
  STREAK_RESET: NotificationType.ACHIEVEMENT,
  FREEZE_USED: NotificationType.ACHIEVEMENT,
  REWARD_UNLOCKED: NotificationType.ACHIEVEMENT,
  REVIEW_APPROVED: NotificationType.ACHIEVEMENT,
  INVITE_ACCEPTED: NotificationType.ACHIEVEMENT,
});

export interface TemplateAction {
  label: LocalizedText;
  deepLink: string;
}

export interface NotificationTemplate {
  code: string;
  type: NotificationType;
  isActive: boolean;
  title: LocalizedText;
  body: LocalizedText;
  eyebrow: LocalizedText | null;
  deepLink: string;
  imageSource: ImageSource;
  imageUrl: string;
  actions: TemplateAction[];
  /** `null` — chegarasiz; aks holda kuniga ko'pi bilan shuncha. */
  dailyLimit: number | null;
}

export interface NotificationTypeRule {
  type: NotificationType;
  category: NotificationCategory;
  iconKey: string;
  defaultEnabled: boolean;
  userConfigurable: boolean;
  sortOrder: number;
  /** Faqat `SUBSCRIPTION_EXPIRY`: tugashidan necha kun oldin. */
  days: number | null;
}

export interface QuietHours {
  isEnabled: boolean;
  /** Daqiqada, kun boshidan (Asia/Tashkent). */
  fromMinutes: number;
  toMinutes: number;
}

export interface NotificationLimits {
  gamificationPushMaxPerDay: number;
  quietHours: QuietHours;
}

export interface NotificationRules {
  types: ReadonlyMap<NotificationType, NotificationTypeRule>;
  templates: ReadonlyMap<string, NotificationTemplate>;
  limits: NotificationLimits;
}

const MAX_ACTIONS = 2;
const EXPIRY_DAYS = { min: 1, max: 30, fallback: 3 };
const GAMIFICATION_PUSH = { min: 0, max: 10, fallback: 2 };

/** Sozlama yozilmagan bazada amal qiladigan jim soatlar. */
export const DEFAULT_QUIET_HOURS: Readonly<QuietHours> = Object.freeze({
  isEnabled: true,
  fromMinutes: 22 * 60 + 30,
  toMinutes: 8 * 60,
});

/** Admin aniq o'chirgan holat. */
const QUIET_HOURS_OFF: Readonly<QuietHours> = Object.freeze({
  isEnabled: false,
  fromMinutes: 0,
  toMinutes: 0,
});

export function parseNotificationRules(raw: unknown): NotificationRules {
  const root = asRecord(raw);
  return {
    types: parseTypes(root?.types),
    templates: parseTemplates(root?.templates),
    limits: parseLimits(root?.limits),
  };
}

function parseTypes(raw: unknown): Map<NotificationType, NotificationTypeRule> {
  const types = new Map<NotificationType, NotificationTypeRule>();
  if (!Array.isArray(raw)) return types;

  for (const item of raw) {
    const entry = asRecord(item);
    const type = entry?.type as NotificationType;
    if (!type || !Object.values(NotificationType).includes(type)) continue;
    if (types.has(type)) continue;

    const icon = typeof entry?.iconKey === 'string' ? entry.iconKey : '';
    types.set(type, {
      type,
      category: parseCategory(entry?.category) ?? categoryOf(type),
      iconKey: ICON_KEYS.has(icon) ? icon : 'info',
      defaultEnabled: entry?.defaultEnabled !== false,
      // `SYSTEM` ni o'chirib bo'lmaydi (§3.25) — sozlama nima
      // deyishidan qat'i nazar.
      userConfigurable:
        type === NotificationType.SYSTEM ? false : entry?.userConfigurable !== false,
      sortOrder: intIn(entry?.sortOrder, 0, 999) ?? 0,
      days:
        type === NotificationType.SUBSCRIPTION_EXPIRY
          ? (intIn(asRecord(entry?.params)?.days, EXPIRY_DAYS.min, EXPIRY_DAYS.max) ??
            EXPIRY_DAYS.fallback)
          : null,
    });
  }
  return types;
}

function parseTemplates(raw: unknown): Map<string, NotificationTemplate> {
  const templates = new Map<string, NotificationTemplate>();
  if (!Array.isArray(raw)) return templates;

  for (const item of raw) {
    const entry = asRecord(item);
    const code = typeof entry?.code === 'string' ? entry.code : '';
    const type = TEMPLATE_TYPES[code];
    // Noma'lum kod tashlab yuboriladi: server uni baribir
    // chaqirmaydi, turi esa kod bo'yicha qat'iy.
    if (!type || templates.has(code)) continue;

    const title = localized(entry?.title);
    const body = localized(entry?.body);
    if (!title || !body) continue;

    const source = (entry?.imageSource as ImageSource) ?? 'NONE';
    const imageSource = IMAGE_SOURCES.has(source) ? source : 'NONE';
    templates.set(code, {
      code,
      type,
      isActive: entry?.isActive !== false,
      title,
      body,
      eyebrow: localized(entry?.eyebrow),
      deepLink: allowedLink(entry?.deepLink),
      imageSource,
      // Rasm manzili faqat `CUSTOM` da ma'noga ega: boshqa
      // manbalarda u e'tiborsiz qolar va adminni chalg'itardi.
      imageUrl: imageSource === 'CUSTOM' ? httpsUrl(entry?.imageUrl) : '',
      actions: parseActions(entry?.actions),
      dailyLimit: intIn(entry?.dailyLimit, 1, 10),
    });
  }
  return templates;
}

/**
 * Rasm manzili: faqat `https`.
 *
 * Qo'lda yuborishda DTO shuni talab qiladi (`@IsUrl`), shablon
 * yo'li ham undan qolishmasin — manzil ilovaga boradi va ochiq
 * ulanishda uni almashtirib qo'yish mumkin.
 */
function httpsUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    return new URL(raw.trim()).protocol === 'https:' ? raw.trim() : '';
  } catch {
    return '';
  }
}

/** Oq ro'yxatdan o'tmagan havola — havolasiz shablon. */
function allowedLink(raw: unknown): string {
  const link = typeof raw === 'string' ? raw.trim() : '';
  return isAllowedDeepLink(link) ? link : '';
}

function parseActions(raw: unknown): TemplateAction[] {
  if (!Array.isArray(raw)) return [];

  const actions: TemplateAction[] = [];
  for (const item of raw) {
    const entry = asRecord(item);
    const label = localized(entry?.label);
    const deepLink = typeof entry?.deepLink === 'string' ? entry.deepLink.trim() : '';
    // Oq ro'yxat shablonlarga ham: hozir ularni hech kim
    // yubormaydi, lekin yuboradigan kun kelganda tekshiruv
    // allaqachon joyida bo'lsin — aks holda u o'sha bandda
    // esdan chiqishi mumkin.
    if (!label || !deepLink || !isAllowedDeepLink(deepLink)) continue;
    actions.push({ label, deepLink });
    if (actions.length >= MAX_ACTIONS) break;
  }
  return actions;
}

function parseLimits(raw: unknown): NotificationLimits {
  const entry = asRecord(raw);
  return {
    gamificationPushMaxPerDay:
      intIn(entry?.gamificationPushMaxPerDay, GAMIFICATION_PUSH.min, GAMIFICATION_PUSH.max) ??
      GAMIFICATION_PUSH.fallback,
    quietHours: parseQuietHours(entry?.quietHours),
  };
}

/**
 * Jim soatlar.
 *
 * Sozlama **umuman yo'q** bo'lsa standart ishlaydi (yoqiq,
 * 22:30–08:00): seed yurgizilmagan bazada tungi push
 * yuborilmasligi kerak. Admin aniq `enabled: false` qo'ysa —
 * o'chiq. Ikkisini farqlamasak, "yozilmagan" holat eng
 * xavflisiga (o'chiq) tushib qolardi.
 */
function parseQuietHours(raw: unknown): QuietHours {
  const entry = asRecord(raw);
  if (!entry) return DEFAULT_QUIET_HOURS;
  if (entry.enabled !== true) return QUIET_HOURS_OFF;

  const from = parseTime(entry.from);
  const to = parseTime(entry.to);
  // `from === to` bo'lsa oraliq ma'nosiz (nol yoki butun sutka) —
  // bunday sozlama o'chiq deb qaraladi.
  if (from === null || to === null || from === to) return QUIET_HOURS_OFF;

  return { isEnabled: true, fromMinutes: from, toMinutes: to };
}

/** `"HH:mm"` → kun boshidan daqiqa. */
function parseTime(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Hozir jim soatlar oralig'idami (§4.3).
 *
 * Oraliq yarim tundan o'tishi mumkin (22:30–08:00), shuning
 * uchun oddiy `from <= t < to` yetmaydi.
 */
export function inQuietHours(quiet: QuietHours, minutes: number): boolean {
  if (!quiet.isEnabled) return false;
  return quiet.fromMinutes < quiet.toMinutes
    ? minutes >= quiet.fromMinutes && minutes < quiet.toMinutes
    : minutes >= quiet.fromMinutes || minutes < quiet.toMinutes;
}

function parseCategory(raw: unknown): NotificationCategory | null {
  return typeof raw === 'string' &&
    Object.values(NotificationCategory).includes(raw as NotificationCategory)
    ? (raw as NotificationCategory)
    : null;
}

function localized(raw: unknown): LocalizedText | null {
  const entry = asRecord(raw);
  const uz = entry?.uz;
  return typeof uz === 'string' && uz.trim() ? (entry as unknown as LocalizedText) : null;
}

function intIn(raw: unknown, min: number, max: number): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
