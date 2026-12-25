import { NotFoundException } from '@nestjs/common';
import { getMetadataArgsStorage } from 'typeorm';
import { Book } from './book.entity';
import { BookStatus } from './book-status.enum';
import { BookFormat } from './book-format.enum';
import { stripTocFromList } from './book-list.util';
import { BookCacheService } from './book-cache.service';

/**
 * Ochiq `GET /books/:id` xom entity qaytaradi (loyihada serializatsiya
 * qatlami yo'q), shuning uchun maxfiy maydonlar entity darajasida
 * yopiladi.
 */
describe('Book entity — fiskal maydonlar', () => {
  const column = (name: string) =>
    getMetadataArgsStorage().columns.find((c) => c.target === Book && c.propertyName === name);

  it.each(['mxikCode', 'packageCode', 'vatPercent'])('%s standart tanlovga kirmaydi', (name) => {
    expect(column(name)?.options.select).toBe(false);
  });

  // Ilova bu maydonlarni o'qiydi (MOBILE_FLUTTER.md §5) — ular
  // yopilmasligi kerak.
  it.each(['title', 'price', 'accessType', 'status', 'coverUrl', 'avgRating'])(
    '%s ilovaga ochiq qoladi',
    (name) => {
      expect(column(name)?.options.select).not.toBe(false);
    },
  );
});

describe('stripTocFromList', () => {
  const book = (toc: unknown): Book =>
    ({
      id: 'b1',
      editions: [
        { format: BookFormat.EBOOK, toc },
        { format: BookFormat.AUDIO, toc: null },
      ],
    }) as unknown as Book;

  it('mundarijani tozalaydi (anchor kitob matni parchasi)', () => {
    const books = [book([{ title: 'Kirish', anchor: 'Bismillah...', percent: 0 }])];

    stripTocFromList(books);

    expect(books[0].editions[0].toc).toBeNull();
  });

  it('boshqa maydonlarga tegmaydi', () => {
    const books = [book([{ title: 'Kirish' }])];

    stripTocFromList(books);

    expect(books[0].editions[0].format).toBe(BookFormat.EBOOK);
    expect(books[0].id).toBe('b1');
  });

  it("nashri yo'q kitobda yiqilmaydi", () => {
    const books = [{ id: 'b1', editions: undefined } as unknown as Book];

    expect(() => stripTocFromList(books)).not.toThrow();
  });

  it("bo'sh ro'yxatda yiqilmaydi", () => {
    expect(() => stripTocFromList([])).not.toThrow();
  });
});

/** `findDetailedByIdOrSlug` — nashr holati va kesh (§3.17). */
describe('BooksService.findDetailedByIdOrSlug', () => {
  const ID = 'c1cbe37d-29ca-47b7-b5fb-f83fcb66d019';

  let managerFindOne: jest.Mock;
  let repoFindOne: jest.Mock;
  let redisGet: jest.Mock;
  let redisSet: jest.Mock;
  let service: { findDetailedByIdOrSlug: (id: string, isAdmin?: boolean) => Promise<Book> };

  beforeEach(async () => {
    jest.resetAllMocks();
    managerFindOne = jest.fn().mockResolvedValue({ id: ID, editions: [] });
    repoFindOne = jest
      .fn()
      .mockResolvedValue({ mxikCode: 'M1', packageCode: 'P1', vatPercent: 12 });
    redisGet = jest.fn().mockResolvedValue(null);
    redisSet = jest.fn().mockResolvedValue(undefined);

    const { BooksService } = await import('./books.service');
    service = new BooksService(
      { manager: { findOne: managerFindOne }, findOne: repoFindOne } as never,
      {} as never,
      {} as never,
      { get: redisGet, set: redisSet } as never,
      { attach: jest.fn(async (books) => books) } as never,
      new BookCacheService({
        del: jest.fn(),
        delByPattern: jest.fn().mockResolvedValue(0),
      } as never),
      {
        getRules: jest.fn().mockResolvedValue({ latinCyrillic: true, pairs: [], synonyms: [] }),
      } as never,
    ) as never;
  });

  it("oddiy so'rovda faqat nashr qilingan kitob", async () => {
    await service.findDetailedByIdOrSlug(ID);

    expect(managerFindOne.mock.calls[0][1].where).toEqual({
      id: ID,
      status: BookStatus.PUBLISHED,
    });
  });

  it("admin har holatni ko'radi", async () => {
    await service.findDetailedByIdOrSlug(ID, true);

    expect(managerFindOne.mock.calls[0][1].where).toEqual({ id: ID });
  });

  it("adminga fiskal maydonlar qo'shiladi", async () => {
    const book = await service.findDetailedByIdOrSlug(ID, true);

    expect(book).toMatchObject({ mxikCode: 'M1', packageCode: 'P1', vatPercent: 12 });
  });

  it("oddiy so'rovda fiskal maydonlar so'ralmaydi", async () => {
    await service.findDetailedByIdOrSlug(ID);

    expect(repoFindOne).not.toHaveBeenCalled();
  });

  // Bitta kesh kaliti bo'lsa, adminning so'rovi qoralama kitobni va
  // soliq kodlarini ommaviy keshga yozib qo'yardi.
  it("admin keshdan o'qimaydi va keshga yozmaydi", async () => {
    await service.findDetailedByIdOrSlug(ID, true);

    expect(redisGet).not.toHaveBeenCalled();
    expect(redisSet).not.toHaveBeenCalled();
  });

  it("oddiy so'rov keshlanadi", async () => {
    await service.findDetailedByIdOrSlug(ID);

    expect(redisGet).toHaveBeenCalled();
  });

  it('topilmasa 404', async () => {
    managerFindOne.mockResolvedValue(null);

    await expect(service.findDetailedByIdOrSlug(ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  // UUID katta harflar bilan kelsa ham kesh kaliti `invalidateDetailCache`
  // o'chiradigan kalit bilan bir xil bo'lishi kerak, aks holda nashrdan
  // olingan kitob TTL tugaguncha o'sha kalitdan o'qilaverardi.
  it("kesh kaliti UUID registriga bog'liq emas", async () => {
    await service.findDetailedByIdOrSlug(ID.toUpperCase());

    expect(redisGet).toHaveBeenCalledWith(`cache:books:detail:${ID}`);
    expect(managerFindOne.mock.calls[0][1].where).toMatchObject({ id: ID });
  });
});

describe('BooksService — keshni tozalash', () => {
  const ID = 'c1cbe37d-29ca-47b7-b5fb-f83fcb66d019';

  const build = async (overrides: Record<string, unknown> = {}) => {
    const redisDel = jest.fn().mockResolvedValue(undefined);
    const book = { id: ID, slug: 'test-kitob', coverUrl: null, editions: [] };
    const txManager = {
      update: jest.fn().mockResolvedValue(undefined),
      softRemove: jest.fn().mockResolvedValue(book),
    };
    const repository = {
      manager: { findOne: jest.fn().mockResolvedValue(book) },
      findOne: jest.fn().mockResolvedValue(book),
      save: jest.fn().mockResolvedValue(book),
      softRemove: jest.fn().mockResolvedValue(book),
      ...overrides,
    };
    const { BooksService } = await import('./books.service');
    const service = new BooksService(
      repository as never,
      { transaction: jest.fn((cb) => cb(txManager)) } as never,
      { replaceImage: jest.fn().mockResolvedValue('https://r2/cover.webp') } as never,
      { get: jest.fn().mockResolvedValue(null), set: jest.fn(), del: redisDel } as never,
      { attach: jest.fn(async (books) => books) } as never,
      new BookCacheService({
        del: redisDel,
        delByPattern: jest.fn().mockResolvedValue(0),
      } as never),
      {
        getRules: jest.fn().mockResolvedValue({ latinCyrillic: true, pairs: [], synonyms: [] }),
      } as never,
    );
    return { service, repository, redisDel, book, txManager };
  };

  // `BaseService.remove` faqat bazaga tegadi — keshsiz o'chirilgan kitob
  // TTL tugaguncha ommaviy o'qilaverardi.
  it("o'chirishda id va slug kalitlari tozalanadi", async () => {
    const { service, txManager, redisDel } = await build();

    await service.remove(ID);

    expect(txManager.softRemove).toHaveBeenCalled();
    expect(redisDel).toHaveBeenCalledWith(
      `cache:books:detail:${ID}`,
      'cache:books:detail:test-kitob',
    );
  });

  // `book_v2_meta` da `deleted_at` yo'q: bog'lanish qolsa, turkum
  // "bo'sh" ko'rinib o'chirilmas, o'chirilgan kitobning tartib raqami
  // esa boshqa kitobga berilmay 409 chiqaverardi.
  it("o'chirilgan kitob turkumdan chiqariladi", async () => {
    const { service, txManager } = await build();

    await service.remove(ID);

    expect(txManager.update).toHaveBeenCalledWith(
      expect.anything(),
      { bookId: ID },
      { seriesId: null, seriesIndex: null },
    );
  });

  it("turkumdan chiqarish o'chirishdan oldin, bitta tranzaksiyada", async () => {
    const { service, txManager } = await build();

    await service.remove(ID);

    expect(txManager.update.mock.invocationCallOrder[0]).toBeLessThan(
      txManager.softRemove.mock.invocationCallOrder[0],
    );
  });

  // Muqova odatda kitob nashrdan oldin yuklanadi: oddiy (nashr qilingan)
  // o'qish bo'lsa, fayl saqlanib javob 404 qaytarardi.
  it("muqova yuklangach javob admin sifatida o'qiladi", async () => {
    const { service, repository } = await build();
    const spy = jest.spyOn(service, 'findDetailedByIdOrSlug');

    await service.setCover(ID, { buffer: Buffer.from('x') } as never);

    expect(spy).toHaveBeenCalledWith(ID, true);
    expect(repository.save).toHaveBeenCalled();
  });
});
