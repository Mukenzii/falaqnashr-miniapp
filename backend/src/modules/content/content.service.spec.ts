import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { StorageService } from '@storage';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { CryptoService } from './crypto/crypto.service';
import { ContentService } from './content.service';
import { EncryptedAsset } from './encrypted-asset.entity';
import { AssetKind } from './asset-kind.enum';
import { DOC_MIME, DOCX_MIME } from './docx/docx-convert.service';

const MB = 1024 * 1024;

describe('ContentService — yuklash hajmi chegaralari', () => {
  const assetRepo = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((x) => ({ ...x })),
    save: jest.fn(async (x) => x),
  } as unknown as Repository<EncryptedAsset>;
  const editionRepo = { findOne: jest.fn() } as unknown as Repository<BookEdition>;
  const storage = {
    configured: true,
    buildObjectKey: jest.fn(() => 'raw/x/content_0.bin'),
    presignPut: jest.fn().mockResolvedValue('https://r2/upload'),
  } as unknown as StorageService;
  const crypto = { enabled: true } as unknown as CryptoService;
  const config = { get: () => undefined } as unknown as ConfigService;

  const bookRepo = { findOne: jest.fn() } as unknown as Repository<Book>;
  const service = new ContentService(
    assetRepo,
    editionRepo,
    bookRepo,
    {} as Queue,
    storage,
    crypto,
    { listEbookChapters: jest.fn() } as never,
    { comingSoonFormats: jest.fn().mockResolvedValue([]) } as never,
    config,
  );

  const edition = (format: BookFormat) => ({
    id: 'e1',
    format,
    book: { status: BookStatus.PUBLISHED },
  });

  const upload = (format: BookFormat, kind: AssetKind, mime: string, sizeBytes: number) => {
    (editionRepo.findOne as jest.Mock).mockResolvedValue(edition(format));
    return service.requestUpload('e1', { kind, mime, sizeBytes } as never);
  };

  beforeEach(() => jest.clearAllMocks());

  describe('Word (.doc/.docx) — konvertatsiya chegarasi 50 MB', () => {
    it.each([DOC_MIME, DOCX_MIME])('%s: 50 MB gacha qabul qilinadi', async (mime) => {
      await expect(
        upload(BookFormat.EBOOK, AssetKind.CONTENT, mime, 50 * MB),
      ).resolves.toBeDefined();
    });

    it.each([DOC_MIME, DOCX_MIME])('%s: 50 MB dan oshsa DARHOL rad etiladi', async (mime) => {
      // Avval 100 MB gacha o'tib ketardi va worker keyin FAILED qilardi.
      await expect(
        upload(BookFormat.EBOOK, AssetKind.CONTENT, mime, 60 * MB),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('boshqa formatlar — avvalgi chegaralar saqlanadi', () => {
    it('EPUB: 100 MB gacha', async () => {
      await expect(
        upload(BookFormat.EBOOK, AssetKind.CONTENT, 'application/epub+zip', 100 * MB),
      ).resolves.toBeDefined();
    });

    it('EPUB: 100 MB dan oshsa rad etiladi', async () => {
      await expect(
        upload(BookFormat.EBOOK, AssetKind.CONTENT, 'application/epub+zip', 101 * MB),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('audio: 500 MB gacha', async () => {
      await expect(
        upload(BookFormat.AUDIO, AssetKind.CONTENT, 'audio/mpeg', 500 * MB),
      ).resolves.toBeDefined();
    });

    it('audio: 500 MB dan oshsa rad etiladi', async () => {
      await expect(
        upload(BookFormat.AUDIO, AssetKind.CONTENT, 'audio/mpeg', 501 * MB),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('preview: 50 MB dan oshsa rad etiladi', async () => {
      await expect(
        upload(BookFormat.AUDIO, AssetKind.PREVIEW, 'audio/mpeg', 51 * MB),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it('qayta yuklashda oldingi konvertatsiya natijasi (conversion) tozalanadi', async () => {
    (assetRepo.findOne as jest.Mock).mockResolvedValueOnce({
      id: 'a1',
      editionId: 'e1',
      kind: AssetKind.CONTENT,
      order: 0,
      conversion: { sourceMime: DOC_MIME, chapters: 30 },
    });
    await upload(BookFormat.EBOOK, AssetKind.CONTENT, 'application/epub+zip', 10 * MB);
    expect(assetRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a1', conversion: null }),
    );
  });

  describe("removeAsset — bitta bobni o'chirish", () => {
    const edition = { id: 'e1', format: BookFormat.AUDIO, book: { status: BookStatus.PUBLISHED } };
    const asset = () => ({
      id: 'a1',
      editionId: 'e1',
      kind: AssetKind.CONTENT,
      order: 3,
      r2Key: 'content/e1/content/aaa.enc',
      rawKey: null,
      durationSeconds: 100,
    });

    beforeEach(() => {
      jest.clearAllMocks();
      (editionRepo.findOne as jest.Mock).mockResolvedValue(edition);
      (editionRepo.update as jest.Mock) = jest.fn();
      (assetRepo.remove as jest.Mock) = jest.fn();
      (assetRepo.find as jest.Mock) = jest.fn().mockResolvedValue([]);
      (storage.deleteContent as jest.Mock) = jest.fn().mockResolvedValue(undefined);
    });

    it("yozuvni va R2 fayllarini o'chiradi", async () => {
      const a = asset();
      (assetRepo.findOne as jest.Mock).mockResolvedValue(a);

      await service.removeAsset('e1', AssetKind.CONTENT, 3);

      expect(assetRepo.remove).toHaveBeenCalledWith(a);
      expect(storage.deleteContent).toHaveBeenCalledWith('content/e1/content/aaa.enc');
    });

    it("xom fayl ham qolgan bo'lsa u ham o'chadi", async () => {
      (assetRepo.findOne as jest.Mock).mockResolvedValue({
        ...asset(),
        rawKey: 'raw/e1/content_3.mp3',
      });

      await service.removeAsset('e1', AssetKind.CONTENT, 3);

      expect((storage.deleteContent as jest.Mock).mock.calls.flat()).toEqual(
        expect.arrayContaining(['content/e1/content/aaa.enc', 'raw/e1/content_3.mp3']),
      );
    });

    it("audio bob o'chsa edition davomiyligi qayta hisoblanadi", async () => {
      (assetRepo.findOne as jest.Mock).mockResolvedValue(asset());
      (assetRepo.find as jest.Mock).mockResolvedValue([
        { durationSeconds: 200 },
        { durationSeconds: 300 },
      ]);

      await service.removeAsset('e1', AssetKind.CONTENT, 3);

      expect(editionRepo.update).toHaveBeenCalledWith({ id: 'e1' }, { durationSeconds: 500 });
    });

    it("oxirgi bob o'chsa davomiylik null bo'ladi", async () => {
      (assetRepo.findOne as jest.Mock).mockResolvedValue(asset());
      (assetRepo.find as jest.Mock).mockResolvedValue([]);

      await service.removeAsset('e1', AssetKind.CONTENT, 3);

      expect(editionRepo.update).toHaveBeenCalledWith({ id: 'e1' }, { durationSeconds: null });
    });

    it("PREVIEW o'chsa davomiylik qayta hisoblanmaydi", async () => {
      (assetRepo.findOne as jest.Mock).mockResolvedValue({ ...asset(), kind: AssetKind.PREVIEW });

      await service.removeAsset('e1', AssetKind.PREVIEW, 0);

      expect(editionRepo.update).not.toHaveBeenCalled();
    });

    it("bob topilmasa 404 va hech narsa o'chmaydi", async () => {
      (assetRepo.findOne as jest.Mock).mockResolvedValue(null);

      await expect(service.removeAsset('e1', AssetKind.CONTENT, 99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(assetRepo.remove).not.toHaveBeenCalled();
      expect(storage.deleteContent).not.toHaveBeenCalled();
    });

    it("R2 o'chirish xatosi amaliyotni buzmaydi", async () => {
      (assetRepo.findOne as jest.Mock).mockResolvedValue(asset());
      (storage.deleteContent as jest.Mock).mockRejectedValue(new Error('R2 down'));

      await expect(service.removeAsset('e1', AssetKind.CONTENT, 3)).resolves.toBeUndefined();
      expect(assetRepo.remove).toHaveBeenCalled();
    });
  });
});
