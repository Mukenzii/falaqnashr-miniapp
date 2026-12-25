import { isAllowedDeepLink } from './deep-link';

describe('isAllowedDeepLink', () => {
  it('ilova sxemasi va https qabul qilinadi', () => {
    expect(isAllowedDeepLink('falaq://book/abc')).toBe(true);
    expect(isAllowedDeepLink('https://falaqnashr.uz/kitob/abc')).toBe(true);
  });

  it("bo'sh satr — havola yo'q degani", () => {
    expect(isAllowedDeepLink('')).toBe(true);
    expect(isAllowedDeepLink('   ')).toBe(true);
  });

  it('kod ishga tushiradigan sxemalar rad etiladi', () => {
    // Ilova havola bo'yicha navigatsiya qiladi — bu kod
    // ishga tushirish nuqtasi.
    expect(isAllowedDeepLink('javascript:alert(1)')).toBe(false);
    expect(isAllowedDeepLink('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isAllowedDeepLink('intent://scan/#Intent;scheme=zxing;end')).toBe(false);
    expect(isAllowedDeepLink('file:///etc/passwd')).toBe(false);
  });

  it('shifrlanmagan http rad etiladi', () => {
    expect(isAllowedDeepLink('http://falaqnashr.uz/kitob')).toBe(false);
  });

  it('sxemasiz havola rad etiladi', () => {
    expect(isAllowedDeepLink('falaqnashr.uz/kitob')).toBe(false);
    expect(isAllowedDeepLink('//evil.uz')).toBe(false);
  });

  it("shablon o'zgaruvchilari havolani buzmaydi", () => {
    expect(isAllowedDeepLink('falaq://book/{bookId}/listen')).toBe(true);
    expect(isAllowedDeepLink('https://falaqnashr.uz/i/{code}')).toBe(true);
  });

  it('500 belgidan uzun havola rad etiladi', () => {
    expect(isAllowedDeepLink(`falaq://book/${'a'.repeat(500)}`)).toBe(false);
  });
});
