import { DEFAULT_STREAK_RULES, StreakRules } from './streak-settings';
import { DayOutcome, StreakState, closeDays, countToday } from './streak-engine';

const RULES = DEFAULT_STREAK_RULES;

function state(overrides: Partial<StreakState> = {}): StreakState {
  return { current: 0, best: 0, lastDayKey: null, closedThrough: null, freezes: 0, ...overrides };
}

/** Maqsad bajarilgan kun (20 daqiqadan 22 si). */
function met(dayKey: string) {
  return { dayKey, validMinutes: 22, goalMinutes: 20 };
}

/** O'qildi, lekin maqsadga yetmadi. */
function read(dayKey: string) {
  return { dayKey, validMinutes: 8, goalMinutes: 20 };
}

/** Faollik bo'lmagan kun. */
function missed(dayKey: string) {
  return { dayKey, validMinutes: 0, goalMinutes: 20 };
}

describe('closeDays', () => {
  it("ketma-ket bajarilgan kunlar seriyani o'stiradi", () => {
    // 2026-10-13 dushanba, 14 seshanba, 15 chorshanba.
    const result = closeDays(state(), [met('2026-10-13'), met('2026-10-14')], RULES);

    expect(result.state.current).toBe(2);
    expect(result.state.best).toBe(2);
    expect(result.state.lastDayKey).toBe('2026-10-14');
    expect(result.state.closedThrough).toBe('2026-10-14');
    expect(result.events.map((e) => e.outcome)).toEqual([DayOutcome.GOAL_MET, DayOutcome.GOAL_MET]);
  });

  it("muzlatgich bor bo'lsa bajarilmagan kun seriyani saqlaydi", () => {
    const result = closeDays(
      state({ current: 5, best: 5, lastDayKey: '2026-10-13', freezes: 1 }),
      [missed('2026-10-14')],
      RULES,
    );

    expect(result.state.current).toBe(5);
    expect(result.state.freezes).toBe(0);
    expect(result.events[0].outcome).toBe(DayOutcome.FROZEN);
  });

  it('muzlatilgan kun seriyani uzaytirmaydi (frozenDayExtendsStreak: false)', () => {
    const result = closeDays(
      state({ current: 5, lastDayKey: '2026-10-13', freezes: 1 }),
      [missed('2026-10-14')],
      RULES,
    );

    expect(result.state.current).toBe(5);
  });

  it('frozenDayExtendsStreak yoqilsa muzlatilgan kun ham +1 beradi', () => {
    const rules: StreakRules = { ...RULES, frozenDayExtendsStreak: true };

    const result = closeDays(
      state({ current: 5, lastDayKey: '2026-10-13', freezes: 1 }),
      [missed('2026-10-14')],
      rules,
    );

    expect(result.state.current).toBe(6);
  });

  it("muzlatgich yo'q bo'lsa seriya uziladi, best saqlanadi", () => {
    const result = closeDays(
      state({ current: 9, best: 9, lastDayKey: '2026-10-13', freezes: 0 }),
      [missed('2026-10-14')],
      RULES,
    );

    expect(result.state.current).toBe(0);
    expect(result.state.best).toBe(9);
    expect(result.events[0].outcome).toBe(DayOutcome.MISSED);
  });

  it("o'qilgan, lekin maqsadga yetmagan kun READ bilan uziladi", () => {
    const result = closeDays(
      state({ current: 3, lastDayKey: '2026-10-13' }),
      [read('2026-10-14')],
      RULES,
    );

    expect(result.events[0].outcome).toBe(DayOutcome.READ);
    expect(result.state.current).toBe(0);
  });

  it("seriya allaqachon nol bo'lsa muzlatgich sarflanmaydi", () => {
    // Saqlanadigan narsa yo'q — zaxira behuda ketmasin.
    const result = closeDays(state({ current: 0, freezes: 2 }), [missed('2026-10-14')], RULES);

    expect(result.state.freezes).toBe(2);
    expect(result.events[0].outcome).toBe(DayOutcome.MISSED);
  });

  it('dushanba muzlatgich beradi va o‘sha kunning o‘zini qoplaydi', () => {
    // 2026-10-19 — dushanba. Muzlatgich kun boshida beriladi.
    const result = closeDays(
      state({ current: 4, lastDayKey: '2026-10-18', freezes: 0 }),
      [missed('2026-10-19')],
      RULES,
    );

    expect(result.events[0].freezesGranted).toBe(1);
    expect(result.events[0].outcome).toBe(DayOutcome.FROZEN);
    expect(result.state.current).toBe(4);
    expect(result.state.freezes).toBe(0);
  });

  it('zaxira to‘la bo‘lsa yangi muzlatgich berilmaydi', () => {
    const result = closeDays(
      state({ current: 4, lastDayKey: '2026-10-18', freezes: 2 }),
      [met('2026-10-19')],
      RULES,
    );

    expect(result.events[0].freezesGranted).toBe(0);
    expect(result.state.freezes).toBe(2);
  });

  it('freezeGrantWeekday: NONE bo‘lsa umuman berilmaydi', () => {
    const rules: StreakRules = { ...RULES, freezeGrantWeekday: 'NONE' };

    const result = closeDays(state(), [met('2026-10-19')], rules);

    expect(result.events[0].freezesGranted).toBe(0);
  });

  it('ANY_ACTIVITY rejimida bir daqiqa ham kunni bajarilgan qiladi', () => {
    const rules: StreakRules = { ...RULES, dayCountsWhen: 'ANY_ACTIVITY' };

    const result = closeDays(state(), [read('2026-10-14')], rules);

    expect(result.events[0].outcome).toBe(DayOutcome.GOAL_MET);
    expect(result.state.current).toBe(1);
  });

  it('uzun tanaffus: ikkita muzlatgich ikki kunni qoplaydi, uchinchisi uzadi', () => {
    const result = closeDays(
      state({ current: 6, best: 6, lastDayKey: '2026-10-13', freezes: 2 }),
      [missed('2026-10-14'), missed('2026-10-15'), missed('2026-10-16')],
      RULES,
    );

    expect(result.events.map((e) => e.outcome)).toEqual([
      DayOutcome.FROZEN,
      DayOutcome.FROZEN,
      DayOutcome.MISSED,
    ]);
    expect(result.state.current).toBe(0);
    expect(result.state.best).toBe(6);
    expect(result.state.freezes).toBe(0);
  });

  it("bo'sh ro'yxat holatni o'zgartirmaydi", () => {
    const before = state({ current: 3, lastDayKey: '2026-10-13' });

    const result = closeDays(before, [], RULES);

    expect(result.state).toEqual(before);
    expect(result.events).toEqual([]);
  });

  it('kirish holati mutatsiya qilinmaydi', () => {
    const before = state({ current: 3, lastDayKey: '2026-10-13', freezes: 1 });

    closeDays(before, [missed('2026-10-14')], RULES);

    expect(before.current).toBe(3);
    expect(before.freezes).toBe(1);
  });
});

describe('countToday', () => {
  it('kechagi seriyani davom ettiradi', () => {
    const result = countToday(
      state({ current: 6, best: 6, lastDayKey: '2026-10-13', closedThrough: '2026-10-13' }),
      '2026-10-14',
      RULES,
    );

    expect(result.state.current).toBe(7);
    expect(result.state.best).toBe(7);
    expect(result.state.lastDayKey).toBe('2026-10-14');
  });

  it('tanaffusdan keyin yangi seriya 1 dan boshlanadi', () => {
    const result = countToday(
      state({ current: 0, best: 9, lastDayKey: '2026-10-10' }),
      '2026-10-14',
      RULES,
    );

    expect(result.state.current).toBe(1);
    expect(result.state.best).toBe(9);
  });

  it('birinchi kun — seriya 1', () => {
    const result = countToday(state(), '2026-10-14', RULES);

    expect(result.state.current).toBe(1);
    expect(result.state.best).toBe(1);
  });

  it('idempotent: kun ichida ikkinchi marta hisoblanmaydi', () => {
    // Maqsaddan oshib ketgan har heartbeat seriyani oshirmasligi kerak.
    const first = countToday(state({ current: 6, lastDayKey: '2026-10-13' }), '2026-10-14', RULES);
    const second = countToday(first.state, '2026-10-14', RULES);

    expect(second.state.current).toBe(7);
    expect(second.events).toEqual([]);
  });

  it('dushanba bo‘lsa muzlatgich ham beriladi', () => {
    const result = countToday(state({ current: 1, lastDayKey: '2026-10-18' }), '2026-10-19', RULES);

    expect(result.events[0].freezesGranted).toBe(1);
    expect(result.state.freezes).toBe(1);
  });

  it('muzlatilgan kundan keyin seriya davom etadi', () => {
    // 14-kun muzlatilgan (lastDayKey = 14), 15-kunda maqsad bajarildi.
    const closed = closeDays(
      state({ current: 6, best: 6, lastDayKey: '2026-10-13', freezes: 1 }),
      [missed('2026-10-14')],
      RULES,
    );

    const result = countToday(closed.state, '2026-10-15', RULES);

    expect(result.state.current).toBe(7);
  });
});

describe('qayta hisoblashdan himoya', () => {
  it('countToday hisoblagan kun kun yopuvchida qayta sanalmaydi', () => {
    // Dushanbada maqsad bajarildi (muzlatgich ham berildi), ertasiga
    // kun yopuvchi o'sha dushanbani ro'yxatga qo'shib yuboradi.
    const counted = countToday(
      state({ current: 5, best: 5, lastDayKey: '2026-10-18', closedThrough: '2026-10-18' }),
      '2026-10-19',
      RULES,
    );
    expect(counted.state.current).toBe(6);
    expect(counted.state.freezes).toBe(1);

    const closed = closeDays(counted.state, [met('2026-10-19'), met('2026-10-20')], RULES);

    // Dushanba o'tkazib yuborilgan: seriya 7, muzlatgich bitta.
    expect(closed.state.current).toBe(7);
    expect(closed.state.freezes).toBe(1);
    expect(closed.events).toHaveLength(1);
    expect(closed.events[0].dayKey).toBe('2026-10-20');
  });

  it("maqsadi suratga olinmagan kun GOAL_MET bo'lib qolmaydi", () => {
    // `goal_minutes_snapshot` yo'q kun `0` bo'lib keladi: `0 >= 0`
    // bilan har bo'sh kun bajarilgan bo'lib, seriya o'z-o'zidan
    // cheksiz o'sardi.
    const result = closeDays(
      state(),
      [{ dayKey: '2026-10-14', validMinutes: 0, goalMinutes: 0 }],
      RULES,
    );

    expect(result.events[0].outcome).toBe(DayOutcome.MISSED);
    expect(result.state.current).toBe(0);
  });
});

describe('closedThrough faqat oldinga suriladi', () => {
  it('yopilgan kun uchun countToday seriyani qayta yozmaydi', () => {
    // O'tgan kunga tushgan faollik uzun seriyani 1 ga tushirib
    // yuborardi, keyin esa yopilgan kunlar qaytadan hisoblanardi.
    const before = state({
      current: 5,
      best: 5,
      lastDayKey: '2026-10-25',
      closedThrough: '2026-10-25',
    });

    const result = countToday(before, '2026-10-20', RULES);

    expect(result.state.current).toBe(5);
    expect(result.state.closedThrough).toBe('2026-10-25');
    expect(result.events).toEqual([]);
  });

  it("chegaradagi kun (closedThrough ning o'zi) ham rad etiladi", () => {
    const before = state({ current: 5, lastDayKey: '2026-10-24', closedThrough: '2026-10-25' });

    const result = countToday(before, '2026-10-25', RULES);

    expect(result.state.current).toBe(5);
    expect(result.events).toEqual([]);
  });
});
