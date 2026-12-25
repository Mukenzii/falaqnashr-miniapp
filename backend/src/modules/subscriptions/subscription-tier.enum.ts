/**
 * Tarif darajasi — ilova kartada "Silver"/"Gold" deb ko'rsatadi
 * (BACKEND_API.md §3.30).
 *
 * Kirish huquqini **`formats` hal qiladi**, bu maydon emas: `tier` faqat
 * ko'rinish uchun va `formats` ga mos bo'lishi tekshiriladi.
 */
export enum SubscriptionTier {
  SILVER = 'SILVER',
  GOLD = 'GOLD',
}
