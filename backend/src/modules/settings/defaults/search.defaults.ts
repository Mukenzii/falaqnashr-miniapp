import { LocalizedText } from '@common/localization';

/**
 * Qidiruv sozlamalari (`content.md` §3).
 *
 * Kalit **aralash**: `genres` va `popularAuthors.limit` ilovaga
 * chiqadi (`app-config.search`), qolgani — `suggestions`,
 * `synonyms`, `normalization`, `pinnedAuthorIds` — faqat server.
 *
 * `suggestions.fallback` **bo'sh qoldirilmaydi**: hech bir qoida
 * mos kelmaganda `GET /search/suggestions` aynan shu ro'yxatdan
 * javob beradi, bo'sh bo'lsa esa qidiruv ekrani bo'm-bo'sh
 * ochiladi.
 *
 * `normalization.pairs` — apostrof variantlari (iOS klaviaturasi
 * `’` yozadi). Ro'yxat `search-settings.service.ts` dagi
 * `DEFAULT_PAIRS` bilan bir xil; u yerdan import qilinmadi, chunki
 * o'sha fayl `SettingsService` ga bog'liq va aylanma import
 * yasalardi.
 */

interface SuggestionItem {
  readonly type: 'QUERY' | 'CATEGORY';
  readonly label: LocalizedText | null;
  readonly categoryId: string | null;
}

export interface SearchSettings {
  readonly genres: {
    readonly mode: 'AUTO' | 'MANUAL';
    readonly categoryIds: readonly string[];
    readonly limit: number;
    readonly showCounts: boolean;
  };
  readonly popularAuthors: {
    readonly pinnedAuthorIds: readonly string[];
    readonly autoFill: boolean;
    readonly limit: number;
  };
  readonly suggestions: {
    readonly maxItems: number;
    readonly fallback: readonly SuggestionItem[];
    readonly rules: readonly unknown[];
  };
  readonly synonyms: readonly unknown[];
  readonly normalization: {
    readonly latinCyrillic: boolean;
    readonly pairs: ReadonlyArray<{ from: string; to: string }>;
  };
}

export const SEARCH_DEFAULT: SearchSettings = {
  // AUTO — janrlarni server kitoblar soni bo'yicha tanlaydi,
  // admin ro'yxati ishlatilmaydi.
  genres: { mode: 'AUTO', categoryIds: [], limit: 6, showCounts: true },
  popularAuthors: { pinnedAuthorIds: [], autoFill: true, limit: 8 },
  suggestions: {
    maxItems: 3,
    fallback: [
      {
        type: 'QUERY',
        label: { uz: 'Psixologiya', 'uz-Cyrl': 'Психология', ru: 'Психология', en: 'Psychology' },
        categoryId: null,
      },
      {
        type: 'QUERY',
        label: {
          uz: 'Ruhiy salomatlik',
          'uz-Cyrl': 'Руҳий саломатлик',
          ru: 'Психическое здоровье',
          en: 'Mental health',
        },
        categoryId: null,
      },
      {
        type: 'QUERY',
        label: { uz: 'Oila', 'uz-Cyrl': 'Оила', ru: 'Семья', en: 'Family' },
        categoryId: null,
      },
    ],
    rules: [],
  },
  synonyms: [],
  normalization: {
    latinCyrillic: true,
    pairs: [
      { from: 'ʻ', to: "'" },
      { from: '’', to: "'" },
      { from: '‘', to: "'" },
      { from: 'ʼ', to: "'" },
      { from: '`', to: "'" },
    ],
  },
};
