import { ConfigService } from '@nestjs/config';
import JSZip from 'jszip';
import { Readable } from 'stream';
import { Repository } from 'typeorm';
import { StorageService } from '@storage';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { CryptoService } from './crypto/crypto.service';
import { ContentProcessor } from './content.processor';
import { EncryptedAsset } from './encrypted-asset.entity';
import { AssetKind } from './asset-kind.enum';
import { DocxConvertService, EPUB_MIME, WORD_MAX_BYTES } from './docx/docx-convert.service';
import { isFalaqProfileEpub } from './docx/epub-normalizer';

/** Sarlavhasi `<div>` va `<span>` bilan o'ralgan, profildan tashqari oddiy EPUB. */
async function dirtyEpub(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  zip.file(
    'content.opf',
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>X</dc:title></metadata><manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>`,
  );
  zip.file(
    'c.xhtml',
    `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><div><h2>Bob</h2><p><span class="x">Matn</span></p></div></body></html>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe("ContentProcessor — EPUB'ni Falaq profiliga keltirish", () => {
  const assetRepo = { save: jest.fn(async (a) => a) } as unknown as Repository<EncryptedAsset>;
  const editionRepo = {
    findOne: jest.fn().mockResolvedValue({
      book: { title: { uz: 'Kitob' }, authors: [{ name: { uz: 'Muallif' } }] },
    }),
  } as unknown as Repository<BookEdition>;
  const uploaded: { key: string; body: Buffer }[] = [];
  const storage = {
    getObjectStream: jest.fn(),
    buildObjectKey: jest.fn((prefix: string, ext: string) => `${prefix}/new.${ext}`),
    uploadStream: jest.fn(async (key: string, body: Readable) => {
      const chunks: Buffer[] = [];
      for await (const c of body) chunks.push(Buffer.from(c));
      uploaded.push({ key, body: Buffer.concat(chunks) });
    }),
    deleteContent: jest.fn().mockResolvedValue(undefined),
    copy: jest.fn(),
  } as unknown as StorageService;

  const processor = new ContentProcessor(
    assetRepo,
    editionRepo,
    storage,
    {} as CryptoService,
    {} as DocxConvertService,
    { get: () => false } as unknown as ConfigService,
  );
  const normalize = (asset: Partial<EncryptedAsset>, rawKey = 'raw/e1/content_0/old.epub') =>
    (
      processor as unknown as {
        normalizeEpubIfNeeded: (a: EncryptedAsset, k: string) => Promise<string>;
      }
    ).normalizeEpubIfNeeded(asset as EncryptedAsset, rawKey);

  const asset = (over: Partial<EncryptedAsset> = {}): EncryptedAsset =>
    ({
      id: 'a1',
      editionId: 'e1',
      kind: AssetKind.CONTENT,
      order: 0,
      mime: EPUB_MIME,
      sizeBytes: 1000,
      conversion: null,
      ...over,
    }) as EncryptedAsset;

  beforeEach(async () => {
    jest.clearAllMocks();
    uploaded.length = 0;
    const epub = await dirtyEpub();
    (storage.getObjectStream as jest.Mock).mockImplementation(async () => Readable.from(epub));
  });

  it("tayyor EPUB profilga keltiriladi: yangi raw kalit, eskisi o'chadi, conversion to'ladi", async () => {
    const a = asset();
    const key = await normalize(a);

    expect(key).toBe('raw/e1/content_0/new.epub');
    expect(uploaded).toHaveLength(1);
    expect(await isFalaqProfileEpub(uploaded[0].body)).toBe(true);
    expect(storage.deleteContent).toHaveBeenCalledWith('raw/e1/content_0/old.epub');
    expect(a.rawKey).toBe(key);
    expect(a.sizeBytes).toBe(uploaded[0].body.length);
    expect(a.conversion).toEqual(
      expect.objectContaining({
        sourceMime: EPUB_MIME,
        warnings: expect.arrayContaining([expect.stringMatching(/div×1.*span×1|span×1.*div×1/)]),
      }),
    );
    expect(a.conversion!.warnings.join()).not.toContain('mos emas');
    expect(assetRepo.save).toHaveBeenCalledWith(a);
  });

  it("EPUB bo'lmagan asset'ga tegilmaydi", async () => {
    expect(await normalize(asset({ mime: 'audio/mpeg' }))).toBe('raw/e1/content_0/old.epub');
    expect(await normalize(asset({ mime: 'application/pdf' }))).toBe('raw/e1/content_0/old.epub');
    expect(storage.getObjectStream).not.toHaveBeenCalled();
    expect(uploaded).toHaveLength(0);
  });

  it("eski conversion qolgan bo'lsa ham (Word → keyin tayyor EPUB qayta yuklangan) normalizatsiya qilinadi", async () => {
    const reuploaded = asset({
      conversion: { sourceMime: 'application/msword' } as EncryptedAsset['conversion'],
    });
    expect(await normalize(reuploaded)).toBe('raw/e1/content_0/new.epub');
    expect(reuploaded.conversion!.sourceMime).toBe(EPUB_MIME);
  });

  it("juda katta EPUB o'tkazib yuboriladi — shifrlash davom etadi, ogohlantirish yoziladi", async () => {
    const big = asset({ sizeBytes: WORD_MAX_BYTES + 1 });
    expect(await normalize(big)).toBe('raw/e1/content_0/old.epub');
    expect(storage.getObjectStream).not.toHaveBeenCalled();
    expect(big.conversion!.warnings[0]).toMatch(/o'tkazib yuborildi/);
  });

  it("allaqachon profilda bo'lgan EPUB qayta yuklanmaydi", async () => {
    await normalize(asset());
    const profiled = uploaded[0].body;
    uploaded.length = 0;
    (storage.getObjectStream as jest.Mock).mockImplementation(async () => Readable.from(profiled));

    expect(await normalize(asset())).toBe('raw/e1/content_0/old.epub');
    expect(uploaded).toHaveLength(0);
    expect(storage.deleteContent).toHaveBeenCalledTimes(1);
  });
});
