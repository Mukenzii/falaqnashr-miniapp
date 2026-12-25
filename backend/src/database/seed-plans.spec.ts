import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { validatePlanV2 } from '@modules/subscriptions/plan-v2.rules';
import { ExistingPlan, decidePlanActions } from './seed-plans';

const plan = (over: Partial<ExistingPlan> = {}): ExistingPlan => ({
  tier: null,
  periodMonths: null,
  periodDays: 30,
  price: 30_000,
  formats: [BookFormat.AUDIO, BookFormat.EBOOK],
  badge: null,
  features: null,
  isRecommended: false,
  isActive: true,
  sortOrder: 0,
  ...over,
});

/** Stagingdagi haqiqiy holat (mobil feedback #1.3). */
const STAGING: ExistingPlan[] = [
  plan({ periodDays: 30, price: 30_000 }),
  plan({ periodDays: 365, price: 300_000 }),
];

describe('decidePlanActions', () => {
  describe("bo'sh bazada", () => {
    it('oltita tarif yaratiladi — Silver/Gold × 1/3/12 oy', () => {
      const { adopt, create, skip } = decidePlanActions([]);

      expect(adopt).toHaveLength(0);
      expect(skip).toHaveLength(0);
      expect(create).toHaveLength(6);
      expect(create.map((p) => `${p.tier}:${p.periodMonths}`)).toEqual([
        'SILVER:1',
        'SILVER:3',
        'SILVER:12',
        'GOLD:1',
        'GOLD:3',
        'GOLD:12',
      ]);
    });

    /**
     * `tier` ⇔ `formats` bog'liqligi qat'iy: "Gold" deb ko'rsatilgan
     * tarif audio ochmasligi — foydalanuvchiga yolg'on va'da.
     */
    it("har bir yangi tarif `validatePlanV2` dan o'tadi", () => {
      for (const p of decidePlanActions([]).create) {
        expect(
          validatePlanV2(
            { tier: p.tier, periodMonths: p.periodMonths },
            { formats: p.formats, periodDays: p.periodDays },
          ),
        ).toEqual([]);
      }
    });

    it('Silver audio qamramaydi, Gold qamraydi', () => {
      const { create } = decidePlanActions([]);
      for (const p of create) {
        expect(p.formats.includes(BookFormat.AUDIO)).toBe(p.tier === SubscriptionTier.GOLD);
      }
    });

    it('Silver har doim o‘z Gold juftidan arzon', () => {
      const { create } = decidePlanActions([]);
      for (const months of [1, 3, 12]) {
        const silver = create.find((p) => p.tier === 'SILVER' && p.periodMonths === months)!;
        const gold = create.find((p) => p.tier === 'GOLD' && p.periodMonths === months)!;
        expect(silver.price).toBeLessThan(gold.price);
      }
    });

    it('uzoq muddat bir oyga arzonroq tushadi', () => {
      const { create } = decidePlanActions([]);
      const perMonth = (months: number) => {
        const p = create.find((x) => x.tier === 'GOLD' && x.periodMonths === months)!;
        return p.price / months;
      };
      expect(perMonth(3)).toBeLessThan(perMonth(1));
      expect(perMonth(12)).toBeLessThan(perMonth(3));
    });

    /**
     * `oldPrice` — "ilgari shu narxda edi" degan da'vo: entity undan
     * `discountPercent` ni hisoblaydi va ilova ustiga chizilgan
     * narx bilan chegirma nishonini chizadi. Hech qachon amalda
     * bo'lmagan narxni shunday ko'rsatish chalg'itardi.
     */
    it('`oldPrice` o‘ylab topilmaydi — har doim `null`', () => {
      for (const p of decidePlanActions([]).create) {
        expect(p.oldPrice).toBeNull();
      }
    });

    /** Narx taxminiy — tarif yaratilishi bilan sotilmasligi kerak. */
    it("standart holda tariflar O'CHIRILGAN yaratiladi", () => {
      for (const p of decidePlanActions([]).create) {
        expect(p.isActive).toBe(false);
      }
    });

    it('`activate` ochiq berilsa — faol', () => {
      for (const p of decidePlanActions([], { activate: true }).create) {
        expect(p.isActive).toBe(true);
      }
    });

    it('faqat Gold yillik tavsiya etiladi va nishon oladi', () => {
      const { create } = decidePlanActions([]);
      const recommended = create.filter((p) => p.isRecommended);
      expect(recommended).toHaveLength(1);
      expect(`${recommended[0].tier}:${recommended[0].periodMonths}`).toBe('GOLD:12');
      expect(recommended[0].badge?.uz).toBe('Eng foydali');
      expect(create.filter((p) => p.badge !== null)).toHaveLength(1);
    });
  });

  describe('stagingdagi holat (2 tarif, tier NULL)', () => {
    it('ikkisi qabul qilinadi, to‘rttasi yaratiladi', () => {
      const { adopt, create, skip } = decidePlanActions(STAGING);

      expect(skip).toHaveLength(0);
      expect(adopt).toHaveLength(2);
      expect(create).toHaveLength(4);
      // Ikkisi ham audio qamraydi → GOLD, 30/365 kun → 1/12 oy.
      expect(adopt.map((a) => `${a.tier}:${a.periodMonths}`)).toEqual(['GOLD:1', 'GOLD:12']);
      expect(create.map((p) => `${p.tier}:${p.periodMonths}`)).toEqual([
        'SILVER:1',
        'SILVER:3',
        'SILVER:12',
        'GOLD:3',
      ]);
    });

    /**
     * Narx, nom va muddat — tijorat qarori va admin ularni o'zi
     * qo'ygan. Seed ularga tegsa, prodda ishga tushirilishi
     * xavfli bo'lardi.
     */
    it('qabul qilinganda narx/nom/muddat o‘zgartirilmaydi', () => {
      const { adopt } = decidePlanActions(STAGING);
      for (const patch of adopt) {
        expect(Object.keys(patch).sort()).toEqual(
          expect.arrayContaining(['plan', 'tier', 'periodMonths']),
        );
        expect(patch).not.toHaveProperty('price');
        expect(patch).not.toHaveProperty('name');
        expect(patch).not.toHaveProperty('periodDays');
        expect(patch).not.toHaveProperty('formats');
      }
    });

    it('mavjud Gold oylik narxi tayanch bo‘ladi', () => {
      expect(decidePlanActions(STAGING).goldMonthly).toBe(30_000);
      expect(decidePlanActions([plan({ price: 50_000 })]).goldMonthly).toBe(50_000);
      // Gold oylik topilmasa — zaxira.
      expect(decidePlanActions([]).goldMonthly).toBe(30_000);
    });

    it('bitta mavjud tarif ikki o‘ringa qabul qilinmaydi', () => {
      const { adopt } = decidePlanActions([plan({ periodDays: 30 })]);
      expect(adopt).toHaveLength(1);
      expect(new Set(adopt.map((a) => a.plan)).size).toBe(1);
    });
  });

  describe('idempotentlik', () => {
    const filled: ExistingPlan[] = [
      plan({ tier: SubscriptionTier.SILVER, periodMonths: 1, formats: [BookFormat.EBOOK] }),
      plan({ tier: SubscriptionTier.SILVER, periodMonths: 3, formats: [BookFormat.EBOOK] }),
      plan({ tier: SubscriptionTier.SILVER, periodMonths: 12, formats: [BookFormat.EBOOK] }),
      plan({ tier: SubscriptionTier.GOLD, periodMonths: 1 }),
      plan({ tier: SubscriptionTier.GOLD, periodMonths: 3 }),
      plan({ tier: SubscriptionTier.GOLD, periodMonths: 12 }),
    ];

    it('to‘ldirilgan bazada hech narsa o‘zgarmaydi', () => {
      const { adopt, create, skip } = decidePlanActions(filled);

      expect(adopt).toHaveLength(0);
      expect(create).toHaveLength(0);
      expect(skip).toHaveLength(6);
    });

    it('bitta tarif yetishmasa faqat o‘sha yaratiladi', () => {
      const { adopt, create, skip } = decidePlanActions(
        filled.filter((p) => !(p.tier === 'GOLD' && p.periodMonths === 3)),
      );

      expect(create).toHaveLength(1);
      expect(`${create[0].tier}:${create[0].periodMonths}`).toBe('GOLD:3');
      expect(adopt).toHaveLength(0);
      expect(skip).toHaveLength(5);
    });
  });

  describe('mavjud tarifga nima yozilishi', () => {
    /**
     * `features` ustunining standart qiymati `[]`, demak "bo'sh
     * bo'lsa to'ldiraman" qoidasi amalda **har bir** mavjud
     * tarifga tegardi — 12 ming odam pul to'layotgan tarifga seed
     * skripti marketing va'dasini yozib qo'yardi. `isRecommended`
     * esa ikkinchi "tavsiya" kartasini paydo qilardi.
     */
    it('faqat `tier` va `periodMonths` yoziladi', () => {
      const { adopt } = decidePlanActions([plan()]);

      expect(Object.keys(adopt[0]).sort()).toEqual(['periodMonths', 'plan', 'tier']);
    });

    it('prezentatsiya maydonlariga tegilmaydi', () => {
      const { adopt } = decidePlanActions([plan({ features: [], badge: null })]);

      expect(adopt[0]).not.toHaveProperty('features');
      expect(adopt[0]).not.toHaveProperty('badge');
      expect(adopt[0]).not.toHaveProperty('isRecommended');
    });

    /**
     * `sortOrder` marketing emas, ro'yxatdagi o'rin — aralashgan
     * tartib mobil jamoaga kerak bo'lgan taqqoslash ekranini aynan
     * buzadi. Sinov muhitida to'g'rilanadi, prodda admin o'zi.
     */
    /**
     * `--activate` = "sinov muhiti, katalog ishlatishga yaroqli
     * bo'lsin". Prodda bu flag berilmaydi, ya'ni marketing xatari
     * nolda qoladi.
     */
    it('`--activate` bilan prezentatsiya maydonlari ham to‘ldiriladi', () => {
      const { adopt } = decidePlanActions([plan({ sortOrder: 1 })], { activate: true });

      expect(adopt[0].sortOrder).toBe(20);
      expect(adopt[0].features?.length).toBeGreaterThan(0);
    });

    it('`sortOrder` allaqachon to‘g‘ri bo‘lsa yozilmaydi', () => {
      const { adopt } = decidePlanActions([plan({ sortOrder: 20 })], { activate: true });

      expect(adopt[0]).not.toHaveProperty('sortOrder');
    });

    it('`--activate` bilan ham admin tahriri saqlanadi', () => {
      const { adopt } = decidePlanActions(
        [
          plan({
            badge: { uz: 'Admin nishoni' },
            features: [{ title: { uz: 'Admin afzalligi' }, subtitle: null }],
          }),
        ],
        { activate: true },
      );

      expect(adopt[0]).not.toHaveProperty('badge');
      expect(adopt[0]).not.toHaveProperty('features');
    });
  });

  describe("to'ldirilgan tarif + `--activate`", () => {
    /**
     * Oldingi yurishda qabul qilingan tarif afzalliksiz, bo'sh
     * kartada qolib ketar va keyingi yurish uni "band" deb
     * o'tkazib yuborardi.
     */
    it("bo'sh prezentatsiya maydonlari keyingi yurishda to'ldiriladi", () => {
      const already = plan({
        tier: SubscriptionTier.GOLD,
        periodMonths: 1,
        features: [],
        badge: null,
        sortOrder: 1,
      });
      const { adopt, skip } = decidePlanActions([already], { activate: true });

      expect(skip).toHaveLength(0);
      expect(adopt).toHaveLength(1);
      expect(adopt[0].features?.length).toBeGreaterThan(0);
      expect(adopt[0].sortOrder).toBe(20);
    });

    it("`--activate` bo'lmasa o'tkazib yuboriladi", () => {
      const already = plan({ tier: SubscriptionTier.GOLD, periodMonths: 1, features: [] });
      const { adopt, skip } = decidePlanActions([already]);

      expect(adopt).toHaveLength(0);
      expect(skip).toContain('GOLD 1 oy');
    });

    it("hammasi to'liq bo'lsa `--activate` ham tegmaydi", () => {
      const complete = plan({
        tier: SubscriptionTier.GOLD,
        periodMonths: 1,
        features: [{ title: { uz: 'Bor' }, subtitle: null }],
        badge: { uz: 'Bor' },
        sortOrder: 20,
      });
      const { adopt, skip } = decidePlanActions([complete], { activate: true });

      expect(adopt).toHaveLength(0);
      expect(skip).toContain('GOLD 1 oy');
    });
  });

  describe('arxivlangan tariflar', () => {
    /**
     * `GET /subscriptions/plans` faqat faollarni qaytaradi, ya'ni
     * arxivlangan tarif "band" deb hisoblansa seed "to'ldirildi"
     * deb xabar berar, ilovada esa bo'shliq qolaverardi.
     */
    it("arxivlangan tarif o'rinni egallamaydi", () => {
      const archived = plan({
        tier: SubscriptionTier.GOLD,
        periodMonths: 12,
        isActive: false,
      });
      const { create, skip } = decidePlanActions([archived]);

      expect(skip).not.toContain('GOLD 12 oy');
      expect(create.some((p) => p.tier === 'GOLD' && p.periodMonths === 12)).toBe(true);
    });

    /**
     * Arxivlangan aksiya tarifi qabul qilinib qolsa, haqiqiy
     * sotilayotgan tarif `tier: NULL` bilan qolar va o'rin "band"
     * bo'lgani uchun qayta ishga tushirish ham tuzatmasdi.
     */
    it('arxivlangan tarif qabul qilinmaydi', () => {
      const { adopt, warnings } = decidePlanActions([plan({ isActive: false, periodDays: 30 })]);

      expect(adopt).toHaveLength(0);
      expect(warnings).toHaveLength(0);
    });
  });

  describe('formatlar aynan mos kelishi', () => {
    /**
     * `["AUDIO"]` — hujjatlashgan mahsulot shakli. Faqat audio
     * bitini ko'rsak u GOLD deb qabul qilinar va kartasiga
     * "Cheksiz e-kitoblar" yozilardi, holbuki kirish huquqini
     * `formats` hal qiladi — to'lov qilgan odamga yolg'on va'da.
     */
    it('faqat-audio tarif qabul qilinmaydi va ogohlantirish beradi', () => {
      const audioOnly = plan({ formats: [BookFormat.AUDIO], periodDays: 30 });
      const { adopt, create, warnings } = decidePlanActions([audioOnly]);

      expect(adopt).toHaveLength(0);
      expect(create).toHaveLength(6);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain('AUDIO');
    });

    it("bo'sh formatli tarif ham qabul qilinmaydi", () => {
      const { adopt, warnings } = decidePlanActions([plan({ formats: [] })]);

      expect(adopt).toHaveLength(0);
      expect(warnings).toHaveLength(1);
    });

    it('aynan mos kelgan tarif qabul qilinadi', () => {
      const silver = plan({ formats: [BookFormat.EBOOK], periodDays: 90 });
      const { adopt, warnings } = decidePlanActions([silver]);

      expect(adopt).toHaveLength(1);
      expect(`${adopt[0].tier}:${adopt[0].periodMonths}`).toBe('SILVER:3');
      expect(warnings).toHaveLength(0);
    });

    it('format tartibi ahamiyatsiz', () => {
      const { adopt } = decidePlanActions([
        plan({ formats: [BookFormat.EBOOK, BookFormat.AUDIO], periodDays: 30 }),
      ]);

      expect(adopt).toHaveLength(1);
      expect(adopt[0].tier).toBe('GOLD');
    });
  });

  describe('tayanch narx', () => {
    it("o'chirilgan tarif tayanch bo'lmaydi", () => {
      // O'chirilgan QA tarifi 1 000 so'm — undan hisoblangan
      // yillik narx ham shunga yarasha arzon chiqardi.
      const actions = decidePlanActions([
        plan({ price: 1_000, isActive: false }),
        plan({ price: 40_000, isActive: true }),
      ]);
      expect(actions.goldMonthly).toBe(40_000);
    });

    it('tartib aniq — `sortOrder`, keyin narx', () => {
      const actions = decidePlanActions([
        plan({ price: 50_000, sortOrder: 5 }),
        plan({ price: 35_000, sortOrder: 1 }),
      ]);
      expect(actions.goldMonthly).toBe(35_000);
    });

    /** Narx — pul masalasi, "ehtimol shunday" bilan qo'yilmaydi. */
    it('mantiqiy oraliqdan tashqarida — xato tashlaydi', () => {
      expect(() => decidePlanActions([plan({ price: 1_000 })])).toThrow(/oraliqdan tashqarida/);
      expect(() => decidePlanActions([plan({ price: 5_000_000 })])).toThrow(/oraliqdan tashqarida/);
    });

    it('narx nolga yoki manfiyga aylanmaydi', () => {
      for (const p of decidePlanActions([plan({ price: 5_000 })]).create) {
        expect(p.price).toBeGreaterThan(0);
      }
    });
  });

  describe('muddat mosligi', () => {
    it.each([
      [30, 1],
      [90, 3],
      [365, 12],
      [360, 12],
      [366, 12],
    ])('%i kun → %i oy', (days, months) => {
      const { adopt } = decidePlanActions([plan({ periodDays: days })]);
      expect(adopt[0]?.periodMonths).toBe(months);
    });

    /** Matritsaga tushmaydigan muddat — tegilmaydi, yangi tarif yaratiladi. */
    it('g‘alati muddat qabul qilinmaydi', () => {
      const { adopt, create } = decidePlanActions([plan({ periodDays: 180 })]);

      expect(adopt).toHaveLength(0);
      expect(create).toHaveLength(6);
    });
  });
});
