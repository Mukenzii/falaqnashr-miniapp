/**
 * Shifrlangan asset hayot sikli.
 * - AWAITING_UPLOAD — presigned URL berildi, admin R2'ga yuklashi kutilmoqda
 * - PROCESSING      — navbatga qo'yildi, worker shifrlamoqda
 * - READY           — shifrlandi, R2'da ciphertext tayyor
 * - FAILED          — qayta ishlashda xato (processingError'da sabab)
 */
export enum AssetStatus {
  AWAITING_UPLOAD = 'AWAITING_UPLOAD',
  PROCESSING = 'PROCESSING',
  READY = 'READY',
  FAILED = 'FAILED',
}
