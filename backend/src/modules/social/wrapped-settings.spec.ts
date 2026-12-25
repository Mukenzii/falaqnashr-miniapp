import {
  DEFAULT_WRAPPED_RULES,
  WRAPPED_CARDS,
  isWindowOpen,
  parseWrappedRules,
} from './wrapped-settings';

describe('parseWrappedRules', () => {
  it("sozlama yo'q bo'lsa standart", () => {
    expect(parseWrappedRules(undefined)).toEqual(DEFAULT_WRAPPED_RULES);
  });

  it("standartdan nusxa — chaqiruvchi o'zgartirsa keyingisi buzilmaydi", () => {
    const first = parseWrappedRules(undefined);
    first.cards.push('YANGI');

    expect(parseWrappedRules(undefined).cards).toHaveLength(WRAPPED_CARDS.length);
  });

  it('teskari oyna qabul qilinmaydi', () => {
    const rules = parseWrappedRules({
      availableFrom: '2027-01-31',
      availableUntil: '2026-12-20',
    });

    expect(rules.availableFrom).toBe(DEFAULT_WRAPPED_RULES.availableFrom);
    expect(rules.availableUntil).toBe(DEFAULT_WRAPPED_RULES.availableUntil);
  });

  it("mavjud bo'lmagan sana rad etiladi", () => {
    const rules = parseWrappedRules({ availableFrom: '2026-02-31', availableUntil: '2027-01-31' });

    expect(rules.availableFrom).toBe(DEFAULT_WRAPPED_RULES.availableFrom);
  });

  it("o'chirilgan kartalar ro'yxatdan chiqadi, tartib saqlanadi", () => {
    const rules = parseWrappedRules({
      cards: [
        { code: 'HOURS', isEnabled: true },
        { code: 'BOOKS', isEnabled: false },
        { code: 'TOP_PERCENT', isEnabled: true },
      ],
    });

    expect(rules.cards).toEqual(['HOURS', 'TOP_PERCENT']);
  });

  it("noma'lum va takroriy karta e'tiborsiz", () => {
    const rules = parseWrappedRules({
      cards: [
        { code: 'YANGI', isEnabled: true },
        { code: 'HOURS', isEnabled: true },
        { code: 'HOURS', isEnabled: true },
      ],
    });

    expect(rules.cards).toEqual(['HOURS']);
  });

  it("hech bir karta yoqilmasa bo'sh ro'yxat", () => {
    // `app-config` ham shunday qiladi — ikkisi ajralmasin.
    expect(parseWrappedRules({ cards: [{ code: 'HOURS', isEnabled: false }] }).cards).toEqual([]);
  });

  it('kartalar massivi berilmasa standart qoladi', () => {
    expect(parseWrappedRules({ year: 2027 }).cards).toEqual([...WRAPPED_CARDS]);
  });

  it('yil va eng kam faollik chegaralari', () => {
    expect(parseWrappedRules({ year: 1999 }).year).toBe(DEFAULT_WRAPPED_RULES.year);
    expect(parseWrappedRules({ year: 2027 }).year).toBe(2027);
    expect(parseWrappedRules({ minActivityMinutes: -1 }).minActivityMinutes).toBe(60);
    expect(parseWrappedRules({ minActivityMinutes: 0 }).minActivityMinutes).toBe(0);
  });

  it("`maxTopPercent` 1..100 oralig'ida", () => {
    expect(parseWrappedRules({}).maxTopPercent).toBe(50);
    expect(parseWrappedRules({ maxTopPercent: 30 }).maxTopPercent).toBe(30);
    // Chegaradan tashqari qiymat standartni buzmaydi: 0 bo'lsa karta
    // hech qachon chiqmasdi, 101 ma'nosiz.
    expect(parseWrappedRules({ maxTopPercent: 0 }).maxTopPercent).toBe(50);
    expect(parseWrappedRules({ maxTopPercent: 101 }).maxTopPercent).toBe(50);
    expect(parseWrappedRules({ maxTopPercent: 12.5 }).maxTopPercent).toBe(50);
  });

  it('`uz` siz matn qabul qilinmaydi', () => {
    const rules = parseWrappedRules({ texts: { title: { ru: 'Итоги' } } });

    expect(rules.texts.title).toEqual(DEFAULT_WRAPPED_RULES.texts.title);
  });
});

describe('isWindowOpen', () => {
  const rules = parseWrappedRules(undefined);

  it('oyna ichida ochiq', () => {
    expect(isWindowOpen(rules, new Date('2026-12-25T10:00:00Z'))).toBe(true);
    // Chegaralar ham kiradi.
    expect(isWindowOpen(rules, new Date('2026-12-20T05:00:00Z'))).toBe(true);
    expect(isWindowOpen(rules, new Date('2027-01-31T10:00:00Z'))).toBe(true);
  });

  it('oynadan tashqarida yopiq', () => {
    expect(isWindowOpen(rules, new Date('2026-12-19T10:00:00Z'))).toBe(false);
    expect(isWindowOpen(rules, new Date('2027-02-01T10:00:00Z'))).toBe(false);
  });

  it('Toshkent vaqti bilan: UTC kechasi allaqachon ertangi kun', () => {
    // 19-dekabr 20:00 UTC = 20-dekabr 01:00 Toshkent.
    expect(isWindowOpen(rules, new Date('2026-12-19T20:00:00Z'))).toBe(true);
  });
});
