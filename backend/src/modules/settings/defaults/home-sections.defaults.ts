import { LocalizedText } from '@common/localization';

/**
 * Asosiy sahifa bo'limlari (`content.md` §4).
 *
 * Ikki sahifa: `books` (V2Home) va `audio` (V2HomeAudio).
 * **Massiv tartibi — ekrandagi tartib.** Ilova noma'lum `code` ni
 * va `enabled: false` ni o'tkazib yuboradi, shuning uchun yangi
 * bo'lim qo'shish eski ilovani buzmaydi.
 *
 * `GOLD_UPSELL` da **matn yo'q** (D3): karta matnining yagona
 * manbai — `subscription.goldUpsellText`. Bu yerda faqat
 * sarlavha, tugma yozuvi va tartib.
 *
 * Diqqat: `TOP_LISTENED` `GET /books/popular` ga, "1 soatgacha"
 * chipi esa `GET /books?maxDurationSeconds=` ga tayanadi — ikkisi
 * ham hali yo'q (mobil feedback §5). Bo'limning o'zi yoqilgan
 * qoldirildi: endpointlar qo'shilganda sozlama o'zgarmasdan
 * ishlab ketadi, hozir esa ilova javobni ko'rsatmaydi.
 */

interface HomeSection {
  readonly code: string;
  readonly enabled: boolean;
  readonly title?: LocalizedText;
  readonly ctaLabel?: LocalizedText;
  readonly source?: 'AUTO' | 'COLLECTION' | 'CATEGORY';
  readonly collectionId?: string | null;
  readonly categoryId?: string | null;
  readonly limit?: number;
  readonly seeAllDescription?: LocalizedText | null;
  readonly chipCategoryIds?: readonly string[];
  readonly showFormatChip?: boolean;
  readonly showDurationChip?: boolean;
  readonly durationChipLabel?: LocalizedText;
  readonly periodDays?: number;
}

export interface HomeSectionsSettings {
  readonly audioMaxDurationFilterSec: number;
  readonly books: readonly HomeSection[];
  readonly audio: readonly HomeSection[];
}

/** AUTO manbali javon uchun takrorlanadigan maydonlar. */
const autoShelf = { source: 'AUTO', collectionId: null, categoryId: null } as const;

export const HOME_SECTIONS_DEFAULT: HomeSectionsSettings = {
  audioMaxDurationFilterSec: 3600,

  books: [
    {
      code: 'BANNERS',
      enabled: true,
      // Sarlavha faqat ekran o'quvchisi uchun — ekranda ko'rinmaydi.
      title: { uz: 'Aksiyalar', 'uz-Cyrl': 'Акциялар', ru: 'Акции', en: 'Promotions' },
    },
    {
      code: 'DAILY_GOAL',
      enabled: true,
      title: {
        uz: 'Kunlik maqsad',
        'uz-Cyrl': 'Кунлик мақсад',
        ru: 'Дневная цель',
        en: 'Daily goal',
      },
    },
    {
      code: 'CONTINUE',
      enabled: true,
      title: {
        uz: 'Davom ettiring',
        'uz-Cyrl': 'Давом эттиринг',
        ru: 'Продолжить',
        en: 'Continue',
      },
    },
    {
      code: 'NEW',
      enabled: true,
      title: { uz: 'Yangi', 'uz-Cyrl': 'Янги', ru: 'Новинки', en: 'New' },
      ...autoShelf,
      limit: 10,
      seeAllDescription: null,
    },
    {
      code: 'RECOMMENDED',
      enabled: true,
      title: {
        uz: 'Tavsiya etilgan',
        'uz-Cyrl': 'Тавсия этилган',
        ru: 'Рекомендуем',
        en: 'Recommended',
      },
      ...autoShelf,
      limit: 10,
      seeAllDescription: {
        uz: 'Muharrirlar tanlovi va kitobxonlar eng yuqori baholagan asarlar.',
        'uz-Cyrl': 'Муҳаррирлар танлови ва китобхонлар энг юқори баҳолаган асарлар.',
        ru: 'Выбор редакции и книги с самыми высокими оценками читателей.',
        en: "Editors' picks and the titles readers rated highest.",
      },
    },
    {
      code: 'SUBSCRIPTION',
      enabled: true,
      title: { uz: 'Obunada', 'uz-Cyrl': 'Обунада', ru: 'По подписке', en: 'In subscription' },
      ...autoShelf,
      limit: 10,
      seeAllDescription: null,
    },
    {
      code: 'GOLD_UPSELL',
      enabled: true,
      title: {
        uz: "Gold obunaga o'ting",
        'uz-Cyrl': 'Gold обунага ўтинг',
        ru: 'Перейдите на Gold',
        en: 'Upgrade to Gold',
      },
      ctaLabel: { uz: "Ko'rish", 'uz-Cyrl': 'Кўриш', ru: 'Смотреть', en: 'View' },
    },
    {
      code: 'FOR_YOU',
      enabled: true,
      title: {
        uz: 'Sizga yoqishi mumkin',
        'uz-Cyrl': 'Сизга ёқиши мумкин',
        ru: 'Вам может понравиться',
        en: 'You might like',
      },
      ...autoShelf,
      limit: 6,
      seeAllDescription: null,
      chipCategoryIds: [],
      showFormatChip: true,
    },
  ],

  audio: [
    {
      code: 'CONTINUE_LISTENING',
      enabled: true,
      title: {
        uz: 'Tinglashda davom eting',
        'uz-Cyrl': 'Тинглашда давом этинг',
        ru: 'Продолжить слушать',
        en: 'Continue listening',
      },
    },
    {
      code: 'NEW_AUDIO',
      enabled: true,
      title: {
        uz: 'Yangi audiokitoblar',
        'uz-Cyrl': 'Янги аудиокитоблар',
        ru: 'Новые аудиокниги',
        en: 'New audiobooks',
      },
      ...autoShelf,
      limit: 10,
      seeAllDescription: null,
    },
    {
      code: 'TOP_LISTENED',
      enabled: true,
      title: {
        uz: "Eng ko'p tinglangan",
        'uz-Cyrl': 'Энг кўп тингланган',
        ru: 'Самые прослушиваемые',
        en: 'Most listened',
      },
      ...autoShelf,
      limit: 10,
      seeAllDescription: null,
      chipCategoryIds: [],
      showDurationChip: true,
      durationChipLabel: {
        uz: '1 soatgacha',
        'uz-Cyrl': '1 соатгача',
        ru: 'До 1 часа',
        en: 'Up to 1 hour',
      },
      periodDays: 30,
    },
  ],
};
