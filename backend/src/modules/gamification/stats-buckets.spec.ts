import { DayFacts } from './streak-view';
import {
  dayBuckets,
  dayLabeler,
  daysInMonth,
  monthBuckets,
  monthOf,
  periodDayKeys,
  periodMonthKeys,
  recentMonths,
} from './stats-buckets';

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

describe('daysInMonth', () => {
  it.each([
    ['2026-01', 31],
    ['2026-02', 28],
    ['2024-02', 29],
    ['2026-04', 30],
    ['2026-12', 31],
  ])('%s → %i', (month, expected) => {
    expect(daysInMonth(month)).toBe(expected);
  });
});

describe('recentMonths', () => {
  it('joriy oy oxirida, yil chegarasidan o‘tadi', () => {
    expect(recentMonths('2026-02-14', 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('bitta oy — faqat joriysi', () => {
    expect(recentMonths('2026-10-14', 1)).toEqual(['2026-10']);
  });
});

describe('periodDayKeys / periodMonthKeys', () => {
  it('week — 7 kun, oxirgisi bugun', () => {
    const keys = periodDayKeys('week', '2026-10-14');
    expect(keys).toHaveLength(7);
    expect(keys[0]).toBe('2026-10-08');
    expect(keys[6]).toBe('2026-10-14');
  });

  it('month — kalendar oyi emas, so‘nggi 30 kun', () => {
    const keys = periodDayKeys('month', '2026-10-14');
    expect(keys).toHaveLength(30);
    expect(keys[0]).toBe('2026-09-15');
  });

  it('year — kun kalitlari yo‘q, 12 oy bor', () => {
    expect(periodDayKeys('year', '2026-10-14')).toEqual([]);
    expect(periodMonthKeys('year', '2026-10-14')).toHaveLength(12);
    expect(periodMonthKeys('year', '2026-10-14')[0]).toBe('2025-11');
  });

  it('kunlik davrlarda oy kalitlari yo‘q', () => {
    expect(periodMonthKeys('week', '2026-10-14')).toEqual([]);
  });
});

describe('dayBuckets', () => {
  it('yozuvi yo‘q kun — 0 daqiqa, maqsad bajarilmagan', () => {
    const buckets = dayBuckets(
      ['2026-10-13', '2026-10-14'],
      new Map([['2026-10-13', facts({ minutes: 22, goalMet: true })]]),
      dayLabeler('week'),
    );
    expect(buckets).toEqual([
      { key: '2026-10-13', label: 'Se', minutes: 22, goalMet: true },
      { key: '2026-10-14', label: 'Ch', minutes: 0, goalMet: false },
    ]);
  });

  it('month yorlig‘i — oy kuni, boshida nol yo‘q', () => {
    const buckets = dayBuckets(['2026-10-05'], new Map(), dayLabeler('month'));
    expect(buckets[0].label).toBe('5');
  });
});

describe('monthBuckets', () => {
  it('to‘liq oy — oy kunlariga bo‘linadi', () => {
    const buckets = monthBuckets(['2026-09'], new Map([['2026-09', 600]]), '2026-10-14', 20);
    expect(buckets[0]).toEqual({
      key: '2026-09',
      label: '9',
      avgMinutesPerDay: 20,
      goalMet: true,
    });
  });

  it('joriy oy — faqat o‘tgan kunlariga bo‘linadi', () => {
    // 10 kunda 200 daqiqa = kuniga 20, 31 ga bo‘linsa 6 bo‘lardi.
    const buckets = monthBuckets(['2026-10'], new Map([['2026-10', 200]]), '2026-10-10', 20);
    expect(buckets[0].avgMinutesPerDay).toBe(20);
    expect(buckets[0].goalMet).toBe(true);
  });

  it('yozuvi yo‘q oy — nol, maqsad bajarilmagan', () => {
    const buckets = monthBuckets(['2026-08'], new Map(), '2026-10-14', 20);
    expect(buckets[0]).toMatchObject({ avgMinutesPerDay: 0, goalMet: false });
  });

  it('maqsad nol bo‘lsa goalMet hech qachon true emas', () => {
    const buckets = monthBuckets(['2026-09'], new Map([['2026-09', 0]]), '2026-10-14', 0);
    expect(buckets[0].goalMet).toBe(false);
  });
});

describe('monthOf', () => {
  it('kun kalitidan oy kaliti', () => {
    expect(monthOf('2026-10-14')).toBe('2026-10');
  });
});
