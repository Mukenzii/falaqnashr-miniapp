/**
 * Bildirishnoma turlari (§3.25). Foydalanuvchi har turini alohida
 * yoqib/o'chira oladi — `SYSTEM` dan tashqari.
 */
export enum NotificationType {
  NEW_BOOK = 'NEW_BOOK',
  PROMO = 'PROMO',
  REMINDER = 'REMINDER',
  LICENSE_EXPIRY = 'LICENSE_EXPIRY',
  /** Foydalanuvchi sharhiga admin javob berdi. */
  REVIEW_REPLY = 'REVIEW_REPLY',
  /** Seriya, daraja, nishon, sovg'a qutisi, taklif, reyting g'olibi. */
  ACHIEVEMENT = 'ACHIEVEMENT',
  /** Obuna tugashidan oldin. `LICENSE_EXPIRY` — boshqa narsa (§3.25). */
  SUBSCRIPTION_EXPIRY = 'SUBSCRIPTION_EXPIRY',
  /** Ilova yangilanishi va shu kabilar — o'chirib bo'lmaydi. */
  SYSTEM = 'SYSTEM',
}

/**
 * `NEW_BOOK` ning kichik turlari (§3.25). Alohida `type` **emas**: ilova
 * noma'lum `type` ni ikonkasiz "unknown" deb ko'rsatadi, shuning uchun
 * farq shu maydonda. `disabledTypes` da `NEW_BOOK` o'chirilsa, uning
 * barcha kichik turlari ham yuborilmaydi.
 */
export enum NotificationSubtype {
  NEW_AUDIO_EDITION = 'NEW_AUDIO_EDITION',
  AUTHOR_NEW_RELEASE = 'AUTHOR_NEW_RELEASE',
  BOOK_REQUEST_FULFILLED = 'BOOK_REQUEST_FULFILLED',
}

/** Ilovadagi tablar: "Barchasi | Yangiliklar | Yutuqlar" (§3.25). */
export enum NotificationCategory {
  NEWS = 'NEWS',
  ACHIEVEMENTS = 'ACHIEVEMENTS',
  SYSTEM = 'SYSTEM',
}

/**
 * Tur → kategoriya. Saqlanmaydi, turdan hosila: bitta tur doim bitta
 * tabga tushadi, ikkita manba bo'lsa ular bir-biridan ajralib ketardi.
 */
const CATEGORY_BY_TYPE: Record<NotificationType, NotificationCategory> = {
  [NotificationType.NEW_BOOK]: NotificationCategory.NEWS,
  [NotificationType.PROMO]: NotificationCategory.NEWS,
  [NotificationType.ACHIEVEMENT]: NotificationCategory.ACHIEVEMENTS,
  // Qolganlari faqat "Barchasi" tabida ko'rinadi.
  [NotificationType.REMINDER]: NotificationCategory.SYSTEM,
  [NotificationType.LICENSE_EXPIRY]: NotificationCategory.SYSTEM,
  [NotificationType.SUBSCRIPTION_EXPIRY]: NotificationCategory.SYSTEM,
  [NotificationType.REVIEW_REPLY]: NotificationCategory.SYSTEM,
  [NotificationType.SYSTEM]: NotificationCategory.SYSTEM,
};

export function categoryOf(type: NotificationType): NotificationCategory {
  return CATEGORY_BY_TYPE[type] ?? NotificationCategory.SYSTEM;
}

/**
 * Har tur uchun ikki xossa. `Record` ataylab: yangi tur qo'shilganda
 * TypeScript bu yerni to'ldirishni **majburlaydi**. Oddiy massiv bo'lsa,
 * yangi tur jimgina "o'chirib bo'lmaydigan" bo'lib qolardi — §3.25 esa
 * buni faqat `SYSTEM` uchun ruxsat beradi.
 */
const TYPE_RULES: Record<NotificationType, { disableable: boolean; bookRef: boolean }> = {
  [NotificationType.NEW_BOOK]: { disableable: true, bookRef: true },
  [NotificationType.PROMO]: { disableable: true, bookRef: true },
  [NotificationType.REMINDER]: { disableable: true, bookRef: true },
  [NotificationType.LICENSE_EXPIRY]: { disableable: true, bookRef: true },
  [NotificationType.REVIEW_REPLY]: { disableable: true, bookRef: true },
  [NotificationType.ACHIEVEMENT]: { disableable: true, bookRef: false },
  [NotificationType.SUBSCRIPTION_EXPIRY]: { disableable: true, bookRef: false },
  // Ilova yangilanishi haqidagi xabarni o'chirib bo'lmaydi (§3.25).
  [NotificationType.SYSTEM]: { disableable: false, bookRef: false },
};

/** Foydalanuvchi o'chira oladigan turlar (§3.25). */
export const DISABLEABLE_TYPES: readonly NotificationType[] = Object.values(
  NotificationType,
).filter((type) => TYPE_RULES[type].disableable);

/**
 * Kitobga bog'liq bo'lmagan turlar — ularda `refId` **null** bo'lishi
 * shart (§3.25): ilova `refId` ni kitob id deb oladi va
 * `GET /books/:refId` ni yuklaydi. Manzil faqat `deepLink` da.
 */
export const BOOKLESS_TYPES: readonly NotificationType[] = Object.values(NotificationType).filter(
  (type) => !TYPE_RULES[type].bookRef,
);

/** Test uchun: har tur kategoriya xaritasida borligini tekshirish. */
export const CATEGORY_MAP: Readonly<Record<NotificationType, NotificationCategory>> =
  CATEGORY_BY_TYPE;
