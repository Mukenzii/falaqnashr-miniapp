import { conditionTime, parseBadgeRules } from './badge-rules';

const VALID = {
  code: 'STREAK_7',
  name: { uz: '7 kun' },
  description: { uz: '7 kunlik seriya' },
  icon: 'flame',
  style: 'GOLD',
  awardType: 'AUTO',
  conditionType: 'STREAK_DAYS',
  conditionParams: {},
  target: 7,
  rewardAcorns: 20,
  sortOrder: 3,
};

describe('parseBadgeRules', () => {
  it('to‘g‘ri nishonni qabul qiladi va standartlarni to‘ldiradi', () => {
    const { badges, rejected } = parseBadgeRules([VALID]);
    expect(rejected).toBe(0);
    expect(badges[0]).toMatchObject({
      code: 'STREAK_7',
      target: 7,
      rewardAcorns: 20,
      showProgressWhenLocked: true,
      isHidden: false,
      isActive: true,
      iconUrl: null,
    });
  });

  it('sozlama yozilmagan bo‘lsa bo‘sh ro‘yxat, rad etilgansiz', () => {
    expect(parseBadgeRules(undefined)).toEqual({ badges: [], rejected: 0 });
  });

  it('massiv bo‘lmasa rad etiladi', () => {
    expect(parseBadgeRules({ code: 'X' })).toEqual({ badges: [], rejected: 1 });
  });

  it('bitta buzuq nishon qolganlarini yo‘qotmaydi', () => {
    // `levels` dan farqli: nishonlar bir-biridan mustaqil.
    const { badges, rejected } = parseBadgeRules([VALID, { code: 'BROKEN' }]);
    expect(rejected).toBe(1);
    expect(badges.map((badge) => badge.code)).toEqual(['STREAK_7']);
  });

  it.each([
    ['kod yo‘q', { ...VALID, code: '' }],
    ['nom yo‘q', { ...VALID, name: {} }],
    ['ta’rif yo‘q', { ...VALID, description: null }],
    ['noma’lum shart', { ...VALID, conditionType: 'MAGIC' }],
    ['maqsad nol', { ...VALID, target: 0 }],
    ['maqsad butun emas', { ...VALID, target: 2.5 }],
  ])('%s — tushirib qoldiriladi', (_name, raw) => {
    expect(parseBadgeRules([raw])).toEqual({ badges: [], rejected: 1 });
  });

  it('takroriy kod — birinchisi qoladi', () => {
    const { badges, rejected } = parseBadgeRules([VALID, { ...VALID, target: 99 }]);
    expect(rejected).toBe(1);
    expect(badges).toHaveLength(1);
    expect(badges[0].target).toBe(7);
  });

  it('sortOrder bo‘yicha tartiblanadi', () => {
    const { badges } = parseBadgeRules([
      { ...VALID, code: 'B', sortOrder: 2 },
      { ...VALID, code: 'A', sortOrder: 1 },
    ]);
    expect(badges.map((badge) => badge.code)).toEqual(['A', 'B']);
  });

  it('noma’lum ikonka null bo‘ladi — ilova kalitni topa olmasdi', () => {
    expect(parseBadgeRules([{ ...VALID, icon: 'unicorn' }]).badges[0].icon).toBeNull();
  });

  it('style faqat GOLD yoki BLUE', () => {
    expect(parseBadgeRules([{ ...VALID, style: 'LOCKED' }]).badges[0].style).toBe('GOLD');
    expect(parseBadgeRules([{ ...VALID, style: 'BLUE' }]).badges[0].style).toBe('BLUE');
  });

  it('nol mukofot yaroqli, manfiysi nolga keltiriladi', () => {
    expect(parseBadgeRules([{ ...VALID, rewardAcorns: 0 }]).badges[0].rewardAcorns).toBe(0);
    expect(parseBadgeRules([{ ...VALID, rewardAcorns: -5 }]).badges[0].rewardAcorns).toBe(0);
  });

  it('PRIZE nishoni yashirin va progresssiz bo‘la oladi', () => {
    const { badges } = parseBadgeRules([
      { ...VALID, awardType: 'PRIZE', isHidden: true, showProgressWhenLocked: false },
    ]);
    expect(badges[0]).toMatchObject({
      awardType: 'PRIZE',
      isHidden: true,
      showProgressWhenLocked: false,
    });
  });
});

describe('conditionTime', () => {
  it.each([
    ['22:00', '22:00'],
    ['07:00', '07:00'],
    ['00:00', '00:00'],
    ['23:59', '23:59'],
  ])('%s qabul qilinadi', (input, expected) => {
    expect(conditionTime({ time: input })).toBe(expected);
  });

  it.each([['24:00'], ['7:00'], ['22:60'], ['kech'], ['']])('%s rad etiladi', (input) => {
    expect(conditionTime({ time: input })).toBeNull();
  });

  it('parametr yo‘q bo‘lsa null', () => {
    expect(conditionTime({})).toBeNull();
  });
});
