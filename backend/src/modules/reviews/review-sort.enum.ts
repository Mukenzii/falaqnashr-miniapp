/**
 * `GET /books/:id/reviews?sort=` qiymatlari (BACKEND_API.md §3.24,
 * mobil feedback §5).
 *
 * Ilgari parametr 400 berardi va ilova saralashni qurilmada
 * qilardi — ya'ni faqat yuklangan sahifa ichida, butun sharhlar
 * ro'yxati bo'yicha emas.
 *
 * **`helpful` hozir yo'q**: u `review_helpful_votes` jadvalini va
 * `POST /reviews/:id/helpful` ni talab qiladi, ular esa "Foydali"
 * bandida (mobil ro'yxatning 31-bandi) qo'shiladi. Oq ro'yxatga
 * oldindan kiritilmadi — qabul qilib, lekin boshqa tartib berish
 * ilovani jimgina chalg'itardi.
 */
export enum ReviewSort {
  /** Yangi sharhlar birinchi — standart. */
  NEWEST = 'newest',
  OLDEST = 'oldest',
  /** Yuqori baho birinchi (teng bo'lsa yangi sharh ustun). */
  RATING_HIGH = 'rating_high',
  RATING_LOW = 'rating_low',
}

/** `sort` → TypeORM `order` obyekti. */
/**
 * Oxirgi kalit — har doim unikal `id`.
 *
 * `createdAt` unikal emas (ommaviy import bir xil `now()` yozadi) va
 * `rating` esa butunlay takrorlanadigan qiymat: teng guruhda
 * Postgres har sahifada boshqa tartib qaytarishga haqli, ya'ni
 * varaqlashda ba'zi sharh ikki marta chiqar, ba'zisi esa umuman
 * ko'rinmasdi.
 */
export function reviewOrder(sort?: ReviewSort): Record<string, 'ASC' | 'DESC'> {
  switch (sort) {
    case ReviewSort.OLDEST:
      return { createdAt: 'ASC', id: 'ASC' };
    case ReviewSort.RATING_HIGH:
      return { rating: 'DESC', createdAt: 'DESC', id: 'DESC' };
    case ReviewSort.RATING_LOW:
      return { rating: 'ASC', createdAt: 'DESC', id: 'DESC' };
    default:
      return { createdAt: 'DESC', id: 'DESC' };
  }
}
