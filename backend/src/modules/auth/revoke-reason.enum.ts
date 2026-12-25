/**
 * Refresh token nima uchun bekor qilingani. Klientga sababni tushuntirish
 * uchun (`SESSION_REPLACED`) va diagnostika uchun saqlanadi.
 */
export enum RevokeReason {
  /** Oddiy rotatsiya — token yangisiga almashtirildi. */
  ROTATED = 'ROTATED',
  /** Boshqa qurilmadan kirildi va qurilma limiti oshdi — sessiya siqib chiqarildi. */
  DEVICE_LIMIT = 'DEVICE_LIMIT',
  /**
   * **Ayni o'sha qurilmadan** qayta kirildi — eski sessiya yangisiga
   * almashtirildi. Bu foydalanuvchi uchun xato emas, shuning uchun
   * `ROTATED` kabi grace oynasidan foydalanadi va `SESSION_REPLACED`
   * qaytarmaydi (u faqat `DEVICE_LIMIT` uchun).
   */
  RELOGIN = 'RELOGIN',
  /** Foydalanuvchi tizimdan chiqdi (yoki akkaunt o'chirildi/bloklandi). */
  LOGOUT = 'LOGOUT',
}

/**
 * Grace oynasidan foydalana oladigan sabablar: sessiya **o'sha qurilmada**
 * qonuniy ravishda yangisiga almashtirilgan holatlar. Bu vaqtda uchib
 * kelayotgan refresh so'rovi 401 olmasligi kerak.
 *
 * `DEVICE_LIMIT` va `LOGOUT` ataylab tashqarida: ular sessiyani darhol
 * o'ldirishi kerak.
 */
export const GRACE_ELIGIBLE_REASONS: readonly RevokeReason[] = [
  RevokeReason.ROTATED,
  RevokeReason.RELOGIN,
];
