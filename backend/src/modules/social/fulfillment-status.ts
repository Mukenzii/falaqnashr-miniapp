import { FulfillmentStatus, ShippingInfo } from './fulfillment.entity';

/**
 * Ruxsat etilgan o'tishlar (social.md §9.2).
 *
 * `DELIVERED` va `CANCELLED` — yakuniy, ulardan chiqish yo'li
 * yo'q: sovg'a yetkazilgan yoki bekor qilingan, orqaga qaytarish
 * esa foydalanuvchida bor narsani qaytarib olishni anglatardi.
 */
const TRANSITIONS: Readonly<Record<FulfillmentStatus, readonly FulfillmentStatus[]>> = {
  [FulfillmentStatus.PENDING_CLAIM]: [
    FulfillmentStatus.PENDING_FULFILLMENT,
    FulfillmentStatus.CANCELLED,
  ],
  [FulfillmentStatus.PENDING_FULFILLMENT]: [
    FulfillmentStatus.SHIPPED,
    FulfillmentStatus.DELIVERED,
    FulfillmentStatus.CANCELLED,
  ],
  [FulfillmentStatus.SHIPPED]: [FulfillmentStatus.DELIVERED, FulfillmentStatus.CANCELLED],
  [FulfillmentStatus.FAILED]: [FulfillmentStatus.DELIVERED, FulfillmentStatus.CANCELLED],
  [FulfillmentStatus.DELIVERED]: [],
  [FulfillmentStatus.CANCELLED]: [],
};

/**
 * Manzil tahrirlanishi mumkin bo'lgan holatlar.
 *
 * Yetkazilgan yoki bekor qilingan jo'natmaning manzili
 * **o'zgarmaydi**: u haqiqatan qayerga ketganining yagona
 * yozuvi.
 */
export const SHIPPING_EDITABLE: readonly FulfillmentStatus[] = [
  FulfillmentStatus.PENDING_CLAIM,
  FulfillmentStatus.PENDING_FULFILLMENT,
  FulfillmentStatus.SHIPPED,
];

/**
 * Manzil to'liq bo'lishi shart bo'lgan holatlar.
 *
 * Nafaqat `PENDING_FULFILLMENT`: navbat yozuvlari skaner
 * tomonidan **shu holatda yaratiladi**, ya'ni "unga o'tish"
 * hech qachon bo'lmaydi. Tekshiruv faqat o'tishga bog'langanda
 * tovar manzilsiz jo'natilib ketardi.
 */
export const SHIPPING_REQUIRED: readonly FulfillmentStatus[] = [
  FulfillmentStatus.PENDING_FULFILLMENT,
  FulfillmentStatus.SHIPPED,
  FulfillmentStatus.DELIVERED,
];

export function canTransition(from: FulfillmentStatus, to: FulfillmentStatus): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}

/** Sabab majburiy bo'lgan o'tishlar (§9.2). */
export function needsReason(to: FulfillmentStatus): boolean {
  return to === FulfillmentStatus.CANCELLED;
}

/** `+998XXXXXXXXX`. */
const PHONE = /^\+998\d{9}$/;

/**
 * Manzilni tekshiradi; xatolar ro'yxati bo'sh bo'lsa — joyida.
 *
 * `requiresAddress: false` (masalan "Muallif bilan uchrashuv")
 * da viloyat va manzil shart emas: operator telefon orqali
 * bog'lanadi.
 */
export function validateShipping(
  shipping: ShippingInfo | null | undefined,
  requiresAddress: boolean,
  /**
   * Tanlanishi mumkin bo'lgan viloyat kodlari (`regions`
   * sozlamasidan, faqat faollari).
   *
   * Ro'yxat **parametr**: ilgari kodda qattiq yozilgan nomlar
   * bilan solishtirilardi, ya'ni admin ro'yxatni o'zgartirsa
   * backend eski nomlarni talab qilib turardi.
   */
  regionCodes: ReadonlySet<string> = new Set(),
): string[] {
  if (!shipping) return ['shipping: manzil kiritilmagan'];

  const errors: string[] = [];
  if (!shipping.fullName?.trim()) errors.push('shipping.fullName: ism kiritilmagan');
  if (!PHONE.test(shipping.phone ?? '')) {
    errors.push('shipping.phone: `+998XXXXXXXXX` ko‘rinishida bo‘lishi kerak');
  }

  if (requiresAddress) {
    if (!shipping.regionCode || !regionCodes.has(shipping.regionCode)) {
      errors.push('shipping.regionCode: viloyat ro‘yxatdan tanlanishi kerak');
    }
    if (!shipping.address?.trim()) errors.push('shipping.address: manzil kiritilmagan');
  }
  return errors;
}
