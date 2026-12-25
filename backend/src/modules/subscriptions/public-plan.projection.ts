import { LocalizedText } from '@common/localization';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SUBSCRIPTION_DEFAULT } from '@modules/settings/defaults/subscription.defaults';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionTier } from './subscription-tier.enum';
import { MONTHS_TO_DAYS, PERIOD_DAYS_TOLERANCE } from './plan-v2.rules';
import { IntroEligibility, introOfferFor } from './plan-pricing';

/**
 * `GET /subscriptions/plans` ga qo'shiladigan darajaga xos maydonlar
 * (`commerce-notifications-support.md` §6.3).
 *
 * Nega tarifga embed qilinadi: `tierName`, `tagline` va `comparison`
 * **tarifning** maydoni emas, `subscription.tiers` sozlamasining
 * maydoni (§2.24). Ilova esa ularni tarif kartasida ko'rsatadi,
 * ya'ni ikkita so'rov qilib o'zi birlashtirishi kerak bo'lardi —
 * va `tier` bo'yicha moslashtirish mantig'i ilovada takrorlanardi.
 */
export interface PublicPlanExtras {
  tierName: LocalizedText | null;
  tagline: LocalizedText | null;
  /** `{ [satr kodi]: shu darajada bormi }` — §6.3. */
  comparison: Record<string, boolean>;
  /** `round(price / periodMonths)`; oy soni aniqlanmasa `null`. */
  pricePerMonth: number | null;
}

export type PublicPlan = SubscriptionPlan & PublicPlanExtras;

/**
 * Ommaviy ro'yxatdagi kirish narxi — **shu foydalanuvchiga** (B4).
 *
 * Bazadagi `introPrice` tarifning sozlamasi, ilovaga esa "sizga hozir
 * amal qiladigan narx" kerak: oyna o'tgan yoki allaqachon obuna olgan
 * odamga 159 999 ko'rsatilsa, to'lovda boshqa narx chiqib qolardi.
 * Shuning uchun maydon foydalanuvchiga qarab **almashtiriladi**.
 *
 * `introWindowHours` va `successorPlanId` — adminka sozlamasi,
 * ilovaga keraksiz, olib tashlanadi.
 */
export function attachIntroOffer<T extends SubscriptionPlan>(
  plans: readonly T[],
  eligibility: IntroEligibility | null,
  now: Date,
): T[] {
  return plans.map((plan) => {
    const offer = introOfferFor(plan, eligibility, now);
    const out = Object.assign(Object.create(Object.getPrototypeOf(plan)), plan, {
      introPrice: offer?.price ?? null,
      introEndsAt: offer?.endsAt ?? null,
    });
    delete out.introWindowHours;
    delete out.successorPlanId;
    return out as T;
  });
}

/** Sozlamadan o'qiladigan daraja ta'rifi. */
interface TierDef {
  code: string;
  name: LocalizedText;
  tagline: LocalizedText;
}

interface ComparisonRowDef {
  code: string;
  silver: boolean;
  gold: boolean;
}

/**
 * Tarifga darajaga xos maydonlarni qo'shadi.
 *
 * **Toza funksiya**: sozlama allaqachon o'qilgan holda beriladi,
 * shuning uchun bitta ro'yxat uchun bitta sozlama so'rovi bo'ladi
 * va mantiq testda bazasiz sinaladi.
 */
export function attachPlanTierInfo(
  plans: readonly SubscriptionPlan[],
  rawSettings: unknown,
): PublicPlan[] {
  const { tiers, comparison } = readTierSettings(rawSettings);
  const byCode = new Map(tiers.map((tier) => [tier.code, tier]));

  return plans.map((plan) => {
    // `tier` saqlanmagan bo'lsa — **ilovadagi taxmin bilan bir xil**
    // fallback (§6.3): `formats` → daraja, `periodDays` → oy. Shu
    // bilan to'ldirilmagan eski tarif ham bo'sh karta bermaydi.
    const tier = plan.tier ?? inferTier(plan.formats);
    const periodMonths = plan.periodMonths ?? inferMonths(plan.periodDays);
    const def = byCode.get(tier);

    return Object.assign(Object.create(Object.getPrototypeOf(plan)), plan, {
      tierName: def?.name ?? null,
      tagline: def?.tagline ?? null,
      comparison: Object.fromEntries(
        comparison.map((row) => [row.code, tier === SubscriptionTier.GOLD ? row.gold : row.silver]),
      ),
      pricePerMonth: periodMonths ? Math.round(plan.price / periodMonths) : null,
    }) as PublicPlan;
  });
}

/**
 * Sozlamani o'qiydi; buzuq yoki yo'q bo'lsa standartga tushadi.
 *
 * Qattiq tekshirilmaydi, lekin **jimgina bo'sh qaytarmaydi**: ilova
 * uchun `comparison` bo'sh bo'lishi "hamma narsa yo'q" degani bilan
 * bir xil ko'rinardi.
 */
function readTierSettings(raw: unknown): {
  tiers: TierDef[];
  comparison: ComparisonRowDef[];
} {
  const source = (raw ?? {}) as Record<string, unknown>;
  const tiers = asArray(source.tiers).filter(isTierDef);
  const comparison = asArray(source.comparison).filter(isComparisonRow);

  return {
    tiers: tiers.length ? tiers : (SUBSCRIPTION_DEFAULT.tiers as unknown as TierDef[]),
    comparison: comparison.length
      ? comparison
      : (SUBSCRIPTION_DEFAULT.comparison as unknown as ComparisonRowDef[]),
  };
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function isTierDef(value: unknown): value is TierDef {
  const row = value as TierDef | null;
  return typeof row?.code === 'string' && typeof row.name === 'object' && row.name !== null;
}

function isComparisonRow(value: unknown): value is ComparisonRowDef {
  const row = value as ComparisonRowDef | null;
  return (
    typeof row?.code === 'string' &&
    typeof row.silver === 'boolean' &&
    typeof row.gold === 'boolean'
  );
}

/**
 * `formats` → daraja.
 *
 * Audio qamralsa Gold. Bu **ko'rsatish uchun taxmin**, kirish
 * huquqiga ta'siri yo'q — uni `formats` hal qiladi.
 */
function inferTier(formats: BookFormat[] | null): SubscriptionTier {
  // Bo'sh `formats` — "ikkalasi" degani (`resolveFormats`), ya'ni Gold.
  if (!formats?.length) {
    return SubscriptionTier.GOLD;
  }
  return formats.includes(BookFormat.AUDIO) ? SubscriptionTier.GOLD : SubscriptionTier.SILVER;
}

/** `periodDays` → oy soni (`plan-v2.rules.ts` dagi bilan bir xil aniqlik). */
function inferMonths(periodDays: number): number | null {
  for (const [months, expected] of Object.entries(MONTHS_TO_DAYS)) {
    if (Math.abs(periodDays - expected) <= PERIOD_DAYS_TOLERANCE) {
      return Number(months);
    }
  }
  return null;
}
