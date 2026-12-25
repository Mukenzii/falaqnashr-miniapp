import JSZip from 'jszip';
import { cleanXhtml, extractEpubToc } from './epub-toc.util';

const OPF = (manifest: string, spine: string) => `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata><dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">T</dc:title></metadata>
  <manifest>${manifest}</manifest>
  <spine>${spine}</spine>
</package>`;

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

function chapterXhtml(title: string, body: string): string {
  return `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title></head><body><p>${body}</p></body></html>`;
}

async function buildEpub(files: Record<string, string>): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file('META-INF/container.xml', CONTAINER);
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('cleanXhtml', () => {
  it("teg/entity/bo'shliqни normallashtiradi", () => {
    expect(cleanXhtml('<p>Salom&nbsp;&amp;   <b>dunyo</b>\n\nyangi</p>')).toBe(
      'Salom & dunyo yangi',
    );
    expect(cleanXhtml('<style>x{}</style><script>1</script><h1>Bob</h1>')).toBe('Bob');
    expect(cleanXhtml('a&#39;b &#x41;')).toBe("a'b A");
  });
});

describe('extractEpubToc', () => {
  it('nav.xhtml dan boblar (title + percent) ajratadi', async () => {
    const nav = `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
      <body><nav epub:type="toc"><ol>
        <li><a href="ch1.xhtml">Birinchi bob</a></li>
        <li><a href="ch2.xhtml">Ikkinchi bob</a></li>
      </ol></nav></body></html>`;
    const buf = await buildEpub({
      'OEBPS/content.opf': OPF(
        `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
         <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
         <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>`,
        `<itemref idref="c1"/><itemref idref="c2"/>`,
      ),
      'OEBPS/nav.xhtml': nav,
      'OEBPS/ch1.xhtml': chapterXhtml('1', 'Birinchi bob matni '.repeat(10)),
      'OEBPS/ch2.xhtml': chapterXhtml('2', 'Ikkinchi bob matni '.repeat(10)),
    });

    const { toc, source } = await extractEpubToc(buf);
    expect(source).toBe('nav');
    expect(toc).toHaveLength(2);
    expect(toc[0].title).toBe('Birinchi bob');
    expect(toc[1].title).toBe('Ikkinchi bob');
    expect(toc[0].percent).toBe(0);
    expect(toc[1].percent).toBeGreaterThan(0);
    expect(toc[0].anchor.length).toBeGreaterThan(0);
  });

  it("nav yo'q bo'lsa <h1> sarlavhalaridan (headings fallback)", async () => {
    const buf = await buildEpub({
      'OEBPS/content.opf': OPF(
        `<item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>`,
        `<itemref idref="c1"/>`,
      ),
      'OEBPS/ch1.xhtml': `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>
        <h1>Kirish</h1><p>matn matn matn</p><h1>Asosiy qism</h1><p>yana matn</p></body></html>`,
    });
    const { toc, source } = await extractEpubToc(buf);
    expect(source).toBe('headings');
    expect(toc.map((t) => t.title)).toEqual(['Kirish', 'Asosiy qism']);
  });

  it("hech narsa topilmasa bo'sh (empty)", async () => {
    const buf = await buildEpub({
      'OEBPS/content.opf': OPF(
        `<item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>`,
        `<itemref idref="c1"/>`,
      ),
      'OEBPS/ch1.xhtml': chapterXhtml('x', 'shunchaki matn, sarlavhasiz'),
    });
    const { toc, source } = await extractEpubToc(buf);
    expect(source).toBe('empty');
    expect(toc).toHaveLength(0);
  });

  it('bir faylli EPUB: fragmentlar turli ofsetга tushadi (qisqarmaydi)', async () => {
    const nav = `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
      <body><nav epub:type="toc"><ol>
        <li><a href="all.xhtml#a">Bob A</a></li>
        <li><a href="all.xhtml#b">Bob B</a></li>
        <li><a href="all.xhtml#c">Bob C</a></li>
      </ol></nav></body></html>`;
    const all = `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body>
      <h2 id="a">Bob A</h2><p>${'matn '.repeat(20)}</p>
      <h2 id="b">Bob B</h2><p>${'yana '.repeat(20)}</p>
      <h2 id="c">Bob C</h2><p>${'oxir '.repeat(20)}</p></body></html>`;
    const buf = await buildEpub({
      'OEBPS/content.opf': OPF(
        `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
         <item id="c1" href="all.xhtml" media-type="application/xhtml+xml"/>`,
        `<itemref idref="c1"/>`,
      ),
      'OEBPS/nav.xhtml': nav,
      'OEBPS/all.xhtml': all,
    });
    const { toc, source } = await extractEpubToc(buf);
    expect(source).toBe('nav');
    expect(toc.map((t) => t.title)).toEqual(['Bob A', 'Bob B', 'Bob C']); // 1 taga qisqarmaydi
    expect(toc[0].percent).toBeLessThan(toc[1].percent);
    expect(toc[1].percent).toBeLessThan(toc[2].percent); // ofsetlar oshib boradi
  });

  it('page-list/landmarks navlari TOC ni ifloslamaydi', async () => {
    const nav = `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
      <nav epub:type="toc"><ol>
        <li><a href="ch1.xhtml">Birinchi bob</a></li>
        <li><a href="ch2.xhtml">Ikkinchi bob</a></li>
      </ol></nav>
      <nav epub:type="landmarks"><ol>
        <li><a href="ch1.xhtml" epub:type="bodymatter">Boshlash</a></li>
        <li><a href="cover.xhtml" epub:type="cover">Muqova</a></li>
      </ol></nav>
      <nav epub:type="page-list"><ol>
        <li><a href="ch1.xhtml#p1">1</a></li>
        <li><a href="ch2.xhtml#p2">2</a></li>
      </ol></nav>
    </body></html>`;
    const buf = await buildEpub({
      'OEBPS/content.opf': OPF(
        `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
         <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
         <item id="c2" href="ch2.xhtml" media-type="application/xhtml+xml"/>`,
        `<itemref idref="c1"/><itemref idref="c2"/>`,
      ),
      'OEBPS/nav.xhtml': nav,
      'OEBPS/ch1.xhtml': chapterXhtml('1', 'Birinchi bob '.repeat(10)),
      'OEBPS/ch2.xhtml': chapterXhtml('2', 'Ikkinchi bob '.repeat(10)),
    });
    const { toc } = await extractEpubToc(buf);
    // Faqat toc navidagi 2 bob — "Boshlash"/"Muqova"/"1"/"2" kirmaydi.
    expect(toc.map((t) => t.title)).toEqual(['Birinchi bob', 'Ikkinchi bob']);
  });
});
