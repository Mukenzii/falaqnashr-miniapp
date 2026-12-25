/** Bayram hodisasi turlari (BACKEND_API.md §3.10). */
export enum CelebrationType {
  GOAL_REACHED = 'GOAL_REACHED',
  STREAK_MILESTONE = 'STREAK_MILESTONE',
  LEVEL_UP = 'LEVEL_UP',
  BADGE_UNLOCKED = 'BADGE_UNLOCKED',
  BOOK_FINISHED = 'BOOK_FINISHED',
  GIFT_READY = 'GIFT_READY',
  REWARD_UNLOCKED = 'REWARD_UNLOCKED',
  REVIEW_APPROVED = 'REVIEW_APPROVED',
  INVITE_QUALIFIED = 'INVITE_QUALIFIED',
  LEADERBOARD_WIN = 'LEADERBOARD_WIN',
  STREAK_RESET = 'STREAK_RESET',
  FREEZE_USED = 'FREEZE_USED',
}

/** Ilova hodisani qanday ko'rsatadi. */
export enum CelebrationDisplay {
  MODAL = 'MODAL',
  BANNER = 'BANNER',
  TOAST = 'TOAST',
}

/**
 * Har tur uchun ko'rsatish usuli (§3.10 jadvali).
 *
 * Kodda qat'iy: ilova `V2Celebration` (modal), banner va toast
 * uchun uchta boshqa ekran chizadi, ya'ni bu ko'rinish turining
 * ajralmas qismi, admin sozlamasi emas.
 */
export const CELEBRATION_DISPLAY: Readonly<Record<CelebrationType, CelebrationDisplay>> = {
  [CelebrationType.GOAL_REACHED]: CelebrationDisplay.MODAL,
  [CelebrationType.STREAK_MILESTONE]: CelebrationDisplay.TOAST,
  [CelebrationType.LEVEL_UP]: CelebrationDisplay.MODAL,
  [CelebrationType.BADGE_UNLOCKED]: CelebrationDisplay.MODAL,
  [CelebrationType.BOOK_FINISHED]: CelebrationDisplay.MODAL,
  [CelebrationType.GIFT_READY]: CelebrationDisplay.BANNER,
  [CelebrationType.REWARD_UNLOCKED]: CelebrationDisplay.TOAST,
  [CelebrationType.REVIEW_APPROVED]: CelebrationDisplay.TOAST,
  [CelebrationType.INVITE_QUALIFIED]: CelebrationDisplay.TOAST,
  [CelebrationType.LEADERBOARD_WIN]: CelebrationDisplay.MODAL,
  [CelebrationType.STREAK_RESET]: CelebrationDisplay.BANNER,
  [CelebrationType.FREEZE_USED]: CelebrationDisplay.TOAST,
};

/**
 * Bir vaqtda bir nechta MODAL bo'lsa ko'rsatish tartibi
 * (§3.10, 2026-10-19 da ilova tartibiga moslandi).
 *
 * `BOOK_FINISHED` ro'yxatga kirmaydi — u reader ichida, hammasidan
 * oldin ko'rsatiladi. Tartib `celebrations.modalOrder` sozlamasi
 * bilan o'zgartiriladi, bu esa standart.
 */
export const DEFAULT_MODAL_ORDER: readonly CelebrationType[] = [
  CelebrationType.GOAL_REACHED,
  CelebrationType.BADGE_UNLOCKED,
  CelebrationType.LEVEL_UP,
  CelebrationType.LEADERBOARD_WIN,
];
