import { LocalizedText } from '@common/localization';

/**
 * `wrapped` sozlamasi — yil yakuni (social.md §3).
 *
 * Matnlarni **ilova** render qiladi: statistika va foydalanuvchi
 * ismi unda bor. Server faqat raqamlarni va oyna ochiqligini
 * beradi.
 */
export interface WrappedRules {
  year: number;
  /** `YYYY-MM-DD`, Asia/Tashkent. */
  availableFrom: string;
  availableUntil: string;
  /** Faqat server: yildagi valid daqiqa shundan kam bo'lsa ko'rsatilmaydi. */
  minActivityMinutes: number;
  /**
   * Faqat server: `topPercent` shundan katta bo'lsa `TOP_PERCENT`
   * kartasi `cards` dan chiqariladi.
   *
   * "Eng faol 67% idasiz" maqtov emas, shuning uchun karta ham
   * ma'lumotsiz karta kabi yuborilmaydi (mobil hisobot, 2026-11-09).
   */
  maxTopPercent: number;
  /** Yoqilgan kartalar, tartib bilan. */
  cards: string[];
  texts: Record<string, LocalizedText>;
}

/** Karta kodlari — `GET /me/wrapped` maydonlariga mos (§3). */
export const WRAPPED_CARDS: readonly string[] = [
  'TOP_PERCENT',
  'BOOKS',
  'PAGES',
  'HOURS',
  'LONGEST_BOOK',
  'FAVORITE_CATEGORY',
  'LONGEST_STREAK',
];

const MIN_YEAR = 2024;
const MAX_YEAR = 2100;

export const DEFAULT_WRAPPED_RULES: Readonly<WrappedRules> = Object.freeze({
  year: 2026,
  availableFrom: '2026-12-20',
  availableUntil: '2027-01-31',
  minActivityMinutes: 60,
  maxTopPercent: 50,
  cards: [...WRAPPED_CARDS],
  texts: {
    title: { uz: 'Yil yakuni · {year}' },
    overline: { uz: '{name}, SIZNING YILINGIZ' },
    topPercent: { uz: "Siz o'quvchilarning eng faol {percent}% idasiz" },
    shareText: { uz: "Mening {year} yilim — Falaq Nashr'da {books} ta kitob o'qidim! {link}" },
  },
} as WrappedRules);

export function parseWrappedRules(raw: unknown): WrappedRules {
  const entry = asRecord(raw);
  const result: WrappedRules = {
    ...DEFAULT_WRAPPED_RULES,
    cards: [...DEFAULT_WRAPPED_RULES.cards],
    texts: { ...DEFAULT_WRAPPED_RULES.texts },
  };
  if (!entry) return result;

  const year = intIn(entry.year, MIN_YEAR, MAX_YEAR);
  if (year !== null) result.year = year;

  const from = isDate(entry.availableFrom);
  const until = isDate(entry.availableUntil);
  // Oyna **butunlay** qabul qilinadi yoki standart qoladi:
  // yarmi admindan, yarmi standartdan bo'lgan oraliq teskari
  // (`from > until`) bo'lib qolishi mumkin edi.
  if (from && until && from <= until) {
    result.availableFrom = from;
    result.availableUntil = until;
  }

  const minutes = intIn(entry.minActivityMinutes, 0, 100_000);
  if (minutes !== null) result.minActivityMinutes = minutes;

  // 1..100: 0 bo'lsa karta hech qachon chiqmasdi (o'chirish uchun
  // `cards` bor), 100 — chegara yo'q degani.
  const maxTopPercent = intIn(entry.maxTopPercent, 1, 100);
  if (maxTopPercent !== null) result.maxTopPercent = maxTopPercent;

  const cards = parseCards(entry.cards);
  if (cards) result.cards = cards;

  const texts = asRecord(entry.texts);
  if (texts) {
    for (const key of Object.keys(DEFAULT_WRAPPED_RULES.texts)) {
      const text = parseText(texts[key]);
      if (text) result.texts[key] = text;
    }
  }

  return result;
}

/**
 * Yoqilgan kartalar, berilgan tartibda.
 *
 * Hammasi o'chirilgan bo'lsa **bo'sh ro'yxat** qaytadi —
 * standartga qaytmaydi: `app-config` ham shunday qiladi
 * (`app-config.projection.ts`), ikkisi ajralsa ilova bir
 * sozlama uchun ikki xil ro'yxat ko'rardi.
 */
function parseCards(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;

  const seen = new Set<string>();
  const cards: string[] = [];
  for (const item of raw) {
    const entry = asRecord(item);
    const code = typeof entry?.code === 'string' ? entry.code : null;
    if (!code || !WRAPPED_CARDS.includes(code) || seen.has(code)) continue;
    seen.add(code);
    if (entry?.isEnabled !== false) cards.push(code);
  }
  // Massiv **berilgan** bo'lsa natija shu — hatto bo'sh bo'lsa ham.
  return cards;
}

/**
 * Oyna hozir ochiqmi (Asia/Tashkent).
 *
 * Chegaralar **kun bo'yicha**: `from` kuni 00:00 dan
 * `until` kuni 23:59 gacha.
 */
export function isWindowOpen(rules: WrappedRules, now: Date = new Date()): boolean {
  const today = tashkentDate(now);
  return today >= rules.availableFrom && today <= rules.availableUntil;
}

/** Toshkent sanasi (`YYYY-MM-DD`) — kun chegarasisiz. */
function tashkentDate(instant: Date): string {
  return new Date(instant.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function asRecord(raw: unknown): Record<string, any> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, any>)
    : null;
}

function intIn(raw: unknown, min: number, max: number): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= min && raw <= max ? raw : null;
}

function isDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw ? raw : null;
}

function parseText(raw: unknown): LocalizedText | null {
  const entry = asRecord(raw);
  if (!entry) return null;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}
