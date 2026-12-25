/**
 * Kitob xaridining qamrovi (B5, taqdimot 3.1).
 *
 * `BOTH` — kitobning **barcha** formatlari (bitta formatli kitobda
 * o'sha yagona format). Eski xaridlarda format yo'q (`NULL`) va ular
 * ham ikkala formatni ochadi (qaror 2026-12-12: odamdan pul olingan,
 * huquqi toraytirilmaydi).
 */
export enum PurchaseFormat {
  EBOOK = 'EBOOK',
  AUDIO = 'AUDIO',
  BOTH = 'BOTH',
}
