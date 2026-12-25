/**
 * Yong'oq ledgeri kodlari (BACKEND_API.md §3.5).
 *
 * Ikki guruhga bo'linadi va bu farq muhim:
 *
 * — **Qoida kodlari** (`EARN_RULE_CODES`) adminkadagi `earnRules`
 *   sozlamasidan boshqariladi: miqdor, kunlik chegara va
 *   `countsForLeaderboard` o'sha yerdan o'qiladi.
 * — **Tizim kodlari** `earnRules` ga **qo'shilmaydi** va ularning
 *   reytingga ta'siri kodda qat'iy belgilangan (§3.5). Admin ularni
 *   tahrirlay olmaydi, aks holda qo'lda tuzatish bilan reyting
 *   "to'ldirib" qo'yilishi mumkin edi.
 */
export enum AcornCode {
  // ── Qoida kodlari (earnRules) ─────────────────────────────────
  ACTIVE_MINUTE = 'ACTIVE_MINUTE',
  CHAPTER_FINISHED = 'CHAPTER_FINISHED',
  DAILY_GOAL = 'DAILY_GOAL',
  STREAK_7 = 'STREAK_7',
  BOOK_FINISHED = 'BOOK_FINISHED',
  REVIEW = 'REVIEW',
  HIGHLIGHT = 'HIGHLIGHT',
  INVITE = 'INVITE',
  BADGE_UNLOCKED = 'BADGE_UNLOCKED',
  SUBSCRIPTION_PURCHASED = 'SUBSCRIPTION_PURCHASED',
  LEADERBOARD_PRIZE = 'LEADERBOARD_PRIZE',

  // ── Tizim kodlari ─────────────────────────────────────────────
  /** Admin qo'lda tuzatishi — reytingga **hech qachon** kirmaydi (Q4). */
  ADMIN_ADJUSTMENT = 'ADMIN_ADJUSTMENT',
  /** Sovg'a qutisi yoki sovg'alar yo'lidagi yong'oq bonusi. */
  GIFT_ACORN_BONUS = 'GIFT_ACORN_BONUS',
  /** Anti-cheat: bekor qilingan sessiyaning teskari yozuvi. */
  SESSION_REVERSAL = 'SESSION_REVERSAL',
}

/** `earnRules` sozlamasi boshqaradigan kodlar. */
export const EARN_RULE_CODES = [
  AcornCode.ACTIVE_MINUTE,
  AcornCode.CHAPTER_FINISHED,
  AcornCode.DAILY_GOAL,
  AcornCode.STREAK_7,
  AcornCode.BOOK_FINISHED,
  AcornCode.REVIEW,
  AcornCode.HIGHLIGHT,
  AcornCode.INVITE,
  AcornCode.BADGE_UNLOCKED,
  AcornCode.SUBSCRIPTION_PURCHASED,
  AcornCode.LEADERBOARD_PRIZE,
] as const;

/**
 * Tizim kodlarining reytingga ta'siri — qat'iy (§3.5).
 *
 * `SESSION_REVERSAL` bu yerda yo'q: u asl yozuvdan **nusxa oladi**,
 * aks holda reytingdan olib tashlanishi kerak bo'lgan ball o'rnida
 * qolardi.
 */
export const SYSTEM_CODE_LEADERBOARD: Readonly<Record<string, boolean>> = {
  [AcornCode.ADMIN_ADJUSTMENT]: false,
  [AcornCode.GIFT_ACORN_BONUS]: false,
};

export function isEarnRuleCode(code: string): code is AcornCode {
  return (EARN_RULE_CODES as readonly string[]).includes(code);
}
