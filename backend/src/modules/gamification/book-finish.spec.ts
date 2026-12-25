import { hasEnoughTime, reachedThreshold } from './book-finish';

describe('reachedThreshold', () => {
  it('chegaraga yetgan foiz', () => {
    expect(reachedThreshold(96, 95)).toBe(true);
    expect(reachedThreshold(95, 95)).toBe(true);
  });

  it('chegaraga yetmagan foiz', () => {
    expect(reachedThreshold(94, 95)).toBe(false);
  });

  it("allaqachon chegaradan yuqori kitob ham o'tadi", () => {
    // Q18 himoyasi bu yerda emas: v2 dan oldin tugatilganlarning
    // `BOOK:{userId}:{bookId}` kaliti migratsiya bilan band
    // qilingan, kalit esa unikal. Qat'iy "kesib o'tish" sharti
    // vaqtinchalik har qanday to'siqda mukofotni butunlay yo'q
    // qilardi.
    expect(reachedThreshold(99, 95)).toBe(true);
  });
});

describe('hasEnoughTime', () => {
  it('ulushga yetgan vaqt', () => {
    // 10 soatlik kitob, ulush 0.3 → 3 soat kerak.
    expect(hasEnoughTime(10_800, 36_000, 0.3)).toBe(true);
    expect(hasEnoughTime(10_799, 36_000, 0.3)).toBe(false);
  });

  it("keskin foiz sakrashi yong'oq bermaydi", () => {
    // 5% dan 100% ga sakragan odamning sarflagan vaqti nol.
    expect(hasEnoughTime(0, 36_000, 0.3)).toBe(false);
  });

  it("kutilgan vaqt noma'lum bo'lsa tasdiqlanmaydi", () => {
    expect(hasEnoughTime(100_000, null, 0.3)).toBe(false);
    expect(hasEnoughTime(100_000, 0, 0.3)).toBe(false);
  });
});
