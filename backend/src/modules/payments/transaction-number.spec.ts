import { buildTransactionNumber, maskPhone } from './transaction-number';

describe('buildTransactionNumber', () => {
  const date = new Date('2027-08-23T14:32:00Z');

  it('shakli FN-YYMMDD-NNNNN', () => {
    expect(buildTransactionNumber('pm-1', date)).toMatch(/^FN-\d{6}-\d{5}$/);
  });

  it("sanani to'g'ri yozadi", () => {
    expect(buildTransactionNumber('pm-1', date)).toContain('-270823-');
  });

  // Sana Toshkent vaqtida hisoblanadi. UTC'da bu 22-avgust 20:00, Toshkentda
  // esa allaqachon 23-avgust 01:00 — chekdagi "Sana" bilan bir xil kun
  // chiqishi shart, aks holda qo'llab-quvvatlash raqamni topa olmaydi.
  it("yarim tundan keyingi to'lov Toshkent kunini oladi", () => {
    const utcEvening = new Date('2027-08-22T20:00:00Z');

    expect(buildTransactionNumber('pm-1', utcEvening)).toContain('-270823-');
  });

  it("kun almashmagan vaqtda sana o'zgarmaydi", () => {
    const noon = new Date('2027-08-23T06:00:00Z');

    expect(buildTransactionNumber('pm-1', noon)).toContain('-270823-');
  });

  // Foydalanuvchi bu raqamni qo'llab-quvvatlashga aytadi — u o'zgarmasligi shart.
  it('barqaror: bir xil kirish → bir xil raqam', () => {
    expect(buildTransactionNumber('pm-1', date)).toBe(buildTransactionNumber('pm-1', date));
  });

  it('turli tranzaksiyalar turli raqam oladi', () => {
    expect(buildTransactionNumber('pm-1', date)).not.toBe(buildTransactionNumber('pm-2', date));
  });

  it("raqamli qism doim 5 xonali (nol bilan to'ldiriladi)", () => {
    // Ko'p namuna — qisqa seriya nol bilan to'ldirilmay qolmasin.
    for (let i = 0; i < 300; i++) {
      const [, , serial] = buildTransactionNumber(`pm-${i}`, date).split('-');
      expect(serial).toHaveLength(5);
    }
  });
});

describe('maskPhone', () => {
  it("o'zbek raqamini niqoblaydi", () => {
    expect(maskPhone('+998901234567')).toBe('+998 •• ••• •• ••');
  });

  it("formatidan qat'i nazar bir xil natija", () => {
    expect(maskPhone('998 90 123 45 67')).toBe('+998 •• ••• •• ••');
  });

  it("raqam yo'q bo'lsa null", () => {
    expect(maskPhone(null)).toBeNull();
  });

  it('hech qachon haqiqiy raqamni qaytarmaydi', () => {
    expect(maskPhone('+998901234567')).not.toContain('1234567');
  });
});
