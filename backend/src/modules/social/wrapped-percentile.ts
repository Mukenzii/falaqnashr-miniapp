/**
 * Yil yakunidagi "eng faol N%" persentili.
 *
 * Maxraj — yil bo'yicha faol bo'lgan **hamma** foydalanuvchining
 * daqiqalari, shuning uchun uni har foydalanuvchi uchun qayta
 * so'rash butun `daily_activity` ni N marta agregatsiya qilardi.
 * Shkala yurish boshida bir marta yuklanadi va keyin faqat
 * xotirada ikkilik qidiruv bajariladi.
 *
 * Bir yurish ichida maxraj o'zgarmasligi **afzallik**: aks holda
 * uzoq qayta hisoblash davomida birinchi va oxirgi foydalanuvchi
 * turli maxrajga tushib, bir xil daqiqa uchun turli foiz olardi.
 */
export interface PercentileScale {
  /** Faol foydalanuvchilar soni. */
  readonly total: number;
  /** Daqiqalar **kamayish** tartibida. */
  readonly minutesDesc: ReadonlyArray<number>;
}

/** Faollik qatorlaridan shkala quradi. Nol va manfiy qiymatlar tashlanadi. */
export function buildPercentileScale(minutes: ReadonlyArray<number>): PercentileScale {
  const positive = minutes
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => b - a);
  return { total: positive.length, minutesDesc: positive };
}

/**
 * Berilgan qiymatdan **katta** elementlar soni. Massiv kamayish
 * tartibida bo'lgani uchun bu — birinchi `<= minutes` elementning
 * indeksi (ikkilik qidiruv).
 */
function countAbove(minutesDesc: ReadonlyArray<number>, minutes: number): number {
  let low = 0;
  let high = minutesDesc.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (minutesDesc[middle] > minutes) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * "Eng faol N%". `null` — foydalanuvchi faol bo'lmagan yoki
 * shkala bo'sh (ko'rsatadigan narsa yo'q).
 *
 * `above + 1` — o'zini ham sanaydi, shuning uchun eng faol
 * foydalanuvchi 100% emas, eng kichik foizni oladi. Kamida 1%:
 * "eng faol 0%" ma'nosiz.
 *
 * Yuqoridan 100% ga qisiladi: shkala yurish boshida muzlatiladi,
 * ya'ni shundan **keyin** faollik qo'shgan foydalanuvchi maxrajda
 * yo'q va `above` maxrajga teng bo'lib, 101% chiqishi mumkin edi.
 * SQL yo'lida bu bo'lmaydi — u o'z daqiqalarini ham sanaydi.
 */
export function topPercentFromScale(scale: PercentileScale, minutes: number): number | null {
  if (minutes <= 0 || scale.total <= 0) return null;
  const above = countAbove(scale.minutesDesc, minutes);
  const percent = Math.ceil(((above + 1) / scale.total) * 100);
  return Math.min(100, Math.max(1, percent));
}
