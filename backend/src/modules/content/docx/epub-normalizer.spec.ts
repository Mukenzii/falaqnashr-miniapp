import JSZip from 'jszip';
import { XMLValidator } from 'fast-xml-parser';
import { extractEpubToc } from '../epub-toc.util';
import { buildEpub } from './epub-builder';
import { isFalaqProfileEpub, normalizeEpub } from './epub-normalizer';
import { profileViolations } from './falaq-profile';

/** Bob hujjatining profil buzilishlari ro'yxati (bo'sh = mos). */
const violationList = (xhtml: string) => Object.keys(profileViolations(xhtml));

/** Calibre/nashriyot uslubidagi "iflos" EPUB — mobil reader'ni sindirgan narsalar bilan. */
async function makeDirtyEpub(): Promise<Buffer> {
  const doc = (body: string) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>x</title><style>p { margin: 1em }</style><link rel="stylesheet" href="stylesheet.css"/></head>
<body class="calibre">${body}</body></html>`;

  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  zip.file(
    'OPS/content.opf',
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x</dc:identifier><dc:title>Manba nomi</dc:title><dc:creator>Manba muallif</dc:creator><dc:language>uz</dc:language></metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="c1" href="text/part1.xhtml" media-type="application/xhtml+xml"/>
<item id="c2" href="text/part2.xhtml" media-type="application/xhtml+xml"/>
<item id="notes" href="text/notes.xhtml" media-type="application/xhtml+xml"/>
<item id="img" href="images/pic.png" media-type="image/png"/>
</manifest>
<spine><itemref idref="c1"/><itemref idref="c2"/><itemref idref="notes"/></spine>
</package>`,
  );
  zip.file(
    'OPS/nav.xhtml',
    doc(`<nav epub:type="toc"><ol>
<li><a href="text/part1.xhtml">Birinchi bob</a><ol><li><a href="text/part1.xhtml#sec">Kichik bo'lim</a></li></ol></li>
<li><a href="text/part1.xhtml#ch2">Ikkinchi bob</a></li>
<li><a href="text/part2.xhtml">Uchinchi bob</a></li>
</ol></nav>
<nav epub:type="page-list"><ol><li><a href="text/part1.xhtml#p5">5</a></li></ol></nav>`),
  );
  zip.file(
    'OPS/text/part1.xhtml',
    doc(`<div class="calibre1">
<p class="calibre2" style="margin:0"><span class="calibre3"><font size="3">Birinchi bob matni</font></span><span epub:type="pagebreak" id="p5" title="5"/> davom etadi, <b>qalin</b> va <i>kursiv</i><a epub:type="noteref" href="notes.xhtml#n1">1</a>.</p>
<p class="calibre2">&#160;</p>
<p class="calibre2">* * *</p>
<h4 id="sec">Kichik bo'lim</h4>
<div class="calibre4">Yalang'och matn div ichida</div>
<ul><li><p>Birinchi band</p><ul><li>Ichki band</li></ul></li></ul>
<table><thead><tr><th>Ustun</th></tr></thead><tbody><tr><td colspan="2" style="x"><p>Katak</p></td></tr></tbody></table>
<p><img src="../images/pic.png" alt="Rasm" width="300"/></p>
<p><a href="https://example.com">tashqi havola</a></p>
<hr/>
<div id="ch2"><p>Ikkinchi bob sarlavhasiz boshlanadi.</p></div>
<blockquote><div><p>Iqtibos</p></div></blockquote>
<script>alert(1)</script>
</div>`),
  );
  zip.file(
    'OPS/text/part2.xhtml',
    doc(`<h3 class="calibre_h">Uchinchi bob</h3><p>Uchinchi bob matni<a epub:type="noteref" href="#n2">2</a>.</p>
<aside epub:type="footnote" id="n2"><p>Ichki izoh.</p></aside>`),
  );
  zip.file(
    'OPS/text/notes.xhtml',
    doc(
      `<aside epub:type="footnote" id="n1"><p><a href="part1.xhtml">1</a>Tashqi fayldagi izoh.</p></aside>`,
    ),
  );
  zip.file('OPS/images/pic.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function chapterFiles(epub: Buffer): Promise<Record<string, string>> {
  const zip = await JSZip.loadAsync(epub);
  const files: Record<string, string> = {};
  for (const name of Object.keys(zip.files).filter((n) => /OEBPS\/ch-\d+\.xhtml$/.test(n))) {
    files[name] = await zip.file(name)!.async('string');
  }
  return files;
}

describe('epub-normalizer — Falaq EPUB profili', () => {
  const meta = { title: 'Kitob nomi', authors: ['Falaq muallif'], language: 'uz' };
  let result: Awaited<ReturnType<typeof normalizeEpub>>;
  let files: Record<string, string>;
  let all: string;

  beforeAll(async () => {
    result = await normalizeEpub(await makeDirtyEpub(), meta);
    files = await chapterFiles(result.epub!);
    all = Object.values(files).join('\n');
  });

  it("har bob hujjati profilga to'liq mos va well-formed XML", () => {
    expect(result.skipped).toBe(false);
    for (const [name, xhtml] of Object.entries(files)) {
      expect({ name, violations: violationList(xhtml) }).toEqual({ name, violations: [] });
      expect({ name, valid: XMLValidator.validate(xhtml) }).toEqual({ name, valid: true });
    }
  });

  it("iflos teglar yechiladi, matn yo'qolmaydi", () => {
    expect(all).not.toMatch(/<(span|font|div|script|style|th|thead|tbody|hr|h4)\b/);
    expect(all).not.toMatch(/style=|calibre/);
    for (const text of [
      'Birinchi bob matni',
      'davom etadi',
      "Yalang'och matn div ichida",
      'Ichki band',
      'Katak',
      'tashqi havola',
      'Iqtibos',
      'Uchinchi bob matni',
    ]) {
      expect(all).toContain(text);
    }
    expect(all).not.toContain('alert(1)');
    expect(result.removedTags).toEqual(
      expect.objectContaining({ span: expect.any(Number), font: 1, div: expect.any(Number) }),
    );
  });

  it("pagebreak <span/> keyingi matnni yutib yubormaydi (XHTML o'z-o'zini yopuvchi teg)", () => {
    expect(all).toMatch(
      /Birinchi bob matni davom etadi, <strong>qalin<\/strong> va <em>kursiv<\/em>/,
    );
  });

  it("b→strong, i→em, '* * *' va <hr> → scene-break, bo'sh paragraf tashlanadi", () => {
    expect(all.match(/<p class="scene-break">/g)).toHaveLength(2);
    expect(all).not.toMatch(/<p>\s*<\/p>/);
  });

  it("manba mundarijasi darajalari: bob → h2 (kiritiladi/ko'tariladi), bo'lim → h3", async () => {
    expect(all).toMatch(/<h2 id="h-\d+">Birinchi bob<\/h2>/);
    expect(all).toMatch(/<h3 id="h-\d+">Kichik bo'lim<\/h3>/);
    expect(all).toMatch(/<h2 id="h-\d+">Ikkinchi bob<\/h2>/);
    // Mavjud h3 "Uchinchi bob" takrorlanmaydi — h2 ga ko'tariladi.
    expect(all.match(/Uchinchi bob</g)).toHaveLength(1);
    expect(all).toMatch(/<h2 id="h-\d+">Uchinchi bob<\/h2>/);

    const { toc, source } = await extractEpubToc(result.epub!);
    expect(source).toBe('nav');
    expect(toc.map((t) => t.title)).toEqual([
      'Birinchi bob',
      "Kichik bo'lim",
      'Ikkinchi bob',
      'Uchinchi bob',
    ]);
  });

  it("izohlar (boshqa fayldagi ham) profil shakliga o'tadi va o'z bobida turadi", () => {
    expect(result.footnotes).toBe(2);
    const withNote1 = Object.values(files).find((f) => f.includes('Tashqi fayldagi izoh.'))!;
    expect(withNote1).toContain('<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup>');
    expect(withNote1).toContain('<li id="footnote-1">');
    const withNote2 = Object.values(files).find((f) => f.includes('Ichki izoh.'))!;
    expect(withNote2).toContain('href="#footnote-2"');
    expect(withNote2).toContain('<li id="footnote-2">');
    expect(all).not.toContain('<aside');
  });

  it("rasm images/ ga ko'chadi, faqat src/alt qoladi; jadval colspan saqlanadi", async () => {
    expect(result.images).toBe(1);
    expect(all).toContain('<img src="images/img-1.png" alt="Rasm"/>');
    expect(all).toContain('<td colspan="2"><p>Katak</p></td>');
    const zip = await JSZip.loadAsync(result.epub!);
    expect(zip.file('OEBPS/images/img-1.png')).not.toBeNull();
  });

  it("bob boshidagi birinchi paragraf p.first; kitob metadata admin ma'lumotidan", async () => {
    expect(all).toMatch(/<\/h2>\s*<p class="first">/);
    const opf = await (await JSZip.loadAsync(result.epub!))
      .file('OEBPS/content.opf')!
      .async('string');
    expect(opf).toContain('<dc:title>Kitob nomi</dc:title>');
    expect(opf).toContain('Falaq muallif');
    expect(opf).toContain('<meta property="falaq:profile">1</meta>');
  });

  it("idempotent: profil EPUB'i qayta ishlanmaydi (Word konvertatsiyasi ham)", async () => {
    expect(await isFalaqProfileEpub(result.epub!)).toBe(true);
    const again = await normalizeEpub(result.epub!, meta);
    expect(again).toEqual(expect.objectContaining({ skipped: true, epub: null }));

    const built = await buildEpub({
      html: '<h2>X</h2><p>y</p>',
      title: 'T',
      authors: [],
      language: 'uz',
    });
    expect((await normalizeEpub(built.epub, meta)).skipped).toBe(true);
  });

  it('izoh raqami belgisi (orqaga-havola) izoh matniga yopishmaydi', () => {
    expect(all).toContain('<li id="footnote-1"><p>Tashqi fayldagi izoh.');
    expect(all).not.toMatch(/1Tashqi/);
  });

  it("bitta yozuvli mundarija ('Section 1') sarlavha qilib kiritilmaydi", async () => {
    const zip = await JSZip.loadAsync(await makeDirtyEpub());
    zip.file(
      'OPS/nav.xhtml',
      `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="text/part1.xhtml">Section 1</a></li></ol></nav></body></html>`,
    );
    const r = await normalizeEpub(await zip.generateAsync({ type: 'nodebuffer' }), meta);
    const text = Object.values(await chapterFiles(r.epub!)).join('\n');
    expect(text).not.toContain('Section 1');
    expect(r.injectedHeadings).toBe(0);
  });

  it('buzuq EPUB tushunarli xato beradi', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip');
    await expect(
      normalizeEpub(await zip.generateAsync({ type: 'nodebuffer' }), meta),
    ).rejects.toThrow('container.xml');
  });
});
