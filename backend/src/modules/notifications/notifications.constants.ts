import { LocalizedText } from '@common/localization';
import { NotificationType } from './notification-type.enum';
import { LevelBound, SegmentSpec } from './segment';

/** BullMQ navbat nomi — bildirishnomalar. */
export const NOTIFICATIONS_QUEUE = 'notifications';

/** Hammaga yuborish ishi. */
export const BROADCAST_JOB = 'broadcast';

/** Litsenziya muddati ogohlantirish skaneri (kunlik, repeatable). */
export const LICENSE_EXPIRY_JOB = 'license-expiry-scan';

/** "O'qishni davom ettiring" eslatma skaneri (kunlik, repeatable). */
export const REMINDER_JOB = 'reminder-scan';

/** Obuna muddati ogohlantirish skaneri (kunlik, repeatable). */
export const SUBSCRIPTION_EXPIRY_JOB = 'subscription-expiry-scan';

/** Adminning kengaytirilgan yuborishi (§8). */
export const ADMIN_SEND_JOB = 'admin-send';

/**
 * Bitta shablon bo'yicha yuborish (so'rov yo'lidan ajratish uchun).
 *
 * `NotificationTemplateService.send` ichida FCM ga HTTP chaqiruv
 * bor va u qurilma soniga ko'paytiriladi. So'rov ichida kutilsa
 * (masalan taklif kodini kiritish) foydalanuvchi tugma bosib shu
 * chaqiruvlarni **kutib turardi**, hech narsa kutmasa ham. Bu ish
 * orqali yuborish asosiy amal tugagandan keyin bo'ladi.
 */
export const TEMPLATE_SEND_JOB = 'template-send';

/** `TEMPLATE_SEND_JOB` ma'lumoti. */
export interface TemplateSendJobData {
  code: string;
  userId: string;
  /**
   * `TemplateVars` — JSON'ga aylanadigan qiymatlar (satr, son yoki
   * `LocalizedText`), shuning uchun navbatda saqlanishi xavfsiz.
   */
  vars: Record<string, string | number | LocalizedText>;
}

export interface BroadcastJobData {
  type: NotificationType;
  /** Ko'p tilli — har foydalanuvchiga o'z tiliда yetkaziladi. */
  title: LocalizedText;
  body: LocalizedText;
  refId?: string;
}

/**
 * Adminning kengaytirilgan yuborish ishi (§8).
 *
 * Butun xabar **navbatga yoziladi**: ish bajarilganda sozlama
 * o'zgargan bo'lsa ham admin ko'rgan matn yuboriladi.
 */
export interface AdminSendJobData {
  id: string;
  type: NotificationType;
  category: string | null;
  /** Kichik tur (D9-7) — faqat `NEW_BOOK` turida. */
  subtype: string | null;
  eyebrow: LocalizedText | null;
  title: LocalizedText;
  body: LocalizedText;
  imageUrl: string | null;
  refId: string | null;
  deepLink: string | null;
  meta: LocalizedText[];
  actions: { label: LocalizedText; deepLink: string }[];
  segment: SegmentSpec;
  /** `LEVEL` segmenti uchun sozlamadan hal qilingan daraja. */
  level: LevelBound | null;
  push: boolean;
}

/** Litsenziya tugashidan necha kun oldin ogohlantirish. */
export const LICENSE_EXPIRY_WARN_DAYS = 3;

/** Boshlangan (1–99%) kitob shuncha kun harakatsiz tursa — eslatma. */
export const REMINDER_IDLE_DAYS = 3;
