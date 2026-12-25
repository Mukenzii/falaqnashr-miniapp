/** BullMQ navbat nomi — gamifikatsiya fon ishlari. */
export const GAMIFICATION_QUEUE = 'gamification';

/**
 * Yopilmay qolgan sessiyalarni yopish skaneri (§4.2).
 *
 * Har daqiqada ishlaydi: `sessionIdleTimeoutSec` standart 300 s,
 * ya'ni sessiya ko'pi bilan bir daqiqa ortiqcha ochiq turadi.
 */
export const IDLE_SESSION_JOB = 'idle-session-scan';

/**
 * Nishonlar kamyobligini qayta hisoblash (§3.7).
 *
 * Kuniga bir marta: natija ("atigi 12% ida bor") kun davomida
 * deyarli o'zgarmaydi, har so'rovda sanash esa butun
 * `user_badges` va faol foydalanuvchilar jadvalini skanerlardi.
 */
export const BADGE_RARITY_JOB = 'badge-rarity-scan';

/**
 * Kunlik maqsad eslatmasi (§3.3, mobil feedback #30).
 *
 * Har daqiqada: eslatma vaqti foydalanuvchiga xos (`HH:mm`), ya'ni
 * kunda bir marta ishlaydigan ish uni ushlay olmaydi. Skaner faqat
 * shu daqiqaga to'g'ri keladigan qatorlarni oladi, takror
 * yuborishdan esa shablonning `dailyLimit` i saqlaydi.
 */
export const GOAL_REMINDER_JOB = 'goal-reminder-scan';

/**
 * Yutuq bildirishnomalari skaneri (#9, D9-6).
 *
 * Har daqiqada: hodisa tranzaksiya ichida yoziladi, bildirishnoma
 * esa undan keyin yuborilishi kerak (`celebrations.notified_at`
 * outbox'i). Daqiqalik kechikish push uchun sezilmaydi, lekin
 * o'qish heartbeat'i FCM ni kutib turmaydi.
 */
export const CELEBRATION_NOTIFY_JOB = 'celebration-notify-scan';

/**
 * Obuna xaridi uchun yong'oq (§6).
 *
 * Nega navbat: `SUBSCRIPTION_PURCHASED` qoidasi (100 yong'oq)
 * `earnRules` da bor edi, lekin uni **hech kim bermasdi** — ilova
 * esa muvaffaqiyat ekranida "+100 yong'oq" ni qattiq yozib
 * qo'ygan. Mukofotni obuna faollashtirilgan joyda berish
 * `SubscriptionsModule` ni `GamificationModule` ga bog'lardi,
 * teskari bog'liqlik esa allaqachon bor (`GamificationModule` →
 * `SubscriptionsModule`) — ya'ni aylanma import. Navbat shu
 * yo'nalishni uzadi.
 *
 * Ish **idempotent**: kalit obuna id'si, ya'ni qayta urinish yoki
 * takroriy faollashtirish ikkinchi marta yong'oq bermaydi.
 */
export const SUBSCRIPTION_ACORNS_JOB = 'subscription-acorns';

/** `SUBSCRIPTION_ACORNS_JOB` ma'lumoti. */
export interface SubscriptionAcornsJobData {
  userId: string;
  subscriptionId: string;
}
