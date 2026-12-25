import { normalizeSourceCode } from './traffic-source.rules';

describe('normalizeSourceCode', () => {
  it('to‘g‘ri kodni o‘zgarishsiz qoldiradi', () => {
    expect(normalizeSourceCode('instagram-dekabr')).toBe('instagram-dekabr');
  });

  it('registr va bo‘sh joyni tozalaydi', () => {
    // `utm_source` qiymatlari ko'pincha shu ko'rinishda keladi.
    expect(normalizeSourceCode('  Instagram Dekabr ')).toBe('instagram-dekabr');
    expect(normalizeSourceCode('instagram_dekabr')).toBe('instagram-dekabr');
  });

  it('havoladagi axlatni tashlaydi', () => {
    // Havolani kim yozgani noma'lum: bazaga faqat tanilgan belgilar
    // tushishi kerak.
    expect(normalizeSourceCode('insta<script>gram')).toBe('instascriptgram');
    expect(normalizeSourceCode('---')).toBeNull();
    expect(normalizeSourceCode('')).toBeNull();
    expect(normalizeSourceCode('a')).toBeNull();
  });

  it('string bo‘lmagan qiymat uchun null', () => {
    // Query parametri massiv bo'lib kelishi mumkin (`?manba=a&manba=b`).
    expect(normalizeSourceCode(['a', 'b'])).toBeNull();
    expect(normalizeSourceCode(undefined)).toBeNull();
    expect(normalizeSourceCode(42)).toBeNull();
  });

  it('uzun qiymatni kesadi va chiziqcha qoldirmaydi', () => {
    const long = `${'a'.repeat(31)}-bcd`;
    const code = normalizeSourceCode(long);
    expect(code).toBe('a'.repeat(31));
    expect(code).not.toMatch(/-$/);
  });

  it('`none` band — adminkadagi "manbasi yo‘q" filtri', () => {
    expect(normalizeSourceCode('none')).toBeNull();
    expect(normalizeSourceCode('NONE')).toBeNull();
  });
});
