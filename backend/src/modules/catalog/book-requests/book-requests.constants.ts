import { LocalizedText } from '@common/localization';

/**
 * Kitob so'rovlari navbati.
 *
 * Nega alohida: chiqqan kitob haqida xabar guruhdagi **har bir**
 * so'raganga yuboriladi va mashhur guruhda ular minglab bo'lishi
 * mumkin. Admin so'rovi ichida yuborsak, u minutlab ketar,
 * proksi uzib qo'yar, `notifiedAt` esa allaqachon yozilgani
 * uchun qolganlar xabarni **hech qachon** olmasdi.
 */
export const BOOK_REQUESTS_QUEUE = 'book-requests';

/** Guruhdagi so'raganlarga xabar yuborish ishi. */
export const BOOK_REQUEST_NOTIFY_JOB = 'book-request-notify';

export interface BookRequestNotifyJob {
  groupId: string;
  bookId: string;
  bookTitle: LocalizedText;
}
