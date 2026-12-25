import { yearlyProgress } from './yearly-challenge';

/**
 * Marafon "ortda/oldinda" hisobi **oyna ichida** (#28, A1 qarori).
 *
 * Nega test: ilgari hisob 1-yanvardan yurardi va launch oktabr
 * oxirida bo'lgani uchun har bir foydalanuvchi ilovani ochishi
 * bilan "19 ta kitob ortda" ni ko'rardi (24 × 304/365). Mahsulot
 * egasi qarori: hisob launch kunidan yoki ro'yxatdan o'tgan
 * kundan (qaysi biri keyin bo'lsa).
 */
describe('yearlyProgress — launch oynasi', () => {
  const day = (iso: string) => new Date(`${iso}T12:00:00.000Z`);

  it('oyna boshida hech kim ortda emas', () => {
    // Launch 1-noyabr, bugun ham 1-noyabr: kutilgani 0.
    const view = yearlyProgress(2026, 4, 0, day('2026-11-01'), '2026-11-01');

    expect(view.expectedByToday).toBe(0);
    expect(view.aheadBy).toBe(0);
  });

  it('oynadagi reja tekis taqsimlanadi', () => {
    // 1-noyabrdan 31-dekabrgacha 61 kun, maqsad 4 kitob.
    // 31 kun o'tganda ~2 kitob kutiladi.
    const view = yearlyProgress(2026, 4, 0, day('2026-12-01'), '2026-11-01');

    expect(view.expectedByToday).toBe(2);
    expect(view.aheadBy).toBe(-2);
  });

  it('yil oxirida butun maqsad kutiladi', () => {
    const view = yearlyProgress(2026, 4, 4, day('2026-12-31'), '2026-11-01');

    expect(view.expectedByToday).toBe(4);
    expect(view.completed).toBe(true);
  });

  it('oynasiz (eski xulq) 1-yanvardan hisoblanadi', () => {
    // Taqqoslash uchun: aynan shu kun, oyna berilmasa — 19 ta
    // ortda. Mobil jamoa ko'rgan holat.
    const view = yearlyProgress(2026, 24, 0, day('2026-10-31'), null);

    expect(view.expectedByToday).toBe(19);
  });

  it("boshqa yilga tegishli oyna e'tiborsiz qoladi", () => {
    // Launch 2026 da, so'rov 2027 uchun: 2027 o'z 1-yanvaridan
    // hisoblanadi, aks holda yangi yil eski launch kunidan
    // boshlanardi.
    const view = yearlyProgress(2027, 24, 0, day('2027-07-02'), '2026-11-01');

    expect(view.expectedByToday).toBe(12);
  });

  it("ro'yxatdan keyin qo'shilgan foydalanuvchi ham 0 dan boshlaydi", () => {
    // Oyna boshi — launch va ro'yxatdan o'tish kunining kattasi.
    const view = yearlyProgress(2026, 4, 0, day('2026-12-20'), '2026-12-20');

    expect(view.expectedByToday).toBe(0);
  });

  it("o'tgan yil uchun butun oyna o'tgan deb hisoblanadi", () => {
    const view = yearlyProgress(2025, 24, 10, day('2026-03-01'), null);

    expect(view.expectedByToday).toBe(24);
  });

  /**
   * Ko'rib chiqishdan: qisqa oynada nisbat darhol 1.0 ga
   * tegardi — 31-dekabrda qo'shilgan odam birinchi ochganda
   * "4 ta kitob ortda" ni ko'rardi. Tuzatilgan muammoning
   * aynan o'zi, faqat yil oxiriga ko'chgan.
   */
  it.each([
    ['2026-12-31', '2026-12-31'],
    ['2026-12-29', '2026-12-29'],
    ['2026-11-01', '2026-11-01'],
  ])('birinchi kuni hech kim ortda emas (%s)', (today, start) => {
    const view = yearlyProgress(2026, 4, 0, day(today), start);

    expect(view.expectedByToday).toBe(0);
    expect(view.aheadBy).toBe(0);
  });

  /**
   * Cheklov, ataylab: oyna qisqa bo'lsa reja tez o'sadi — 29-dekabrda
   * qo'shilgan odam 31-dekabrda "4 ta ortda" ni ko'radi. Bu
   * hisobning xatosi emas, maqsadning o'lchovi: uch kunda 4 kitob
   * baribir real emas. Admin maqsadni kamaytirishi yoki yil
   * almashishini kutishi mumkin. Muhimi — **birinchi kuni** hech
   * kim ortda emas (yuqoridagi test).
   */
  it("qisqa oynada reja tez o'sadi (ma'lum cheklov)", () => {
    const view = yearlyProgress(2026, 4, 0, day('2026-12-31'), '2026-12-29');

    expect(view.expectedByToday).toBe(4);
  });

  it("bir kunlik oynada bo'luvchi nolga bo'linmaydi", () => {
    const view = yearlyProgress(2026, 4, 0, day('2026-12-31'), '2026-12-31');

    expect(Number.isFinite(view.expectedByToday)).toBe(true);
    expect(view.expectedByToday).toBe(0);
  });
});
