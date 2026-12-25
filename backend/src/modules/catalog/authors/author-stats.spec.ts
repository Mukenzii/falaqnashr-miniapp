import { parsePopularAuthors } from '@modules/search/search-settings.service';
import { AuthorStatsService } from './author-stats.service';

const A = 'aaaaaaaa-1111-4111-8111-111111111111';
const B = 'bbbbbbbb-2222-4222-8222-222222222222';

describe('AuthorStatsService', () => {
  let bookRows: unknown[];
  let readerRows: unknown[];
  let followerRows: unknown[];
  let service: AuthorStatsService;
  let followRepo: Record<string, jest.Mock>;

  const qb = (rows: () => unknown[]) => ({
    innerJoin: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(() => Promise.resolve(rows())),
  });

  beforeEach(() => {
    bookRows = [];
    readerRows = [];
    followerRows = [];
    const bookRepo = {
      createQueryBuilder: jest.fn(() => qb(() => bookRows)),
      manager: { createQueryBuilder: jest.fn(() => qb(() => readerRows)) },
    };
    followRepo = {
      createQueryBuilder: jest.fn(() => qb(() => followerRows)),
      find: jest.fn().mockResolvedValue([]),
    };
    service = new AuthorStatsService(bookRepo as never, followRepo as never);
  });

  it("so'rovsiz muallif ro'yxatida bo'sh natija", async () => {
    await expect(service.forAuthors([])).resolves.toEqual(new Map());
  });

  // Statistikasi yo'q muallif ham to'liq obyekt olishi kerak, aks
  // holda ilovada maydonlar yo'qolib qolardi.
  it("ma'lumotsiz muallif nollar oladi", async () => {
    const stats = await service.forAuthors([A]);

    expect(stats.get(A)).toEqual({
      bookCount: 0,
      audioBookCount: 0,
      avgRating: null,
      readersCount: 0,
      followersCount: 0,
    });
  });

  // `COUNT`/`AVG` pg'dan matn bo'lib keladi.
  it('sanoqlar songa o‘giriladi', async () => {
    bookRows = [{ authorId: A, bookCount: '3', audioBookCount: '2', avgRating: '4.5555' }];
    readerRows = [{ authorId: A, count: '2400' }];
    followerRows = [{ authorId: A, count: '1100' }];

    expect((await service.forAuthors([A])).get(A)).toEqual({
      bookCount: 3,
      audioBookCount: 2,
      avgRating: 4.56,
      readersCount: 2400,
      followersCount: 1100,
    });
  });

  it('bahosiz muallifda avgRating null', async () => {
    bookRows = [{ authorId: A, bookCount: '1', audioBookCount: '0', avgRating: null }];

    expect((await service.forAuthors([A])).get(A)?.avgRating).toBeNull();
  });

  it("bir nechta muallif bitta so'rovda", async () => {
    bookRows = [
      { authorId: A, bookCount: '1', audioBookCount: '0', avgRating: null },
      { authorId: B, bookCount: '5', audioBookCount: '5', avgRating: '5' },
    ];

    const stats = await service.forAuthors([A, B]);

    expect(stats.get(B)?.bookCount).toBe(5);
    expect(followRepo.createQueryBuilder).toHaveBeenCalledTimes(1);
  });

  // Qamrov `bookAggregates` bilan bir xil bo'lmasa, muallifda
  // "0 ta kitob, 12 o'quvchi" chiqib, chiqmagan kitob o'qilayotgani
  // bilinib qolardi.
  it("o'quvchilar sanog'i faqat nashr qilingan kitoblardan", async () => {
    const bookRepo = (
      service as never as { bookRepo: { manager: { createQueryBuilder: jest.Mock } } }
    ).bookRepo;

    await service.forAuthors([A]);

    const readerQb = bookRepo.manager.createQueryBuilder.mock.results[0].value;
    const bookJoin = readerQb.innerJoin.mock.calls.find((c: string[]) => c[0] === 'books');
    const progressJoin = readerQb.innerJoin.mock.calls.find(
      (c: string[]) => c[0] === 'reading_progress',
    );

    expect(bookJoin[2]).toContain("status = 'PUBLISHED'");
    expect(bookJoin[2]).toContain('deleted_at IS NULL');
    expect(progressJoin[2]).toContain('rp.deleted_at IS NULL');
  });

  describe('followedBy', () => {
    it("bo'sh ro'yxatda so'rov yo'q", async () => {
      await service.followedBy('u1', []);

      expect(followRepo.find).not.toHaveBeenCalled();
    });

    it('kuzatilayotganlar to‘plami qaytadi', async () => {
      followRepo.find.mockResolvedValue([{ authorId: A }]);

      const result = await service.followedBy('u1', [A, B]);

      expect(result.has(A)).toBe(true);
      expect(result.has(B)).toBe(false);
    });
  });
});

describe('parsePopularAuthors', () => {
  it('sozlanmagan holatda autoFill yoqiq', () => {
    expect(parsePopularAuthors(null)).toEqual({ pinnedAuthorIds: [], autoFill: true });
  });

  it('pinlar o‘qiladi va tartibi saqlanadi', () => {
    const parsed = parsePopularAuthors({ popularAuthors: { pinnedAuthorIds: [B, A] } });

    expect(parsed.pinnedAuthorIds).toEqual([B, A]);
  });

  // Yaroqsiz qiymat butun ro'yxatni buzmasin.
  it('uuid bo‘lmagan qiymat tashlanadi', () => {
    const parsed = parsePopularAuthors({ popularAuthors: { pinnedAuthorIds: [A, 'xxx', 42] } });

    expect(parsed.pinnedAuthorIds).toEqual([A]);
  });

  it('pinlar soni 20 ta bilan cheklanadi', () => {
    const many = Array.from(
      { length: 25 },
      (_, i) => `aaaaaaaa-1111-4111-8111-${String(i).padStart(12, '0')}`,
    );
    expect(
      parsePopularAuthors({ popularAuthors: { pinnedAuthorIds: many } }).pinnedAuthorIds,
    ).toHaveLength(20);
  });

  it('autoFill o‘chirilishi mumkin', () => {
    expect(parsePopularAuthors({ popularAuthors: { autoFill: false } }).autoFill).toBe(false);
  });
});
