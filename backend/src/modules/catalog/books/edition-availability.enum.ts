/**
 * Nashr holati (content.md §6) — "Audio · Tez orada" yozuvi uchun.
 *
 * Kitob `status` idan farq qiladi: u butun kitob nashr qilinganini
 * bildiradi, bu esa **bitta formatning** tayyorligini. Format `COMING_SOON`
 * bo'lsa ilova uni ko'rsatadi, lekin ochmaydi.
 */
export enum EditionAvailability {
  AVAILABLE = 'AVAILABLE',
  COMING_SOON = 'COMING_SOON',
}
