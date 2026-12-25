/**
 * Audit jurnalidagi amal turlari (ADMIN_API.md §1.7, moderation.md §6.2).
 * Panel noma'lum kodni xom ko'rinishda ko'rsatadi, shuning uchun ro'yxat
 * bosqichma-bosqich to'ldiriladi.
 */
export enum AuditAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  /** Yong'oqni qo'lda tuzatish (moderation.md §2.3). */
  ACORNS_ADJUST = 'ACORNS_ADJUST',
  /** Anti-cheat: sessiya yong'og'ini bekor qilish (§3). */
  SESSION_REVOKE = 'SESSION_REVOKE',
  /** "Normal deb belgilash" — bayroqli sessiya yopildi (§3.3). */
  SESSION_DISMISS = 'SESSION_DISMISS',
  /** Seriyani qo'lda o'rnatish (§2.5). */
  STREAK_SET = 'STREAK_SET',
  /** Muzlatgich berish (§2.6). */
  FREEZE_GRANT = 'FREEZE_GRANT',
  /** Nishonni qo'lda berish/olib qo'yish (§2.7). */
  BADGE_GRANT = 'BADGE_GRANT',
  BADGE_REVOKE = 'BADGE_REVOKE',
  /** Anti-cheat kuzatuvi (§2.8). */
  USER_WATCH = 'USER_WATCH',
  USER_UNWATCH = 'USER_UNWATCH',
  /** Reytingdan chetlatish (§2.4). */
  LEADERBOARD_BAN = 'LEADERBOARD_BAN',
  LEADERBOARD_UNBAN = 'LEADERBOARD_UNBAN',
}

/** Audit yozuvi qaysi obyektga tegishli. */
export enum AuditEntityType {
  SETTING = 'SETTING',
  PLAN = 'PLAN',
  SERIES = 'SERIES',
  BOOK_V2_META = 'BOOK_V2_META',
  CHAPTER_MAP = 'CHAPTER_MAP',
  BANNER_V2_META = 'BANNER_V2_META',
  USER = 'USER',
  ACTIVITY_SESSION = 'ACTIVITY_SESSION',
}
