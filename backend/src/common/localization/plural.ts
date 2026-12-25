/**
 * Son bilan kelishadigan matn shakllari.
 *
 * Nega umumiy: ruscha va inglizcha shablonni **sondan mustaqil**
 * yozib bo'lmaydi. Reyting matnlarida bu e'tibordan chetda qolib,
 * javob `"Серия 1 дней"` deb kelgan edi (mobil feedback #19).
 * Ikkinchi joy (daraja ochilishlari) paydo bo'lgach, qoida bitta
 * manbaga chiqarildi — aks holda xato har yangi matnda qaytardi.
 *
 * O'zbekcha (lotin va kirill) son bilan kelishmaydi — `"1 kun"`,
 * `"5 kun"` — shuning uchun ularga helper kerak emas.
 */

/** Ruscha son shakli: 1 день · 2 дня · 5 дней. */
export function ruPlural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }
  return many;
}

/** Inglizcha: 1 book · 2 books. Shu bilan `"1 books"` ham yopiladi. */
export function enPlural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}
