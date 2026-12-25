import { NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { StorageService } from '@storage';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { Book } from '@modules/catalog/books/book.entity';
import { CryptoService } from './crypto/crypto.service';
import { ContentService } from './content.service';
import { EncryptedAsset } from './encrypted-asset.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { AssetKind } from './asset-kind.enum';
import { AssetStatus } from './asset-status.enum';

/** `GET /books/:id/chapters?format=AUDIO` — ochiq bob ro'yxati (§3.17). */
describe('ContentService.listPublicChapters', () => {
  const BOOK = 'b1';

  let assetFind: jest.Mock;
  let projection: Record<string, jest.Mock>;
  let bookFindOne: jest.Mock;
  let service: ContentService;

  beforeEach(() => {
    jest.resetAllMocks();
    assetFind = jest.fn().mockResolvedValue([]);
    bookFindOne = jest.fn().mockResolvedValue({ id: BOOK });
    projection = { comingSoonFormats: jest.fn().mockResolvedValue([]) };

    service = new ContentService(
      { find: assetFind } as unknown as Repository<EncryptedAsset>,
      {} as Repository<BookEdition>,
      { findOne: bookFindOne } as unknown as Repository<Book>,
      {} as Queue,
      {} as StorageService,
      {} as CryptoService,
      { listEbookChapters: jest.fn() } as never,
      projection as never,
      { get: () => undefined } as unknown as ConfigService,
    );
  });

  it('boblarni tartib bilan qaytaradi', async () => {
    assetFind.mockResolvedValue([
      { order: 0, title: { uz: 'Muqaddima' }, durationSeconds: 760 },
      { order: 1, title: { uz: "Uzoq yo'l boshi" }, durationSeconds: 1445 },
    ]);

    const result = await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    expect(result).toEqual({
      format: BookFormat.AUDIO,
      items: [
        { order: 0, title: { uz: 'Muqaddima' }, durationSeconds: 760 },
        { order: 1, title: { uz: "Uzoq yo'l boshi" }, durationSeconds: 1445 },
      ],
    });
    expect(assetFind.mock.calls[0][0].order).toEqual({ order: 'ASC' });
  });

  it("faqat tayyor (READY) boblar so'raladi", async () => {
    await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    // Yuklanmagan yoki xato bilan tugagan bob ilovada "mavjud"
    // bo'lib ko'rinmasin.
    expect(assetFind.mock.calls[0][0].where).toMatchObject({
      kind: AssetKind.CONTENT,
      status: AssetStatus.READY,
      edition: { bookId: BOOK, format: BookFormat.AUDIO },
    });
  });

  it('nashr qilinmagan kitob ochiq endpointda topilmaydi', async () => {
    bookFindOne.mockResolvedValue(null);

    await expect(service.listPublicChapters(BOOK, BookFormat.AUDIO)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(assetFind).not.toHaveBeenCalled();
  });

  it("kitob holati PUBLISHED bo'yicha tekshiriladi", async () => {
    await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    expect(bookFindOne.mock.calls[0][0].where).toEqual({
      id: BOOK,
      status: BookStatus.PUBLISHED,
    });
  });

  it("audiosi yo'q kitob uchun bo'sh ro'yxat (404 emas)", async () => {
    assetFind.mockResolvedValue([]);

    await expect(service.listPublicChapters(BOOK, BookFormat.AUDIO)).resolves.toEqual({
      format: BookFormat.AUDIO,
      items: [],
    });
  });

  it("nomi yo'q bob ham qaytadi", async () => {
    assetFind.mockResolvedValue([{ order: 0, title: null, durationSeconds: null }]);

    const { items } = await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    expect(items[0]).toEqual({ order: 0, title: null, durationSeconds: null });
  });

  it("maxfiy maydonlar so'rovga ham tushmaydi", async () => {
    await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    // Ochiq endpoint: o'ralgan DEK, kekId va R2 kaliti xotiraga ham
    // yuklanmasin.
    expect(assetFind.mock.calls[0][0].select).toEqual({
      id: true,
      order: true,
      title: true,
      durationSeconds: true,
    });
    // Nashr qatori ham tortilmasin — undan hech narsa o'qilmaydi.
    expect(assetFind.mock.calls[0][0].relations).toBeUndefined();
  });

  // Mock qatorlari aynan chiqish maydonlaridan iborat bo'lsa, `items: assets`
  // deb qaytarish ham testdan o'tib ketardi — ya'ni ochiq endpointga entity
  // maydonlari sizib chiqqanini hech narsa tutmasdi.
  it('javobda faqat uchta maydon qoladi', async () => {
    assetFind.mockResolvedValue([
      {
        id: 'a1',
        editionId: 'e1',
        r2Key: 'content/secret.bin',
        wrappedDek: 'MAXFIY',
        kekId: 'kek-1',
        order: 0,
        title: { uz: 'Muqaddima' },
        durationSeconds: 760,
      },
    ]);

    const { items } = await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    expect(Object.keys(items[0]).sort()).toEqual(['durationSeconds', 'order', 'title']);
    expect(JSON.stringify(items)).not.toContain('MAXFIY');
    expect(JSON.stringify(items)).not.toContain('secret.bin');
  });

  it("bob o'chirilganda oraliq saqlanadi (order massiv indeksi emas)", async () => {
    assetFind.mockResolvedValue([
      { order: 0, title: { uz: 'Bir' }, durationSeconds: 100 },
      { order: 2, title: { uz: 'Uch' }, durationSeconds: 300 },
    ]);

    const { items } = await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    expect(items.map((i) => i.order)).toEqual([0, 2]);
  });

  // "Tez orada" format ommaviy javobdan butunlay yashiriladi
  // (BACKEND_API.md §3.17) — bob nomlari ham chiqmasligi kerak.
  it("'Tez orada' audio boblari berilmaydi", async () => {
    projection.comingSoonFormats.mockResolvedValue([BookFormat.AUDIO]);

    const result = await service.listPublicChapters(BOOK, BookFormat.AUDIO);

    expect(result.items).toEqual([]);
    expect(assetFind).not.toHaveBeenCalled();
  });
});
