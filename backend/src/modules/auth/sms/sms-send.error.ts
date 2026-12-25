/**
 * SMS provayderi yuborishdan bosh tortdi.
 *
 * `message` ataylab i18n kaliti (`auth.sms_send_failed`) bo'lib qoladi.
 * Bugun bu xato HTTP javobiga **chiqmaydi** (`send` faqat BullMQ
 * worker'idan chaqiriladi, `requestOtp` esa navbatga qo'yib darhol
 * qaytadi), lekin kalit saqlangani so'rov ichidan chaqirilgan kunda
 * foydalanuvchi provayderning inglizcha matnini emas, tarjimani olishini
 * kafolatlaydi. Narxi bor: BullMQ `failedReason` da ham shu kalit
 * saqlanadi, ya'ni navbat yozuvidan sabab bilinmaydi — sabab log va
 * Telegram ogohlantirishida.
 *
 * Provayderning **haqiqiy** sababi (`"Please, fill the balance"`) alohida
 * `reason` maydonida turadi. Oldin u faqat logda qolardi va Telegramdagi
 * ogohlantirish `auth.sms_send_failed` deb yozilardi — xabar kelsa ham
 * nima qilish kerakligi ko'rinmasdi.
 */
export class SmsSendError extends Error {
  constructor(
    readonly reason: string,
    readonly status?: number,
  ) {
    super('auth.sms_send_failed');
    this.name = 'SmsSendError';
  }
}

/**
 * Xato uchun odam o'qiydigan sabab: provayderning o'z matni bo'lsa —
 * o'sha, bo'lmasa xatoning `message` i.
 *
 * `instanceof` emas, **maydon bo'yicha** tekshiriladi — sinf nusxasi
 * ikkilangan holatda ham (masalan ikki xil `node_modules` daraxti) sabab
 * yo'qolmaydi.
 *
 * DIQQAT: BullMQ `failedReason` dan **tiklangan** xatoda faqat `message`
 * bo'ladi — worker alohida jarayonga ko'chirilsa sabab i18n kalitiga
 * qaytadi va bu funksiya ham uni qutqarmaydi.
 */
export function errorReason(error: unknown): string {
  const reason = (error as { reason?: unknown } | null | undefined)?.reason;
  if (typeof reason === 'string' && reason.trim()) {
    return reason;
  }
  if (!(error instanceof Error)) {
    return String(error ?? '').trim() || 'sabab aytilmadi';
  }

  const message = error.message.trim();
  const cause = causeText(error.cause);
  const full = cause && !message.includes(cause) ? `${message}: ${cause}` : message;
  return full || 'sabab aytilmadi';
}

/**
 * `error.cause` dagi haqiqiy sabab.
 *
 * Majburiy: `fetch` (undici) ulanish nosozliklarida `TypeError: fetch failed`
 * tashlaydi, `ECONNREFUSED` / `ENOTFOUND` / TLS xatosi esa **faqat** `cause`
 * da turadi. Qaralmasa Telegramdagi sabab `fetch failed` bo'lib,
 * `auth.sms_send_failed` dan deyarli farq qilmasdi — ya'ni bu o'zgarishning
 * maqsadi bajarilmay qolardi.
 */
function causeText(cause: unknown): string {
  if (!cause) {
    return '';
  }
  const code = (cause as { code?: unknown }).code;
  if (typeof code === 'string' && code.trim()) {
    return code.trim();
  }
  if (cause instanceof Error) {
    return cause.message.trim();
  }
  return typeof cause === 'string' ? cause.trim() : '';
}
