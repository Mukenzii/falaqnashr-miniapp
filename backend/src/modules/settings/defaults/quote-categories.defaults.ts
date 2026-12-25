import { LocalizedText } from '@common/localization';

/**
 * Iqtibos turkumlari (`content.md` §2).
 *
 * Ilova iqtibosni **turkum indeksi** bilan saqlaydi
 * (`ReaderHighlight.colorIndex`), shuning uchun `index`
 * o'zgarmaydi va turkum o'chirilmaydi — arxivlash
 * `isActive: false` bilan. `settings-invariants`
 * (`checkQuoteCategoryIndexes`) ikkalasini ham qo'riqlaydi.
 *
 * `app-config.highlightCategories` ga ro'yxat **o'zgarmasdan**
 * tushadi, **arxivdagilar bilan birga**: eski iqtiboslarni o'z
 * rangida chizish uchun ular ham kerak.
 *
 * Besh ichki kod (`IMPORTANT…MEMORIZE`, indeks 0–4) doim bo'lishi
 * shart — ilovaning hozirgi hard-code ro'yxati shular.
 */

interface QuoteCategory {
  readonly code: string;
  readonly index: number;
  readonly name: LocalizedText;
  /** Matn ostidagi rang (35% shaffoflik bilan). */
  readonly bg: string;
  /** Ustidagi matn va ikonka rangi. */
  readonly fg: string;
  readonly iconKey: string;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export interface QuoteCategoriesSettings {
  readonly categories: readonly QuoteCategory[];
}

export const QUOTE_CATEGORIES_DEFAULT: QuoteCategoriesSettings = {
  categories: [
    {
      code: 'IMPORTANT',
      index: 0,
      name: { uz: 'Muhim', 'uz-Cyrl': 'Муҳим', ru: 'Важное', en: 'Important' },
      bg: '#FFE07A',
      fg: '#5C4300',
      iconKey: 'flag',
      sortOrder: 0,
      isActive: true,
    },
    {
      code: 'IDEA',
      index: 1,
      name: { uz: "G'oya", 'uz-Cyrl': 'Ғоя', ru: 'Идея', en: 'Idea' },
      bg: '#9FD8A8',
      fg: '#14532D',
      iconKey: 'bulb',
      sortOrder: 1,
      isActive: true,
    },
    {
      code: 'QUESTION',
      index: 2,
      name: { uz: 'Savol', 'uz-Cyrl': 'Савол', ru: 'Вопрос', en: 'Question' },
      bg: '#8EC2F5',
      fg: '#0B3A6B',
      iconKey: 'question',
      sortOrder: 2,
      isActive: true,
    },
    {
      code: 'FAVORITE',
      index: 3,
      name: { uz: 'Sevimli', 'uz-Cyrl': 'Севимли', ru: 'Любимое', en: 'Favorite' },
      bg: '#F5A3C0',
      fg: '#6B1235',
      iconKey: 'heart',
      sortOrder: 3,
      isActive: true,
    },
    {
      code: 'MEMORIZE',
      index: 4,
      name: { uz: 'Yodlash', 'uz-Cyrl': 'Ёдлаш', ru: 'Запомнить', en: 'Memorize' },
      bg: '#C3ABE8',
      fg: '#3B1E6E',
      iconKey: 'repeat',
      sortOrder: 4,
      isActive: true,
    },
  ],
};
