import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionTier } from './subscription-tier.enum';

/**
 * v2 ko'rinish maydonlarining tarifning haqiqiy shartlariga mosligi.
 *
 * Nega kerak: `tier` va `periodMonths` — faqat ko'rinish uchun, kirish
 * huquqini `formats`, muddatni `periodDays` hal qiladi. Ikkisi ajralib
 * qolsa ilova foydalanuvchiga yolg'on va'da beradi — masalan `tier: GOLD`
 * deb ko'rsatib, aslida audio ochilmaydigan tarif sotadi.
 *
 * Qoidalarning qat'iyligi ikki hujjatdan olingan:
 * - `BACKEND_API.md` §3.30 `tier` ni `formats` ga **qat'iy** bog'laydi;
 * - `v2-api/commerce-notifications-support.md` §6.1–6.2 esa admin uchun
 *   yumshoqroq: `tier` — AUDIO bor/yo'qligi bo'yicha, `periodMonths` —
 *   `periodDays` ga **±5 kun** aniqlikda.
 *
 * Ikkalasini qondiradigan o'rta yechim tanlandi: haqiqiy xavf ("Gold"
 * deb ko'rsatilgan tarif audio ochmasligi) to'siladi, lekin faqat-audio
 * tarif yoki 360 kunlik yillik tarif kabi mavjud mahsulotlar bloklanmaydi.
 */

/** `periodMonths` → kutilgan `periodDays` (§6.2: 30 / 90 / 365). */
export const MONTHS_TO_DAYS: Readonly<Record<number, number>> = { 1: 30, 3: 90, 12: 365 };

/** Kun farqiga ruxsat — §6.2 "±5". 360 yoki 366 kunlik yillik tarif o'tadi. */
export const PERIOD_DAYS_TOLERANCE = 5;

export const ALLOWED_PERIOD_MONTHS = Object.keys(MONTHS_TO_DAYS).map(Number);

export interface PlanV2Fields {
  tier?: SubscriptionTier | null;
  periodMonths?: number | null;
}

/** Tarifning o'zgarmaydigan qismi — tekshiruv shunga nisbatan bajariladi. */
export interface PlanConstraints {
  formats: BookFormat[] | null;
  periodDays: number;
}

/** Xatolar ro'yxati; bo'sh bo'lsa hammasi joyida. */
export function validatePlanV2(fields: PlanV2Fields, plan: PlanConstraints): string[] {
  const errors: string[] = [];

  if (fields.tier) {
    const coversAudio = (plan.formats ?? []).includes(BookFormat.AUDIO);
    const shouldCoverAudio = fields.tier === SubscriptionTier.GOLD;

    if (coversAudio !== shouldCoverAudio) {
      errors.push(
        shouldCoverAudio
          ? 'tier: GOLD faqat audio qamraydigan tarif uchun — tarifning formats ' +
              "ro'yxatida AUDIO yo'q. Kirish huquqini formats hal qiladi, avval uni to'g'rilang"
          : 'tier: SILVER audio qamramaydigan tarif uchun — tarifning formats ' +
              "ro'yxatida AUDIO bor. GOLD tanlang yoki formats dan AUDIO ni oling",
      );
    }
  }

  if (fields.periodMonths !== undefined && fields.periodMonths !== null) {
    const expectedDays = MONTHS_TO_DAYS[fields.periodMonths];

    if (expectedDays === undefined) {
      errors.push(
        `periodMonths: ${fields.periodMonths} qabul qilinmaydi. ` +
          `Mumkin bo'lganlari: ${ALLOWED_PERIOD_MONTHS.join(', ')}`,
      );
    } else if (Math.abs(expectedDays - plan.periodDays) > PERIOD_DAYS_TOLERANCE) {
      errors.push(
        `periodMonths: ${fields.periodMonths} oy ≈ ${expectedDays} kun (±${PERIOD_DAYS_TOLERANCE}), ` +
          `tarifning periodDays qiymati esa ${plan.periodDays}`,
      );
    }
  }

  return errors;
}
