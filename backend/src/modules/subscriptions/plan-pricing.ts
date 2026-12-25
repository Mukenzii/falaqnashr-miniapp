import { EntityManager, In } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionSource } from './subscription-source.enum';
import { SubscriptionStatus } from './subscription-status.enum';
import { UserSubscription } from './user-subscription.entity';

/**
 * Tarifning **kirish narxi** — ro'yxatdan o'tgandan keyingi qisqa
 * oynada beriladigan narx (taqdimot B4: "3 kun ichida yillik 159 999").
 *
 * Alohida fayl, chunki bir xil qoida ikki joyda kerak va farq qilsa
 * pul noto'g'ri yechiladi:
 *   - `SubscriptionsService` — tariflar ro'yxati va buyurtma summasi;
 *   - `PromoCodesService` — promokod **qaysi narxdan** hisoblanadi
 *     (promokod kirish narxi ustiga qo'shiladi, qaror 2026-12-12).
 */

/** Kirish narxi oynasining yuqori chegarasi — 30 kun. */
export const INTRO_WINDOW_MAX_HOURS = 30 * 24;

export interface IntroOffer {
  readonly price: number;
  /** Shu paytgacha amal qiladi — ilova "X kun Y soatdan keyin tugaydi" deb ko'rsatadi. */
  readonly endsAt: Date;
}

/** Kirish narxini aniqlash uchun foydalanuvchi haqidagi faktlar. */
export interface IntroEligibility {
  /** Ro'yxatdan o'tgan payt — oyna shundan boshlanadi. */
  readonly registeredAt: Date;
  /**
   * Ilgari pulli obuna olganmi. Kirish narxi faqat **birinchi** pulli
   * obunaga: oyna ichida yillikni ikki marta olib, ikkalasini ham
   * arzon narxda ustma-ust qo'yib bo'lmasin.
   */
  readonly hasPaidSubscription: boolean;
}

type PricedPlan = Pick<SubscriptionPlan, 'price' | 'introPrice' | 'introWindowHours'>;

/**
 * Foydalanuvchiga hozir amal qiladigan kirish narxi yoki `null`.
 *
 * `eligibility` `null` — mehmon (token yo'q): oyna hali boshlanmagan,
 * shuning uchun taklif ko'rsatilmaydi. Noto'g'ri sozlangan tarif
 * (kirish narxi asosiy narxdan katta yoki teng) ham `null` beradi —
 * "chegirma" deb qimmatroq narx yechilmasin.
 */
export function introOfferFor(
  plan: PricedPlan,
  eligibility: IntroEligibility | null,
  now: Date,
): IntroOffer | null {
  if (plan.introPrice == null || plan.introWindowHours == null) return null;
  if (plan.introPrice <= 0 || plan.introPrice >= plan.price) return null;
  if (!eligibility || eligibility.hasPaidSubscription) return null;

  const endsAt = new Date(
    eligibility.registeredAt.getTime() + plan.introWindowHours * 60 * 60 * 1000,
  );
  if (now.getTime() >= endsAt.getTime()) return null;

  return { price: plan.introPrice, endsAt };
}

/** Foydalanuvchi hozir to'laydigan narx (promokodsiz). */
export function effectivePlanPrice(
  plan: PricedPlan,
  eligibility: IntroEligibility | null,
  now: Date,
): number {
  return introOfferFor(plan, eligibility, now)?.price ?? plan.price;
}

/**
 * Tarif kirish narxi maydonlarining xatolari (i18n kalitlari).
 *
 * Ikkalasi birga beriladi yoki birga bo'sh: narxsiz oyna yoki
 * oynasiz narx ma'nosiz va adminni chalg'itardi.
 */
export function introOfferErrors(plan: PricedPlan): string[] {
  const hasPrice = plan.introPrice != null;
  const hasWindow = plan.introWindowHours != null;
  if (!hasPrice && !hasWindow) return [];
  if (hasPrice !== hasWindow) return ['subscription.intro_incomplete'];

  const errors: string[] = [];
  if ((plan.introPrice as number) <= 0 || (plan.introPrice as number) >= plan.price) {
    errors.push('subscription.intro_price_invalid');
  }
  const hours = plan.introWindowHours as number;
  if (hours < 1 || hours > INTRO_WINDOW_MAX_HOURS) {
    errors.push('subscription.intro_window_invalid');
  }
  return errors;
}

/**
 * Foydalanuvchi faktlarini bazadan o'qiydi.
 *
 * `EntityManager` oladi: promokod band qilish tranzaksiya ichida
 * ishlaydi va qulfni ushlab turgan so'rov ikkinchi ulanishni kutib
 * qolmasligi kerak.
 *
 * "Pulli obuna" ta'rifi promokodning `firstPurchaseOnly` qoidasi
 * bilan bir xil: sovg'a va sovrin obunalari hisobga olinmaydi.
 */
export async function loadIntroEligibility(
  manager: EntityManager,
  userId: string,
): Promise<IntroEligibility | null> {
  const user = await manager.getRepository(User).findOne({
    where: { id: userId },
    select: { id: true, createdAt: true },
  });
  if (!user) return null;

  const paid = await manager.getRepository(UserSubscription).count({
    where: {
      userId,
      source: SubscriptionSource.PAYMENT,
      status: In([
        SubscriptionStatus.ACTIVE,
        SubscriptionStatus.EXPIRED,
        SubscriptionStatus.CANCELLED,
      ]),
    },
  });

  return { registeredAt: user.createdAt, hasPaidSubscription: paid > 0 };
}
