/**
 * Kitobning kirish modeli (gibrid: obuna + xarid). Har kitob aniq bitta modelda.
 * - FREE         — hammaga ochiq (narx yo'q)
 * - SUBSCRIPTION — faqat aktiv obunachi uchun; alohida sotilmaydi (narx yo'q)
 * - PURCHASE     — faqat bir martalik xarid orqali, abadiy (narx majburiy);
 *                  obuna bu kitobni qamramaydi
 *
 * Default — PURCHASE (yangi kitob obunaga "opt-in": admin uni alohida belgilaydi).
 */
export enum BookAccessType {
  FREE = 'FREE',
  SUBSCRIPTION = 'SUBSCRIPTION',
  PURCHASE = 'PURCHASE',
}
