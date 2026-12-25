/**
 * Obuna qaysi yo'l bilan paydo bo'lgani (BACKEND_API.md §3.31).
 *
 * Ilova buni **faqat ko'rsatish uchun** o'qiydi: xaridlar tarixida
 * `PAYMENT` bo'lmagan yozuvlarni to'lov sifatida ko'rsatmaydi. Kirish
 * huquqini baribir `status` + `expiresAt` + `formats` hal qiladi.
 *
 * - `PAYMENT` — foydalanuvchi to'lagan (Payme yoki mock provider);
 * - `REWARD`  — to'lovsiz berilgan: admin sovg'asi, gamifikatsiya mukofoti;
 * - `PRIZE`   — reyting sovrini (6-bosqich);
 * - `TRIAL`   — sinov muddati (hozir ishlatilmaydi).
 */
export enum SubscriptionSource {
  PAYMENT = 'PAYMENT',
  REWARD = 'REWARD',
  PRIZE = 'PRIZE',
  TRIAL = 'TRIAL',
}
