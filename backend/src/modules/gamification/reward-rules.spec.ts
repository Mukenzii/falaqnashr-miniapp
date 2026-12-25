import { isGrantable, parseRewardRules } from './reward-rules';

const FREEZE = {
  code: 'FREEZE_1',
  type: 'STREAK_FREEZE',
  title: { uz: 'Seriya muzlatgich × 1' },
  params: { count: 1 },
};
const PROMO = { code: 'PROMO_50', type: 'PROMO_CODE', title: { uz: '50% chegirma' } };

const ROAD_STEP = {
  atAcorns: 300,
  rewardCode: 'FREEZE_1',
  title: { uz: 'Muzlatgich' },
  sortOrder: 1,
};
const STREAK_BOX = {
  streakDays: 7,
  rewardCode: null,
  giftBoxCode: 'STREAK_7_BOX',
  title: { uz: 'Muzlatgich' },
  repeatable: true,
};

const full = (over: Record<string, unknown> = {}) =>
  parseRewardRules({ catalog: [FREEZE, PROMO], road: [ROAD_STEP], streak: [STREAK_BOX], ...over });

describe('parseRewardRules', () => {
  it('sozlama yozilmagan bo‘lsa bo‘sh, rad etilgansiz', () => {
    expect(parseRewardRules(undefined)).toMatchObject({ rejected: 0, road: [], streak: [] });
  });

  it('obyekt bo‘lmasa rad etiladi', () => {
    expect(parseRewardRules([FREEZE]).rejected).toBe(1);
  });

  it('to‘liq hujjatni o‘qiydi', () => {
    const rules = full();
    expect(rules.rejected).toBe(0);
    expect([...rules.catalog.keys()]).toEqual(['FREEZE_1', 'PROMO_50']);
    expect(rules.road).toHaveLength(1);
    expect(rules.streak[0]).toMatchObject({ streakDays: 7, giftBoxCode: 'STREAK_7_BOX' });
  });

  it('katalogdagi takroriy kod — birinchisi qoladi', () => {
    const rules = parseRewardRules({ catalog: [FREEZE, { ...FREEZE, title: { uz: 'Boshqa' } }] });
    expect(rules.rejected).toBe(1);
    expect(rules.catalog.size).toBe(1);
  });

  describe('yo‘l qadami', () => {
    it('katalogda yo‘q kodga ishora qilsa tushirib qoldiriladi', () => {
      // Aks holda ilova sovg'ani ko'rsatar, server esa berishga
      // urinib har safar yiqilardi.
      const rules = full({ road: [{ ...ROAD_STEP, rewardCode: 'YOQ' }] });
      expect(rules.road).toEqual([]);
      expect(rules.rejected).toBe(1);
    });

    it('arxivlangan sovg‘aga ishora qilsa ham ro‘yxatda qoladi', () => {
      // `PROMO_10`/`PROMO_50` hozir ataylab `isActive: false`
      // (§3.11, 2026-10-20). Qadam tushirib qoldirilsa,
      // shartnomadagi "KEYINGI SOVG'A · 1 240 / 1 500" kartasi
      // chiqmas va `app-config` bilan zid bo'lardi. Arxivlangan
      // sovg'a **berish** bosqichida filtrlanadi.
      const rules = parseRewardRules({
        catalog: [{ ...FREEZE, isActive: false }],
        road: [ROAD_STEP],
      });
      expect(rules.road).toHaveLength(1);
      expect(rules.rejected).toBe(0);
    });

    it('nol chegara rad etiladi', () => {
      // Birinchi qadam darhol "olingan" bo'lib, yangi
      // foydalanuvchiga sovg'a berib yuborardi.
      expect(full({ road: [{ ...ROAD_STEP, atAcorns: 0 }] }).road).toEqual([]);
    });

    it('nofaol qadam ro‘yxatga kirmaydi', () => {
      expect(full({ road: [{ ...ROAD_STEP, isActive: false }] }).road).toEqual([]);
    });

    it('chegara bo‘yicha tartiblanadi', () => {
      const rules = full({
        road: [
          { ...ROAD_STEP, atAcorns: 1000 },
          { ...ROAD_STEP, atAcorns: 300 },
        ],
      });
      expect(rules.road.map((step) => step.atAcorns)).toEqual([300, 1000]);
    });
  });

  describe('seriya sovg‘asi', () => {
    it('faqat sovg‘a kodi bilan ham ishlaydi', () => {
      const rules = full({
        streak: [{ streakDays: 30, rewardCode: 'PROMO_50', title: { uz: '50%' } }],
      });
      expect(rules.streak[0]).toMatchObject({ rewardCode: 'PROMO_50', giftBoxCode: null });
    });

    it('ikkalasi birga berilsa rad etiladi', () => {
      // Qaysi biri beriladi — noaniq.
      const rules = full({
        streak: [{ ...STREAK_BOX, rewardCode: 'PROMO_50' }],
      });
      expect(rules.streak).toEqual([]);
      expect(rules.rejected).toBe(1);
    });

    it('arxivlangan kodga ishora qilgan band "faqat quti" ga aylanmaydi', () => {
      // Mavjudlik va faollik alohida tekshiriladi: aks holda
      // xato konfiguratsiya xato emas, boshqa xulq berardi.
      const rules = parseRewardRules({
        catalog: [{ ...FREEZE, isActive: false }],
        streak: [{ ...STREAK_BOX, rewardCode: 'FREEZE_1' }],
      });
      expect(rules.streak).toEqual([]);
    });

    it('katalogda umuman yo‘q kodga ishora qilsa rad etiladi', () => {
      const rules = full({
        streak: [{ streakDays: 30, rewardCode: 'YOQ', title: { uz: 'X' } }],
      });
      expect(rules.streak).toEqual([]);
    });

    it('hech biri berilmasa rad etiladi', () => {
      const rules = full({ streak: [{ ...STREAK_BOX, giftBoxCode: null }] });
      expect(rules.streak).toEqual([]);
    });

    it('kun bo‘yicha tartiblanadi', () => {
      const rules = full({
        streak: [
          { ...STREAK_BOX, streakDays: 100 },
          { ...STREAK_BOX, streakDays: 7 },
        ],
      });
      expect(rules.streak.map((item) => item.streakDays)).toEqual([7, 100]);
    });
  });

  describe('katalog bandi', () => {
    it.each([
      ['kod yo‘q', { ...FREEZE, code: '' }],
      ['nom yo‘q', { ...FREEZE, title: {} }],
      ['noma’lum tur', { ...FREEZE, type: 'MAGIC' }],
      ['kod juda uzun', { ...FREEZE, code: 'X'.repeat(65) }],
    ])('%s — tushirib qoldiriladi', (_name, item) => {
      expect(parseRewardRules({ catalog: [item] }).catalog.size).toBe(0);
    });

    it('standartlarni to‘ldiradi', () => {
      const def = parseRewardRules({ catalog: [FREEZE] }).catalog.get('FREEZE_1')!;
      expect(def).toMatchObject({
        subtitle: null,
        iconUrl: null,
        stockLimit: null,
        isActive: true,
        sortOrder: 0,
      });
    });

    it('arxivlangan ta’rif katalogda qoladi', () => {
      // Berilgan sovg'ani ko'rsatish uchun kerak.
      const rules = parseRewardRules({ catalog: [{ ...FREEZE, isActive: false }] });
      expect(rules.catalog.get('FREEZE_1')?.isActive).toBe(false);
    });
  });

  it('qoidalar matni o‘qiladi, yaroqsizi sanaladi', () => {
    // Admin xatosi jurnalda ko'rinishi kerak — jimgina tushmasin.
    const rules = full({ rules: [{ uz: 'Birinchi' }, {}, 'matn'] });
    expect(rules.rules).toEqual([{ uz: 'Birinchi' }]);
    expect(rules.rejected).toBe(2);
  });

  it('bo‘sh qoidalar har chaqiruvda yangi obyekt', () => {
    // Umumiy `Map`/massiv bo'lsa, biror joydagi mutatsiya butun
    // jarayonga tarqalardi.
    const a = parseRewardRules(undefined);
    const b = parseRewardRules(undefined);
    expect(a.catalog).not.toBe(b.catalog);
    expect(a.road).not.toBe(b.road);
  });
});

describe('isGrantable', () => {
  const def = (over: Record<string, unknown> = {}) =>
    parseRewardRules({ catalog: [{ ...FREEZE, ...over }] }).catalog.get('FREEZE_1');

  it('faol va ruxsat etilgan tur — beriladi', () => {
    expect(isGrantable(def())).toBe(true);
  });

  it('arxivlangan ta’rif berilmaydi', () => {
    expect(isGrantable(def({ isActive: false }))).toBe(false);
  });

  it('`PROMO_CODE` hozircha berilmaydi (§3.11)', () => {
    // Ilova checkout'da `subscribe.amount` ni ko'rsatmaguncha.
    const promo = parseRewardRules({ catalog: [PROMO] }).catalog.get('PROMO_50');
    expect(isGrantable(promo)).toBe(false);
  });

  it('katalogda yo‘q — berilmaydi', () => {
    expect(isGrantable(undefined)).toBe(false);
  });
});

describe('GIFT_BOX zaxira chegarasi', () => {
  it('`stockLimit` bilan berilgan GIFT_BOX rad etiladi', () => {
    // `GIFT_BOX` `user_gifts` ga yoziladi, zaxira sanog'i esa
    // `user_rewards` ni ko'radi — chegara jimgina cheksiz
    // bo'lib qolardi.
    const box = {
      code: 'BOX_R',
      type: 'GIFT_BOX',
      title: { uz: 'Quti' },
      params: { boxCode: 'ROAD_BOX' },
      stockLimit: 100,
    };
    expect(parseRewardRules({ catalog: [box] }).catalog.size).toBe(0);
  });

  it('chegarasiz GIFT_BOX qabul qilinadi', () => {
    const box = {
      code: 'BOX_R',
      type: 'GIFT_BOX',
      title: { uz: 'Quti' },
      params: { boxCode: 'ROAD_BOX' },
    };
    expect(parseRewardRules({ catalog: [box] }).catalog.size).toBe(1);
  });
});
