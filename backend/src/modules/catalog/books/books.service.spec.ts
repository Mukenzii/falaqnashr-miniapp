import { Repository } from 'typeorm';
import { RedisService } from '@redis';
import { Book } from './book.entity';
import { BookFormat } from './book-format.enum';
import { BookStatus } from './book-status.enum';
import { BooksService } from './books.service';

describe("BooksService — bosh sahifa ro'yxatlari format filtri", () => {
  /** QueryBuilder zanjiri mock'i — chaqirilgan metodlarni yozib boradi. */
  const qb = {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([{ id: 'b1' }]),
  };
  const repo = {
    createQueryBuilder: jest.fn(() => qb),
    find: jest.fn().mockResolvedValue([{ id: 'b1' } as Book]),
  } as unknown as Repository<Book>;

  // `cached` keshni chetlab o'tmaydi — soxta Redis har doim "topilmadi" deydi.
  const setCalls: string[] = [];
  const redis = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn((key: string) => {
      setCalls.push(key);
      return Promise.resolve();
    }),
  } as unknown as RedisService;

  const service = new BooksService(
    repo,
    {} as never,
    {} as never,
    redis,
    {
      attach: jest.fn(async (books) => books),
    } as never,
    { invalidate: jest.fn(), key: (id: string) => `cache:books:detail:${id}` } as never,
    {
      getRules: jest.fn().mockResolvedValue({ latinCyrillic: true, pairs: [], synonyms: [] }),
    } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    setCalls.length = 0;
  });

  it('format berilmasa — edition join qilinmaydi (hamma formatlar)', async () => {
    await service.listNew(10);

    expect(qb.where).toHaveBeenCalledWith('book.status = :status', {
      status: BookStatus.PUBLISHED,
    });
    expect(qb.innerJoin).not.toHaveBeenCalled();
    expect(qb.take).toHaveBeenCalledWith(10);
  });

  it("tartiblash ustunlari select'da bo'ladi (join + take DISTINCT subquery talabi)", async () => {
    await service.listRecommended(10, BookFormat.AUDIO);

    const selected: string[] = qb.select.mock.calls[0][0];
    const ordered = [
      ...qb.orderBy.mock.calls.map((c: string[]) => c[0]),
      ...qb.addOrderBy.mock.calls.map((c: string[]) => c[0]),
    ];
    // Har bir ORDER BY ustuni select ro'yxatida bo'lishi shart, aks holda
    // Postgres "column distinctAlias.book_... does not exist" xatosini beradi.
    for (const column of ordered) {
      expect(selected).toContain(column);
    }
  });

  it('format=AUDIO — faqat audio edition bor kitoblar', async () => {
    await service.listNew(5, BookFormat.AUDIO);

    expect(qb.innerJoin).toHaveBeenCalledWith('book.editions', 'fe', 'fe.format = :format', {
      format: BookFormat.AUDIO,
    });
  });

  it("tavsiya etilganlar ham formatni hurmat qiladi va reyting bo'yicha tartiblanadi", async () => {
    await service.listRecommended(10, BookFormat.EBOOK);

    expect(qb.innerJoin).toHaveBeenCalledWith('book.editions', 'fe', 'fe.format = :format', {
      format: BookFormat.EBOOK,
    });
    expect(qb.orderBy).toHaveBeenCalledWith('book.avgRating', 'DESC');
  });

  it("kesh kaliti format bo'yicha ajraladi — audio va ebook aralashmaydi", async () => {
    await service.listNew(10);
    await service.listNew(10, BookFormat.AUDIO);
    await service.listNew(10, BookFormat.EBOOK);
    await service.listRecommended(10, BookFormat.AUDIO);

    expect(setCalls).toEqual([
      'cache:books:new:10:all:all',
      'cache:books:new:10:AUDIO:all',
      'cache:books:new:10:EBOOK:all',
      'cache:books:rec:10:AUDIO:all',
    ]);
  });

  /**
   * `categoryId` kalitda bo'lmasa, "Sizga yoqishi mumkin" bir
   * turkum uchun keshlanib, boshqa turkumga ham o'sha ro'yxat
   * berilardi (mobil feedback §5).
   */
  it('kesh kaliti `categoryId` bo‘yicha ham ajraladi', async () => {
    await service.listRecommended(10, undefined, 'cat-1');
    await service.listRecommended(10, undefined, 'cat-2');
    await service.listRecommended(10);

    expect(setCalls).toEqual([
      'cache:books:rec:10:all:cat-1',
      'cache:books:rec:10:all:cat-2',
      'cache:books:rec:10:all:all',
    ]);
  });

  it('`categoryId` berilsa turkum bo‘yicha join qo‘shiladi', async () => {
    await service.listRecommended(10, undefined, 'cat-1');

    expect(qb.innerJoin).toHaveBeenCalledWith('book.categories', 'fc', 'fc.id = :categoryId', {
      categoryId: 'cat-1',
    });
  });
});
