import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';

/**
 * Ruxsat etilgan SVG elementlari — **oq ro'yxat**.
 *
 * Qora ro'yxat bu yerda ishlamaydi: XML da `<s:script>` teg nomi `script`
 * emas, shuning uchun `$('script').remove()` uni ko'rmaydi, brauzer esa
 * `s` prefiksi SVG fazosiga bog'langani uchun uni ishga tushiradi.
 * Shuning uchun element nomidan prefiks olib tashlanadi va faqat shu
 * ro'yxatdagi nomlar qoldiriladi — qolgani o'chiriladi.
 *
 * Ataylab kiritilmagan: `script`, `foreignObject`, `a`, `image`, `feImage`
 * (tashqi manba yoki kod ishga tushirish), animatsiya elementlari
 * (`animate`, `set`, `discard` va h.k. — ular `href` ni almashtira oladi).
 * Nishon va avatar ikonkalariga bularning hech biri kerak emas.
 */
const ALLOWED_ELEMENTS = new Set([
  // tuzilma
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'switch',
  'title',
  'desc',
  'style',
  // shakllar
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  // matn
  'text',
  'tspan',
  'textPath',
  // bo'yoq va niqob
  'linearGradient',
  'radialGradient',
  'stop',
  'pattern',
  'clipPath',
  'mask',
  'marker',
  // filtrlar (tashqi manba yuklamaydiganlari)
  'filter',
  'feBlend',
  'feColorMatrix',
  'feComponentTransfer',
  'feComposite',
  'feConvolveMatrix',
  'feDiffuseLighting',
  'feDisplacementMap',
  'feDistantLight',
  'feDropShadow',
  'feFlood',
  'feFuncA',
  'feFuncB',
  'feFuncG',
  'feFuncR',
  'feGaussianBlur',
  'feMerge',
  'feMergeNode',
  'feMorphology',
  'feOffset',
  'fePointLight',
  'feSpecularLighting',
  'feSpotLight',
  'feTile',
  'feTurbulence',
]);

/**
 * Ko'rinadigan narsa chizadigan elementlar. Tozalashdan keyin bulardan
 * bittasi ham qolmasa fayl bo'sh rasmga aylangan bo'ladi — bunday faylni
 * jimgina saqlash o'rniga rad etamiz.
 */
const DRAWABLE_ELEMENTS = [
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'textPath',
  'use',
];

/** Faqat hujjat ichidagi havola (`#id`) xavfsiz: tashqi URL, `javascript:`, `data:` emas. */
const SAFE_HREF = /^#[\w.:-]+$/;

const DANGEROUS_CSS = /javascript:|expression\s*\(|@import|url\s*\(\s*['"]?\s*(?!#)/i;

/**
 * SVG'ni tozalaydi. Fayl CDN'dan ochiq beriladi, shuning uchun tozalanmagan
 * SVG saqlangan XSS vektori bo'lardi.
 *
 * Parser bilan ishlaydi (regex emas) va prefikslarni hisobga olmaydi —
 * `<s:script>` ham, `<SCRIPT>` ham oq ro'yxatdan o'tmaydi.
 * Ildiz elementi `<svg>` bo'lmasa `null`.
 */
export function sanitizeSvg(source: string): string | null {
  let $: cheerio.CheerioAPI;
  try {
    $ = cheerio.load(source, { xmlMode: true });
  } catch {
    return null;
  }

  // DOCTYPE va boshqa ko'rsatmalar: SVG ga kerak emas, qayta
  // seriyalashda esa buziladi — olib tashlanadi.
  $.root()
    .contents()
    .filter((_, node) => node.type === 'directive')
    .remove();

  const root = firstElement($.root().contents().toArray());
  if (!root || localName(root) !== 'svg') return null;

  $('*').each((_, node) => {
    if (node.type !== 'tag') return;

    if (!ALLOWED_ELEMENTS.has(localName(node))) {
      $(node).remove();
      return;
    }

    sanitizeAttributes(node);
  });

  $('style').each((_, node) => {
    if (DANGEROUS_CSS.test($(node).text())) $(node).remove();
  });

  if (!hasDrawableContent($)) return null;

  return $.xml();
}

/**
 * Tozalashdan keyin chizadigan element qoldimi. Masalan ichiga rastr
 * joylangan ikonka (`<image>`) yoki `<a>` ichidagi shakllar oq ro'yxatdan
 * o'tmaydi — natija bo'm-bo'sh SVG bo'lib qolardi.
 */
function hasDrawableContent($: cheerio.CheerioAPI): boolean {
  return $('*')
    .toArray()
    .some((node) => node.type === 'tag' && DRAWABLE_ELEMENTS.includes(localName(node)));
}

function sanitizeAttributes(node: Element): void {
  for (const name of Object.keys(node.attribs)) {
    const value = node.attribs[name];
    const attr = attributeLocalName(name);

    // Hodisa ishlov beruvchilari: onclick, onload, xlink:onload, …
    if (attr.startsWith('on')) {
      delete node.attribs[name];
      continue;
    }

    // Prefiksdan qat'i nazar — `href`, `xlink:href`, `xl:href` bir xil.
    if (attr === 'href') {
      if (!SAFE_HREF.test(value.trim())) delete node.attribs[name];
      continue;
    }

    // `url(...)` faqat `style` da emas, taqdimot atributlarida ham uchraydi:
    // `fill="url(https://evil.test/x)"`, `filter`, `mask`, `clip-path`, …
    if (value.includes('url(') || attr === 'style') {
      if (DANGEROUS_CSS.test(value)) delete node.attribs[name];
    }
  }
}

/** `s:script` → `script`. Nom registri saqlanadi: SVG elementlari katta-kichik harfga sezgir. */
function localName(node: Element): string {
  const tag = node.tagName;
  const colon = tag.indexOf(':');
  return colon === -1 ? tag : tag.slice(colon + 1);
}

/** Atribut nomi — prefikssiz va kichik harfda (`XLink:HREF` → `href`). */
function attributeLocalName(name: string): string {
  const colon = name.indexOf(':');
  return (colon === -1 ? name : name.slice(colon + 1)).toLowerCase();
}

function firstElement(nodes: AnyNode[]): Element | null {
  return (nodes.find((node) => node.type === 'tag') as Element | undefined) ?? null;
}
