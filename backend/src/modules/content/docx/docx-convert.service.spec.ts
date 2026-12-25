import { ConfigService } from '@nestjs/config';
import JSZip from 'jszip';
import { SettingsService } from '@modules/settings/settings.service';
import { extractEpubToc } from '../epub-toc.util';
import { DOC_MIME, DOCX_MIME, DocxConvertService, WORD_MAX_BYTES } from './docx-convert.service';

/**
 * Minimal, lekin haqiqiy DOCX: nashriyot uslublari (CIFRA/HEAD/ASTERISK) va
 * Word'ning standart "Heading 1" uslubi bilan. mammoth uslub NOMI bo'yicha
 * moslaydi, shuning uchun styles.xml'da `w:name` muhim.
 */
function makeDocx(): Promise<Buffer> {
  const para = (style: string | null, text: string) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const body = [
    para('CIFRA', '1'),
    para('HEAD', 'Hananning xonadoni'),
    para('ZEROING', 'Birinchi paragraf.'),
    para('TEXTGENERAL', 'Oddiy paragraf.'),
    para('ASTERISK', '* * *'),
    para('CIFRA', '2'),
    para('TEXTGENERAL', 'Ikkinchi bob.'),
    para('Heading1', 'Ilova'),
    para('MYSTERY', "Tanilmagan uslubli matn — yo'qolmasligi kerak."),
  ].join('');
  const style = (id: string, name: string) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/></w:style>`;

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${[
      style('CIFRA', 'CIFRA'),
      style('HEAD', 'HEAD'),
      style('ZEROING', 'ZEROING'),
      style('TEXTGENERAL', 'TEXT GENERAL'),
      style('ASTERISK', 'ASTERISK'),
      style('Heading1', 'heading 1'),
      style('MYSTERY', 'MYSTERY STYLE'),
    ].join('')}</w:styles>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('DocxConvertService', () => {
  const settingsGet = jest.fn();
  const build = (overrides: Record<string, unknown> = {}) =>
    new DocxConvertService(
      { get: settingsGet } as unknown as SettingsService,
      { get: (key: string) => overrides[key] } as unknown as ConfigService,
    );
  const meta = { title: 'Sora', authors: ['Josim Al-Umron'], language: 'uz' };

  beforeEach(() => {
    settingsGet.mockReset();
    settingsGet.mockResolvedValue(null);
  });

  it('isWordMime faqat doc/docx uchun true', () => {
    expect(DocxConvertService.isWordMime(DOC_MIME)).toBe(true);
    expect(DocxConvertService.isWordMime(DOCX_MIME)).toBe(true);
    expect(DocxConvertService.isWordMime('application/epub+zip')).toBe(false);
    expect(DocxConvertService.isWordMime(null)).toBe(false);
  });

  it("DOCX → EPUB: nashriyot uslublari bob bo'ladi, tanilmagan uslub matni saqlanadi", async () => {
    const { epub, info } = await build().convert(await makeDocx(), DOCX_MIME, meta);

    expect(info.sourceMime).toBe(DOCX_MIME);
    expect(info.chapters).toBe(3);
    expect(info.unrecognisedStyles).toEqual(['MYSTERY STYLE']);

    const { toc, source } = await extractEpubToc(epub);
    expect(source).toBe('nav');
    expect(toc.map((t) => t.title)).toEqual(['1. Hananning xonadoni', '2-bob', 'Ilova']);

    const zip = await JSZip.loadAsync(epub);
    const ch1 = await zip.file('OEBPS/ch-001.xhtml')!.async('string');
    const ch3 = await zip.file('OEBPS/ch-003.xhtml')!.async('string');
    expect(ch1).toContain('<p class="first">Birinchi paragraf.</p>');
    expect(ch1).toContain('<p class="scene-break">* * *</p>');
    expect(ch3).toContain("Tanilmagan uslubli matn — yo'qolmasligi kerak.");
  });

  it("admin uslub xaritasi (settings) default'dan ustun", async () => {
    settingsGet.mockResolvedValue(["p[style-name='MYSTERY STYLE'] => h3:fresh"]);
    const { epub, info } = await build().convert(await makeDocx(), DOCX_MIME, meta);
    expect(settingsGet).toHaveBeenCalledWith('content.docxStyleMap');
    expect(info.unrecognisedStyles).toEqual([]);
    const { toc } = await extractEpubToc(epub);
    expect(toc.map((t) => t.title)).toContain("Tanilmagan uslubli matn — yo'qolmasligi kerak.");
  });

  it("noto'g'ri MIME va juda katta fayl rad etiladi", async () => {
    const svc = build();
    await expect(svc.convert(Buffer.alloc(1), 'application/pdf', meta)).rejects.toThrow(
      "Konvertatsiya qo'llanmaydi",
    );
    await expect(svc.convert(Buffer.alloc(WORD_MAX_BYTES + 1), DOCX_MIME, meta)).rejects.toThrow(
      'juda katta',
    );
  });

  it(".doc uchun LibreOffice topilmasa tushunarli xato (asset FAILED bo'ladi)", async () => {
    const svc = build({ 'content.libreofficePath': '/nonexistent/soffice' });
    await expect(svc.convert(Buffer.from('not-a-doc'), DOC_MIME, meta)).rejects.toThrow(
      'LibreOffice topilmadi',
    );
  });
});
