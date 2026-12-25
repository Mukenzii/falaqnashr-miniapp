import { enPlural, ruPlural } from './plural';

/**
 * Qoidaning o'zi tekshiriladi, katalog emas: ilgari bu mantiq
 * `leaderboard-subtitle.ts` ichida private edi va faqat bitta
 * matn orqali bilvosita qoplangan — natijada javob
 * `"Серия 1 дней"` deb kelgan (mobil feedback #19).
 */
describe('ruPlural', () => {
  it.each([
    [1, 'день'],
    [2, 'дня'],
    [3, 'дня'],
    [4, 'дня'],
    [5, 'дней'],
    [10, 'дней'],
    [21, 'день'],
    [22, 'дня'],
    [25, 'дней'],
    [100, 'дней'],
    [101, 'день'],
  ])('%i → %s', (n, expected) => {
    expect(ruPlural(n, 'день', 'дня', 'дней')).toBe(expected);
  });

  /** 11–14 — istisno: `mod10` birlikka o'xshasa ham ko'plik. */
  it.each([
    [11, 'дней'],
    [12, 'дней'],
    [13, 'дней'],
    [14, 'дней'],
    [111, 'дней'],
    [112, 'дней'],
  ])('%i → %s (11–14 istisnosi)', (n, expected) => {
    expect(ruPlural(n, 'день', 'дня', 'дней')).toBe(expected);
  });

  it('nol — ko‘plik', () => {
    expect(ruPlural(0, 'день', 'дня', 'дней')).toBe('дней');
  });
});

describe('enPlural', () => {
  it.each([
    [0, 'books'],
    [1, 'book'],
    [2, 'books'],
    [21, 'books'],
  ])('%i → %s', (n, expected) => {
    expect(enPlural(n, 'book', 'books')).toBe(expected);
  });
});
