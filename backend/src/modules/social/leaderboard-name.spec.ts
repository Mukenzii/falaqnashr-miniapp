import { anonymousName, anonymousNumber, displayName, initialsOf } from './leaderboard-name';

describe('displayName', () => {
  it('standart shakl — ism va familiya bosh harfi', () => {
    expect(displayName('Madina Abdullayeva', 'FIRST_NAME_LAST_INITIAL')).toBe('Madina A.');
    expect(displayName('Madina', 'FIRST_NAME_LAST_INITIAL')).toBe('Madina');
  });

  it('boshqa shakllar', () => {
    expect(displayName('Madina Abdullayeva', 'FIRST_NAME')).toBe('Madina');
    expect(displayName('Madina Abdullayeva', 'FULL_NAME')).toBe('Madina Abdullayeva');
  });

  it("ortiqcha bo'shliqlar va bo'sh ism", () => {
    expect(displayName('  Madina   Abdullayeva ', 'FIRST_NAME_LAST_INITIAL')).toBe('Madina A.');
    expect(displayName(null, 'FULL_NAME')).toBe('');
    expect(displayName('   ', 'FULL_NAME')).toBe('');
  });

  it("kirill va o'zbek harflari buzilmaydi", () => {
    expect(displayName('Мадина Абдуллаева', 'FIRST_NAME_LAST_INITIAL')).toBe('Мадина А.');
    expect(displayName("G'ulom O'rinov", 'FIRST_NAME_LAST_INITIAL')).toBe("G'ulom O'.");
  });
});

describe('initialsOf', () => {
  it('ikkitagacha bosh harf', () => {
    expect(initialsOf('Madina Abdullayeva')).toBe('MA');
    expect(initialsOf('Ali')).toBe('A');
    expect(initialsOf('Ali Valiyev Qosimov')).toBe('AV');
    // `oʻ` va `gʻ` — bitta harf.
    expect(initialsOf("G'ulom O'rinov")).toBe("G'O'");
    expect(initialsOf(null)).toBe('');
  });
});

describe('anonymousNumber', () => {
  it('bir xil foydalanuvchiga har doim bir xil raqam', () => {
    const id = '7ea2ba8a-a502-490a-b6a0-f79e0277812d';

    expect(anonymousNumber(id)).toBe(anonymousNumber(id));
    expect(anonymousNumber(id)).toBeGreaterThanOrEqual(100_000);
    expect(anonymousNumber(id)).toBeLessThanOrEqual(999_999);
  });

  it('shablonni to‘ldiradi', () => {
    const name = anonymousName('7ea2ba8a-a502-490a-b6a0-f79e0277812d', { uz: 'Kitobxon #{n}' });

    expect(name.uz).toMatch(/^Kitobxon #\d{6}$/);
  });

  it("100 ta qatorda to'qnashuv kam uchraydi", () => {
    const ids = Array.from(
      { length: 100 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    const numbers = new Set(ids.map(anonymousNumber));

    // To'rt xonali raqamda bu 60 ga yaqin tushardi.
    expect(numbers.size).toBeGreaterThanOrEqual(99);
  });
});
