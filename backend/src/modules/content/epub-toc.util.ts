import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { TocEntry, TocResult, TocSource } from './toc.types';

export { TocEntry, TocResult, TocSource } from './toc.types';

/** Anchor uzunligi (toza matn belgilarida). */
const ANCHOR_LEN = 50;

/**
 * ⚠️ CLEAN-TEXT SHARTNOMASI — mobil reader AYNAN shu algoritmni takrorlashi kerak,
 * aks holda `anchor.indexOf` ishlamaydi (percent zaxira bo'lib qoladi).
 *  1. <script>/<style> bloklari butunlay olib tashlanadi
 *  2. barcha teglar bitta probelga
 *  3. HTML entity'lar dekod
 *  4. ketma-ket bo'shliqlar bitta probelga, trim
 */
export function cleanXhtml(xhtml: string): string {
  return decodeEntities(
    xhtml.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Keng tarqalgan HTML entity'larни dekod qiladi (nomli + raqamli). */
function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => safeCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => safeCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function safeCodePoint(code: number): string {
  try {
    return String.fromCodePoint(code);
  } catch {
    return ' ';
  }
}

/** OPF/NCX/XHTML uchun XML parser (atributlarni o'qiydi). */
const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  // nav.xhtml ichidagi <a> matnini olish uchun.
  textNodeName: '#text',
  trimValues: true,
});

/** Yo'lni normallashtiradi (../, ./ va #fragment olib tashlanadi). */
function resolvePath(base: string, href: string): string {
  const clean = href.split('#')[0];
  const baseDir = base.includes('/') ? base.replace(/\/[^/]*$/, '') : '';
  const parts = (baseDir ? `${baseDir}/${clean}` : clean).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.' && p !== '') out.push(p);
  }
  return out.join('/');
}

const asArray = <T>(v: T | T[] | undefined): T[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

/**
 * EPUB bufferdan TOC ajratadi (nav → ncx → sarlavha → shablon fallback).
 * Sof funksiya — DB/IO yo'q. Xato bo'lsa tashlaydi (chaqiruvchi best-effort).
 */
export async function extractEpubToc(buffer: Buffer): Promise<TocResult> {
  const zip = await JSZip.loadAsync(buffer);

  // 1. container.xml → OPF yo'li.
  const containerXml = await readFile(zip, 'META-INF/container.xml');
  const container = xml.parse(containerXml);
  const opfPath: string = container?.container?.rootfiles?.rootfile?.['@_full-path'];
  if (!opfPath) throw new Error('opf_not_found');

  // 2. OPF → manifest (id→href, properties, media-type) + spine (tartib).
  const opf = xml.parse(await readFile(zip, opfPath));
  const pkg = opf.package;
  const manifestItems = asArray<Record<string, string>>(pkg?.manifest?.item);
  const byId = new Map<string, { href: string; props: string; type: string }>();
  for (const it of manifestItems) {
    byId.set(it['@_id'], {
      href: resolvePath(opfPath, it['@_href']),
      props: it['@_properties'] ?? '',
      type: it['@_media-type'] ?? '',
    });
  }
  const spineRefs = asArray<Record<string, string>>(pkg?.spine?.itemref);
  const spine = spineRefs
    .map((r) => byId.get(r['@_idref']))
    .filter((x): x is { href: string; props: string; type: string } => !!x)
    .map((x) => x.href);

  // 3. Har spine hujjati toza matni (+ xom XHTML) va butun kitob toza matni (\n).
  const docTexts: { href: string; text: string }[] = [];
  const rawByHref = new Map<string, string>();
  for (const href of spine) {
    const raw = await readFile(zip, href).catch(() => '');
    rawByHref.set(href, raw);
    docTexts.push({ href, text: cleanXhtml(raw) });
  }
  const fullText = docTexts.map((d) => d.text).join('\n');
  const total = fullText.length || 1;

  // Hujjat boshining butun matndagi ofseti.
  const docOffset = new Map<string, number>();
  let acc = 0;
  for (const d of docTexts) {
    docOffset.set(d.href, acc);
    acc += d.text.length + 1; // +1 — '\n'
  }

  // 4. Bob ro'yxati (nav → ncx → sarlavha → shablon).
  let chapters: { title: string; offset: number }[] = [];
  let source: TocSource = 'empty';

  const navItem = manifestItems.find((it) => (it['@_properties'] ?? '').includes('nav'));
  if (navItem) {
    const navTarget = resolvePath(opfPath, navItem['@_href']);
    chapters = chaptersFromNav(
      await readFile(zip, navTarget).catch(() => ''),
      navTarget,
      docOffset,
      docTexts,
      rawByHref,
    );
    if (chapters.length) source = 'nav';
  }
  if (!chapters.length) {
    const ncx = manifestItems.find((it) => (it['@_media-type'] ?? '').includes('dtbncx'));
    if (ncx) {
      const ncxHref = byId.get(ncx['@_id'])!.href;
      chapters = chaptersFromNcx(
        await readFile(zip, ncxHref).catch(() => ''),
        ncxHref,
        docOffset,
        docTexts,
        rawByHref,
      );
      if (chapters.length) source = 'ncx';
    }
  }
  if (!chapters.length) {
    chapters = await chaptersFromHeadings(zip, spine, docOffset);
    if (chapters.length) source = 'headings';
  }
  if (!chapters.length && spine.length > 1) {
    chapters = docTexts
      .filter((d) => d.text.length > 0)
      .map((d, i) => ({ title: `${i + 1}-bob`, offset: docOffset.get(d.href) ?? 0 }));
    if (chapters.length) source = 'template';
  }

  // 5. anchor + percent.
  const toc: TocEntry[] = chapters
    .sort((a, b) => a.offset - b.offset)
    .map((c) => ({
      title: c.title,
      anchor: fullText.slice(c.offset, c.offset + ANCHOR_LEN).trim(),
      percent: Math.round((c.offset / total) * 1000) / 10,
    }));

  return { toc, source: toc.length ? source : 'empty' };
}

/** nav.xhtml (EPUB3) — FAQAT <nav epub:type="toc"> ichidagi <a href> ro'yxati. */
function chaptersFromNav(
  navXhtml: string,
  navHref: string,
  docOffset: Map<string, number>,
  docTexts: { href: string; text: string }[],
  rawByHref: Map<string, string>,
): { title: string; offset: number }[] {
  if (!navXhtml) return [];
  // Faqat toc nav blokini olamiz — page-list/landmarks navlari TOC'ni ifloslamaydi.
  const tocNav =
    /<nav\b[^>]*epub:type\s*=\s*["'][^"']*\btoc\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i.exec(navXhtml);
  const scope = tocNav ? tocNav[1] : navXhtml; // toc nav yo'q bo'lsa — butun hujjat (zaxira)

  const out: { title: string; offset: number }[] = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(scope)) !== null) {
    const title = cleanXhtml(m[2]);
    if (!title) continue;
    const offset = offsetForHref(m[1], navHref, docOffset, docTexts, rawByHref);
    if (offset !== null) out.push({ title, offset });
  }
  return dedupeByOffset(out);
}

/** toc.ncx (EPUB2) — navPoint/navLabel + content@src. */
function chaptersFromNcx(
  ncxXml: string,
  ncxHref: string,
  docOffset: Map<string, number>,
  docTexts: { href: string; text: string }[],
  rawByHref: Map<string, string>,
): { title: string; offset: number }[] {
  if (!ncxXml) return [];
  const out: { title: string; offset: number }[] = [];
  const re =
    /<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b[^>]*src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(ncxXml)) !== null) {
    const title = cleanXhtml(m[1]);
    if (!title) continue;
    const offset = offsetForHref(m[2], ncxHref, docOffset, docTexts, rawByHref);
    if (offset !== null) out.push({ title, offset });
  }
  return dedupeByOffset(out);
}

/** Spine XHTML'larидаgi <h1>–<h3> sarlavhalari (inkremental ofset — O(n)). */
async function chaptersFromHeadings(
  zip: JSZip,
  spine: string[],
  docOffset: Map<string, number>,
): Promise<{ title: string; offset: number }[]> {
  const out: { title: string; offset: number }[] = [];
  for (const href of spine) {
    const raw = await readFile(zip, href).catch(() => '');
    if (!raw) continue;
    const base = docOffset.get(href) ?? 0;
    const re = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi;
    let m: RegExpExecArray | null;
    let prev = 0; // xom indeks
    let cleanLen = 0; // shu joygacha bo'lgan toza matn uzunligi (inkremental)
    while ((m = re.exec(raw)) !== null) {
      cleanLen += cleanXhtml(raw.slice(prev, m.index)).length;
      prev = m.index;
      const title = cleanXhtml(m[1]);
      if (!title) continue;
      out.push({ title, offset: base + cleanLen });
    }
  }
  return dedupeByOffset(out);
}

/**
 * href (fayl[#frag]) → butun matndagi ofset. Fragment bo'lsa — xom fayldagi
 * `id="frag"` elementigacha bo'lgan toza-matn uzunligini qo'shadi (shunda bir
 * fayldagi turli boblar turli ofsetga tushadi, qisqarmaydi).
 */
function offsetForHref(
  href: string,
  baseHref: string,
  docOffset: Map<string, number>,
  docTexts: { href: string; text: string }[],
  rawByHref: Map<string, string>,
): number | null {
  const target = resolvePath(baseHref, href);
  const fragment = href.includes('#') ? href.slice(href.indexOf('#') + 1) : '';

  let fileHref: string | null = docOffset.has(target) ? target : null;
  if (!fileHref) {
    // href manifestдagidan biroz farq qilsa — oxiri bo'yicha moslaymiz.
    const match = docTexts.find((d) => d.href.endsWith(target) || target.endsWith(d.href));
    fileHref = match ? match.href : null;
  }
  if (!fileHref) return null;

  const base = docOffset.get(fileHref)!;
  if (!fragment) return base;

  const raw = rawByHref.get(fileHref);
  if (!raw) return base;
  // Oldidan bo'shliq yoki tirnoq (oldingi atribut oxiri) talab qilamiz —
  // `\bid` `data-id`/`aria-id` kabilarga noto'g'ri mos kelmasligi uchun.
  const idRe = new RegExp(`(?<=[\\s"'])id\\s*=\\s*["']${escapeRegExp(fragment)}["']`, 'i');
  const found = idRe.exec(raw);
  if (!found) return base;
  return base + cleanXhtml(raw.slice(0, found.index)).length;
}

/** Regex metabelgilarini qalqonlaydi (fragment id qidirish uchun). */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function dedupeByOffset(
  arr: { title: string; offset: number }[],
): { title: string; offset: number }[] {
  const seen = new Set<number>();
  const out: { title: string; offset: number }[] = [];
  for (const c of arr) {
    if (seen.has(c.offset)) continue;
    seen.add(c.offset);
    out.push(c);
  }
  return out;
}

async function readFile(zip: JSZip, path: string): Promise<string> {
  const file = zip.file(path);
  if (!file) throw new Error(`epub_entry_missing: ${path}`);
  return file.async('string');
}
