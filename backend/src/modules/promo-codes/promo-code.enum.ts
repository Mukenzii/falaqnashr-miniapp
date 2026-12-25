/** Chegirma turi (`commerce-notifications-support.md` §7.1). */
export enum PromoType {
  /** Foiz: `value` 1–100. */
  PERCENT = 'PERCENT',
  /** Qat'iy so'm: `value` ≥ 1, narxdan oshmaydi. */
  FIXED = 'FIXED',
}

/** Kod nimaga tegishli. */
export enum PromoAppliesTo {
  SUBSCRIPTION = 'SUBSCRIPTION',
  BOOK = 'BOOK',
  BOTH = 'BOTH',
}

/** Kod qayerdan paydo bo'lgan — hisobot uchun. */
export enum PromoSource {
  /** Admin qo'lda yaratgan. */
  MANUAL = 'MANUAL',
  /** Ommaviy generatsiya (aksiya). */
  CAMPAIGN = 'CAMPAIGN',
  /** Sovg'a qutisidan (shaxsiy kod). */
  REWARD = 'REWARD',
  /** Reyting sovrini (shaxsiy kod). */
  PRIZE = 'PRIZE',
}

/** Foydalanish holati. */
export enum PromoRedemptionStatus {
  /** Buyurtma yaratilgan, to'lov kutilmoqda — kod **band**. */
  PENDING = 'PENDING',
  /** To'langan — hisobotga kiradi. */
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

/** Foydalanish nimaga tegishli. */
export enum PromoRedemptionKind {
  SUBSCRIPTION = 'SUBSCRIPTION',
  BOOK = 'BOOK',
}

/**
 * Kod holati — adminka shu bo'yicha chipni chizadi (§7.1).
 * Hisoblanadi, bazada saqlanmaydi.
 */
export enum PromoStatus {
  /** `isActive = false`. */
  DISABLED = 'DISABLED',
  /** `validUntil` o'tgan. */
  EXPIRED = 'EXPIRED',
  /** `redemptionsCount >= maxRedemptions`. */
  EXHAUSTED = 'EXHAUSTED',
  /** `validFrom` hali kelmagan. */
  SCHEDULED = 'SCHEDULED',
  ACTIVE = 'ACTIVE',
}
