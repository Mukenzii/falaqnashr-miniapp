import { bookRequestKey } from './book-request-key';

describe('bookRequestKey', () => {
  it('katta-kichik harf va ortiqcha bo‘shliqni tenglashtiradi', () => {
    expect(bookRequestKey('  Binafsha   SHU’LASI  ')).toBe(bookRequestKey('binafsha shu’lasi'));
  });

  it('apostrof variantlari va apostrofsiz shakl bir guruhda', () => {
    // Kirillchada apostrof umuman yo'q, shuning uchun u
    // **olib tashlanadi**, bitta belgiga keltirilmaydi.
    const forms = ["shu'lasi", 'shuʻlasi', 'shu’lasi', 'shu`lasi'];
    const keys = new Set(forms.map(bookRequestKey));

    expect(keys.size).toBe(1);
  });

  it('kirill va lotin bir guruhga tushadi', () => {
    expect(bookRequestKey('Ruhiyat ilmi')).toBe(bookRequestKey('Руҳият илми'));
  });

  it('tinish belgilari ajratuvchi bo‘ladi', () => {
    expect(bookRequestKey('Ruhiyat ilmi, 2-kitob!')).toBe(bookRequestKey('ruhiyat ilmi 2 kitob'));
  });

  it('turli kitoblar turli kalit beradi', () => {
    expect(bookRequestKey('Ruhiyat ilmi')).not.toBe(bookRequestKey('Ruhiyat ilmi 2'));
  });

  it('uzun kirill so‘rovi ustunga sig‘adigan kalit beradi', () => {
    // Transliteratsiya matnni uzaytiradi (`ғ` → `g'`): kesmasak
    // `INSERT` ustunga sig'may `500` berardi.
    const key = bookRequestKey('ғ'.repeat(200));

    expect(key.length).toBeLessThanOrEqual(200);
  });

  it('bo‘sh so‘rov bo‘sh kalit beradi', () => {
    expect(bookRequestKey('   ...   ')).toBe('');
  });
});
