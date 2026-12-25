import { RankRow, nextTargetOf, rankRows } from './leaderboard-rank';
import { NextTarget } from './leaderboard-settings';

function row(over: Partial<RankRow> & { userId: string; points: number }): RankRow {
  return {
    reachedAt: 1000,
    minutes: 30,
    pointsBefore: 0,
    reachedBefore: 0,
    minutesBefore: 0,
    eligible: true,
    ...over,
  };
}

describe('rankRows', () => {
  it('ochko bo‘yicha kamayish tartibida o‘rin beradi', () => {
    const ranked = rankRows(
      [row({ userId: 'b', points: 268 }), row({ userId: 'a', points: 312 })],
      'FIRST_REACHED',
    );

    expect(ranked.find((r) => r.userId === 'a')?.rank).toBe(1);
    expect(ranked.find((r) => r.userId === 'b')?.rank).toBe(2);
  });

  it('tenglikda birinchi yetgan oldinda (FIRST_REACHED)', () => {
    const ranked = rankRows(
      [
        row({ userId: 'kech', points: 100, reachedAt: 2000 }),
        row({ userId: 'erta', points: 100, reachedAt: 1000 }),
      ],
      'FIRST_REACHED',
    );

    expect(ranked.find((r) => r.userId === 'erta')?.rank).toBe(1);
  });

  it("MORE_MINUTES tenglikda ko'proq daqiqa oldinda", () => {
    const ranked = rankRows(
      [
        row({ userId: 'kam', points: 100, minutes: 10, reachedAt: 1000 }),
        row({ userId: 'kop', points: 100, minutes: 50, reachedAt: 2000 }),
      ],
      'MORE_MINUTES',
    );

    expect(ranked.find((r) => r.userId === 'kop')?.rank).toBe(1);
  });

  it("to'liq tenglikda ham tartib barqaror", () => {
    const rows = [row({ userId: 'b', points: 10 }), row({ userId: 'a', points: 10 })];

    const first = rankRows(rows, 'FIRST_REACHED');
    const second = rankRows([...rows].reverse(), 'FIRST_REACHED');

    expect(first.find((r) => r.userId === 'a')?.rank).toBe(
      second.find((r) => r.userId === 'a')?.rank,
    );
  });

  it("ro'yxatga kirmaydigan foydalanuvchi o'rin olmaydi va boshqalarni siljitmaydi", () => {
    const ranked = rankRows(
      [
        row({ userId: 'top', points: 300 }),
        row({ userId: 'yashirin', points: 200, eligible: false }),
        row({ userId: 'past', points: 100 }),
      ],
      'FIRST_REACHED',
    );

    expect(ranked.find((r) => r.userId === 'yashirin')?.rank).toBeNull();
    // Ikkinchi o'rin yashiringanga emas, keyingi ko'rinadiganga tegadi.
    expect(ranked.find((r) => r.userId === 'past')?.rank).toBe(2);
  });

  it('trend kechagi tartibga nisbatan', () => {
    const ranked = rankRows(
      [
        // Kecha: a=100 (1-o'rin), b=50 (2-o'rin). Bugun b o'zib ketdi.
        row({ userId: 'a', points: 120, pointsBefore: 100 }),
        row({ userId: 'b', points: 300, pointsBefore: 50 }),
      ],
      'FIRST_REACHED',
    );

    expect(ranked.find((r) => r.userId === 'b')).toMatchObject({ rank: 1, trend: 'UP' });
    expect(ranked.find((r) => r.userId === 'a')).toMatchObject({ rank: 2, trend: 'DOWN' });
  });

  it("kechagi ma'lumot bo'lmasa trend SAME", () => {
    const ranked = rankRows([row({ userId: 'a', points: 10 })], 'FIRST_REACHED');

    expect(ranked[0].trend).toBe('SAME');
  });
});

describe('nextTargetOf', () => {
  const nameOf = (r: { userId: string }) => r.userId.toUpperCase();

  function ranked(points: number[], myIndex: number | null) {
    const rows = points.map((value, index) => row({ userId: `u${index}`, points: value }));
    const result = rankRows(rows, 'FIRST_REACHED');
    return { rows: result, me: myIndex === null ? null : result[myIndex] };
  }

  it('birinchi o‘rinda — null', () => {
    const { rows, me } = ranked([300, 100], 0);

    expect(nextTargetOf(rows, me, { mode: 'NEXT_USER', value: null }, nameOf)).toBeNull();
  });

  it('NEXT_USER — bitta yuqoridagi foydalanuvchigacha', () => {
    const { rows, me } = ranked([312, 268], 1);

    expect(nextTargetOf(rows, me, { mode: 'NEXT_USER', value: null }, nameOf)).toEqual({
      type: 'USER',
      userName: 'U0',
      pointsNeeded: 44,
    });
  });

  it('NONE — maydon umuman qaytmaydi', () => {
    const { rows, me } = ranked([312, 268], 1);

    expect(nextTargetOf(rows, me, { mode: 'NONE', value: null }, nameOf)).toBeUndefined();
  });

  it('TOP_N — N-o‘rindagi ochkogacha', () => {
    const { rows, me } = ranked([500, 400, 300, 200, 136], 4);
    const target: NextTarget = { mode: 'TOP_N', value: 3 };

    expect(nextTargetOf(rows, me, target, nameOf)).toEqual({
      type: 'TOP_N',
      value: 3,
      pointsNeeded: 164,
    });
  });

  it('TOP_N ichida bo‘lsak — yuqoridagi foydalanuvchiga o‘tiladi', () => {
    const { rows, me } = ranked([500, 400, 300], 1);

    expect(nextTargetOf(rows, me, { mode: 'TOP_N', value: 3 }, nameOf)).toMatchObject({
      type: 'USER',
      pointsNeeded: 100,
    });
  });

  it("ro'yxat N-o'ringacha yetmasa ham yuqoridagiga o'tiladi", () => {
    const { rows, me } = ranked([500, 400], 1);

    expect(nextTargetOf(rows, me, { mode: 'TOP_N', value: 1000 }, nameOf)).toMatchObject({
      type: 'USER',
    });
  });

  it('TOP_PERCENT — ishtirokchilarning foizi bo‘yicha chegara', () => {
    // 10 ta ishtirokchi, 10% → 1-o'rin ochkosi.
    const { rows, me } = ranked([1000, 900, 800, 700, 600, 500, 400, 300, 200, 100], 9);

    expect(nextTargetOf(rows, me, { mode: 'TOP_PERCENT', value: 10 }, nameOf)).toEqual({
      type: 'TOP_PERCENT',
      value: 10,
      pointsNeeded: 900,
    });
  });

  it("o'rinsiz foydalanuvchi uchun eng pastdagi qator maqsad bo'ladi", () => {
    const rows = rankRows(
      [row({ userId: 'a', points: 300 }), row({ userId: 'b', points: 100 })],
      'FIRST_REACHED',
    );
    const me = {
      ...row({ userId: 'men', points: 10, eligible: false }),
      rank: null,
      trend: 'SAME' as const,
    };

    expect(nextTargetOf(rows, me, { mode: 'NEXT_USER', value: null }, nameOf)).toMatchObject({
      type: 'USER',
      userName: 'B',
      pointsNeeded: 90,
    });
  });

  it("o'rinsiz, lekin ochkosi ko'p bo'lsa maqsad yo'q", () => {
    const rows = rankRows([row({ userId: 'a', points: 100 })], 'FIRST_REACHED');
    const me = {
      ...row({ userId: 'men', points: 300, eligible: false }),
      rank: null,
      trend: 'SAME' as const,
    };

    expect(nextTargetOf(rows, me, { mode: 'NEXT_USER', value: null }, nameOf)).toBeNull();
  });

  it("bo'sh reytingda maqsad yo'q", () => {
    expect(nextTargetOf([], null, { mode: 'NEXT_USER', value: null }, nameOf)).toBeNull();
  });
});
