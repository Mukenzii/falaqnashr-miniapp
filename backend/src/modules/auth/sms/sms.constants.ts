export const SMS_QUEUE = 'sms';
export const SEND_SMS_JOB = 'send-sms';

/** Provayder qoldig'ini nazorat qiladigan takrorlanuvchi ish. */
export const SMS_BALANCE_JOB = 'sms-balance-check';
/** Kuniga ikki marta — ish kuni boshida va kechqurun. */
export const SMS_BALANCE_PATTERN = '0 8,20 * * *';
export const SMS_BALANCE_TZ = 'Asia/Tashkent';

export interface SendSmsJobData {
  phone: string;
  message: string;
}

/**
 * Navbatdagi ish ma'lumoti. Balans nazorati ma'lumotsiz ishlaydi, shuning
 * uchun maydonlar ixtiyoriy — `SEND_SMS_JOB` da ular albatta bo'ladi.
 */
export type SmsJobData = Partial<SendSmsJobData>;
