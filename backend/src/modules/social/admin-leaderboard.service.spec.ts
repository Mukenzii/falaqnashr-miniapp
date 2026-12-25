import { effectiveRanks } from './admin-leaderboard.service';
import { WinnerStatus } from './leaderboard-winner.entity';

function row(id: string, snapshotRank: number, status = WinnerStatus.PENDING) {
  return { id, snapshotRank, status };
}

describe('effectiveRanks', () => {
  it('rad etilganlarsiz qayta raqamlaydi', () => {
    const ranks = effectiveRanks([
      row('a', 1),
      row('b', 2, WinnerStatus.REJECTED),
      row('c', 3),
      row('d', 4),
    ]);

    expect(ranks.get('a')).toBe(1);
    // Rad etilgan o'rin olmaydi...
    expect(ranks.get('b')).toBeNull();
    // ...pastdagilar esa bir o'ringa ko'tariladi.
    expect(ranks.get('c')).toBe(2);
    expect(ranks.get('d')).toBe(3);
  });

  it("do'stlar davrida o‘rin qayta raqamlanmaydi", () => {
    // Har chempion o'z guruhida 1-o'rinda: qayta raqamlash
    // ularni 1, 2, 3 deb ko'rsatar va saqlangan bosqich faqat
    // 1-o'rinni qamragani uchun qolganlari "sovrinsiz" bo'lib
    // chiqardi.
    const ranks = effectiveRanks(
      [
        row('a', 1, WinnerStatus.APPROVED),
        row('b', 1, WinnerStatus.APPROVED),
        row('c', 1, WinnerStatus.REJECTED),
      ],
      true,
    );

    expect(ranks.get('a')).toBe(1);
    expect(ranks.get('b')).toBe(1);
    expect(ranks.get('c')).toBeNull();
  });

  it('tasdiqlangan nomzod o‘rin oladi', () => {
    const ranks = effectiveRanks([row('a', 1, WinnerStatus.APPROVED), row('b', 2)]);

    expect(ranks.get('a')).toBe(1);
    expect(ranks.get('b')).toBe(2);
  });

  it('tartib `snapshotRank` bo‘yicha, kelish tartibidan qat’i nazar', () => {
    const ranks = effectiveRanks([row('c', 3), row('a', 1), row('b', 2)]);

    expect(ranks.get('a')).toBe(1);
    expect(ranks.get('c')).toBe(3);
  });

  it('hammasi rad etilsa hech kim o‘rin olmaydi', () => {
    const ranks = effectiveRanks([
      row('a', 1, WinnerStatus.REJECTED),
      row('b', 2, WinnerStatus.REJECTED),
    ]);

    expect([...ranks.values()]).toEqual([null, null]);
  });

  it("bo'sh ro'yxat", () => {
    expect(effectiveRanks([]).size).toBe(0);
  });
});
