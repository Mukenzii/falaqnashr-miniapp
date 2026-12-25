import * as cheerio from 'cheerio';
import JSZip from 'jszip';

/**
 * **Falaq EPUB Profile v1** — mobil reader tayanadigan yopiq teglar to'plami
 * (docs/MOBILE_FLUTTER.md, "Falaq EPUB Profile v1"). Backend chiqaradigan har
 * EPUB bob hujjati (`OEBPS/ch-NNN.xhtml`) body'sida faqat shu teglar va shu
 * atributlar bo'ladi. O'zgartirilsa — versiya oshiriladi va mobil bilan
 * kelishiladi.
 */
export const FALAQ_PROFILE_TAGS: Readonly<Record<string, readonly string[]>> = {
  h1: ['id'],
  h2: ['id'],
  h3: ['id'],
  p: ['class'],
  blockquote: [],
  ul: [],
  ol: [],
  li: ['id'],
  table: [],
  tr: [],
  td: ['colspan', 'rowspan'],
  em: [],
  strong: [],
  sup: [],
  br: [],
  img: ['src', 'alt'],
  a: ['href', 'id'],
  section: ['class', 'epub:type'],
};

/** `p` uchun ruxsat etilgan klasslar. */
export const FALAQ_PROFILE_P_CLASSES: readonly string[] = ['first', 'scene-break'];

/** Bitta XHTML hujjat body'sidagi buzilishlar: `{ "<div>": 3, "<p style>": 1 }`. */
export function profileViolations(xhtml: string): Record<string, number> {
  const $ = cheerio.load(xhtml, { xml: true });
  const found: Record<string, number> = {};
  const add = (key: string) => (found[key] = (found[key] ?? 0) + 1);
  $('body *').each((_, el) => {
    const allowed = FALAQ_PROFILE_TAGS[el.tagName];
    if (!allowed) return void add(`<${el.tagName}>`);
    for (const attr of Object.keys(el.attribs)) {
      if (!allowed.includes(attr)) add(`<${el.tagName} ${attr}>`);
    }
    const cls = el.attribs.class;
    if (el.tagName === 'p' && cls && !FALAQ_PROFILE_P_CLASSES.includes(cls)) add(`p.${cls}`);
  });
  return found;
}

/** Butun EPUB bo'yicha buzilishlar (faqat bob hujjatlari) — bo'sh obyekt = mos. */
export async function epubProfileViolations(epub: Buffer): Promise<Record<string, number>> {
  const zip = await JSZip.loadAsync(epub);
  const total: Record<string, number> = {};
  for (const name of Object.keys(zip.files).filter((n) => /^OEBPS\/ch-\d+\.xhtml$/.test(n))) {
    for (const [key, n] of Object.entries(
      profileViolations(await zip.file(name)!.async('string')),
    )) {
      total[key] = (total[key] ?? 0) + n;
    }
  }
  return total;
}
