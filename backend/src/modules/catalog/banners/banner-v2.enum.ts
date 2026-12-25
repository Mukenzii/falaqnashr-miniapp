/**
 * Banner ko'rinishi (content.md §5).
 *
 * v1 bannerining `targetType` i (BOOK/COLLECTION/URL) o'zgarmaydi — bu
 * yerdagilar faqat v2 qo'shimchasi.
 */
export enum BannerVariant {
  /** Oddiy rasmli banner — v1 xulqi. */
  IMAGE = 'IMAGE',
  /** Kitob muqovasi asosidagi karta. */
  BOOK_COVER = 'BOOK_COVER',
  /** Tarif reklamasi (chegirma foizi bilan). */
  PLAN_PROMO = 'PLAN_PROMO',
}

/** Banner kimga ko'rinadi (content.md §5). */
export enum BannerAudience {
  ALL = 'ALL',
  /** Faol obunasi yo'qlarga. */
  NON_SUBSCRIBER = 'NON_SUBSCRIBER',
  /** Gold darajasi yo'qlarga (obunasizlar ham kiradi). */
  NON_GOLD = 'NON_GOLD',
  /** Faol obunachilarga. */
  SUBSCRIBER = 'SUBSCRIBER',
}

/**
 * v2 bannerining maqsadi. `null` — v1 maqsadi ishlatiladi.
 *
 * `BOOK_LISTEN` bannerning v1 `targetType` i `BOOK` bo'lishini talab
 * qiladi: manzil sifatida o'sha `targetBookId` ishlatiladi.
 */
export enum BannerV2Target {
  PLAN = 'PLAN',
  SUBSCRIPTION_PAGE = 'SUBSCRIPTION_PAGE',
  REWARDS = 'REWARDS',
  LEADERBOARD = 'LEADERBOARD',
  BOOK_LISTEN = 'BOOK_LISTEN',
}
