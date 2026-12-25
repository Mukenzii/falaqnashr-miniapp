import { Book } from './book.entity';

/**
 * Ro'yxat javoblaridan mundarijani olib tashlaydi (§3.17 tavsiyasi).
 *
 * Ikki sabab: ilova uni ro'yxatda o'qimaydi va javob behuda og'irlashadi;
 * muhimrog'i, `toc[].anchor` — kitob matnining parchalari, ya'ni ular
 * ochiq ro'yxatlarda ko'rinib turardi. `GET /books/:id` da mundarija
 * o'z joyida qoladi — ilova reader uchun uni o'sha yerdan oladi.
 */
export function stripTocFromList(books: Book[]): void {
  for (const book of books) {
    for (const edition of book.editions ?? []) {
      edition.toc = null;
    }
  }
}
