import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionTier } from './subscription-tier.enum';
import { validatePlanV2 } from './plan-v2.rules';

describe('validatePlanV2', () => {
  const silver = { formats: [BookFormat.EBOOK], periodDays: 30 };
  const gold = { formats: [BookFormat.AUDIO, BookFormat.EBOOK], periodDays: 365 };

  it("mos qiymatlarda xato yo'q", () => {
    expect(validatePlanV2({ tier: SubscriptionTier.SILVER, periodMonths: 1 }, silver)).toEqual([]);
    expect(validatePlanV2({ tier: SubscriptionTier.GOLD, periodMonths: 12 }, gold)).toEqual([]);
  });

  it('maydonlar berilmasa tekshirilmaydi', () => {
    expect(validatePlanV2({}, silver)).toEqual([]);
    expect(validatePlanV2({ tier: null, periodMonths: null }, silver)).toEqual([]);
  });

  describe('tier ↔ formats', () => {
    // Qoida: GOLD ⇔ formats da AUDIO bor. Haqiqiy xavf — "Gold" deb
    // ko'rsatilgan tarif audio ochmasligi; qat'iy to'plam tengligi esa
    // faqat-audio tarifni umuman belgilab bo'lmaydigan qilib qo'yardi.
    it('GOLD deb belgilangan e-kitob tarifi rad etiladi', () => {
      const errors = validatePlanV2({ tier: SubscriptionTier.GOLD }, silver);

      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('GOLD');
      expect(errors[0]).toContain('AUDIO');
    });

    it('SILVER deb belgilangan audio tarifi rad etiladi', () => {
      expect(validatePlanV2({ tier: SubscriptionTier.SILVER }, gold)[0]).toContain('SILVER');
    });

    it('formats tartibi ahamiyatsiz', () => {
      const reversed = { formats: [BookFormat.EBOOK, BookFormat.AUDIO], periodDays: 365 };

      expect(validatePlanV2({ tier: SubscriptionTier.GOLD }, reversed)).toEqual([]);
    });

    it("faqat-audio tarif GOLD bo'la oladi", () => {
      const audioOnly = { formats: [BookFormat.AUDIO], periodDays: 30 };

      expect(validatePlanV2({ tier: SubscriptionTier.GOLD }, audioOnly)).toEqual([]);
      expect(validatePlanV2({ tier: SubscriptionTier.SILVER }, audioOnly)).toHaveLength(1);
    });

    it("formats bo'sh yoki null — audio yo'q, demak SILVER", () => {
      expect(
        validatePlanV2({ tier: SubscriptionTier.SILVER }, { formats: null, periodDays: 30 }),
      ).toEqual([]);
      expect(
        validatePlanV2({ tier: SubscriptionTier.GOLD }, { formats: [], periodDays: 30 }),
      ).toHaveLength(1);
    });
  });

  describe('periodMonths ↔ periodDays', () => {
    it.each([
      [1, 30],
      [3, 90],
      [12, 365],
    ])('%i oy ⇔ %i kun', (months, days) => {
      expect(validatePlanV2({ periodMonths: months }, { formats: null, periodDays: days })).toEqual(
        [],
      );
    });

    // §6.2 "±5": 360 yoki 366 kunlik yillik tarif bloklanmasin.
    it.each([360, 366, 370])('yillik tarif %i kun — qabul qilinadi', (days) => {
      expect(validatePlanV2({ periodMonths: 12 }, { formats: null, periodDays: days })).toEqual([]);
    });

    it.each([359, 371])('yillik tarif %i kun — chegaradan chiqadi', (days) => {
      expect(
        validatePlanV2({ periodMonths: 12 }, { formats: null, periodDays: days }),
      ).toHaveLength(1);
    });

    it('±5 dan chiqsa xato', () => {
      const errors = validatePlanV2({ periodMonths: 3 }, { formats: null, periodDays: 30 });

      expect(errors[0]).toContain('90');
      expect(errors[0]).toContain('30');
    });

    it("ro'yxatda yo'q oy soni rad etiladi", () => {
      expect(validatePlanV2({ periodMonths: 6 }, { formats: null, periodDays: 180 })[0]).toContain(
        '1, 3, 12',
      );
    });
  });

  it('ikkala xato ham birga qaytadi', () => {
    expect(validatePlanV2({ tier: SubscriptionTier.GOLD, periodMonths: 12 }, silver)).toHaveLength(
      2,
    );
  });
});
