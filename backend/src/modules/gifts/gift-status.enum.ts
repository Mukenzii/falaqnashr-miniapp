/**
 * Sovg'a obunasi holati (B13).
 *
 * - `PENDING`  — sovg'a yaratildi, to'lov kutilmoqda;
 * - `PAID`     — to'langan, oluvchi qabul qilishi mumkin;
 * - `REDEEMED` — qabul qilindi (oluvchida obuna boshlandi);
 * - `REFUNDED` — to'lov qaytarildi (Payme), sovg'a bekor.
 *
 * Qabul qilish muddati o'tgani alohida holat emas — `redeemBy` dan
 * hisoblanadi (o'tgan sovg'a `PAID` bo'lib qoladi).
 */
export enum GiftStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  REDEEMED = 'REDEEMED',
  REFUNDED = 'REFUNDED',
}
