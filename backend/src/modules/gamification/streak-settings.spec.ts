import { DEFAULT_STREAK_RULES, parseStreakRules } from './streak-settings';

describe('parseStreakRules', () => {
  it("sozlama bo'lmasa standart qoidalar", () => {
    expect(parseStreakRules(null)).toEqual(DEFAULT_STREAK_RULES);
    expect(parseStreakRules([])).toEqual(DEFAULT_STREAK_RULES);
    expect(parseStreakRules('matn')).toEqual(DEFAULT_STREAK_RULES);
  });

  it('qiymatlarni o‘qiydi', () => {
    const rules = parseStreakRules({
      dayCountsWhen: 'ANY_ACTIVITY',
      freezeGrantWeekday: 'FRI',
      freezeGrantAmount: 2,
      freezeMaxStored: 5,
      freezeAutoUse: false,
      frozenDayExtendsStreak: true,
      calendarMonthsBack: 24,
    });

    expect(rules.dayCountsWhen).toBe('ANY_ACTIVITY');
    expect(rules.freezeGrantWeekday).toBe('FRI');
    expect(rules.freezeGrantAmount).toBe(2);
    expect(rules.freezeMaxStored).toBe(5);
    expect(rules.freezeAutoUse).toBe(false);
    expect(rules.frozenDayExtendsStreak).toBe(true);
    expect(rules.calendarMonthsBack).toBe(24);
  });

  it('enum bo‘lmagan qiymat standart bilan almashadi', () => {
    const rules = parseStreakRules({ dayCountsWhen: 'HAR_KUNI', freezeGrantWeekday: 'DUSHANBA' });

    expect(rules.dayCountsWhen).toBe('GOAL_MET');
    expect(rules.freezeGrantWeekday).toBe('MON');
  });

  it('NONE — muzlatgich berilmaydi', () => {
    expect(parseStreakRules({ freezeGrantWeekday: 'NONE' }).freezeGrantWeekday).toBe('NONE');
  });

  it('oraliqdan chiqqan va kasr qiymat rad etiladi', () => {
    const rules = parseStreakRules({
      freezeGrantAmount: 99,
      freezeMaxStored: 0.5,
      calendarMonthsBack: 0,
    });

    expect(rules.freezeGrantAmount).toBe(DEFAULT_STREAK_RULES.freezeGrantAmount);
    expect(rules.freezeMaxStored).toBe(DEFAULT_STREAK_RULES.freezeMaxStored);
    expect(rules.calendarMonthsBack).toBe(DEFAULT_STREAK_RULES.calendarMonthsBack);
  });

  it('berish miqdori zaxira chegarasidan oshmaydi', () => {
    // Aks holda har dushanba berilgani jimgina yo'qolib, admin
    // sababini tushunmasdi.
    const rules = parseStreakRules({ freezeGrantAmount: 3, freezeMaxStored: 1 });

    expect(rules.freezeGrantAmount).toBe(1);
  });

  it('standart obyekt mutatsiya qilinmaydi', () => {
    parseStreakRules({ freezeMaxStored: 7 });

    expect(DEFAULT_STREAK_RULES.freezeMaxStored).toBe(2);
  });
});
