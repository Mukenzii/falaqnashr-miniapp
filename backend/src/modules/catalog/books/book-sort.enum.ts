/**
 * `GET /books?sort=` qiymatlari (BACKEND_API.md §3.21, mobil
 * feedback §5, saralash hisoboti 2026-11-06 §1).
 *
 * Parametr **oq ro'yxatda**: ilgari u 400 berardi va ilova
 * saralashni qurilmada hisoblab turardi — ya'ni faqat o'sha
 * sahifadagi 20 ta kitob ichida saralanardi, butun katalog
 * bo'yicha emas.
 *
 * Berilmasa — standart tartib (`sortOrder` ↑, `createdAt` ↓)
 * **o'zgarmaydi**: adminka kitoblar ro'yxati ham shu endpointdan
 * oziqlanadi (`author-sort.enum.ts` dagi bilan bir xil sabab).
 */
export enum BookSort {
  /** Reyting ↓ (teng bo'lsa sharh soni ↓, keyin yangi kitob). */
  RATING = 'rating',
  /** Eng yangi qo'shilganlar. */
  NEWEST = 'newest',
  /** Mashhurlik: sharh soni ↓, keyin reyting ↓. */
  POPULAR = 'popular',
  /** Nomi bo'yicha alifbo tartibida (o'zbekcha nom, §3.21). */
  TITLE = 'title',
  /** Narx ↑ — alohida sotilmaydigan kitob oxirida. */
  PRICE_ASC = 'price_asc',
  /** Narx ↓ — alohida sotilmaydigan kitob oxirida. */
  PRICE_DESC = 'price_desc',
}

/**
 * Eski nomlar — **qabul qilinadi, lekin Swagger'da ko'rsatilmaydi**.
 *
 * `new` `BACKEND_API.md` §3.21 da 2026-11-03 da e'lon qilingan va
 * ishlab turgan ilovada bo'lishi mumkin; `newest` esa
 * `MOBILGA_OZGARISHLAR.md` §3 da va `GET /books/:id/reviews?sort=`
 * da. Ikkisidan birini tanlab, ikkinchisini 400 qilish ishlayotgan
 * ekranni buzardi, shuning uchun kanonik nom `newest`, `new` esa
 * jimgina shunga o'giriladi.
 */
const BOOK_SORT_ALIASES: Readonly<Record<string, BookSort>> = {
  new: BookSort.NEWEST,
};

/**
 * `GET /books/popular?period=` — qancha davr hisobga olinadi.
 *
 * `all` ham bor: katalog yangi bo'lganda 30 kunlik oyna deyarli
 * bo'sh qolishi mumkin.
 */
export enum PopularPeriod {
  WEEK = '7d',
  MONTH = '30d',
  QUARTER = '90d',
  ALL = 'all',
}

/**
 * So'z bilan yozilgan davrlar — `MOBILGA_OZGARISHLAR.md` §3 da
 * `week | month | all` deb e'lon qilingan (saralash hisoboti §2).
 * Kanonik shakl kun soni bilan (`7d`), chunki ilova hozir shuni
 * yuboradi va `90d` uchun qisqa so'z yo'q.
 */
const POPULAR_PERIOD_ALIASES: Readonly<Record<string, PopularPeriod>> = {
  week: PopularPeriod.WEEK,
  month: PopularPeriod.MONTH,
  quarter: PopularPeriod.QUARTER,
};

/**
 * Aliasni kanonik qiymatga o'giradi; tanimagan qiymat
 * **o'zgarmaydi** — uni `@IsEnum` rad etsin, aks holda xato
 * xabari "ruxsat etilgan qiymatlardan biri" o'rniga jimgina
 * standart tartibga aylanardi.
 */
function canonical<T extends string>(
  aliases: Readonly<Record<string, T>>,
  value: unknown,
): unknown {
  return typeof value === 'string' ? (aliases[value] ?? value) : value;
}

export const normalizeBookSort = (value: unknown): unknown => canonical(BOOK_SORT_ALIASES, value);

export const normalizePopularPeriod = (value: unknown): unknown =>
  canonical(POPULAR_PERIOD_ALIASES, value);

/** `period` → kun soni; `all` uchun `null`. */
export const POPULAR_PERIOD_DAYS: Readonly<Record<PopularPeriod, number | null>> = {
  [PopularPeriod.WEEK]: 7,
  [PopularPeriod.MONTH]: 30,
  [PopularPeriod.QUARTER]: 90,
  [PopularPeriod.ALL]: null,
};
