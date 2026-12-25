import { LocalizedText } from '@common/localization';

/**
 * Sharh teglari va sharh sozlamalari (`moderation.md` §7.1, §7.2).
 *
 * Ikkalasi app-config'da bitta blokka qo'shiladi
 * (`app-config.projection.ts` → `reviewsBlock`):
 * `reviewTags` → `reviews.tags`, `reviewSettings` →
 * `reviews.{maxChars, ratingLabels}`. Mukofot chegarasi
 * (`minCharsForReward`) esa `earnRules[REVIEW]` dan keladi —
 * bu yerda takrorlanmaydi (ikkinchi manba bo'lmasin).
 *
 * Teg `code` i **o'zgarmaydi**: foydalanuvchi sharhlari unga
 * tayanadi, shuning uchun `settings-invariants.checkCodeLists`
 * saqlangan kodni o'chirishga yo'l qo'ymaydi — arxivlash
 * `isActive: false` bilan.
 */

interface ReviewTag {
  readonly code: string;
  readonly name: LocalizedText;
  readonly appliesTo: 'ANY' | 'AUDIO' | 'EBOOK';
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export const REVIEW_TAGS_DEFAULT: readonly ReviewTag[] = [
  {
    code: 'EASY_LANGUAGE',
    name: { uz: 'Tili oson', 'uz-Cyrl': 'Тили осон', ru: 'Простой язык', en: 'Easy to read' },
    appliesTo: 'ANY',
    sortOrder: 1,
    isActive: true,
  },
  {
    code: 'USEFUL',
    name: { uz: 'Foydali', 'uz-Cyrl': 'Фойдали', ru: 'Полезная', en: 'Useful' },
    appliesTo: 'ANY',
    sortOrder: 2,
    isActive: true,
  },
  {
    code: 'MOVING',
    name: { uz: "Ta'sirli", 'uz-Cyrl': 'Таъсирли', ru: 'Трогательная', en: 'Moving' },
    appliesTo: 'ANY',
    sortOrder: 3,
    isActive: true,
  },
  {
    code: 'FOR_FAMILY',
    name: { uz: 'Oila uchun', 'uz-Cyrl': 'Оила учун', ru: 'Для семьи', en: 'For family' },
    appliesTo: 'ANY',
    sortOrder: 4,
    isActive: true,
  },
  {
    code: 'NICE_VOICE',
    name: {
      uz: 'Ovozi yoqimli',
      'uz-Cyrl': 'Овози ёқимли',
      ru: 'Приятный голос',
      en: 'Pleasant voice',
    },
    // Faqat audio nashri bor kitobda ko'rsatiladi.
    appliesTo: 'AUDIO',
    sortOrder: 5,
    isActive: true,
  },
];

export interface ReviewSettings {
  readonly maxChars: number;
  /**
   * Sharh qoldirish uchun kitobni tugatish **shartmi**.
   *
   * Standart **`false`** — ataylab: shart yoqilgan holda prodga
   * chiqilsa, hali yangilanmagan ilovadagi foydalanuvchi
   * `403 REVIEW_NOT_ALLOWED` olardi. Eski ilova `chapterIndex`
   * yubormaydi, ya'ni ko'p bobli audiokitobni oxirigacha
   * tinglagan odam ham shartdan o'ta olmasdi
   * (`LibraryService.hasCompletedReading`).
   *
   * Yangi ilova do'konga chiqqan kuni admin paneldan yoqiladi —
   * mobil jamoa shartni aynan shu sababdan qaytarishni so'ragan
   * (2026-10-31 feedback, band #2): ilova baholash ekranini
   * kitob tugaganda ochadi.
   *
   * Yoqilganda ham **mavjud sharhni tahrirlash** bloklanmaydi.
   */
  readonly requireCompletion: boolean;
  readonly ratingLabels: Readonly<Record<'1' | '2' | '3' | '4' | '5', LocalizedText>>;
}

export const REVIEW_SETTINGS_DEFAULT: ReviewSettings = {
  // Ilovadagi hisoblagich ("47 / 500").
  //
  // Diqqat: hozir bu **faqat ilova uchun maslahat**. Serverdagi
  // yagona chegara — `UpsertReviewDto` dagi `@MaxLength(2000)`,
  // ya'ni 500 dan uzun sharh baribir qabul qilinadi. Qiymatni
  // majburiy qilish uchun `ReviewsService.upsert` da tekshirish
  // kerak (hujjat §7.2 shuni so'raydi).
  maxChars: 500,
  requireCompletion: false,
  ratingLabels: {
    '1': { uz: 'Yoqmadi', 'uz-Cyrl': 'Ёқмади', ru: 'Не понравилась', en: "Didn't like it" },
    '2': { uz: 'Unchalik emas', 'uz-Cyrl': 'Унчалик эмас', ru: 'Так себе', en: 'Not great' },
    '3': { uz: "O'rtacha", 'uz-Cyrl': 'Ўртача', ru: 'Нормально', en: 'Okay' },
    '4': { uz: 'Yaxshi', 'uz-Cyrl': 'Яхши', ru: 'Хорошо', en: 'Good' },
    '5': { uz: 'Juda yaxshi', 'uz-Cyrl': 'Жуда яхши', ru: 'Отлично', en: 'Very good' },
  },
};
