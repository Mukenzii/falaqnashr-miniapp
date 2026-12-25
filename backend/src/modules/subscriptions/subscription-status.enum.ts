/**
 * Foydalanuvchi obunasi holati.
 * - PENDING   — yaratildi, to'lov kutilmoqda
 * - ACTIVE    — faol (expiresAt > hozir)
 * - EXPIRED   — muddati tugagan
 * - CANCELLED — bekor qilingan (avto-yangilanmaydi)
 */
export enum SubscriptionStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}
