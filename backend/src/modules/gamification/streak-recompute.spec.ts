import { DayOutcome, StreakState } from './streak-engine';
import { DEFAULT_STREAK_RULES, StreakRules } from './streak-settings';
import { ReplayDay, recomputeLateStreak } from './streak-recompute';

const RULES = DEFAULT_STREAK_RULES;

function state(overrides: Partial<StreakState> = {}): StreakState {
  return { current: 0, best: 0, lastDayKey: null, closedThrough: null, freezes: 0, ...overrides };
}

function met(dayKey: string, frozen = false): ReplayDay {
  return { dayKey, validMinutes: 22, goalMinutes: 20, frozen };
}

function missed(dayKey: string, frozen = false): ReplayDay {
  return { dayKey, validMinutes: 0, goalMinutes: 20, frozen };
}

describe('recomputeLateStreak', () => {
  it('kechikkan kun uzilgan seriyani tiklaydi', () => {
    // 13 va 14 bajarilgan, 15 "o'tkazib yuborilgan" deb yopilgan,
    // 16 bajarilgan → seriya 1 ga tushib qolgan. Oflayn navbat
    // 15-kunni to'ldiradi: zanjir 4 kun bo'lishi kerak.
    const result = recomputeLateStreak({
      state: state({ current: 1, best: 2, lastDayKey: '2026-10-16', closedThrough: '2026-10-16' }),
      days: [met('2026-10-15'), met('2026-10-16')],
      history: [missed('2026-10-12'), met('2026-10-13'), met('2026-10-14')],
      today: '2026-10-17',
      rules: RULES,
    });

    expect(result.applied).toBe(true);
    expect(result.state.current).toBe(4);
    expect(result.state.best).toBe(4);
    expect(result.state.lastDayKey).toBe('2026-10-16');
    expect(result.state.closedThrough).toBe('2026-10-16');
  });

  it('sarflangan muzlatgichni qaytaradi', () => {
    const result = recomputeLateStreak({
      state: state({ current: 3, best: 3, lastDayKey: '2026-10-15', closedThrough: '2026-10-15' }),
      days: [met('2026-10-15', true)],
      history: [missed('2026-10-12'), met('2026-10-13'), met('2026-10-14')],
      today: '2026-10-16',
      rules: RULES,
    });

    expect(result.applied).toBe(true);
    // Muzlatgich qaytdi (0 + 1), kun endi o'z kuchi bilan bajarilgan.
    expect(result.state.freezes).toBe(1);
    expect(result.events[0].outcome).toBe(DayOutcome.GOAL_MET);
  });

  it("qayta o'ynashda dushanba muzlatgichi qayta berilmaydi", () => {
    // 2026-10-12 — dushanba. Oddiy `closeDays` unda muzlatgich
    // berardi; qayta o'ynashda bergani ikkinchi nusxa bo'lardi.
    const result = recomputeLateStreak({
      state: state({
        current: 1,
        best: 1,
        lastDayKey: '2026-10-12',
        closedThrough: '2026-10-12',
        freezes: 1,
      }),
      days: [met('2026-10-12')],
      history: [missed('2026-10-11')],
      today: '2026-10-13',
      rules: RULES,
    });

    expect(result.applied).toBe(true);
    expect(result.state.freezes).toBe(1);
  });

  it('bugun allaqachon sanalgan bo‘lsa qayta qo‘shiladi', () => {
    const result = recomputeLateStreak({
      state: state({ current: 1, best: 1, lastDayKey: '2026-10-17', closedThrough: '2026-10-17' }),
      days: [met('2026-10-15'), met('2026-10-16')],
      history: [missed('2026-10-13'), met('2026-10-14')],
      today: '2026-10-17',
      rules: RULES,
    });

    expect(result.applied).toBe(true);
    // 14 + 15 + 16 + bugun.
    expect(result.state.current).toBe(4);
    expect(result.state.lastDayKey).toBe('2026-10-17');
    expect(result.state.closedThrough).toBe('2026-10-17');
  });

  it('zanjir tarixdan uzun bo‘lsa holatga tegmaydi', () => {
    const before = state({
      current: 10,
      best: 10,
      lastDayKey: '2026-10-16',
      closedThrough: '2026-10-16',
    });
    const result = recomputeLateStreak({
      state: before,
      days: [met('2026-10-16')],
      // Tarixning eng birinchi kuni ham zanjirda — boshi noma'lum.
      history: [met('2026-10-14'), met('2026-10-15')],
      today: '2026-10-17',
      rules: RULES,
    });

    expect(result.applied).toBe(false);
    expect(result.skip).toBe('HISTORY_TRUNCATED');
    expect(result.state).toBe(before);
  });

  it('natija pastroq chiqsa holatga tegmaydi', () => {
    const before = state({
      current: 9,
      best: 9,
      lastDayKey: '2026-10-16',
      closedThrough: '2026-10-16',
    });
    const result = recomputeLateStreak({
      state: before,
      days: [met('2026-10-16')],
      history: [missed('2026-10-14'), met('2026-10-15')],
      today: '2026-10-17',
      rules: RULES,
    });

    expect(result.applied).toBe(false);
    expect(result.skip).toBe('NOT_BETTER');
    expect(result.state).toBe(before);
  });

  it('qaytarilgan muzlatgich zaxira chegarasidan oshmaydi', () => {
    // Q8: `freezeMaxStored` barcha manbalarga tegishli — qayta
    // hisoblash chegarani chetlab o'tadigan yo'l bo'lib qolmasin.
    const rules: StreakRules = { ...RULES, freezeMaxStored: 2 };
    const result = recomputeLateStreak({
      state: state({
        current: 3,
        best: 3,
        lastDayKey: '2026-10-16',
        closedThrough: '2026-10-16',
        freezes: 2,
      }),
      days: [met('2026-10-15', true), met('2026-10-16', true)],
      history: [missed('2026-10-13'), met('2026-10-14')],
      today: '2026-10-17',
      rules,
    });

    expect(result.applied).toBe(true);
    expect(result.state.freezes).toBe(2);
  });

  it('kun bo‘lmasa hech narsa qilmaydi', () => {
    const before = state({ current: 3 });
    const result = recomputeLateStreak({
      state: before,
      days: [],
      history: [],
      today: '2026-10-17',
      rules: RULES,
    });

    expect(result.applied).toBe(false);
    expect(result.skip).toBe('NO_DAYS');
  });

  it('muzlatilgan kun seriyani uzaytirsa ham hisob to‘g‘ri', () => {
    const rules: StreakRules = { ...RULES, frozenDayExtendsStreak: true };
    const result = recomputeLateStreak({
      state: state({ current: 1, best: 3, lastDayKey: '2026-10-16', closedThrough: '2026-10-16' }),
      days: [met('2026-10-16')],
      history: [missed('2026-10-13'), met('2026-10-14'), missed('2026-10-15', true)],
      today: '2026-10-17',
      rules,
    });

    // Zanjir: 15 (muzlatilgan, +1) va 14 (bajarilgan, +1) → 2,
    // 13 bajarilmagan va muzlatilmagan — zanjir shu yerda uziladi.
    expect(result.applied).toBe(true);
    expect(result.state.current).toBe(3);
  });
});
