import JSZip from 'jszip';
import { XMLValidator } from 'fast-xml-parser';
import { extractEpubToc } from '../epub-toc.util';
import { buildEpub, normalizeHtml } from './epub-builder';
import { epubProfileViolations } from './falaq-profile';

const SAMPLE_HTML = [
  '<p>Muqaddima matni.</p>',
  '<h2 class="chapter-number">1</h2><h2 class="chapter-title">Hananning <em>xonadoni</em></h2>',
  '<p class="first">Yoqub mehmonxona shiftiga uzoq tikilib turdi.</p>',
  '<p>Birinchi izoh<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup> shu yerda.</p>',
  '<p class="scene-break">* * *</p>',
  '<h2 class="chapter-number">2</h2>',
  '<p>Ikkinchi bob matni<sup><a href="#footnote-2" id="footnote-ref-2">[2]</a></sup>.</p>',
  '<h1>Ilova</h1>',
  '<h3>Albinizm nima?</h3>',
  '<p>Ilova matni.</p>',
  '<ol><li id="footnote-1"><p>Izoh 1 <a href="#footnote-ref-1">↑</a></p></li>',
  '<li id="footnote-2"><p>Izoh 2 <a href="#footnote-ref-2">↑</a></p></li></ol>',
].join('');

async function unzip(epub: Buffer): Promise<Record<string, string>> {
  const zip = await JSZip.loadAsync(epub);
  const files: Record<string, string> = {};
  for (const name of Object.keys(zip.files)) {
    if (!zip.files[name].dir) files[name] = await zip.files[name].async('string');
  }
  return files;
}

describe('epub-builder', () => {
  describe('normalizeHtml', () => {
    it("bob raqami + nomi bitta <h2> ga birlashadi, raqam yolg'iz bo'lsa yorliq oladi", () => {
      const out = normalizeHtml(
        '<h2 class="chapter-number">1</h2><h2 class="chapter-title">Sohilda</h2>' +
          '<h2 class="chapter-number">2</h2><p>x</p>',
        'uz',
      );
      expect(out).toBe('<h2>1. Sohilda</h2><h2>2-bob</h2><p>x</p>');
    });

    it("bo'sh raqam paragrafi tashlanadi, nomi yolg'iz bo'lsa oddiy <h2>", () => {
      const out = normalizeHtml(
        '<h2 class="chapter-number"></h2><h2 class="chapter-title">Sud</h2><p></p>',
        'ru',
      );
      expect(out).toBe('<h2>Sud</h2>');
    });

    it('bob yorlig\'i tilga qarab ("Глава 3", "Chapter 3")', () => {
      expect(normalizeHtml('<h2 class="chapter-number">3</h2>', 'ru')).toBe('<h2>Глава 3</h2>');
      expect(normalizeHtml('<h2 class="chapter-number">3</h2>', 'en')).toBe('<h2>Chapter 3</h2>');
    });
  });

  describe('buildEpub', () => {
    let files: Record<string, string>;
    let result: Awaited<ReturnType<typeof buildEpub>>;

    beforeAll(async () => {
      result = await buildEpub({
        html: SAMPLE_HTML,
        title: 'Sora',
        authors: ['Josim Al-Umron'],
        language: 'uz',
        images: [{ path: 'images/img-1.png', contentType: 'image/png', data: Buffer.from('x') }],
      });
      files = await unzip(result.epub);
    });

    it('EPUB tuzilmasi: mimetype birinchi va STORE, container, OPF, nav, css', async () => {
      const zip = await JSZip.loadAsync(result.epub);
      const names = Object.keys(zip.files);
      expect(names[0]).toBe('mimetype');
      expect(files.mimetype).toBe('application/epub+zip');
      expect(result.epub.subarray(30, 38).toString()).toBe('mimetype');
      expect(files['META-INF/container.xml']).toContain('OEBPS/content.opf');
      expect(files['OEBPS/nav.xhtml']).toContain('epub:type="toc"');
      expect(files['OEBPS/style.css']).toContain('text-indent: 1.5em');
    });

    it('muqaddima + 3 sarlavha (h2, h2, h1) → 4 hujjat; h3 ichki daraja', () => {
      expect(result.chapters).toBe(4);
      expect(result.toc).toEqual([
        'Sora',
        '1. Hananning xonadoni',
        '2-bob',
        'Ilova',
        'Albinizm nima?',
      ]);
      const nav = files['OEBPS/nav.xhtml'];
      expect(nav).toContain('<li><a href="ch-002.xhtml#h-1">1. Hananning xonadoni</a></li>');
      expect(nav).toMatch(
        /<a href="ch-004\.xhtml#h-3">Ilova<\/a><ol><li><a href="ch-004\.xhtml#h-4">/,
      );
    });

    it("izohlar o'z bobiga ko'chadi (havolalar bitta fayl ichida)", () => {
      const ch2 = files['OEBPS/ch-002.xhtml'];
      const ch3 = files['OEBPS/ch-003.xhtml'];
      expect(ch2).toContain('<li id="footnote-1">');
      expect(ch2).not.toContain('<li id="footnote-2">');
      expect(ch3).toContain('<li id="footnote-2">');
      expect(ch3).not.toContain('<li id="footnote-1">');
      expect(ch2).toContain('class="footnotes" epub:type="footnotes"');
    });

    it("barcha XML hujjatlar well-formed, OPF metadata va manifest to'liq", () => {
      for (const [name, content] of Object.entries(files)) {
        if (/\.(xhtml|opf|xml)$/.test(name)) {
          expect({ name, valid: XMLValidator.validate(content) }).toEqual({ name, valid: true });
        }
      }
      const opf = files['OEBPS/content.opf'];
      expect(opf).toContain('<dc:title>Sora</dc:title>');
      expect(opf).toContain('<dc:creator id="creator1">Josim Al-Umron</dc:creator>');
      expect(opf).toContain('<dc:language>uz</dc:language>');
      expect(opf).toContain('href="images/img-1.png" media-type="image/png"');
      expect(opf.match(/<itemref /g)).toHaveLength(4);
      expect(opf).toContain('properties="nav"');
    });

    it("mavjud TOC ajratgich (epub-toc.util) shu EPUB'dan nav orqali boblarni o'qiydi", async () => {
      const { toc, source } = await extractEpubToc(result.epub);
      expect(source).toBe('nav');
      expect(toc.map((t) => t.title)).toEqual([
        'Sora',
        '1. Hananning xonadoni',
        '2-bob',
        'Ilova',
        'Albinizm nima?',
      ]);
      expect(toc[1].anchor.startsWith('Hananning xonadoni')).toBe(true);
      expect(toc[0].percent).toBe(0);
      expect(toc[3].percent).toBeGreaterThan(toc[1].percent);
    });

    it("bo'sh hujjat xato beradi", async () => {
      await expect(
        buildEpub({ html: '<p></p>', title: 'X', authors: [], language: 'uz' }),
      ).rejects.toThrow('Hujjatda matn topilmadi');
    });
  });
});

describe("epub-builder — Falaq profil darvozasi (Word yo'li)", () => {
  it("mammoth/uslub xaritasi chiqarishi mumkin bo'lgan profildan tashqari narsalar tozalanadi", async () => {
    const html = [
      '<h2 class="chapter-number">1</h2><h2 class="chapter-title">Bob</h2>',
      '<h4>Kichik sarlavha</h4><h6 class="x">Yana</h6>',
      '<p class="custom-style">Oddiy <s>chizilgan</s> H<sub>2</sub>O <u>tagi</u> <span class="y">span</span></p>',
      '<p><a id="_Toc123"></a>Xatcho\'p va <a href="https://falaq.uz">tashqi havola</a></p>',
      '<table><thead><tr><th>Ustun</th></tr></thead><tbody><tr><td colspan="2">Katak</td></tr></tbody></table>',
      '<ul class="list"><li class="item">Band</li></ul>',
      '<p class="first">Xatboshisiz</p><p class="scene-break">* * *</p>',
    ].join('');
    const { epub } = await buildEpub({ html, title: 'T', authors: [], language: 'uz' });

    expect(await epubProfileViolations(epub)).toEqual({});
    const zip = await JSZip.loadAsync(epub);
    const ch = await zip.file('OEBPS/ch-001.xhtml')!.async('string');
    expect(ch).toContain('<h3 id="h-2">Kichik sarlavha</h3>');
    expect(ch).toContain('Oddiy chizilgan H2O tagi span');
    expect(ch).toContain("Xatcho'p va tashqi havola");
    expect(ch).toContain('<td>Ustun</td>');
    expect(ch).toContain('<td colspan="2">Katak</td>');
    expect(ch).toContain('<p class="first">Xatboshisiz</p>');
    expect(ch).toContain('<p class="scene-break">* * *</p>');
  });
});
