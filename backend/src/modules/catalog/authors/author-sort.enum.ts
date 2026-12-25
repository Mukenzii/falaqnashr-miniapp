/**
 * `GET /authors?sort=` qiymatlari (BACKEND_API.md §3.22).
 *
 * Parametr **oq ro'yxatda**: backend avval deploy qilinadi, keyin v2
 * ilovasi uni yubora boshlaydi. Berilmasa — standart tartib
 * (`createdAt` ↓), chunki adminka ro'yxati ham shu endpointdan.
 */
export enum AuthorSort {
  POPULAR = 'popular',
}
