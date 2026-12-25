/**
 * To'lov tarixidagi yozuv turi (§3.32). Ilova shu bo'yicha filtrlaydi
 * ("Barchasi | Obunalar | Kitoblar") va kartani boshqacha chizadi.
 */
export enum PaymentKind {
  SUBSCRIPTION = 'SUBSCRIPTION',
  BOOK = 'BOOK',
}

/**
 * To'lov tarixidagi holat. Buyurtma holatidan farq qiladi: bu yerda
 * **to'lovning** taqdiri ko'rsatiladi.
 *
 * - `PAID`     — tranzaksiya bajarilgan;
 * - `FAILED`   — bajarilmasdan bekor qilindi (kassa yopildi, muddat o'tdi) —
 *                ilovada "O'tmadi";
 * - `REFUNDED` — bajarilgandan keyin qaytarildi.
 *
 * `PENDING` ataylab yo'q: boshlangan-u yakunlanmagan to'lov tarixga
 * tushmaydi (§3.32).
 */
export enum PaymentHistoryStatus {
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

/**
 * To'lov usuli. Hozir yagona provayder — Payme (Octobank keyinroq), lekin
 * ilova chekda usulni ko'rsatadi, shuning uchun maydon shartnomada bor.
 */
export enum PaymentMethod {
  PAYME = 'PAYME',
}
