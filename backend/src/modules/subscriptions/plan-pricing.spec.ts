import { attachIntroOffer } from './public-plan.projection';
import { SubscriptionPlan } from './subscription-plan.entity';
import { effectivePlanPrice, introOfferErrors, introOfferFor } from './plan-pricing';

/** Kirish narxi (B4): "ro'yxatdan o'tgandan 3 kun ichida yillik 159 999". */
describe('Kirish narxi', () => {
  const HOUR = 60 * 60 * 1000;
  const registeredAt = new Date('2026-12-12T09:00:00Z');
  const yearly = { price: 169_999, introPrice: 159_999, introWindowHours: 72 };
  const fresh = { registeredAt, hasPaidSubscription: false };

  it('oyna ichida kirish narxi va tugash payti', () => {
    const now = new Date(registeredAt.getTime() + 24 * HOUR);

    expect(introOfferFor(yearly, fresh, now)).toEqual({
      price: 159_999,
      endsAt: new Date('2026-12-15T09:00:00Z'),
    });
    expect(effectivePlanPrice(yearly, fresh, now)).toBe(159_999);
  });

  it('oyna tugagach asosiy narx', () => {
    const now = new Date(registeredAt.getTime() + 72 * HOUR);

    expect(introOfferFor(yearly, fresh, now)).toBeNull();
    expect(effectivePlanPrice(yearly, fresh, now)).toBe(169_999);
  });

  it('pulli obunasi bor odamga berilmaydi', () => {
    // Oyna ichida yillikni ikki marta arzon olib, ustma-ust qo'yib
    // bo'lmasin.
    const now = new Date(registeredAt.getTime() + HOUR);

    expect(introOfferFor(yearly, { registeredAt, hasPaidSubscription: true }, now)).toBeNull();
  });

  it('mehmonga (token yo‘q) berilmaydi', () => {
    expect(introOfferFor(yearly, null, new Date())).toBeNull();
  });

  it('noto‘g‘ri sozlangan tarif qimmatroq "chegirma" bermaydi', () => {
    // Narx keyin pasaytirilib, kirish narxidan past bo'lib qolsa.
    const broken = { price: 150_000, introPrice: 159_999, introWindowHours: 72 };

    expect(introOfferFor(broken, fresh, registeredAt)).toBeNull();
    expect(effectivePlanPrice(broken, fresh, registeredAt)).toBe(150_000);
  });

  describe('sozlama tekshiruvi', () => {
    it('ikkala maydon birga beriladi', () => {
      expect(
        introOfferErrors({ price: 169_999, introPrice: 159_999, introWindowHours: null }),
      ).toEqual(['subscription.intro_incomplete']);
      expect(
        introOfferErrors({ price: 169_999, introPrice: null, introWindowHours: null }),
      ).toEqual([]);
    });

    it('kirish narxi asosiydan kichik, oyna 1–720 soat', () => {
      expect(
        introOfferErrors({ price: 169_999, introPrice: 169_999, introWindowHours: 72 }),
      ).toContain('subscription.intro_price_invalid');
      expect(
        introOfferErrors({ price: 169_999, introPrice: 159_999, introWindowHours: 721 }),
      ).toContain('subscription.intro_window_invalid');
    });
  });

  describe('ommaviy ro‘yxat', () => {
    const plan = Object.assign(new SubscriptionPlan(), {
      id: 'yillik',
      ...yearly,
      successorPlanId: null,
    });

    it('bazadagi `introPrice` emas, shu foydalanuvchiniki chiqadi', () => {
      // Oynasi o'tgan odamga 159 999 ko'rsatilsa, to'lovda boshqa narx
      // chiqib qolardi.
      const late = new Date(registeredAt.getTime() + 100 * HOUR);
      const [out] = attachIntroOffer([plan], fresh, late);

      expect(out.introPrice).toBeNull();
      expect((out as any).introEndsAt).toBeNull();
    });

    it('adminka maydonlari ilovaga chiqmaydi', () => {
      const [out] = attachIntroOffer([plan], fresh, registeredAt);

      expect(out).not.toHaveProperty('introWindowHours');
      expect(out).not.toHaveProperty('successorPlanId');
      expect(out.introPrice).toBe(159_999);
    });
  });
});
