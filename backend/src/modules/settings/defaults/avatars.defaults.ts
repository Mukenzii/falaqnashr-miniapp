/**
 * `avatars` — avatarlar va profil ramkalari
 * (`docs/v2/v2-api/gamification-catalog.md` §7).
 *
 * Seed qilinishi **majburiy**: `rewards.catalog` dagi
 * `AVATARS_KITOBXON` sovg'asi `avatarCodes: ["KITOBXON",
 * "BOGBON"]` ga ishora qiladi va `settings-invariants.ts`
 * havolani `avatars` ro'yxatiga nisbatan tekshiradi. `avatars`
 * shu kodlarsiz saqlansa, keyin **har qanday** `rewards`
 * saqlash rad etilar va admin undan chiqib keta olmasdi (kodni
 * o'chirish ham taqiqlangan).
 *
 * `imageUrl` bo'sh: rasmlarni admin `POST /admin/uploads`
 * orqali yuklaydi.
 *
 * **Boshidan faqat `OLMAXON` ochiq** (D9-3, mobil feedback §2.1).
 * `KITOBXON` va `BOGBON` 2-darajada ochiladi: dizayn, mukofotlar
 * yo'li ("Kitobxon avatarlari — 2 ta yangi maskot avatari", 300
 * yong'oq) va ilovadagi daraja oynasi ("OCHILDI: 2 ta yangi
 * maskot avatari") — uchalasi shuni va'da qiladi. Ilgari ikkisi
 * ham `DEFAULT` edi, ya'ni 300 yong'oqda hech narsa ochilmasdi:
 * va'da bor, mukofot yo'q.
 *
 * `rewards.catalog` dagi `AVATARS_KITOBXON` **faqat ko'rsatish
 * uchun** qoladi — ochish darajada bo'ladi, avatarni ikki marta
 * "berish" shart emas. Ikkisi ham 300 yong'oqda ishlaydi
 * (2-darajaning `minAcorns` i ham 300).
 *
 * Serverda `unlockType`/`unlockLevel` **o'qilmaydi**: ro'yxat
 * `app-config.avatars` ga o'zgarmasdan chiqadi va qulfni ilova
 * qo'yadi ("N-darajada ochiladi").
 */
export const AVATARS_DEFAULT = {
  avatars: [
    {
      code: 'OLMAXON',
      name: {
        uz: 'Olmaxon',
      },
      imageUrl: null,
      unlockType: 'DEFAULT',
      unlockLevel: 1,
      isDefault: true,
      isActive: true,
      sortOrder: 1,
    },
    {
      code: 'KITOBXON',
      name: {
        uz: 'Kitobxon',
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 2,
      isDefault: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      code: 'BOGBON',
      name: {
        uz: "Bog'bon",
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 2,
      isDefault: false,
      isActive: true,
      sortOrder: 3,
    },
    {
      code: 'HAYRATDA',
      name: {
        uz: 'Hayratda',
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 3,
      isDefault: false,
      isActive: true,
      sortOrder: 4,
    },
    {
      code: 'XURSAND',
      name: {
        uz: 'Xursand',
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 3,
      isDefault: false,
      isActive: true,
      sortOrder: 5,
    },
    {
      code: 'OYCHAN',
      name: {
        uz: "O'ychan",
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 4,
      isDefault: false,
      isActive: true,
      sortOrder: 6,
    },
    {
      code: 'SAYYOH',
      name: {
        uz: 'Sayyoh',
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 4,
      isDefault: false,
      isActive: true,
      sortOrder: 7,
    },
    {
      code: 'FAYLASUF',
      name: {
        uz: 'Faylasuf',
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 5,
      isDefault: false,
      isActive: true,
      sortOrder: 8,
    },
  ],
  frames: [
    {
      code: 'FRAME_GOLD',
      // Ramka nomlari to'rt tilda: ular daraja oynasidagi
      // "OCHILDI" ro'yxatida ko'rinadi (`levels[].unlocks`), ya'ni
      // faqat `uz` bo'lsa rus tilidagi foydalanuvchi o'zbekcha
      // matn ko'rardi.
      name: {
        uz: 'Oltin ramka',
        'uz-Cyrl': 'Олтин рамка',
        ru: 'Золотая рамка',
        en: 'Golden frame',
      },
      imageUrl: null,
      unlockType: 'LEVEL',
      unlockLevel: 3,
      color: '#FBC539',
      isActive: true,
      sortOrder: 1,
    },
    {
      code: 'FRAME_TOP10',
      name: {
        uz: '«Top 10» ramkasi',
        'uz-Cyrl': '«Top 10» рамкаси',
        ru: 'Рамка «Top 10»',
        en: '"Top 10" frame',
      },
      imageUrl: null,
      unlockType: 'PRIZE',
      unlockLevel: null,
      color: '#4D7DDD',
      isActive: true,
      sortOrder: 2,
    },
    {
      code: 'FRAME_ALLOMA_2026',
      name: {
        uz: '«Alloma 2026» ramkasi',
        'uz-Cyrl': '«Alloma 2026» рамкаси',
        ru: 'Рамка «Alloma 2026»',
        en: '"Alloma 2026" frame',
      },
      imageUrl: null,
      unlockType: 'PRIZE',
      unlockLevel: null,
      color: '#F08C14',
      isActive: true,
      sortOrder: 3,
    },
  ],
};
