import { buildPercentileScale, topPercentFromScale } from './wrapped-percentile';

/**
 * Ilgari SQL bajargan hisob — ekvivalentlikni tekshirish uchun etalon.
 * Yuqoridan qisish **yo'q**: SQL da ham yo'q edi.
 */
function naiveTopPercent(all: number[], minutes: number): number | null {
  const positive = all.filter((value) => value > 0);
  if (minutes <= 0 || positive.length === 0) return null;
  const above = positive.filter((value) => value > minutes).length;
  return Math.max(1, Math.ceil(((above + 1) / positive.length) * 100));
}

describe('wrapped persentili', () => {
  it('nol va manfiy daqiqalarni maxrajdan chiqaradi', () => {
    const scale = buildPercentileScale([120, 0, -5, 30, Number.NaN]);
    expect(scale.total).toBe(2);
    expect(scale.minutesDesc).toEqual([120, 30]);
  });

  it("faol bo'lmagan foydalanuvchiga null qaytaradi", () => {
    expect(topPercentFromScale(buildPercentileScale([100]), 0)).toBeNull();
    expect(topPercentFromScale(buildPercentileScale([100]), -1)).toBeNull();
  });

  it("bo'sh shkalada null qaytaradi", () => {
    expect(topPercentFromScale(buildPercentileScale([]), 50)).toBeNull();
  });

  it('eng faol foydalanuvchi eng kichik foizni oladi', () => {
    const all = Array.from({ length: 100 }, (_, index) => index + 1);
    const scale = buildPercentileScale(all);
    expect(topPercentFromScale(scale, 100)).toBe(1);
    expect(topPercentFromScale(scale, 1)).toBe(100);
  });

  it("kichik guruhda foiz yaxlitlanadi, nol bo'lmaydi", () => {
    // Uch kishidan birinchisi "eng faol 34%" — 1% emas: 1/3
    // yuqoriga yaxlitlanadi. Guruh kichik bo'lgani uchun shunday.
    const scale = buildPercentileScale([500, 400, 300]);
    expect(topPercentFromScale(scale, 500)).toBe(34);
    expect(topPercentFromScale(scale, 300)).toBe(100);
  });

  it("natija hech qachon 0 bo'lmaydi", () => {
    const scale = buildPercentileScale(Array.from({ length: 5000 }, (_, i) => i + 1));
    expect(topPercentFromScale(scale, 5000)).toBe(1);
    expect(topPercentFromScale(scale, 4999)).toBe(1);
  });

  it('bir xil daqiqali foydalanuvchilar bir xil foiz oladi', () => {
    const scale = buildPercentileScale([100, 100, 100, 50]);
    expect(topPercentFromScale(scale, 100)).toBe(topPercentFromScale(scale, 100));
    // 100 dan katta hech kim yo'q → above = 0.
    expect(topPercentFromScale(scale, 100)).toBe(25);
  });

  it("shkaladan keyin qo'shilgan faollik 100% dan oshmaydi", () => {
    // Shkala yurish boshida muzlatiladi. Shundan keyin ro'yxatga
    // qo'shilgan foydalanuvchi maxrajda yo'q, ya'ni `above` maxrajga
    // teng bo'lib 101% chiqardi.
    const scale = buildPercentileScale([300, 200, 100]);
    expect(topPercentFromScale(scale, 1)).toBe(100);
  });

  it('SQL etaloni bilan bir xil natija beradi', () => {
    const datasets: number[][] = [
      [10],
      [10, 20, 30],
      [5, 5, 5, 5],
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [0, 0, 7, 1200, 45, 45, 45, 3],
      Array.from({ length: 37 }, (_, index) => (index * 13) % 101),
    ];
    // Faqat **haqiqiy** kiritmalar: foydalanuvchi o'z kohortasida
    // bo'ladi, chunki SQL maxrajni aynan `daily_activity` dan oladi.
    // Kohortada yo'q qiymatda eski SQL ham 100% dan oshib ketardi
    // (`[10]` da `minutes = 1` → 200%) — buni qisish tuzatadi, ya'ni
    // bu yerda ekvivalentlik kutilmaydi.
    for (const all of datasets) {
      const scale = buildPercentileScale(all);
      for (const minutes of [...all, 0]) {
        expect(topPercentFromScale(scale, minutes)).toBe(naiveTopPercent(all, minutes));
      }
    }
  });
});
