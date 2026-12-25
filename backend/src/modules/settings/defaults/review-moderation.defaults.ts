/**
 * `reviewModeration` — sharh moderatsiyasi (`moderation.md` §7.3).
 *
 * **Faqat server**: `app-config` ga chiqmaydi, chunki taqiqlangan
 * so'zlar ro'yxati ilovaga ko'rinmasligi kerak.
 *
 * Standart **`POST`** (spetsifikatsiya, `moderation.md` §7.3):
 * sharh darhol ko'rinadi, admin keraksizini keyin yashiradi.
 * Prodda ham shu rejim ishlaydi.
 *
 * `PRE` — tasdiqlanmagan sharh ko'rinmaydi, `reviewCount`/
 * `avgRating` va `/reviews/summary` faqat `APPROVED` dan, +15
 * yong'oq tasdiqdan keyin. Uning foydasi bor (yomon sharh umuman
 * ko'rinmaydi), **narxi** esa — kimdir navbatni muntazam
 * kuzatishi kerak, aks holda sharhlar jimgina to'planib qoladi.
 *
 * 2026-11-05 da standart `PRE` ga o'zgartirilib, hujjatga
 * "mahsulot qarori" deb yozilgan edi. Bunday qaror bo'lmagan;
 * 2026-11-13 da mahsulot egasi `POST` ni tasdiqladi va standart
 * qaytarildi. `PRE` ni yoqish — admin panelidan.
 *
 * Avto-moderatsiya standart **o'chiq** (tavsiya): yoqilganda
 * havola va telefon raqami bo'lgan sharh o'z-o'zidan yashiriladi.
 */
export const REVIEW_MODERATION_DEFAULT = {
  moderationMode: 'POST',
  autoModeration: {
    enabled: false,
    bannedWords: [] as string[],
    hideLinks: true,
    hidePhoneNumbers: true,
  },
};
