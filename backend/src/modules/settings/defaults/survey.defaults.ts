/**
 * Ro'yxatdan keyingi so'rovnoma (B12, taqdimot 3.7).
 *
 * "Qayerdan eshitdingiz?" variantlari admin boshqaradigan ro'yxat.
 * Kod **o'zgarmaydi** va o'chirilmaydi: foydalanuvchi profili
 * (`users.heard_from`) shu kodni saqlaydi va hisobot unga tayanadi.
 * Ro'yxatdan chiqarish — `isActive: false`.
 */
export interface HeardFromOptionDefinition {
  readonly code: string;
  readonly label: { uz: string; 'uz-Cyrl': string; ru: string; en: string };
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export interface SurveySettings {
  /** Ilova so'rovnomani ko'rsatadimi (yoqilmagan bo'lsa ham javob qabul qilinadi). */
  readonly enabled: boolean;
  readonly heardFromOptions: readonly HeardFromOptionDefinition[];
}

export const SURVEY_DEFAULT: SurveySettings = {
  enabled: true,
  heardFromOptions: [
    {
      code: 'instagram',
      label: { uz: 'Instagram', 'uz-Cyrl': 'Instagram', ru: 'Instagram', en: 'Instagram' },
      sortOrder: 1,
      isActive: true,
    },
    {
      code: 'telegram',
      label: { uz: 'Telegram', 'uz-Cyrl': 'Telegram', ru: 'Telegram', en: 'Telegram' },
      sortOrder: 2,
      isActive: true,
    },
    {
      code: 'youtube',
      label: { uz: 'YouTube', 'uz-Cyrl': 'YouTube', ru: 'YouTube', en: 'YouTube' },
      sortOrder: 3,
      isActive: true,
    },
    {
      code: 'tiktok',
      label: { uz: 'TikTok', 'uz-Cyrl': 'TikTok', ru: 'TikTok', en: 'TikTok' },
      sortOrder: 4,
      isActive: true,
    },
    {
      code: 'facebook',
      label: { uz: 'Facebook', 'uz-Cyrl': 'Facebook', ru: 'Facebook', en: 'Facebook' },
      sortOrder: 5,
      isActive: true,
    },
    {
      code: 'friends',
      label: {
        uz: "Do'st yoki tanish",
        'uz-Cyrl': 'Дўст ёки таниш',
        ru: 'Друг или знакомый',
        en: 'A friend',
      },
      sortOrder: 6,
      isActive: true,
    },
    {
      code: 'search',
      label: {
        uz: 'Google yoki App Store qidiruvi',
        'uz-Cyrl': 'Google ёки App Store қидируви',
        ru: 'Поиск в Google или App Store',
        en: 'Google or App Store search',
      },
      sortOrder: 7,
      isActive: true,
    },
    {
      code: 'books',
      label: {
        uz: 'Falaq kitobidan',
        'uz-Cyrl': 'Фалақ китобидан',
        ru: 'Из книги Falaq',
        en: 'From a Falaq book',
      },
      sortOrder: 8,
      isActive: true,
    },
    {
      code: 'event',
      label: {
        uz: "Tadbir yoki ko'rgazma",
        'uz-Cyrl': 'Тадбир ёки кўргазма',
        ru: 'Мероприятие или выставка',
        en: 'An event or fair',
      },
      sortOrder: 9,
      isActive: true,
    },
    {
      code: 'other',
      label: { uz: 'Boshqa', 'uz-Cyrl': 'Бошқа', ru: 'Другое', en: 'Other' },
      sortOrder: 10,
      isActive: true,
    },
  ],
};
