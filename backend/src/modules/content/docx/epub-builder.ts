import { randomUUID } from 'crypto';
import JSZip from 'jszip';

/**
 * Semantik HTML (mammoth chiqishi) → EPUB 3 paketi.
 *
 * - Bob raqami + bob nomi (`h2.chapter-number` + `h2.chapter-title`) bitta
 *   `<h2>` ga birlashadi ("1. Hananning xonadoni"; nomi yo'q bo'lsa "5-bob").
 * - Matn har `<h1>`/`<h2>` da alohida XHTML hujjatga bo'linadi (reader
 *   sahifalashi tez ishlaydi, mundarija bob fayliga ishora qiladi).
 * - Izohlar (footnote) hujjat oxiridagi umumiy ro'yxatdan o'z bobiga ko'chadi —
 *   havolalar (`#footnote-N`) bitta fayl ichida qoladi.
 * - `nav.xhtml` (`epub:type="toc"`): h1/h2 — asosiy, h3 — ichki daraja.
 *
 * Kirish HTML mammoth'dan keladi (yopiq teglar, escape qilingan matn), shuning
 * uchun bu yerda faqat yengil normalizatsiya qilinadi.
 */

/**
 * OPF'dagi belgi: bu EPUB Falaq profilida (bizning quruvchi yasagan). Worker
 * shunday faylni qayta normalizatsiya qilmaydi (idempotentlik).
 */
export const FALAQ_PROFILE_META = 'falaq:profile';
export const FALAQ_PROFILE_VERSION = '1';

export interface EpubImage {
  /** OEBPS ichidagi nisbiy yo'l, masalan `images/img-1.png`. */
  path: string;
  contentType: string;
  data: Buffer;
}

export interface BuildEpubInput {
  /** mammoth `convertToHtml` chiqishi (body fragmenti). */
  html: string;
  title: string;
  authors: string[];
  /** BCP-47 (uz, ru, en...). Bob yorlig'i ("5-bob") tiliga ham ta'sir qiladi. */
  language: string;
  images?: EpubImage[];
}

export interface BuildEpubResult {
  epub: Buffer;
  /** Spine hujjatlari soni. */
  chapters: number;
  /** Mundarija yorliqlari (tekshirish/log uchun). */
  toc: string[];
}

interface NavEntry {
  label: string;
  href: string;
  children: NavEntry[];
}

interface ChapterDoc {
  file: string;
  body: string;
}

const CHAPTER_LABEL: Record<string, (n: string) => string> = {
  uz: (n) => `${n}-bob`,
  'uz-Cyrl': (n) => `${n}-боб`,
  ru: (n) => `Глава ${n}`,
  en: (n) => `Chapter ${n}`,
};

const STYLESHEET = `body { font-family: serif; line-height: 1.5; margin: 0 1em; }
h1 { text-align: center; font-size: 1.6em; margin: 2em 0 1em; }
h2 { text-align: center; font-size: 1.3em; margin: 2em 0 1em; }
h3 { font-size: 1.1em; margin: 1.5em 0 0.5em; }
p { margin: 0; text-indent: 1.5em; text-align: justify; }
p.first { text-indent: 0; }
p.scene-break { text-align: center; text-indent: 0; margin: 1em 0; }
blockquote { margin: 1em 2em; font-style: italic; }
blockquote p { text-indent: 0; }
ul, ol { margin: 0.5em 0 0.5em 1.5em; }
li p { text-indent: 0; }
table { border-collapse: collapse; margin: 1em 0; width: 100%; }
td, th { border: 1px solid #999; padding: 0.3em 0.5em; vertical-align: top; }
td p, th p { text-indent: 0; }
img { max-width: 100%; height: auto; }
sup a { text-decoration: none; }
section.footnotes { margin-top: 2em; border-top: 1px solid #999; font-size: 0.9em; }
section.footnotes p { text-indent: 0; }
`;

export const escapeXml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Teglarni olib, entity'larni dekodlab, bo'shliqni ixchamlaydi (nav yorlig'i uchun). */
const plainText = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Bob raqami/nomi birlashtirish, bo'sh sarlavha/paragraflarni olib tashlash, XHTML'ga moslash. */
export function normalizeHtml(html: string, language: string): string {
  const label = CHAPTER_LABEL[language] ?? CHAPTER_LABEL.uz;
  let out = html;

  out = out.replace(
    /<h2 class="chapter-number">([\s\S]*?)<\/h2>\s*(?:<h2 class="chapter-title">([\s\S]*?)<\/h2>)?/g,
    (_, rawNumber: string, rawTitle?: string) => {
      const number = plainText(rawNumber);
      const title = rawTitle?.trim() ?? '';
      if (number && title) return `<h2>${escapeXml(number)}. ${title}</h2>`;
      if (title) return `<h2>${title}</h2>`;
      if (number) return `<h2>${escapeXml(label(number))}</h2>`;
      return '';
    },
  );
  out = out.replace(/<h2 class="chapter-title">/g, '<h2>');

  // Profil darvozasi (falaq-profile.ts): mammoth/uslub xaritasi chiqarishi
  // mumkin bo'lgan, lekin profilda yo'q narsalar.
  out = out.replace(/<(\/?)h[4-6]\b/g, '<$1h3'); // h4–h6 → h3
  out = out.replace(/<\/?(?:thead|tbody|tfoot)>/g, '');
  out = out.replace(/<(\/?)th\b/g, '<$1td');
  out = out.replace(/<\/?(?:s|sub|u|del|ins|span|small|mark)(?:\s[^>]*)?>/g, '');
  out = out.replace(/<a id="[^"]*"><\/a>/g, ''); // Word xatcho'plari
  out = out.replace(/<a href="(?!#)[^"]*"[^>]*>([\s\S]*?)<\/a>/g, '$1'); // tashqi havola → matn
  out = out.replace(/<p class="(?!(?:first|scene-break)")[^"]*">/g, '<p>');
  out = out.replace(/<((?!p\b|section\b)\w+)([^>]*?)\s+class="[^"]*"/g, '<$1$2');

  // Bo'sh sarlavha/paragraf — faqat bo'shliq yoki <br/> bo'lganlar.
  out = out.replace(/<(h[1-6]|p)(?: [^>]*)?>(?:\s|<br\s*\/?>|&nbsp;)*<\/\1>/g, '');

  // HTML bo'sh teglarini XHTML shakliga keltirish (mammoth odatda yopadi; ehtiyot).
  out = out.replace(/<(br|hr)\s*>/g, '<$1/>');
  out = out.replace(/<img\b([^>]*?)(?<!\/)>/g, '<img$1/>');

  return out.trim();
}

/** Hujjat oxiridagi izohlar ro'yxatini (`<ol><li id="footnote-N">…`) ajratadi. */
function extractFootnotes(html: string): { body: string; notes: Map<string, string> } {
  const notes = new Map<string, string>();
  const match = /<ol>((?:\s*<li id="(?:foot|end)note-[^"]+">[\s\S]*?<\/li>)+\s*)<\/ol>\s*$/.exec(
    html,
  );
  if (!match) return { body: html, notes };
  for (const li of match[1].matchAll(/<li id="((?:foot|end)note-[^"]+)">[\s\S]*?<\/li>/g)) {
    notes.set(li[1], li[0]);
  }
  return { body: html.slice(0, match.index).trimEnd(), notes };
}

/** Bobga tegishli izohlarni uning oxiriga `<section class="footnotes">` qilib qo'shadi. */
function attachFootnotes(body: string, notes: Map<string, string>): string {
  const used: string[] = [];
  for (const ref of body.matchAll(/href="#((?:foot|end)note-[^"]+)"/g)) {
    const note = notes.get(ref[1]);
    if (note && !used.includes(note)) used.push(note);
  }
  if (!used.length) return body;
  return `${body}\n<section class="footnotes" epub:type="footnotes"><ol>${used.join('')}</ol></section>`;
}

/** Sarlavhalarga id beradi va nav yozuvlarini yig'adi. */
function annotateHeadings(
  body: string,
  file: string,
  nextId: () => string,
): { body: string; entries: NavEntry[] } {
  const entries: NavEntry[] = [];
  const annotated = body.replace(
    /<h([123])(?: [^>]*)?>([\s\S]*?)<\/h\1>/g,
    (_, level: string, inner: string) => {
      const id = nextId();
      const entry: NavEntry = { label: plainText(inner), href: `${file}#${id}`, children: [] };
      const parent = level === '3' ? entries[entries.length - 1] : undefined;
      (parent ? parent.children : entries).push(entry);
      return `<h${level} id="${id}">${inner}</h${level}>`;
    },
  );
  return { body: annotated, entries };
}

function xhtmlDocument(title: string, body: string, language: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(language)}" xml:lang="${escapeXml(language)}">
<head><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>
`;
}

function navList(entries: NavEntry[]): string {
  return `<ol>${entries
    .map(
      (e) =>
        `<li><a href="${escapeXml(e.href)}">${escapeXml(e.label)}</a>${
          e.children.length ? navList(e.children) : ''
        }</li>`,
    )
    .join('')}</ol>`;
}

const NAV_TITLE: Record<string, string> = {
  uz: 'Mundarija',
  'uz-Cyrl': 'Мундарижа',
  ru: 'Оглавление',
  en: 'Contents',
};

export async function buildEpub(input: BuildEpubInput): Promise<BuildEpubResult> {
  const language = input.language || 'uz';
  const normalized = normalizeHtml(input.html, language);
  const { body, notes } = extractFootnotes(normalized);

  let counter = 0;
  const nextId = () => `h-${++counter}`;
  const docs: ChapterDoc[] = [];
  const nav: NavEntry[] = [];

  // Har <h1>/<h2> yangi hujjat; birinchi sarlavhagacha bo'lgan matn — muqaddima.
  const parts = body.split(/(?=<h[12][\s>])/).filter((p) => p.trim().length);
  parts.forEach((part, index) => {
    const file = `ch-${String(index + 1).padStart(3, '0')}.xhtml`;
    const { body: annotated, entries } = annotateHeadings(part, file, nextId);
    const withNotes = attachFootnotes(annotated, notes);
    const isFrontMatter = !/^<h[12][\s>]/.test(part);
    if (isFrontMatter) {
      // Muqaddimada sarlavha yo'q — nav'da kitob nomi bilan turadi.
      nav.push({ label: input.title, href: file, children: entries });
    } else {
      nav.push(...entries);
    }
    docs.push({ file, body: withNotes });
  });

  if (!docs.length) {
    throw new Error('Hujjatda matn topilmadi');
  }

  const navTitle = NAV_TITLE[language] ?? NAV_TITLE.uz;
  const navXhtml = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${escapeXml(language)}" xml:lang="${escapeXml(language)}">
<head><title>${escapeXml(navTitle)}</title></head>
<body>
<nav epub:type="toc" id="toc"><h1>${escapeXml(navTitle)}</h1>${navList(nav)}</nav>
</body>
</html>
`;

  const images = input.images ?? [];
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="css" href="style.css" media-type="text/css"/>',
    ...docs.map(
      (d, i) => `<item id="ch${i + 1}" href="${d.file}" media-type="application/xhtml+xml"/>`,
    ),
    ...images.map(
      (img, i) =>
        `<item id="img${i + 1}" href="${escapeXml(img.path)}" media-type="${escapeXml(img.contentType)}"/>`,
    ),
  ];
  const spine = docs.map((_, i) => `<itemref idref="ch${i + 1}"/>`);
  const creators = input.authors
    .filter((a) => a.trim())
    .map((a, i) => `<dc:creator id="creator${i + 1}">${escapeXml(a)}</dc:creator>`);
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${escapeXml(language)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">urn:uuid:${randomUUID()}</dc:identifier>
<dc:title>${escapeXml(input.title)}</dc:title>
<dc:language>${escapeXml(language)}</dc:language>
${creators.join('\n')}
<meta property="dcterms:modified">${modified}</meta>
<meta property="${FALAQ_PROFILE_META}">${FALAQ_PROFILE_VERSION}</meta>
</metadata>
<manifest>
${manifest.join('\n')}
</manifest>
<spine>
${spine.join('\n')}
</spine>
</package>
`;

  const zip = new JSZip();
  // EPUB talabi: `mimetype` birinchi va siqilmagan (STORE).
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`,
  );
  zip.file('OEBPS/content.opf', opf);
  zip.file('OEBPS/nav.xhtml', navXhtml);
  zip.file('OEBPS/style.css', STYLESHEET);
  for (const doc of docs) {
    zip.file(`OEBPS/${doc.file}`, xhtmlDocument(input.title, doc.body, language));
  }
  for (const img of images) {
    zip.file(`OEBPS/${img.path}`, img.data);
  }

  const epub = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    mimeType: 'application/epub+zip',
  });

  const flatten = (entries: NavEntry[]): string[] =>
    entries.flatMap((e) => [e.label, ...flatten(e.children)]);
  return { epub, chapters: docs.length, toc: flatten(nav) };
}
