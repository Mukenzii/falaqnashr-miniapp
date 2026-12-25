import { CONTENT_LOCALES, LocalizedText } from '@common/localization';
import { SURVEY_DEFAULT } from './defaults/survey.defaults';

/**
 * `survey` sozlamasi — ro'yxatdan keyingi so'rovnoma (B12).
 *
 * `regions` naqshi: ilova faqat **kodni** yuboradi, backend uni
 * ro'yxatga qarab tekshiradi, nom esa har safar joriy ro'yxatdan
 * olinadi (hisobotda ham).
 */
export interface HeardFromOption {
  readonly code: string;
  readonly label: LocalizedText;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

export interface Survey {
  readonly enabled: boolean;
  readonly heardFromOptions: HeardFromOption[];
}

/**
 * Kod shakli. **Yagona manba:** saqlashdagi tekshiruv
 * (`settings-invariants.ts`) ham shuni ishlatadi.
 */
export const HEARD_FROM_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/;

/**
 * Hujjatni o'qiydi. **Hech qachon tashlamaydi**: buzuq variant
 * tashlab ketiladi, hammasi buzuq bo'lsa standart ro'yxat qaytadi.
 */
export function parseSurvey(value: unknown): Survey {
  const fallback = SURVEY_DEFAULT as unknown as Survey;
  if (typeof value !== 'object' || value === null) return fallback;
  const source = value as Record<string, unknown>;

  const seen = new Set<string>();
  const options: HeardFromOption[] = [];
  const raw = Array.isArray(source.heardFromOptions) ? source.heardFromOptions : [];
  for (const [index, item] of raw.entries()) {
    const option = parseOption(item, index);
    if (!option || seen.has(option.code)) continue;
    seen.add(option.code);
    options.push(option);
  }

  return {
    enabled: source.enabled !== false,
    heardFromOptions: options.length ? options : fallback.heardFromOptions,
  };
}

function parseOption(raw: unknown, index: number): HeardFromOption | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const source = raw as Record<string, unknown>;

  const code = typeof source.code === 'string' ? source.code : '';
  if (!HEARD_FROM_CODE_PATTERN.test(code)) return null;

  const label = parseLabel(source.label);
  if (!label) return null;

  return {
    code,
    label,
    sortOrder: typeof source.sortOrder === 'number' ? source.sortOrder : index,
    isActive: source.isActive !== false,
  };
}

function parseLabel(raw: unknown): LocalizedText | null {
  if (typeof raw === 'string') return raw.trim() ? { uz: raw.trim() } : null;
  if (typeof raw !== 'object' || raw === null) return null;
  const source = raw as Record<string, unknown>;
  const label = {} as LocalizedText;
  for (const locale of CONTENT_LOCALES) {
    const text = source[locale];
    if (typeof text === 'string' && text.trim()) label[locale] = text.trim();
  }
  return label.uz ? label : null;
}

/** Ilovada tanlash uchun: faqat faol, `sortOrder` bo'yicha. */
export function selectableHeardFrom(survey: Survey): HeardFromOption[] {
  return survey.heardFromOptions
    .filter((option) => option.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}
