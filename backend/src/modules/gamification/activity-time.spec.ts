import { normalizePageTurns, splitByDay } from './activity-time';
import { toDayKey } from './day-key';

/** 2026-10-14 20:30 Toshkent (UTC+5) = 15:30 UTC. */
const T0 = Date.parse('2026-10-14T20:30:00+05:00');
const INTERVAL = { from: T0, to: T0 + 60_000 };

describe('normalizePageTurns', () => {
  it('millisekund siljishni absolyut vaqtga aylantiradi', () => {
    expect(normalizePageTurns([5000, 41000], INTERVAL)).toEqual([T0 + 5000, T0 + 41000]);
  });

  it('ISO vaqtni tushunadi', () => {
    expect(normalizePageTurns(['2026-10-14T20:30:05+05:00'], INTERVAL)).toEqual([T0 + 5000]);
  });

  it('raqamli satr ham siljish deb o‘qiladi', () => {
    expect(normalizePageTurns(['5000'], INTERVAL)).toEqual([T0 + 5000]);
  });

  it('oraliqdan tashqaridagi vaqtni tashlaydi', () => {
    // Bitta heartbeat bilan butun kunni "jonli" qilib bo'lmasin.
    expect(normalizePageTurns([-1000, 5000, 120_000], INTERVAL)).toEqual([T0 + 5000]);
  });

  it('chegaradagi qiymatlar qabul qilinadi', () => {
    expect(normalizePageTurns([0, 60_000], INTERVAL)).toEqual([T0, T0 + 60_000]);
  });

  it('yaroqsiz qiymatni jimgina tashlaydi', () => {
    expect(normalizePageTurns(['nima bu', '', null as never], INTERVAL)).toEqual([]);
  });

  it('faqat HH:mm:ss shakli qabul qilinmaydi', () => {
    // `new Date('20:33:05')` — Invalid Date, ya'ni tashlanadi.
    expect(normalizePageTurns(['20:30:05'], INTERVAL)).toEqual([]);
  });
});

describe('splitByDay', () => {
  it('bitta kun ichidagi oraliqni o‘sha kunga yozadi', () => {
    const perDay = splitByDay([INTERVAL]);
    expect([...perDay]).toEqual([[toDayKey(new Date(T0)), 60]]);
  });

  it('03:00 chegarasini kesib o‘tgan oraliqni ikkiga bo‘ladi', () => {
    // 02:50 → 03:10 Toshkent: 10 daqiqa kechagi kunga, 10 daqiqa yangisiga.
    const from = Date.parse('2026-10-15T02:50:00+05:00');
    const to = Date.parse('2026-10-15T03:10:00+05:00');

    const perDay = [...splitByDay([{ from, to }])];

    expect(perDay).toEqual([
      ['2026-10-14', 600],
      ['2026-10-15', 600],
    ]);
  });

  it('bir kundagi bir nechta oraliqni qo‘shadi', () => {
    const perDay = splitByDay([
      { from: T0, to: T0 + 30_000 },
      { from: T0 + 60_000, to: T0 + 90_000 },
    ]);
    expect(perDay.get(toDayKey(new Date(T0)))).toBe(60);
  });

  it('yaxlitlash bo‘lishdan keyin — soniyalar yo‘qolmaydi', () => {
    // Ikki bo'lak 500 ms dan: alohida yaxlitlansa 0 + 0 = 0 bo'lardi.
    const perDay = splitByDay([
      { from: T0, to: T0 + 500 },
      { from: T0 + 1000, to: T0 + 1500 },
    ]);
    expect(perDay.get(toDayKey(new Date(T0)))).toBe(1);
  });

  it('bo‘sh ro‘yxat — bo‘sh natija', () => {
    expect(splitByDay([]).size).toBe(0);
  });
});
