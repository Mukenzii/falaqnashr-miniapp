import { PromoAppliesTo, PromoStatus, PromoType } from './promo-code.enum';

/**
 * Promokodning **toza** qoidalari: chegirma hisobi, holat va kod
 * generatsiyasi. Bazaga ham, Nest'ga ham bog'liq emas — shuning
 * uchun to'liq testdan o'tadi.
 */

/** Kod shakli (§7.1): katta harf va raqam, 4–20 belgi. */
export const PROMO_CODE_PATTERN = /^[A-Z0-9]{4,20}$/;

export const PROMO_CODE_MAX_LENGTH = 20;

/**
 * Generatsiya alifbosi (§7.3 tavsiyasi): `0`/`O` va `1`/`I`
 * yo'q — odam kodni og'zaki aytganda yoki qo'lda yozganda
 * adashmasin.
 */
export const PROMO_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Chegirma summasi — **butun so'm**.
 *
 * PERCENT: `round(price × value / 100)` (§7.1 misoli: 10% × 299 999
 * = 29 999,9 → 30 000). FIXED: narxdan oshmaydi, aks holda yakuniy
 * narx manfiy bo'lib ketardi.
 */
export function discountAmount(
  price: number,
  type: PromoType,
  value: number,
  minFinalAmount: number | null = null,
): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  const raw = type === PromoType.PERCENT ? Math.round((price * value) / 100) : Math.round(value);
  // Narxdan katta chegirma ham, manfiy chegirma ham bo'lmaydi.
  const capped = Math.min(Math.max(raw, 0), price);
  return Math.min(capped, maxDiscountFor(price, minFinalAmount));
}

/**
 * Chegirmaning yuqori chegarasi — "yakuniy narx shundan past
 * tushmasin" qoidasi (qaror, 2026-12-12).
 *
 * **Nega kerak.** Promokod tarifning o'z chegirmasi **ustiga**
 * qo'shiladi: ro'yxatdan o'tgan kuni yillik tarif allaqachon
 * arzonlashgan bo'ladi va ustiga 50% lik kod tushsa, yakuniy narx
 * yarmidan ham pastga tushib ketardi. Chegara bitta noto'g'ri
 * yaratilgan kodning zararini cheklaydi.
 *
 * Narxning o'zi chegaradan past bo'lsa (arzon kitob) chegirma
 * berilmaydi — chegara narxni **oshirmaydi**, shunchaki
 * chegirmani nolga tushiradi.
 */
function maxDiscountFor(price: number, minFinalAmount: number | null): number {
  if (minFinalAmount === null || !Number.isFinite(minFinalAmount) || minFinalAmount <= 0) {
    return price;
  }
  return Math.max(price - Math.round(minFinalAmount), 0);
}

/** Chegirma foizi — ilova ko'rsatish uchun (FIXED da ham hisoblanadi). */
export function discountPercent(price: number, discount: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  return Math.round((discount / price) * 100);
}

export interface PromoStatusInput {
  readonly isActive: boolean;
  readonly validFrom: Date | null;
  readonly validUntil: Date | null;
  readonly maxRedemptions: number | null;
  readonly redemptionsCount: number;
}

/**
 * Ko'rinadigan holat. Tartib muhim: o'chirilgan kod muddati
 * o'tgan bo'lsa ham "O'chirilgan" bo'lib qolishi kerak — admin
 * nima qilgani ko'rinib turishi uchun.
 */
export function promoStatus(promo: PromoStatusInput, now: Date): PromoStatus {
  if (!promo.isActive) return PromoStatus.DISABLED;
  if (promo.validUntil && promo.validUntil.getTime() <= now.getTime()) return PromoStatus.EXPIRED;
  if (promo.maxRedemptions !== null && promo.redemptionsCount >= promo.maxRedemptions) {
    return PromoStatus.EXHAUSTED;
  }
  if (promo.validFrom && promo.validFrom.getTime() > now.getTime()) return PromoStatus.SCHEDULED;
  return PromoStatus.ACTIVE;
}

/**
 * Tasodifiy qism. `randomBytes` chaqiruvchidan keladi — toza
 * funksiya testda aniq baytlar bilan tekshiriladi.
 *
 * Qoldiqli taqsimot (`byte % 32`) **bu yerda xolis**: alifbo
 * uzunligi 32 va 256 ga butun bo'linadi, ya'ni har belgi teng
 * ehtimolga ega.
 */
export function codeFromBytes(bytes: Uint8Array, length: number): string {
  let code = '';
  for (let index = 0; index < length; index += 1) {
    code += PROMO_ALPHABET[bytes[index] % PROMO_ALPHABET.length];
  }
  return code;
}

export interface PromoInput {
  readonly code: string;
  readonly type: PromoType;
  readonly value: number;
  readonly appliesTo: PromoAppliesTo;
  readonly planIds: string[];
  readonly tierCodes: string[];
  readonly validFrom: Date | null;
  readonly validUntil: Date | null;
  readonly maxRedemptions: number | null;
  readonly maxPerUser: number | null;
  readonly minFinalAmount: number | null;
}

/**
 * Maydonlar **orasidagi** qoidalar (§7.1). Bitta joyda, chunki
 * ular yaratish, tahrirlash va ommaviy generatsiyada bir xil.
 *
 * `null` — hammasi joyida; aks holda i18n kaliti.
 */
export function promoInputError(promo: PromoInput): string | null {
  if (!PROMO_CODE_PATTERN.test(promo.code)) return 'promo.invalid_code';

  if (promo.type === PromoType.PERCENT && (promo.value < 1 || promo.value > 100)) {
    return 'promo.invalid_percent';
  }
  if (promo.type === PromoType.FIXED && promo.value < 1) return 'promo.invalid_fixed';

  // `BOOK` da tarif cheklovi ma'nosiz: kitob tarifga tegishli emas.
  if (promo.appliesTo === PromoAppliesTo.BOOK && (promo.planIds.length || promo.tierCodes.length)) {
    return 'promo.book_without_plans';
  }

  if (promo.validFrom && promo.validUntil && promo.validUntil <= promo.validFrom) {
    return 'promo.invalid_period';
  }

  if (
    promo.maxRedemptions !== null &&
    promo.maxPerUser !== null &&
    promo.maxPerUser > promo.maxRedemptions
  ) {
    return 'promo.per_user_over_total';
  }

  if (promo.minFinalAmount !== null && promo.minFinalAmount < 0) {
    return 'promo.invalid_min_final';
  }

  return null;
}

/**
 * Generatsiya chegaralari (§7.3).
 *
 * Minimal uzunlik — 4 (shartnoma shunday). Diqqat: 32 belgilik
 * alifboda 4 belgi ≈ 1 mln variant, `POST /promo-codes/validate`
 * esa mavjud va mavjud bo'lmagan kodni farqlaydi, ya'ni qisqa kod
 * taxmin qilinishi mumkin (global `ThrottlerGuard` tezlikni
 * cheklaydi). Aksiya kodlari uchun standart 8 qoldirilgan; 4 ni
 * tanlash admin qaroriga bog'liq.
 */
export function generateInputError(count: number, prefix: string, length: number): string | null {
  if (count < 1 || count > 1000) return 'promo.invalid_count';
  if (!/^[A-Z0-9]{0,10}$/.test(prefix)) return 'promo.invalid_prefix';
  if (length < 4 || length > 12) return 'promo.invalid_length';
  if (prefix.length + length > PROMO_CODE_MAX_LENGTH) return 'promo.code_too_long';
  return null;
}
