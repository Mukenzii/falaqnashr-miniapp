import { DEFAULT_GENERAL_RULES, lateStreakDaysBack, parseGeneralRules } from './general-settings';

describe('parseGeneralRules', () => {
  it('bo‘sh sozlamadan standartni beradi', () => {
    expect(parseGeneralRules(undefined)).toEqual(DEFAULT_GENERAL_RULES);
    expect(parseGeneralRules(null)).toEqual(DEFAULT_GENERAL_RULES);
    expect(parseGeneralRules([])).toEqual(DEFAULT_GENERAL_RULES);
  });

  it('haqiqiy qiymatni oladi', () => {
    expect(parseGeneralRules({ lateEventStreakWindowHours: 24 })).toEqual({
      lateEventStreakWindowHours: 24,
    });
    expect(parseGeneralRules({ lateEventStreakWindowHours: 0 })).toEqual({
      lateEventStreakWindowHours: 0,
    });
  });

  it('yaroqsiz qiymatni standart bilan almashtiradi', () => {
    for (const value of [-1, 169, 1.5, '72', null, NaN]) {
      expect(parseGeneralRules({ lateEventStreakWindowHours: value })).toEqual(
        DEFAULT_GENERAL_RULES,
      );
    }
  });

  it('boshqa maydonlarni e‘tiborsiz qoldiradi', () => {
    expect(parseGeneralRules({ timezone: 'UTC', dayBoundaryTime: '03:00' })).toEqual(
      DEFAULT_GENERAL_RULES,
    );
  });
});

describe('lateStreakDaysBack', () => {
  it('soatni kunga pastga yaxlitlaydi', () => {
    expect(lateStreakDaysBack({ lateEventStreakWindowHours: 72 })).toBe(3);
    expect(lateStreakDaysBack({ lateEventStreakWindowHours: 95 })).toBe(3);
    expect(lateStreakDaysBack({ lateEventStreakWindowHours: 96 })).toBe(4);
  });

  it('kechagi kun har doim ochiq qoladi', () => {
    // Admin oynani yopib qo'ysa ham: yarim tunni kesib o'tgan
    // oraliq jonli oqimda ham kechagi kunga tushadi.
    expect(lateStreakDaysBack({ lateEventStreakWindowHours: 0 })).toBe(1);
    expect(lateStreakDaysBack({ lateEventStreakWindowHours: 23 })).toBe(1);
  });
});
