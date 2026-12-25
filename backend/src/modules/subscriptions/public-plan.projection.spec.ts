import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SUBSCRIPTION_DEFAULT } from '@modules/settings/defaults/subscription.defaults';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionTier } from './subscription-tier.enum';
import { attachPlanTierInfo } from './public-plan.projection';

const plan = (over: Partial<SubscriptionPlan> = {}): SubscriptionPlan =>
  Object.assign(new SubscriptionPlan(), {
    id: 'p-1',
    name: { uz: 'Tarif' },
    price: 60_000,
    periodDays: 90,
    formats: [BookFormat.EBOOK],
    tier: SubscriptionTier.SILVER,
    periodMonths: 3,
    ...over,
  });

describe('attachPlanTierInfo', () => {
  it("sozlamadan `tierName` va `tagline` qo'shadi", () => {
    const [out] = attachPlanTierInfo([plan()], SUBSCRIPTION_DEFAULT);

    expect(out.tierName?.uz).toBe('Silver');
    expect(out.tagline).not.toBeNull();
  });

  /** `comparison` = `{ [kod]: shu darajada bormi }` (§6.3). */
  it('taqqoslashni darajaga qarab tekislaydi', () => {
    const [silver] = attachPlanTierInfo([plan()], SUBSCRIPTION_DEFAULT);
    const [gold] = attachPlanTierInfo(
      [plan({ tier: SubscriptionTier.GOLD, formats: [BookFormat.EBOOK, BookFormat.AUDIO] })],
      SUBSCRIPTION_DEFAULT,
    );

    const row = SUBSCRIPTION_DEFAULT.comparison.find((r) => !r.silver && r.gold);
    expect(row).toBeDefined();
    expect(silver.comparison[row!.code]).toBe(false);
    expect(gold.comparison[row!.code]).toBe(true);
    // Har bir satr javobda bor.
    expect(Object.keys(silver.comparison)).toHaveLength(SUBSCRIPTION_DEFAULT.comparison.length);
  });

  it('`pricePerMonth` oyga bo‘lingan narx', () => {
    const [out] = attachPlanTierInfo(
      [plan({ price: 60_000, periodMonths: 3 })],
      SUBSCRIPTION_DEFAULT,
    );
    expect(out.pricePerMonth).toBe(20_000);
  });

  describe("to'ldirilmagan tarif (fallback)", () => {
    /**
     * Fallback **ilovadagi taxmin bilan bir xil** (§6.3), aks holda
     * eski tarif bo'sh karta berardi.
     */
    it('`tier` yo‘q bo‘lsa `formats` dan taxmin qilinadi', () => {
      const [ebook] = attachPlanTierInfo(
        [plan({ tier: null, formats: [BookFormat.EBOOK] })],
        SUBSCRIPTION_DEFAULT,
      );
      const [both] = attachPlanTierInfo(
        [plan({ tier: null, formats: [BookFormat.EBOOK, BookFormat.AUDIO] })],
        SUBSCRIPTION_DEFAULT,
      );

      expect(ebook.tierName?.uz).toBe('Silver');
      expect(both.tierName?.uz).toBe('Gold');
    });

    /** Bo'sh `formats` = "ikkalasi" (`resolveFormats`), ya'ni Gold. */
    it("bo'sh `formats` Gold deb qaraladi", () => {
      const [out] = attachPlanTierInfo([plan({ tier: null, formats: [] })], SUBSCRIPTION_DEFAULT);
      expect(out.tierName?.uz).toBe('Gold');
    });

    it('`periodMonths` yo‘q bo‘lsa `periodDays` dan', () => {
      const [out] = attachPlanTierInfo(
        [plan({ periodMonths: null, periodDays: 365, price: 240_000 })],
        SUBSCRIPTION_DEFAULT,
      );
      expect(out.pricePerMonth).toBe(20_000);
    });

    it("g'alati muddatda `pricePerMonth` — `null`", () => {
      const [out] = attachPlanTierInfo(
        [plan({ periodMonths: null, periodDays: 180 })],
        SUBSCRIPTION_DEFAULT,
      );
      expect(out.pricePerMonth).toBeNull();
    });
  });

  describe('sozlama buzuq bo‘lsa', () => {
    it.each([null, undefined, {}, { tiers: 'buzuq', comparison: 5 }, { tiers: [] }])(
      '%p → standartga tushadi',
      (raw) => {
        const [out] = attachPlanTierInfo([plan()], raw);

        expect(out.tierName?.uz).toBe('Silver');
        expect(Object.keys(out.comparison).length).toBeGreaterThan(0);
      },
    );

    it('noma‘lum daraja kodida `tierName` — `null`, lekin taqqoslash bor', () => {
      const [out] = attachPlanTierInfo([plan()], {
        tiers: [{ code: 'BRONZE', name: { uz: 'Bronze' }, tagline: { uz: '—' } }],
        comparison: SUBSCRIPTION_DEFAULT.comparison,
      });

      expect(out.tierName).toBeNull();
      expect(Object.keys(out.comparison).length).toBeGreaterThan(0);
    });
  });

  it('tarifning mavjud maydonlari saqlanadi', () => {
    const [out] = attachPlanTierInfo([plan({ price: 99_000 })], SUBSCRIPTION_DEFAULT);

    expect(out.id).toBe('p-1');
    expect(out.price).toBe(99_000);
    expect(out.formats).toEqual([BookFormat.EBOOK]);
  });

  /**
   * `discountPercent` entity hooklari bilan hisoblanadi, ya'ni
   * nusxa olishda prototip saqlanishi kerak.
   */
  it('entity prototipi saqlanadi (hooklar ishlashi uchun)', () => {
    const [out] = attachPlanTierInfo([plan()], SUBSCRIPTION_DEFAULT);

    expect(typeof out.computeDiscountPercent).toBe('function');
  });

  it('bo‘sh ro‘yxatda bo‘sh qaytadi', () => {
    expect(attachPlanTierInfo([], SUBSCRIPTION_DEFAULT)).toEqual([]);
  });
});
