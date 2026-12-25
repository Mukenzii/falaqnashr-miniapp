/**
 * Taklif holati (social.md §6).
 *
 * `JOINED` → `QUALIFIED` → `REWARDED` yo'li bir tomonlama;
 * `REJECTED` — admin qarori va yakuniy (§10.2).
 */
export enum InviteStatus {
  /** Kod bilan ro'yxatdan o'tdi, do'stlik yaratildi. */
  JOINED = 'JOINED',
  /** Do'st `inviteeMinMinutes` valid daqiqani bajardi. */
  QUALIFIED = 'QUALIFIED',
  /** Yong'oq berildi (`INVITE:{inviteeId}`). */
  REWARDED = 'REWARDED',
  /** Admin rad etdi — mukofot keyin ham berilmaydi. */
  REJECTED = 'REJECTED',
}

/** Operator ro'yxatidagi signallar (social.md §12). */
export enum InviteFlag {
  /** Taklif qiluvchi bilan bir qurilma. */
  SAME_DEVICE = 'SAME_DEVICE',
  /** Taklif qiluvchining oylik mukofot limiti to'lgan. */
  MONTHLY_CAP = 'MONTHLY_CAP',
  /** Qisqa vaqtda ko'p taklif (1 soatda ≥ 5). */
  BURST_SIGNUPS = 'BURST_SIGNUPS',
}

/** Do'stlik qanday paydo bo'lgani (Q7: hozircha faqat taklif). */
export enum FriendshipSource {
  INVITE = 'INVITE',
}
