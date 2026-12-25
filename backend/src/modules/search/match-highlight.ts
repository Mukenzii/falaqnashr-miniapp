import { LocalizedText } from '@common/localization';
import { foldText } from './search-fold';
import { normalizeText } from './search-query';
import { SearchRules } from './search-settings.service';

/** Moslik qaysi maydonda topilgani (BACKEND_API.md §3.22). */
export enum MatchField {
  TITLE = 'TITLE',
  DESCRIPTION = 'DESCRIPTION',
}

export interface SearchMatch {
  field: MatchField;
  /** Tavsifda topilganda — atrofidagi parcha. Nomda `null`. */
  snippet: string | null;
  /** Ajratib ko'rsatiladigan oraliqlar: `[[boshi, oxiri]]`. */
  ranges: Array<[number, number]>;
}

/** Tavsifdagi parcha uzunligi (moslikdan oldin va keyin). */
const SNIPPET_PADDING = 30;

/**
 * Kitobning qaysi maydonida va qayerda moslik borligini aniqlaydi.
 *
 * Variantlar bo'yicha birinchi topilgan moslik olinadi; nom tavsifdan
 * ustun (ilova "Tavsifda: «…»" yozuvini faqat ikkinchi holatda
 * ko'rsatadi).
 */
export function findMatch(
  title: LocalizedText | null,
  description: LocalizedText | null,
  variants: string[],
  rules: SearchRules,
  locale: string,
): SearchMatch | null {
  // `ranges` **faqat so'ralgan tildagi** sarlavhadan beriladi
  // (mobil feedback §6, B4 so'rovi). Nega: oraliqlar belgilar
  // indeksi, ilova esa o'z lokalizatsiyasi bilan sarlavha chizadi.
  // Ilgari bu yerda `uz` ga fallback bo'lardi — ya'ni `?lang=ru`
  // da lotin so'rov o'zbekcha sarlavhadan topilar va oraliqlar
  // ilova ko'rsatayotgan matnga mos kelmasdi: boshqa harflar
  // ajratib ko'rsatilardi.
  const shownTitle = exactText(title, locale);
  const shownRanges = locateAll(shownTitle, variants, rules);
  if (shownRanges.length) {
    return { field: MatchField.TITLE, snippet: null, ranges: shownRanges };
  }

  // Moslik **boshqa tildagi** sarlavhada bo'lsa, `field` baribir
  // `TITLE` (ilova "Tavsifda: «…»" yozuvini ko'rsatmasligi kerak),
  // lekin oraliqlar bo'sh — ilova o'zi oddiy chizadi.
  //
  // Hamma til qiymati ko'riladi: `pickText` so'ralgan tilni
  // qaytaradi, ya'ni `?lang=ru` da o'zbekcha sarlavha umuman
  // tekshirilmas va moslik "tavsifda" deb belgilanib qolardi —
  // ilova esa "Tavsifda: «…»" yozuvini noto'g'ri ko'rsatardi.
  if (matchesAnyLocale(title, variants, rules)) {
    return { field: MatchField.TITLE, snippet: null, ranges: [] };
  }

  // Tavsifda `snippet` **serverdan** boradi, ya'ni oraliqlar
  // o'sha parchaga nisbatan — ilova o'z matnini chizmaydi.
  // Shuning uchun bu yerda fallback xavfsiz.
  const descriptionText = pickText(description, locale);
  const ranges = locateAll(descriptionText, variants, rules);
  if (!ranges.length) {
    return null;
  }

  const [start, end] = ranges[0];
  const from = Math.max(0, start - SNIPPET_PADDING);
  const to = Math.min(descriptionText.length, end + SNIPPET_PADDING);
  return {
    field: MatchField.DESCRIPTION,
    snippet: descriptionText.slice(from, to),
    // Oraliqlar parcha boshiga nisbatan — ilova aynan `snippet` ni
    // chizadi, butun tavsifni emas.
    ranges: ranges
      .filter(([s, e]) => s >= from && e <= to)
      .map(([s, e]) => [s - from, e - from] as [number, number]),
  };
}

/**
 * Matndagi barcha moslik oraliqlari — **asl matnga nisbatan**.
 *
 * `normalizeText` ishlatiladi, `normalizeQuery` emas: oxirgisi
 * matnni kesadi va bo'shliq bilan tugagan tavsifda oraliqlar
 * siljib ketardi.
 *
 * Normalizatsiya uzunlikni o'zgartiradi (apostrof butunlay tushadi),
 * shuning uchun moslik normallashtirilgan matnda topiladi, oraliqlar
 * esa `origin` xaritasi orqali asl matndagi o'ringa qaytariladi
 * (mobil hisoboti 2026-11-05 §1.2). Ilgari uzunlik o'zgarsa oraliqlar
 * umuman berilmasdi — folding kiritilgandan keyin bu "apostrofli
 * sarlavhada ajratib ko'rsatish yo'q" degani bo'lardi.
 */
function locateAll(text: string, variants: string[], rules: SearchRules): Array<[number, number]> {
  if (!text) {
    return [];
  }
  const mapped = normalizeWithOrigin(text, rules);

  for (const variant of variants) {
    const found = collect(mapped.text, variant);
    if (found.length) {
      return found.map(([start, end]) => [mapped.start[start], mapped.end[end - 1]]);
    }
  }
  return [];
}

/**
 * Normallashtirilgan matn + har belgisining asl matndagi o'rni.
 *
 * `start[i]`/`end[i]` — `text[i]` qaysi asl belgidan kelgani
 * (UTF-16 indeksda, ilova ham shu bilan ishlaydi).
 */
interface OriginMap {
  text: string;
  start: number[];
  end: number[];
}

/**
 * Xaritani belgi-ba-belgi quradi.
 *
 * **Nega oraliqlar har doim to'g'ri.** Har bir normallashtirilgan
 * birlik o'zi kelib chiqqan asl belgining chegarasini yozib qo'yadi,
 * ya'ni xarita qurilishi bo'yicha asl matnga mos — u yolg'on o'rin
 * ko'rsatishi mumkin emas.
 *
 * **Nega butun satrga qo'llangan zanjirdan farq qilishi mumkin.**
 * Admin sozlamasi ko'p belgili `from` ga ruxsat beradi (`"oʻ" → "o"`),
 * belgi-ba-belgi esa bunday juftlikni hech qachon qo'llamaydi. Natija
 * — matn *kamroq* normallashgan bo'ladi, ya'ni variant (u to'liq
 * normallashgan so'rovdan keladi) unda topilmay qolishi mumkin: kitob
 * ro'yxatda chiqadi (SQL tomoni zanjirni qo'llaydi), lekin ajratib
 * ko'rsatish bo'lmaydi. Noto'g'ri joy ajratilmaydi — faqat
 * ajratilmaydi. Standart sozlamada barcha juftliklar bir belgili,
 * shuning uchun bu holat kelib chiqmaydi.
 */
function normalizeWithOrigin(text: string, rules: SearchRules): OriginMap {
  let built = '';
  const start: number[] = [];
  const end: number[] = [];
  let offset = 0;
  // Tavsif uzun (minglab belgi), alifbo esa kichik — har belgi uchun
  // juftlik zanjirini qayta yurmaslik uchun natija eslab qolinadi.
  const memo = new Map<string, string>();

  for (const char of text) {
    let piece = memo.get(char);
    if (piece === undefined) {
      piece = foldText(normalizeText(char, rules));
      memo.set(char, piece);
    }
    // UTF-16 birligi bo'yicha: `for...of` kod nuqtalarini yurardi va
    // surrogat juftlikda `start` indeksi `built` bilan siljib ketardi.
    for (let unit = 0; unit < piece.length; unit += 1) {
      built += piece[unit];
      start.push(offset);
      end.push(offset + char.length);
    }
    offset += char.length;
  }

  return { text: built, start, end };
}

function collect(haystack: string, needle: string): Array<[number, number]> {
  if (!needle) {
    return [];
  }
  const ranges: Array<[number, number]> = [];
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    ranges.push([index, index + needle.length]);
    index = haystack.indexOf(needle, index + needle.length);
  }
  return ranges;
}

/** Biror tildagi qiymatda moslik bormi. */
function matchesAnyLocale(
  value: LocalizedText | null,
  variants: string[],
  rules: SearchRules,
): boolean {
  if (!value) return false;

  for (const text of Object.values(value as Record<string, string | undefined>)) {
    if (text && locateAll(text, variants, rules).length) return true;
  }
  return false;
}

/**
 * **Faqat** so'ralgan tildagi matn (fallback yo'q).
 *
 * `ranges` shu matnga nisbatan beriladi — ilova aynan shu tilni
 * chizadi, shuning uchun boshqa tildagi matndan olingan indeks
 * noto'g'ri joyni ajratardi.
 */
function exactText(value: LocalizedText | null, locale: string): string {
  if (!value) return '';
  return (value as Record<string, string | undefined>)[locale] ?? '';
}

/** So'ralgan til, bo'lmasa o'zbekcha, bo'lmasa birinchi mavjudi. */
function pickText(value: LocalizedText | null, locale: string): string {
  if (!value) {
    return '';
  }
  const record = value as Record<string, string | undefined>;
  return record[locale] ?? record.uz ?? Object.values(record).find((item) => !!item) ?? '';
}
