/**
 * Word uslublari → semantik HTML xaritasi (`mammoth` sintaksisi).
 *
 * Nashriyot kitoblari Word'ning standart "Heading 1/2" uslublari bilan emas,
 * o'z shablonining uslublari (`HEAD`, `CIFRA`, `ASTERISK`...) bilan teriladi.
 * Umumiy konverterlar (Calibre) ularni tanimaydi — sarlavhasiz, mundarijasiz
 * EPUB chiqadi. Bu xarita aynan shu uslublarni sarlavha/ajratgich/iqtibosga
 * aylantiradi.
 *
 * Qoidalar `Setting` jadvalidagi `content.docxStyleMap` kaliti orqali
 * (string massivi) kengaytiriladi — admin sozlamasi birinchi turadi, ya'ni
 * bir xil uslub uchun admin qoidasi ustun. Tanilmagan uslub → oddiy `<p>`
 * (matn hech qachon yo'qolmaydi), nomi `conversion.unrecognisedStyles`ga tushadi.
 *
 * Maxsus klasslar (EPUB quruvchi tushunadi):
 *   h2.chapter-number  — bob raqami (alohida paragraf)
 *   h2.chapter-title   — bob nomi; raqam bilan "N. Nom" ga birlashadi
 *   p.first            — bob boshidagi xatboshisiz paragraf
 *   p.scene-break      — "* * *" ajratgich (markazlangan)
 */
export const DOCX_STYLE_MAP_SETTING = 'content.docxStyleMap';

export const DEFAULT_DOCX_STYLE_MAP: readonly string[] = [
  // ── Nashriyot shabloni (Falaq) ──────────────────────────────────
  "p[style-name='HEAD'] => h2.chapter-title:fresh",
  "p[style-name='CIFRA'] => h2.chapter-number:fresh",
  "p[style-name='2_HEAD'] => h3:fresh",
  "p[style-name='ASOSIY TEXT'] => h1:fresh",
  "p[style-name='ASTERISK'] => p.scene-break:fresh",
  "p[style-name='ZEROING'] => p.first:fresh",
  "p[style-name='LIST1'] => ul > li:fresh",
  "p[style-name='VASIYAT'] => blockquote > p:fresh",
  "p[style-name='1VASIYAT'] => blockquote > p:fresh",
  "p[style-name='TEXT GENERAL'] => p:fresh",
  "p[style-name='ЖАДВАЛ'] => p:fresh",
  "r[style-name='ITALICS'] => em",
  "r[style-name='BOLD ITALICS'] => strong > em",
  "r[style-name='BITALIC'] => strong > em",
  "r[style-name='BOLDS'] => strong",
  // ── Word standart uslublari (Heading 1..6 mammoth'ning o'zida bor) ──
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Subtitle'] => h3:fresh",
  "p[style-name='Quote'] => blockquote > p:fresh",
  "p[style-name='Intense Quote'] => blockquote > p:fresh",
  "p[style-name='List Paragraph'] => ul > li:fresh",
  "p[style-name='Body Text'] => p:fresh",
];

/** Admin sozlamasini (agar to'g'ri shaklda bo'lsa) default xarita bilan birlashtiradi. */
export function mergeStyleMap(custom: unknown): string[] {
  const rules = Array.isArray(custom)
    ? custom.filter((r): r is string => typeof r === 'string' && r.includes('=>'))
    : [];
  return [...rules, ...DEFAULT_DOCX_STYLE_MAP];
}
