import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { buildEpub, EpubImage, escapeXml, FALAQ_PROFILE_META } from './epub-builder';

/**
 * Istalgan EPUB'ni **Falaq EPUB profili**ga keltiradi (docs/MOBILE_FLUTTER.md,
 * "Falaq EPUB Profile v1"). Mobil reader HTML/CSS dvigateli emas — u faqat
 * profil teglarini chizadi; nashriyotdan/Calibre'dan kelgan EPUB ichida esa
 * `<div>`, `<span style>`, `<font>`, h4–h6, ichma-ich jadval bo'ladi.
 *
 * Nima qilinadi:
 *   - spine hujjatlari tartibda o'qiladi, `script/style/nav/svg/...` tashlanadi;
 *   - profildan tashqari teglar **yechiladi** (matn qoladi), `b→strong`, `i→em`,
 *     `h4-6→h3`, `hr→p.scene-break`; barcha atributlar/klasslar tozalanadi;
 *   - yuqori darajadagi yalang'och matn `<p>` ga o'raladi;
 *   - manba mundarijasi (nav/ncx) sarlavhasiz hujjatlarga `<h2>` kiritadi —
 *     boblar yo'qolmaydi;
 *   - EPUB 3 izohlari (`aside[epub:type=footnote]` + `noteref`) profil izohiga
 *     (`sup > a#footnote-ref-N` → `li#footnote-N`) aylanadi;
 *   - rasmlar `images/img-N.ext` ga ko'chadi;
 *   - natija `epub-builder` orqali qayta paketlanadi (har h1/h2 alohida fayl,
 *     yangi nav, profil CSS).
 *
 * Bizning quruvchi yasagan EPUB (OPF'da `falaq:profile` meta) o'tkazib yuboriladi.
 */

export interface NormalizeMeta {
  title: string;
  authors: string[];
  language: string;
}

export interface NormalizeResult {
  /** `true` — fayl allaqachon profilda, o'zgartirilmadi (`epub` = null). */
  skipped: boolean;
  epub: Buffer | null;
  chapters: number;
  images: number;
  /** Yechilgan/olib tashlangan teglar va soni (`span: 256`). */
  removedTags: Record<string, number>;
  /** Manba mundarijasidan kiritilgan sarlavhalar soni. */
  injectedHeadings: number;
  footnotes: number;
}

/** Profil teglari — nomi o'zgarmasdan qoladi. */
const BLOCK_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'p',
  'blockquote',
  'ul',
  'ol',
  'li',
  'table',
  'tr',
  'td',
]);
const INLINE_TAGS = new Set(['em', 'strong', 'sup', 'br', 'img', 'a']);

/** Nomi o'zgaradigan teglar. */
const RENAME: Record<string, string> = {
  b: 'strong',
  i: 'em',
  h4: 'h3',
  h5: 'h3',
  h6: 'h3',
  th: 'td',
  dt: 'p',
  dd: 'p',
  pre: 'p',
  figcaption: 'p',
};

/** Butunlay olib tashlanadigan teglar (mazmuni bilan). */
const DROP_TAGS = new Set([
  'script',
  'style',
  'head',
  'title',
  'link',
  'meta',
  'nav',
  'svg',
  'math',
  'video',
  'audio',
  'iframe',
  'object',
  'embed',
  'canvas',
  'template',
  'noscript',
  'colgroup',
  'col',
  'caption',
]);

const IMAGE_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
};

const SCENE_BREAK = /^[\s*·•—–_~]{1,}$/;

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
const asArray = <T>(v: T | T[] | undefined): T[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

function resolvePath(base: string, href: string): string {
  const clean = decodeURIComponent(href.split('#')[0]);
  const baseDir = base.includes('/') ? base.replace(/\/[^/]*$/, '') : '';
  const parts = (baseDir ? `${baseDir}/${clean}` : clean).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (p === '..') out.pop();
    else if (p !== '.' && p !== '') out.push(p);
  }
  return out.join('/');
}

interface ManifestItem {
  href: string;
  type: string;
  props: string;
}

interface NavEntry {
  file: string;
  fragment: string | null;
  label: string;
  /** 0 — bob (h2), 1+ — bo'lim (h3). */
  depth: number;
}

interface Package {
  opfPath: string;
  items: Map<string, ManifestItem>;
  spine: string[];
  title: string | null;
  authors: string[];
  language: string | null;
  isFalaqProfile: boolean;
  navHref: string | null;
  ncxHref: string | null;
}

async function readPackage(zip: JSZip): Promise<Package> {
  const containerXml = await zip.file('META-INF/container.xml')?.async('string');
  if (!containerXml) throw new Error('EPUB: META-INF/container.xml topilmadi');
  const opfPath: string | undefined =
    xml.parse(containerXml)?.container?.rootfiles?.rootfile?.['@_full-path'];
  if (!opfPath) throw new Error('EPUB: OPF topilmadi');
  const opfXml = await zip.file(opfPath)?.async('string');
  if (!opfXml) throw new Error(`EPUB: ${opfPath} topilmadi`);
  const pkg = xml.parse(opfXml).package;

  const items = new Map<string, ManifestItem>();
  for (const it of asArray<Record<string, string>>(pkg?.manifest?.item)) {
    items.set(it['@_id'], {
      href: resolvePath(opfPath, it['@_href'] ?? ''),
      type: it['@_media-type'] ?? '',
      props: it['@_properties'] ?? '',
    });
  }
  const spine = asArray<Record<string, string>>(pkg?.spine?.itemref)
    .map((r) => items.get(r['@_idref']))
    .filter((it): it is ManifestItem => !!it && !it.props.includes('nav'))
    .map((it) => it.href);

  const text = (v: unknown): string | null => {
    const first = (Array.isArray(v) ? v[0] : v) as Record<string, string> | string | undefined;
    if (first === undefined) return null;
    const value = typeof first === 'string' ? first : first['#text'];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  };
  const meta = pkg?.metadata ?? {};
  const metas = asArray<Record<string, string>>(meta.meta);
  const isFalaqProfile = metas.some((m) => m['@_property'] === FALAQ_PROFILE_META);
  const navItem = [...items.values()].find((it) => it.props.includes('nav'));
  const ncxId: string | undefined = pkg?.spine?.['@_toc'];
  const ncxItem =
    (ncxId && items.get(ncxId)) ||
    [...items.values()].find((it) => it.type === 'application/x-dtbncx+xml');

  return {
    opfPath,
    items,
    spine,
    title: text(meta['dc:title']),
    authors: (asArray(meta['dc:creator']) as unknown[])
      .map((c) => text(c))
      .filter((c): c is string => !!c),
    language: text(meta['dc:language']),
    isFalaqProfile,
    navHref: navItem?.href ?? null,
    ncxHref: ncxItem ? ncxItem.href : null,
  };
}

/** Manba mundarijasi: nav.xhtml (`epub:type="toc"`) yoki toc.ncx. */
async function readSourceNav(zip: JSZip, pkg: Package): Promise<NavEntry[]> {
  const entries: NavEntry[] = [];
  const push = (base: string, href: string, label: string, depth: number) => {
    const clean = label.replace(/\s+/g, ' ').trim();
    if (!href || !clean) return;
    const hash = href.indexOf('#');
    entries.push({
      file: resolvePath(base, href),
      fragment: hash >= 0 ? decodeURIComponent(href.slice(hash + 1)) : null,
      label: clean,
      depth: Math.max(0, depth),
    });
  };

  if (pkg.navHref) {
    const navXhtml = await zip.file(pkg.navHref)?.async('string');
    if (navXhtml) {
      const $ = cheerio.load(navXhtml);
      const toc = $('nav')
        .filter((_, el) => /\btoc\b/.test($(el).attr('epub:type') ?? ''))
        .first();
      const scope = toc.length ? toc : $('nav').first();
      scope.find('a[href]').each((_, a) => {
        const depth = $(a).parentsUntil(scope, 'ol, ul').length - 1;
        push(pkg.navHref!, $(a).attr('href')!, $(a).text(), depth);
      });
      if (entries.length) return entries;
    }
  }
  if (pkg.ncxHref) {
    const ncx = await zip.file(pkg.ncxHref)?.async('string');
    if (ncx) {
      const $ = cheerio.load(ncx, { xml: true });
      $('navPoint').each((_, np) => {
        const label = $(np).children('navLabel').first().text();
        const src = $(np).children('content').first().attr('src');
        if (src) push(pkg.ncxHref!, src, label, $(np).parents('navPoint').length);
      });
    }
  }
  return entries;
}

interface Context {
  zip: JSZip;
  pkg: Package;
  docHref: string;
  images: EpubImage[];
  imageByPath: Map<string, string>;
  removed: Record<string, number>;
  footnotes: Map<string, string>;
  footnoteRefs: Map<string, number>;
  footnoteBodies: string[];
}

const isElement = (n: AnyNode): n is Element => n.type === 'tag';

const countRemoved = (ctx: Context, tag: string) => {
  ctx.removed[tag] = (ctx.removed[tag] ?? 0) + 1;
};

/** Rasmni zip'dan olib `images/` ga ko'chiradi; yo'lini qaytaradi (topilmasa null). */
async function collectImage(ctx: Context, src: string): Promise<string | null> {
  const path = resolvePath(ctx.docHref, src);
  const known = ctx.imageByPath.get(path);
  if (known) return known;
  const file = ctx.zip.file(path);
  if (!file) return null;
  const item = [...ctx.pkg.items.values()].find((it) => it.href === path);
  const contentType = item?.type || 'image/jpeg';
  const ext = IMAGE_EXT[contentType] ?? path.split('.').pop()?.toLowerCase() ?? 'bin';
  const target = `images/img-${ctx.images.length + 1}.${ext}`;
  ctx.images.push({ path: target, contentType, data: await file.async('nodebuffer') });
  ctx.imageByPath.set(path, target);
  return target;
}

/** Izoh havolasi (`noteref` yoki `#id` — id'si izoh bo'lgan) uchun raqam beradi. */
function footnoteNumber(ctx: Context, id: string): number {
  const known = ctx.footnoteRefs.get(id);
  if (known) return known;
  const n = ctx.footnoteRefs.size + 1;
  ctx.footnoteRefs.set(id, n);
  ctx.footnoteBodies[n - 1] = ctx.footnotes.get(id) ?? '';
  return n;
}

/**
 * Inline kontent (p/h/li/td ichi). Profil inline teglari qoladi, qolgani
 * yechiladi; blok teg uchrab qolsa (masalan p ichida div) uning ichi ham inline.
 */
async function serializeInline(ctx: Context, nodes: AnyNode[]): Promise<string> {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += escapeXml(node.data);
      continue;
    }
    if (!isElement(node)) continue;
    const name = RENAME[node.name] ?? node.name;
    if (DROP_TAGS.has(node.name)) {
      countRemoved(ctx, node.name);
      continue;
    }
    if (name === 'br') {
      out += '<br/>';
    } else if (name === 'img') {
      const src = node.attribs.src ? await collectImage(ctx, node.attribs.src) : null;
      if (src) {
        const alt = node.attribs.alt ? ` alt="${escapeXml(node.attribs.alt)}"` : '';
        out += `<img src="${escapeXml(src)}"${alt}/>`;
      } else {
        countRemoved(ctx, 'img');
      }
    } else if (name === 'a') {
      const href = node.attribs.href ?? '';
      const hash = href.indexOf('#');
      const noteKey =
        hash >= 0
          ? `${hash === 0 ? ctx.docHref : resolvePath(ctx.docHref, href)}#${decodeURIComponent(href.slice(hash + 1))}`
          : null;
      if (noteKey && ctx.footnotes.has(noteKey)) {
        const n = footnoteNumber(ctx, noteKey);
        out += `<sup><a href="#footnote-${n}" id="footnote-ref-${n}">[${n}]</a></sup>`;
      } else {
        // Oddiy havola — reader'da brauzer yo'q; matni qoladi.
        out += await serializeInline(ctx, node.children);
      }
    } else if (
      name === 'sup' &&
      node.children.length === 1 &&
      isElement(node.children[0]) &&
      node.children[0].name === 'a'
    ) {
      // <sup><a noteref>: a'ning o'zi sup qo'shadi — ikki marta bo'lmasin.
      out += await serializeInline(ctx, node.children);
    } else if (INLINE_TAGS.has(name)) {
      out += `<${name}>${await serializeInline(ctx, node.children)}</${name}>`;
    } else {
      if (!BLOCK_TAGS.has(name)) countRemoved(ctx, node.name);
      out += await serializeInline(ctx, node.children);
    }
  }
  return out;
}

/** Paragraf: bo'sh bo'lsa '' ; "* * *" bo'lsa scene-break. */
function paragraph(inner: string): string {
  const text = inner.replace(/<[^>]+>/g, '').replace(/&#?\w+;/g, ' ');
  if (!text.trim() && !/<img\b/.test(inner)) return '';
  if (SCENE_BREAK.test(text) && text.trim()) return `<p class="scene-break">${inner.trim()}</p>`;
  return `<p>${inner}</p>`;
}

/**
 * Blok kontent (body/blockquote/td). Blok teglar profil bo'yicha, orada qolgan
 * inline/matn bo'laklari `<p>` ga o'raladi.
 */
async function serializeBlocks(ctx: Context, nodes: AnyNode[]): Promise<string> {
  let out = '';
  let inline: AnyNode[] = [];
  const flush = async () => {
    if (inline.length) {
      out += paragraph(await serializeInline(ctx, inline));
      inline = [];
    }
  };

  for (const node of nodes) {
    if (node.type === 'text') {
      if (node.data.trim()) inline.push(node);
      continue;
    }
    if (!isElement(node)) continue;
    if (DROP_TAGS.has(node.name)) {
      countRemoved(ctx, node.name);
      continue;
    }
    const name = RENAME[node.name] ?? node.name;

    // EPUB 3 izohi — oqimdan chiqadi, keyin o'z bobiga ro'yxat bo'lib qo'shiladi.
    if (/\b(foot|end)?note\b/.test(node.attribs['epub:type'] ?? '') && node.attribs.id) {
      continue;
    }

    if (name === 'hr') {
      await flush();
      out += '<p class="scene-break">* * *</p>';
    } else if (name === 'p' || /^h[123]$/.test(name)) {
      await flush();
      const inner = await serializeInline(ctx, node.children);
      out += name === 'p' ? paragraph(inner) : inner.trim() ? `<${name}>${inner}</${name}>` : '';
    } else if (name === 'blockquote') {
      await flush();
      const inner = await serializeBlocks(ctx, node.children);
      if (inner) out += `<blockquote>${inner}</blockquote>`;
    } else if (name === 'ul' || name === 'ol') {
      await flush();
      let items = '';
      for (const li of node.children) {
        if (!isElement(li)) continue;
        if (li.name !== 'li') {
          items += await serializeBlocks(ctx, [li]);
          continue;
        }
        const inner = await serializeListItem(ctx, li.children);
        if (inner.trim()) items += `<li>${inner}</li>`;
      }
      if (items) out += `<${name}>${items}</${name}>`;
    } else if (name === 'table') {
      await flush();
      const rows = await serializeRows(ctx, node.children);
      if (rows) out += `<table>${rows}</table>`;
    } else if (INLINE_TAGS.has(name)) {
      inline.push(node);
    } else {
      // div/section/span/font/... — yechiladi, ichi shu kontekstda davom etadi.
      if (!BLOCK_TAGS.has(name)) countRemoved(ctx, node.name);
      await flush();
      out += await serializeBlocks(ctx, node.children);
    }
  }
  await flush();
  return out;
}

/** li ichi: inline matn + ichki ro'yxatlar; p'lar yechiladi. */
async function serializeListItem(ctx: Context, nodes: AnyNode[]): Promise<string> {
  let out = '';
  for (const node of nodes) {
    if (isElement(node) && (node.name === 'ul' || node.name === 'ol')) {
      out += await serializeBlocks(ctx, [node]);
    } else if (isElement(node) && (node.name === 'p' || node.name === 'div')) {
      out += (out ? ' ' : '') + (await serializeInline(ctx, node.children));
    } else {
      out += await serializeInline(ctx, [node]);
    }
  }
  return out;
}

async function serializeRows(ctx: Context, nodes: AnyNode[]): Promise<string> {
  let out = '';
  for (const node of nodes) {
    if (!isElement(node)) continue;
    if (node.name === 'thead' || node.name === 'tbody' || node.name === 'tfoot') {
      out += await serializeRows(ctx, node.children);
    } else if (node.name === 'tr') {
      let cells = '';
      for (const cell of node.children) {
        if (!isElement(cell) || (cell.name !== 'td' && cell.name !== 'th')) continue;
        const span = ['colspan', 'rowspan']
          .filter((a) => /^\d+$/.test(cell.attribs[a] ?? ''))
          .map((a) => ` ${a}="${cell.attribs[a]}"`)
          .join('');
        cells += `<td${span}>${(await serializeBlocks(ctx, cell.children)) || ''}</td>`;
      }
      if (cells) out += `<tr>${cells}</tr>`;
    } else if (DROP_TAGS.has(node.name)) {
      countRemoved(ctx, node.name);
    }
  }
  return out;
}

/** Hujjatdagi EPUB 3 izohlarini (`aside[epub:type=footnote]` va h.k.) yig'adi. */
/** Izoh raqami belgisi: "1", "[12]", "(3)", "4." — yolg'iz raqam. */
const NOTE_MARKER = /^\s*[[(]?\d{1,4}[\])]?\.?\s*$/;

async function collectFootnotes(ctx: Context, $: cheerio.CheerioAPI): Promise<void> {
  const notes = $('[epub\\:type]').filter((_, el) =>
    /\b(foot|end|rear)?note\b/.test($(el).attr('epub:type') ?? ''),
  );
  for (const el of notes.toArray()) {
    const id = el.attribs.id;
    if (!id || /\bnoteref\b/.test(el.attribs['epub:type'] ?? '')) continue;
    // Izoh raqami ("1", "[1]", "1.") manbada odatda orqaga-havola yoki sup —
    // profilda raqam <ol> dan keladi, aks holda "1Matn" bo'lib yopishadi.
    $(el)
      .find('a, sup')
      .filter((_, m) => NOTE_MARKER.test($(m).text()))
      .remove();
    const inner = (await serializeInline(ctx, el.children)).trim();
    ctx.footnotes.set(`${ctx.docHref}#${id}`, inner);
  }
}

const norm = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();

/** Sarlavha matni nav yorlig'iga mosmi ("1. Nom" ↔ "Nom" ham mos). */
const sameLabel = (a: string, b: string) => {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

/**
 * Manba mundarijasi bo'yicha bob/bo'lim sarlavhalarini profil darajasiga
 * keltiradi: mavjud h3–h6 sarlavha nav yorlig'iga mos bo'lsa — darajasi
 * ko'tariladi (takrorlanmaydi), sarlavha yo'q bo'lsa — nav yorlig'i bilan
 * kiritiladi. Bob (nav 0-daraja) → h2, bo'lim → h3.
 */
function applyNavHeadings($: cheerio.CheerioAPI, entries: NavEntry[]): number {
  let changed = 0;
  // cheerio (HTML rejimi) har doim html/body yaratadi.
  const body = $('body');

  const promote = (heading: cheerio.Cheerio<Element>, level: string): boolean => {
    const tag = heading.prop('tagName')?.toLowerCase() ?? '';
    if (tag === level || tag === 'h1' || (tag === 'h2' && level === 'h3')) return false;
    heading.replaceWith(`<${level}>${heading.html() ?? ''}</${level}>`);
    return true;
  };

  let wholeFileDone = false;
  for (const entry of entries) {
    const level = entry.depth === 0 ? 'h2' : 'h3';
    if (entry.fragment) {
      const target = body.find(`[id="${entry.fragment.replace(/["\\]/g, '')}"]`).first();
      if (!target.length) continue;
      if (/^h[1-6]$/.test(target.prop('tagName')?.toLowerCase() ?? '')) {
        if (promote(target, level)) changed++;
        continue;
      }
      const inner = target.find('h1, h2, h3, h4, h5, h6').first();
      if (inner.length && sameLabel(inner.text(), entry.label)) {
        if (promote(inner, level)) changed++;
        continue;
      }
      target.before(`<${level}>${escapeXml(entry.label)}</${level}>`);
      changed++;
    } else if (!wholeFileDone) {
      wholeFileDone = true;
      const first = body.find('h1, h2, h3, h4, h5, h6').first();
      if (first.length && sameLabel(first.text(), entry.label)) {
        if (promote(first, level)) changed++;
      } else if (!body.find('h1, h2').length) {
        body.prepend(`<${level}>${escapeXml(entry.label)}</${level}>`);
        changed++;
      }
    }
  }
  return changed;
}

/** HTML'da bo'sh bo'lmaydigan teglar — XHTML'dagi `<x/>` ni ochiq deb o'qimasligi uchun. */
const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/**
 * EPUB hujjatlari XHTML: `<span epub:type="pagebreak"/>` HTML parser'da ochiq
 * teg bo'lib keyingi matnni "yutib" yuboradi. Void bo'lmagan o'z-o'zini
 * yopuvchi teglarni `<x></x>` ga ochamiz.
 */
function loadXhtml(raw: string): cheerio.CheerioAPI {
  const expanded = raw.replace(
    /<([a-zA-Z][\w:-]*)(\s[^<>]*?)?\s*\/>/g,
    (m, tag: string, attrs = '') =>
      VOID_TAGS.has(tag.toLowerCase()) ? m : `<${tag}${attrs}></${tag}>`,
  );
  return cheerio.load(expanded);
}

/** Faqat tekshirish uchun: EPUB bizning profilda (qayta ishlash shart emas)? */
export async function isFalaqProfileEpub(buffer: Buffer): Promise<boolean> {
  const zip = await JSZip.loadAsync(buffer);
  return (await readPackage(zip)).isFalaqProfile;
}

export async function normalizeEpub(buffer: Buffer, meta: NormalizeMeta): Promise<NormalizeResult> {
  const zip = await JSZip.loadAsync(buffer);
  const pkg = await readPackage(zip);
  const empty = { removedTags: {}, injectedHeadings: 0, footnotes: 0, images: 0 };
  if (pkg.isFalaqProfile) {
    return { skipped: true, epub: null, chapters: pkg.spine.length, ...empty };
  }
  if (!pkg.spine.length) throw new Error("EPUB: spine bo'sh");

  const navEntries = await readSourceNav(zip, pkg);
  const ctx: Context = {
    zip,
    pkg,
    docHref: '',
    images: [],
    imageByPath: new Map(),
    removed: {},
    footnotes: new Map(),
    footnoteRefs: new Map(),
    footnoteBodies: [],
  };

  const docs: { href: string; $: cheerio.CheerioAPI }[] = [];
  for (const href of pkg.spine) {
    const raw = await zip.file(href)?.async('string');
    if (!raw) continue;
    const $ = loadXhtml(raw);
    $('script, style, nav').remove();
    docs.push({ href, $ });
  }

  // 1-o'tish: izohlar (boshqa fayldagi `notes.xhtml#n1` ham) — havola qaysi
  // hujjatda uchrasa ham topilsin.
  for (const doc of docs) {
    ctx.docHref = doc.href;
    await collectFootnotes(ctx, doc.$);
  }

  let injectedHeadings = 0;
  const fragments: string[] = [];
  for (const { href, $ } of docs) {
    ctx.docHref = href;
    // Bitta yozuvli mundarija ("Section 1", butun kitob) bob tuzilmasi emas —
    // umumiy yorliqni sarlavha qilib kiritmaymiz.
    if (navEntries.length >= 2) {
      injectedHeadings += applyNavHeadings(
        $,
        navEntries.filter((e) => e.file === href),
      );
    }
    const body = $('body');
    const nodes = body.length ? body.contents().toArray() : $.root().contents().toArray();
    const fragment = await serializeBlocks(ctx, nodes);
    if (fragment.trim()) fragments.push(fragment);
  }

  let html = fragments.join('\n');
  if (ctx.footnoteBodies.length) {
    const items = ctx.footnoteBodies
      .map(
        (body, i) =>
          `<li id="footnote-${i + 1}"><p>${body || '…'} <a href="#footnote-ref-${i + 1}">↑</a></p></li>`,
      )
      .join('');
    html += `<ol>${items}</ol>`;
  }
  // Bob/bo'lim boshidagi birinchi paragraf — xatboshisiz (profil qoidasi).
  html = html.replace(/(<\/h[123]>\s*)<p>/g, '$1<p class="first">');

  const built = await buildEpub({
    html,
    title: meta.title || pkg.title || 'Kitob',
    authors: meta.authors.length ? meta.authors : pkg.authors,
    language: pkg.language || meta.language || 'uz',
    images: ctx.images,
  });

  return {
    skipped: false,
    epub: built.epub,
    chapters: built.chapters,
    images: ctx.images.length,
    removedTags: ctx.removed,
    injectedHeadings,
    footnotes: ctx.footnoteBodies.length,
  };
}
