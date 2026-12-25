import { CONTENT_LOCALES, LocalizedText } from '@common/localization';
import { REGIONS_DEFAULT } from './defaults/regions.defaults';

/**
 * `regions` sozlamasi — viloyatlar (Qaror Q6).
 *
 * Panel va ilova **faqat kodni** yuboradi; backend kodni tekshiradi
 * va yozuvga o'sha paytdagi nomni ham saqlaydi (snapshot). Shunda
 * ro'yxatdagi nom keyin o'zgartirilsa ham eski manzil va eski
 * g'olib yozuvi o'zgarmaydi.
 */
export interface Region {
  readonly code: string;
  readonly name: LocalizedText;
  readonly sortOrder: number;
  readonly isActive: boolean;
}

/**
 * Kod shakli: ISO 3166-2 (`UZ-SA`). Ro'yxat sozlamada.
 *
 * **Yagona manba:** saqlashdagi tekshiruv (`settings-invariants.ts`)
 * ham shuni import qiladi. Ikki nusxa bo'lsa, biri kengaytirilganda
 * validator qabul qilib, parser jimgina tashlab ketardi.
 */
export const REGION_CODE_PATTERN = /^[A-Z]{2}-[A-Z0-9]{1,3}$/;

/**
 * Hujjatni o'qiydi. **Hech qachon tashlamaydi** (loyihadagi
 * sozlama naqshi): buzuq yozuv tashlab ketiladi, hammasi buzuq
 * bo'lsa standart ro'yxat qaytadi — aks holda noto'g'ri saqlangan
 * sozlama manzil kiritishni butunlay to'xtatib qo'yardi.
 */
export function parseRegions(value: unknown): Region[] {
  if (!Array.isArray(value)) return REGIONS_DEFAULT as Region[];

  const seen = new Set<string>();
  const regions: Region[] = [];

  for (const [index, raw] of value.entries()) {
    const region = parseRegion(raw, index);
    // Takroriy kod: birinchisi qoladi. Aks holda bir xil kod
    // uchun ikki xil nom snapshot bo'lib ketardi.
    if (!region || seen.has(region.code)) continue;
    seen.add(region.code);
    regions.push(region);
  }

  return regions.length ? regions : (REGIONS_DEFAULT as Region[]);
}

function parseRegion(raw: unknown, index: number): Region | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const source = raw as Record<string, unknown>;

  const code = typeof source.code === 'string' ? source.code.trim().toUpperCase() : '';
  if (!REGION_CODE_PATTERN.test(code)) return null;

  const name = parseName(source.name);
  if (!name) return null;

  return {
    code,
    name,
    sortOrder: typeof source.sortOrder === 'number' ? source.sortOrder : index,
    isActive: source.isActive !== false,
  };
}

/** `uz` majburiy — qolgan tillar bo'lmasa `localize` unga qaytadi. */
function parseName(raw: unknown): LocalizedText | null {
  if (typeof raw === 'string') return raw.trim() ? { uz: raw.trim() } : null;
  if (typeof raw !== 'object' || raw === null) return null;

  const source = raw as Record<string, unknown>;
  const name: LocalizedText = {} as LocalizedText;
  for (const locale of CONTENT_LOCALES) {
    const text = source[locale];
    if (typeof text === 'string' && text.trim()) name[locale] = text.trim();
  }
  return name.uz ? name : null;
}

/** Tanlash uchun ko'rinadigan ro'yxat: faol, `sortOrder` bo'yicha. */
export function selectableRegions(regions: Region[]): Region[] {
  return regions.filter((region) => region.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Kod bo'yicha topadi.
 *
 * `isActive: false` bo'lganlar ham topiladi: eski yozuvdagi kodni
 * ko'rsatish kerak, lekin **yangi** tanlov `selectableRegions`
 * orqali cheklanadi.
 */
export function findRegion(regions: Region[], code: string | null | undefined): Region | null {
  if (!code) return null;
  const normalized = code.trim().toUpperCase();
  return regions.find((region) => region.code === normalized) ?? null;
}
