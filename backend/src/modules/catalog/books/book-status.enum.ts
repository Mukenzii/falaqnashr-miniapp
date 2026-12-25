/**
 * Kitob holati (admin workflow). TZ: draft → processing → published.
 * - DRAFT      — yangi yaratilgan, hali tayyor emas
 * - PROCESSING — fayllar yuklanib/shifrlanyapti (background job)
 * - PUBLISHED  — ommaviy katalogda ko'rinadi
 */
export enum BookStatus {
  DRAFT = 'DRAFT',
  PROCESSING = 'PROCESSING',
  PUBLISHED = 'PUBLISHED',
}
