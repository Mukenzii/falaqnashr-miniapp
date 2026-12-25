import { rowSubtitle } from './leaderboard-subtitle';

/**
 * Qator ostidagi matnda son shakli (mobil feedback #19).
 *
 * Ruscha uchta shakl talab qiladi (1 день / 2 дня / 5 дней),
 * inglizcha ikkita; o'zbekcha son bilan kelishmaydi.
 */
describe('rowSubtitle — son shakllari', () => {
  const facts = (
    over: Partial<{ streak: number; books: number; minutesYesterday: number }> = {},
  ) => ({
    streak: 0,
    books: 0,
    minutesYesterday: 0,
    ...over,
  });

  const streakFor = (n: number) => rowSubtitle('REGION_STREAK', 'GLOBAL', facts({ streak: n }));
  const booksFor = (n: number) => rowSubtitle('REGION_BOOKS', 'GLOBAL', facts({ books: n }));
  const minutesFor = (n: number) =>
    rowSubtitle('YESTERDAY_MINUTES', 'GLOBAL', facts({ minutesYesterday: n }));

  it('seriya: ruscha uchta shakl', () => {
    expect(streakFor(1)?.ru).toBe('Серия 1 день');
    expect(streakFor(2)?.ru).toBe('Серия 2 дня');
    expect(streakFor(4)?.ru).toBe('Серия 4 дня');
    expect(streakFor(5)?.ru).toBe('Серия 5 дней');
    expect(streakFor(21)?.ru).toBe('Серия 21 день');
  });

  it('ruscha istisnolar: 11–14 har doim ko‘plik', () => {
    expect(streakFor(11)?.ru).toBe('Серия 11 дней');
    expect(streakFor(12)?.ru).toBe('Серия 12 дней');
    expect(streakFor(14)?.ru).toBe('Серия 14 дней');
    expect(streakFor(111)?.ru).toBe('Серия 111 дней');
    expect(streakFor(101)?.ru).toBe('Серия 101 день');
  });

  it('kitoblar: ruscha va inglizcha', () => {
    expect(booksFor(1)?.ru).toBe('1 книга');
    expect(booksFor(3)?.ru).toBe('3 книги');
    expect(booksFor(7)?.ru).toBe('7 книг');
    expect(booksFor(1)?.en).toBe('1 book');
    expect(booksFor(2)?.en).toBe('2 books');
  });

  it('daqiqalar: ruscha va inglizcha', () => {
    expect(minutesFor(1)?.ru).toBe('Вчера читал(а) 1 минуту');
    expect(minutesFor(3)?.ru).toBe('Вчера читал(а) 3 минуты');
    expect(minutesFor(10)?.ru).toBe('Вчера читал(а) 10 минут');
    expect(minutesFor(1)?.en).toBe('Read 1 minute yesterday');
    expect(minutesFor(5)?.en).toBe('Read 5 minutes yesterday');
  });

  it("o'zbekcha son bilan kelishmaydi", () => {
    expect(streakFor(1)?.uz).toBe('1 kun seriya');
    expect(streakFor(5)?.uz).toBe('5 kun seriya');
  });

  it('nol bo‘lsa matn yo‘q', () => {
    expect(streakFor(0)).toBeNull();
    expect(booksFor(0)).toBeNull();
    expect(minutesFor(0)).toBeNull();
  });
});
