import {
  DayFacts,
  calendarStatus,
  displayStreak,
  finishedStreaks,
  lastSevenDays,
  recentDayKeys,
  weekdayLabel,
} from './streak-view';

function facts(partial: Partial<DayFacts>): DayFacts {
  return {
    goalMet: false,
    frozen: false,
    minutes: 0,
    activeSeconds: 0,
    goalMinutes: null,
    ...partial,
  };
}

describe('recentDayKeys', () => {
  it('bugun oxirida, o‘suvchi tartibda', () => {
    expect(recentDayKeys('2026-10-14', 3)).toEqual(['2026-10-12', '2026-10-13', '2026-10-14']);
  });

  it('oy chegarasidan o‘tadi', () => {
    expect(recentDayKeys('2026-03-01', 2)).toEqual(['2026-02-28', '2026-03-01']);
  });
});

describe('weekdayLabel', () => {
  it('o‘zbekcha qisqa nom', () => {
    // 2026-10-14 — chorshanba.
    expect(weekdayLabel('2026-10-14')).toBe('Ch');
    expect(weekdayLabel('2026-10-12')).toBe('Du');
    expect(weekdayLabel('2026-10-18')).toBe('Ya');
  });
});

describe('lastSevenDays', () => {
  const today = '2026-10-14';

  it('etti nuqta, oxirgisi bugun', () => {
    const week = lastSevenDays(today, new Map());
    expect(week).toHaveLength(7);
    expect(week[6].dayKey).toBe(today);
  });

  it('bugun maqsad bajarilmagan bo‘lsa MISSED emas, TODAY', () => {
    // Kun hali tugamagan — seriya uzilgani yo‘q.
    const week = lastSevenDays(today, new Map([[today, facts({ minutes: 3 })]]));
    expect(week[6].state).toBe('TODAY');
  });

  it('bugun maqsad bajarilgan bo‘lsa DONE', () => {
    const week = lastSevenDays(today, new Map([[today, facts({ goalMet: true })]]));
    expect(week[6].state).toBe('DONE');
  });

  it('o‘tgan kunlar: DONE / FROZEN / MISSED', () => {
    const week = lastSevenDays(
      today,
      new Map([
        ['2026-10-12', facts({ goalMet: true })],
        ['2026-10-13', facts({ frozen: true })],
      ]),
    );
    expect(week.map((day) => day.state)).toEqual([
      'MISSED',
      'MISSED',
      'MISSED',
      'MISSED',
      'DONE',
      'FROZEN',
      'TODAY',
    ]);
  });
});

describe('calendarStatus', () => {
  it('maqsad bajarilgan kun — GOAL_MET (muzlatilgan bo‘lsa ham)', () => {
    expect(calendarStatus(facts({ goalMet: true, frozen: true }))).toBe('GOAL_MET');
  });

  it('muzlatilgan kun — FREEZE', () => {
    expect(calendarStatus(facts({ frozen: true }))).toBe('FREEZE');
  });

  it('to‘liq daqiqaga yetmagan o‘qish ham READ', () => {
    expect(calendarStatus(facts({ minutes: 0, activeSeconds: 40 }))).toBe('READ');
  });

  it('faollik yo‘q — MISSED', () => {
    expect(calendarStatus(facts({}))).toBe('MISSED');
  });
});

describe('finishedStreaks', () => {
  const noCurrent: { lastDayKey: string | null; streak: number } = {
    lastDayKey: null,
    streak: 0,
  };

  const keepsStreak = { frozenDayExtendsStreak: false };

  function run(
    dates: [string, boolean][],
    current = noCurrent,
    best = 0,
    limit = 5,
    rules = keepsStreak,
  ) {
    return finishedStreaks(
      dates.map(([dayKey, goalMet]) => ({ dayKey, goalMet })),
      current,
      best,
      limit,
      rules,
    );
  }

  it('ketma-ket kunlarni bitta zanjirga yig‘adi', () => {
    const spans = run([
      ['2026-08-01', true],
      ['2026-08-02', true],
      ['2026-08-03', true],
    ]);
    expect(spans).toEqual([
      { startDate: '2026-08-01', endDate: '2026-08-03', days: 3, isLongest: false },
    ]);
  });

  it('bo‘shliq zanjirni uzadi', () => {
    const spans = run([
      ['2026-08-01', true],
      ['2026-08-02', true],
      ['2026-08-05', true],
      ['2026-08-06', true],
      ['2026-08-07', true],
    ]);
    expect(spans.map((span) => span.days)).toEqual([3, 2]);
  });

  it('muzlatilgan kun zanjirni davom ettiradi, lekin sanalmaydi', () => {
    // `frozenDayExtendsStreak = false`.
    const spans = run([
      ['2026-08-01', true],
      ['2026-08-02', false],
      ['2026-08-03', true],
    ]);
    expect(spans[0]).toMatchObject({ startDate: '2026-08-01', endDate: '2026-08-03', days: 2 });
  });

  it('frozenDayExtendsStreak yoqilsa muzlatilgan kun ham sanaladi', () => {
    // Dvigatel (`streak-engine.ts`) shu sozlamada `current` ni
    // oshiradi — tarix ham undan orqada qolmasligi kerak.
    const spans = run(
      [
        ['2026-08-01', true],
        ['2026-08-02', false],
        ['2026-08-03', true],
      ],
      noCurrent,
      0,
      5,
      { frozenDayExtendsStreak: true },
    );
    expect(spans[0].days).toBe(3);
  });

  it('bir kunlik zanjir ko‘rsatilmaydi', () => {
    expect(run([['2026-08-01', true]])).toEqual([]);
  });

  it('joriy seriya chiqarib tashlanadi', () => {
    const spans = run(
      [
        ['2026-10-01', true],
        ['2026-10-02', true],
        ['2026-10-10', true],
        ['2026-10-11', true],
        ['2026-10-12', true],
      ],
      { lastDayKey: '2026-10-12', streak: 3 },
    );
    expect(spans.map((span) => span.endDate)).toEqual(['2026-10-02']);
  });

  it('seriya uzilgan bo‘lsa oxirgi zanjir ham tarixga kiradi', () => {
    const spans = run(
      [
        ['2026-10-10', true],
        ['2026-10-11', true],
      ],
      { lastDayKey: '2026-10-11', streak: 0 },
    );
    expect(spans).toHaveLength(1);
  });

  it('uzunligi bo‘yicha kamayish tartibida va limit bilan', () => {
    const spans = run(
      [
        ['2026-08-01', true],
        ['2026-08-02', true],
        ['2026-09-01', true],
        ['2026-09-02', true],
        ['2026-09-03', true],
        ['2026-09-04', true],
      ],
      noCurrent,
      0,
      1,
    );
    expect(spans).toEqual([
      { startDate: '2026-09-01', endDate: '2026-09-04', days: 4, isLongest: false },
    ]);
  });

  it('isLongest — faqat bitta yozuvda', () => {
    const spans = run(
      [
        ['2026-08-01', true],
        ['2026-08-02', true],
        ['2026-09-01', true],
        ['2026-09-02', true],
      ],
      noCurrent,
      2,
    );
    expect(spans.filter((span) => span.isLongest)).toHaveLength(1);
  });

  it('eng uzuni joriy seriya bo‘lsa hech bir yozuvda isLongest yo‘q', () => {
    const spans = run(
      [
        ['2026-08-01', true],
        ['2026-08-02', true],
      ],
      noCurrent,
      21,
    );
    expect(spans.some((span) => span.isLongest)).toBe(false);
  });
});

describe('displayStreak', () => {
  const rules = { freezeAutoUse: true, frozenDayExtendsStreak: false };

  it('bugun o‘qilgan — seriya o‘zgarmaydi', () => {
    const state = { streakCurrent: 7, streakLastDayKey: '2026-10-14', freezesAvailable: 1 };
    expect(displayStreak(state, rules, '2026-10-14')).toEqual({ current: 7, freezesAvailable: 1 });
  });

  it('kecha o‘qilgan, bugun hali yo‘q — seriya turadi', () => {
    const state = { streakCurrent: 7, streakLastDayKey: '2026-10-13', freezesAvailable: 1 };
    expect(displayStreak(state, rules, '2026-10-14')).toEqual({ current: 7, freezesAvailable: 1 });
  });

  it('bitta o‘tkazilgan kun muzlatgich bilan qoplanadi', () => {
    const state = { streakCurrent: 7, streakLastDayKey: '2026-10-12', freezesAvailable: 1 };
    expect(displayStreak(state, rules, '2026-10-14')).toEqual({ current: 7, freezesAvailable: 0 });
  });

  it('muzlatgich yetmasa seriya nolga tushadi — saqlangan qiymat ko‘rsatilmaydi', () => {
    // Dangasa hisoblash: holat qatorida hamon 7 turadi, lekin
    // birinchi heartbeat'da u yo‘qoladi.
    const state = { streakCurrent: 7, streakLastDayKey: '2026-10-10', freezesAvailable: 1 };
    expect(displayStreak(state, rules, '2026-10-14')).toEqual({ current: 0, freezesAvailable: 0 });
  });

  it('avtomatik muzlatgich o‘chiq bo‘lsa zaxira sarflanmaydi', () => {
    const state = { streakCurrent: 7, streakLastDayKey: '2026-10-12', freezesAvailable: 2 };
    expect(
      displayStreak(state, { freezeAutoUse: false, frozenDayExtendsStreak: false }, '2026-10-14'),
    ).toEqual({
      current: 0,
      freezesAvailable: 2,
    });
  });

  it('frozenDayExtendsStreak yoqilsa muzlatilgan kun seriyani uzaytiradi', () => {
    const state = { streakCurrent: 7, streakLastDayKey: '2026-10-12', freezesAvailable: 2 };
    expect(
      displayStreak(state, { freezeAutoUse: true, frozenDayExtendsStreak: true }, '2026-10-14'),
    ).toEqual({ current: 8, freezesAvailable: 1 });
  });

  it('seriya yo‘q bo‘lsa nol', () => {
    const state = { streakCurrent: 0, streakLastDayKey: null, freezesAvailable: 2 };
    expect(displayStreak(state, rules, '2026-10-14')).toEqual({ current: 0, freezesAvailable: 2 });
  });
});
