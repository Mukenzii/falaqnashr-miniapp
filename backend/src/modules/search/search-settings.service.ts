import { Injectable } from '@nestjs/common';
import { SettingsService } from '@modules/settings/settings.service';

/** Apostrof variantlari — iOS klaviaturasi `’` yozadi (BACKEND_API §3.22). */
export const DEFAULT_PAIRS: ReadonlyArray<{ from: string; to: string }> = [
  { from: 'ʻ', to: "'" },
  { from: '’', to: "'" },
  { from: '‘', to: "'" },
  { from: 'ʼ', to: "'" },
  { from: '`', to: "'" },
];

/** `search` sozlamasining qidiruvga tegishli qismi (content.md §3). */
export interface SearchRules {
  latinCyrillic: boolean;
  pairs: ReadonlyArray<{ from: string; to: string }>;
  /** Sinonim guruhlari: guruhdagi bir so'z uchrasa qolganlari ham qidiriladi. */
  synonyms: string[][];
}

export const DEFAULT_SEARCH_RULES: SearchRules = {
  latinCyrillic: true,
  pairs: DEFAULT_PAIRS,
  synonyms: [],
};

/** Sozlama har so'rovda bazadan o'qilmasligi uchun (sekund). */
const CACHE_TTL_MS = 60_000;

/**
 * `search` sozlamasini o'qiydi va qidiruv qoidalariga aylantiradi.
 *
 * Qiymat so'zma-so'z saqlanadi (D4), ya'ni shakli kafolatlanmaydi —
 * har maydon alohida tekshiriladi va yaroqsizi standart bilan
 * almashtiriladi. Aks holda adminning bitta xato yozuvi butun
 * qidiruvni ishdan chiqarardi.
 */
@Injectable()
export class SearchSettingsService {
  private cache?: { parsed: ParsedSearchSettings; expiresAt: number };

  constructor(private readonly settings: SettingsService) {}

  async getRules(): Promise<SearchRules> {
    return (await this.load()).rules;
  }

  /**
   * "Ommabop mualliflar" sozlamasi (content.md §3).
   *
   * `pinnedAuthorIds` — doim birinchi, o'sha tartibda; `autoFill`
   * o'chiq bo'lsa faqat shular ko'rsatiladi.
   */
  async getPopularAuthors(): Promise<PopularAuthorsRule> {
    return (await this.load()).popularAuthors;
  }

  /** Qidiruv takliflari sozlamasi (content.md §3). */
  async getSuggestions(): Promise<SuggestionsRule> {
    return (await this.load()).suggestions;
  }

  /**
   * Ikkala shakl ham **bitta** o'qishdan chiqadi: ular `search`
   * kalitining turli qismlari, alohida o'qilsa har so'rovda ikkita
   * bazaga murojaat bo'lardi.
   */
  private async load(): Promise<ParsedSearchSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.parsed;
    }

    const raw = (await this.settings.get('search')) as Record<string, unknown> | null;
    const parsed: ParsedSearchSettings = {
      rules: parseRules(raw),
      popularAuthors: parsePopularAuthors(raw),
      suggestions: parseSuggestions(raw),
    };
    this.cache = { parsed, expiresAt: Date.now() + CACHE_TTL_MS };
    return parsed;
  }

  /** Test va sozlama o'zgarganda — keshni tashlaydi. */
  invalidate(): void {
    this.cache = undefined;
  }
}

interface ParsedSearchSettings {
  rules: SearchRules;
  popularAuthors: PopularAuthorsRule;
  suggestions: SuggestionsRule;
}

/** Bitta taklif (content.md §3). */
export interface SuggestionItem {
  type: 'QUERY' | 'CATEGORY';
  label: Record<string, string> | null;
  categoryId: string | null;
}

export interface SuggestionRule {
  triggers: string[];
  suggestions: SuggestionItem[];
}

export interface SuggestionsRule {
  maxItems: number;
  fallback: SuggestionItem[];
  rules: SuggestionRule[];
}

const DEFAULT_SUGGESTIONS: SuggestionsRule = { maxItems: 3, fallback: [], rules: [] };

export interface PopularAuthorsRule {
  pinnedAuthorIds: string[];
  autoFill: boolean;
}

/** Pinlangan mualliflar soni cheklangan (content.md §3: ≤ 20). */
const MAX_PINNED = 20;

export function parsePopularAuthors(raw: Record<string, unknown> | null): PopularAuthorsRule {
  const block = asRecord(raw?.popularAuthors);
  return {
    pinnedAuthorIds: asArray(block?.pinnedAuthorIds)
      .filter((id): id is string => typeof id === 'string' && UUID_PATTERN.test(id))
      .slice(0, MAX_PINNED),
    // Standart `true`: sozlanmagan holatda ro'yxat bo'sh chiqmasin.
    autoFill: typeof block?.autoFill === 'boolean' ? block.autoFill : true,
  };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Javobdagi takliflar soni (content.md §3: 1–10). */
const MAX_SUGGESTION_ITEMS = 10;

export function parseSuggestions(raw: Record<string, unknown> | null): SuggestionsRule {
  const block = asRecord(raw?.suggestions);
  const maxItems = Number(block?.maxItems);

  return {
    maxItems:
      Number.isInteger(maxItems) && maxItems >= 1 && maxItems <= MAX_SUGGESTION_ITEMS
        ? maxItems
        : DEFAULT_SUGGESTIONS.maxItems,
    fallback: parseItems(block?.fallback),
    rules: asArray(block?.rules)
      .map((item) => asRecord(item))
      .filter((item): item is Record<string, unknown> => !!item)
      // `isActive: false` — admin qoidani vaqtincha o'chirgan.
      .filter((item) => item.isActive !== false)
      .map((item) => ({
        triggers: asArray(item.triggers).filter(
          (trigger): trigger is string => typeof trigger === 'string' && !!trigger.trim(),
        ),
        suggestions: parseItems(item.suggestions),
      }))
      .filter((item) => item.triggers.length && item.suggestions.length),
  };
}

/**
 * Yaroqsiz element jimgina tashlanadi — qiymat so'zma-so'z saqlanadi (D4).
 *
 * `categoryId` **UUID shakliga ko'ra** tekshiriladi: u keyinroq
 * `In()` ga tushadi va `categories.id` haqiqiy `uuid` ustuni, ya'ni
 * yaroqsiz satr Postgres'da `22P02` berib, ochiq
 * `GET /search/suggestions` ni **doimiy 500** ga aylantirardi
 * (admin terish xatosi — foydalanuvchiga uzilish). `pinnedAuthorIds`
 * uchun ham xuddi shu tekshiruv bor.
 */
function parseItems(raw: unknown): SuggestionItem[] {
  return asArray(raw)
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => !!item)
    .map((item) => ({
      type: item.type === 'CATEGORY' ? ('CATEGORY' as const) : ('QUERY' as const),
      label: parseLabel(item.label),
      categoryId:
        typeof item.categoryId === 'string' && UUID_PATTERN.test(item.categoryId)
          ? item.categoryId
          : null,
    }))
    .filter((item) =>
      // CATEGORY — kategoriya id'siz, QUERY — yorliqsiz ma'nosiz.
      item.type === 'CATEGORY' ? !!item.categoryId : !!item.label,
    );
}

/** Taklif yorlig'idagi matn uzunligi (content.md §3). */
const MAX_LABEL = 40;

/**
 * Yorliqni tozalaydi: faqat satr qiymatlar, `uz` majburiy.
 *
 * Bo'sh obyekt (`{}`) ham, sonli qiymat ham o'tib ketardi va ilova
 * matnsiz taklif chizardi.
 */
function parseLabel(raw: unknown): Record<string, string> | null {
  const record = asRecord(raw);
  if (!record) {
    return null;
  }

  const label: Record<string, string> = {};
  for (const [locale, value] of Object.entries(record)) {
    if (typeof value === 'string' && value.trim()) {
      label[locale] = value.slice(0, MAX_LABEL);
    }
  }
  return label.uz ? label : null;
}

export function parseRules(raw: Record<string, unknown> | null): SearchRules {
  const normalization = asRecord(raw?.normalization);
  const pairs = asArray(normalization?.pairs)
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => !!item)
    .filter((item) => typeof item.from === 'string' && item.from.length > 0)
    .map((item) => ({ from: item.from as string, to: typeof item.to === 'string' ? item.to : '' }));

  return {
    latinCyrillic:
      typeof normalization?.latinCyrillic === 'boolean'
        ? normalization.latinCyrillic
        : DEFAULT_SEARCH_RULES.latinCyrillic,
    // Bo'sh ro'yxat — ongli tanlov emas, ko'pincha yo'q sozlama:
    // apostrof normalizatsiyasisiz `Qulogʻim` hech narsa topmasdi.
    pairs: pairs.length ? pairs : DEFAULT_PAIRS,
    synonyms: asArray(raw?.synonyms)
      .map((group) => asArray(asRecord(group)?.terms))
      .map((terms) => terms.filter((term): term is string => typeof term === 'string' && !!term))
      .filter((terms) => terms.length >= 2),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
