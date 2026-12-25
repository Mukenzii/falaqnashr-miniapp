/** BullMQ navbat nomi — kontent shifrlash. */
export const CONTENT_QUEUE = 'content';

/** Shifrlash ish (job) nomi. */
export const ENCRYPT_JOB = 'encrypt-asset';

/** Job ma'lumoti. */
export interface EncryptJobData {
  assetId: string;
}
