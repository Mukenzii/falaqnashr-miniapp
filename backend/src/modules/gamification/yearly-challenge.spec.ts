import {
  DEFAULT_YEARLY_CHALLENGE,
  dayNumber,
  daysInYear,
  parseYearlyChallenge,
  yearlyProgress,
} from './yearly-challenge';

describe('parseYearlyChallenge', () => {
  it('sozlama yozilmagan bo‘lsa standart', () => {
    expect(parseYearlyChallenge(undefined)).toEqual(DEFAULT_YEARLY_CHALLENGE);
  });

  it('to‘g‘ri qiymatlarni oladi', () => {
    const rules = parseYearlyChallenge({
      year: 2027,
      defaultTargetBooks: 36,
      countsAudio: false,
      userCanChangeTarget: true,
      completionBadgeCode: 'MARATHONER',
    });
    expect(rules).toMatchObject({
      year: 2027,
      defaultTargetBooks: 36,
      countsAudio: false,
      userCanChangeTarget: true,
    });
  });

  it.each([
    ['maqsad nol', { defaultTargetBooks: 0 }],
    ['maqsad juda katta', { defaultTargetBooks: 400 }],
    ['yil juda eski', { year: 1999 }],
    ['maqsad butun emas', { defaultTargetBooks: 12.5 }],
  ])('%s — standart saqlanadi', (_name, raw) => {
    const rules = parseYearlyChallenge(raw);
    expect(rules.defaultTargetBooks).toBe(24);
    expect(rules.year).toBe(2026);
  });

  it('nishon kodini `null` qilish mumkin', () => {
    expect(parseYearlyChallenge({ completionBadgeCode: null }).completionBadgeCode).toBeNull();
  });

  it('bo‘sh `targetOptions` standartni almashtirmaydi', () => {
    expect(parseYearlyChallenge({ targetOptions: [] }).targetOptions).toEqual([12, 24, 36, 52]);
  });

  it('standart obyekt o‘zgartirilmaydi', () => {
    const rules = parseYearlyChallenge(undefined);
    rules.targetOptions.push(99);
    expect(DEFAULT_YEARLY_CHALLENGE.targetOptions).toEqual([12, 24, 36, 52]);
  });
});

describe('daysInYear', () => {
  it.each([
    [2024, 366],
    [2025, 365],
    [2026, 365],
    [2000, 366],
    [1900, 365],
  ])('%i → %i', (year, expected) => {
    expect(daysInYear(year)).toBe(expected);
  });
});

describe('dayNumber', () => {
  it.each([
    ['2026-01-01', 1],
    ['2026-02-01', 32],
    ['2026-12-31', 365],
    ['2024-12-31', 366],
  ])('%s → %i', (date, expected) => {
    expect(dayNumber(new Date(`${date}T12:00:00Z`))).toBe(expected);
  });
});

describe('yearlyProgress', () => {
  const today = new Date('2026-10-27T10:00:00Z');

  it('dizayndagi misol: 24 maqsad, 21 tugatilgan', () => {
    const view = yearlyProgress(2026, 24, 21, new Date('2026-10-01T10:00:00Z'));
    expect(view.expectedByToday).toBe(18);
    expect(view.aheadBy).toBe(3);
    expect(view.completed).toBe(false);
  });

  it('rejadan ortda bo‘lsa `aheadBy` manfiy', () => {
    expect(yearlyProgress(2026, 24, 5, today).aheadBy).toBeLessThan(0);
  });

  it('maqsadga yetganda `completed`', () => {
    expect(yearlyProgress(2026, 24, 24, today).completed).toBe(true);
    expect(yearlyProgress(2026, 24, 30, today).completed).toBe(true);
  });

  it('o‘tgan yil uchun butun yil kutiladi', () => {
    // Bugungi kunga qarab hisoblansa, tugagan yilning "rejasi"
    // kam chiqib, foydalanuvchi o'zini abadiy oldinda ko'rardi.
    const view = yearlyProgress(2025, 24, 10, today);
    expect(view.expectedByToday).toBe(24);
    expect(view.aheadBy).toBe(-14);
  });

  it('kelasi yilda hali hech narsa kutilmaydi', () => {
    const view = yearlyProgress(2027, 24, 0, today);
    expect(view.expectedByToday).toBe(0);
    expect(view.aheadBy).toBe(0);
  });

  it('yil boshida reja nol', () => {
    const view = yearlyProgress(2026, 24, 0, new Date('2026-01-01T00:00:00Z'));
    expect(view.expectedByToday).toBe(0);
  });

  it('yil oxirida reja to‘liq maqsadga teng', () => {
    const view = yearlyProgress(2026, 24, 24, new Date('2026-12-31T23:00:00Z'));
    expect(view.expectedByToday).toBe(24);
  });

  it('maqsad nol bo‘lsa bo‘linish xatosi yo‘q', () => {
    const view = yearlyProgress(2026, 0, 3, today);
    expect(view.expectedByToday).toBe(0);
    expect(view.completed).toBe(false);
  });
});
