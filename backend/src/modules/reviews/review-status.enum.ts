/**
 * Sharh moderatsiya holati (`moderation.md` §4).
 *
 * `PENDING → APPROVED | REJECTED`. Ko'rinish holatga **va**
 * `reviewModeration.moderationMode` ga bog'liq: `POST` (standart)
 * da `PENDING` sharh darhol ko'rinadi va admin uni keyin
 * yashiradi, `PRE` da esa tasdiqlanmaguncha ko'rinmaydi.
 */
export enum ReviewStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** Avto-moderatsiya signali (§7.3). */
export enum ReviewAutoFlag {
  BANNED_WORD = 'BANNED_WORD',
  LINK = 'LINK',
  PHONE = 'PHONE',
}
