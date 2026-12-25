import { In, Not, Repository } from 'typeorm';
import { PaginationDto } from '@common/dto';
import { Book } from '@modules/catalog/books/book.entity';
import { LibraryService } from '@modules/library/library.service';
import { ReviewsService } from './reviews.service';
import { Review } from './review.entity';
import { DEFAULT_REVIEW_MODERATION, visibleStatuses } from './review-moderation';

/**
 * `POST` rejimida ko'rinadigan holatlar — yashirilgan sharh
 * ro'yxatga tushmaydi.
 */
// Standart rejimdan hosil qilinadi, qo'lda yozilmaydi: rejim
// o'zgarsa test jimgina eski ro'yxatni tekshirib qolmasin.
const VISIBLE = In(visibleStatuses(DEFAULT_REVIEW_MODERATION.mode));

/** §3.24: o'z sharhi 1-sahifada birinchi va takrorlanmaydi. */
/** Shablon dvigateli — ro'yxat testlariga aloqasi yo'q. */
const templates = { send: jest.fn(async () => ({ sent: true, pushed: false })) };

describe('ReviewsService.listForBook', () => {
  const USER = 'u1';
  const BOOK = 'b1';

  let findOne: jest.Mock;
  let findAndCount: jest.Mock;
  let count: jest.Mock;
  let service: ReviewsService;

  const review = (id: string, userId = 'boshqa'): Review =>
    ({
      id,
      bookId: BOOK,
      userId,
      rating: 5,
      text: 'matn',
      createdAt: new Date(),
      user: { id: userId, fullName: 'Kimdir' },
      book: { id: BOOK, title: { uz: 'Kitob' } },
    }) as unknown as Review;

  const pagination = (over: Partial<PaginationDto> = {}) =>
    Object.assign(new PaginationDto(), over);

  beforeEach(() => {
    jest.resetAllMocks();
    findOne = jest.fn().mockResolvedValue(null);
    findAndCount = jest.fn().mockResolvedValue([[], 0]);
    count = jest.fn().mockResolvedValue(0);
    service = new ReviewsService(
      { findOne, findAndCount, count } as unknown as Repository<Review>,
      {} as Repository<Book>,
      {} as LibraryService,
      // Moderatsiya: standart `POST` rejimi, avto-moderatsiya o'chiq.
      {
        getModeration: jest.fn(async () => DEFAULT_REVIEW_MODERATION),
        getRewardRule: jest.fn(async () => ({ code: 'REVIEW', amount: 15, isActive: true })),
      } as never,
      { awardByRule: jest.fn(async () => ({ awarded: false, amount: 0 })) } as never,
      { emit: jest.fn() } as never,
      { record: jest.fn() } as never,
      { transaction: jest.fn() } as never,
      templates as never,
    );
  });

  it("tokensiz so'rovda o'z sharhi qidirilmaydi", async () => {
    await service.listForBook(BOOK, pagination());

    expect(findOne).not.toHaveBeenCalled();
    expect(findAndCount.mock.calls[0][0].where).toEqual({ bookId: BOOK, status: VISIBLE });
  });

  it("o'z sharhi yo'q bo'lsa xatti-harakat o'zgarmaydi", async () => {
    findAndCount.mockResolvedValue([[review('r1')], 1]);

    const result = await service.listForBook(BOOK, pagination(), USER);

    expect(result.items).toHaveLength(1);
    expect(result.meta.total).toBe(1);
    expect(findAndCount.mock.calls[0][0]).toMatchObject({ skip: 0, take: 20 });
  });

  describe("o'z sharhi bor", () => {
    beforeEach(() => {
      findOne.mockResolvedValue(review('own', USER));
    });

    it("1-sahifaning birinchi elementi bo'ladi", async () => {
      findAndCount.mockResolvedValue([[review('r1'), review('r2')], 68]);

      const { items } = await service.listForBook(BOOK, pagination(), USER);

      expect(items[0].id).toBe('own');
      expect(items.map((i) => i.id)).toEqual(['own', 'r1', 'r2']);
    });

    it('umumiy oqimdan chiqariladi (takrorlanmaydi)', async () => {
      await service.listForBook(BOOK, pagination(), USER);

      // `toBeDefined()` har qanday qiymatda o'tardi — aniq `Not('own')`.
      expect(findAndCount.mock.calls[0][0].where).toEqual({
        bookId: BOOK,
        id: Not('own'),
        status: VISIBLE,
      });
    });

    it("uchinchi sahifa ham to'g'ri suriladi", async () => {
      await service.listForBook(BOOK, pagination({ page: 3, limit: 20 }), USER);

      // 1-sahifa: own + 19 ta; 2-sahifa: 20 ta → 3-sahifa 39 dan.
      expect(findAndCount.mock.calls[0][0]).toMatchObject({ skip: 39, take: 20 });
    });

    it("oxiridan keyingi sahifa bo'sh", async () => {
      findAndCount.mockResolvedValue([[], 68]);

      const { items, meta } = await service.listForBook(BOOK, pagination({ page: 50 }), USER);

      expect(items).toEqual([]);
      expect(meta.hasNextPage).toBe(false);
    });

    it("1-sahifada bitta o'rin unga ketadi", async () => {
      await service.listForBook(BOOK, pagination({ limit: 20 }), USER);

      expect(findAndCount.mock.calls[0][0]).toMatchObject({ skip: 0, take: 19 });
    });

    it('keyingi sahifalar bitta element hisobiga suriladi', async () => {
      await service.listForBook(BOOK, pagination({ page: 2, limit: 20 }), USER);

      // 1-sahifada 19 ta begona sharh chiqdi — 2-sahifa 20 dan emas,
      // 19 dan boshlanadi.
      expect(findAndCount.mock.calls[0][0]).toMatchObject({ skip: 19, take: 20 });
    });

    it("keyingi sahifalarda o'z sharhi qo'shilmaydi", async () => {
      findAndCount.mockResolvedValue([[review('r20')], 68]);

      const { items } = await service.listForBook(BOOK, pagination({ page: 2 }), USER);

      expect(items.map((i) => i.id)).toEqual(['r20']);
    });

    it("meta.total o'zgarmaydi (o'z sharhi ham sanaladi)", async () => {
      findAndCount.mockResolvedValue([[], 68]);

      const { meta } = await service.listForBook(BOOK, pagination(), USER);

      expect(meta.total).toBe(69);
    });

    // Code review (2026-10-25): `take: 0` TypeORM'da JOIN bo'lgan
    // so'rovda "nol qator" emas, **limitsiz** degani — butun jadval
    // qaytarardi. Jonli tasdiqlangan: `limit=1` da 3 ta sharh keldi.
    it("limit 1 bo'lsa findAndCount umuman chaqirilmaydi", async () => {
      count.mockResolvedValue(68);

      const { items, meta } = await service.listForBook(BOOK, pagination({ limit: 1 }), USER);

      expect(findAndCount).not.toHaveBeenCalled();
      expect(items.map((i) => i.id)).toEqual(['own']);
      // Jami baribir to'g'ri — sanoq alohida so'rov bilan olinadi.
      expect(meta.total).toBe(69);
      expect(count).toHaveBeenCalledWith({
        where: { bookId: BOOK, id: Not('own'), status: VISIBLE },
      });
    });
  });
});

/** §3.24: sharhlar xulosasi — baho va matn sonlari farqlanadi. */
describe('ReviewsService.summaryForBook', () => {
  const BOOK = 'b1';

  let getRawMany: jest.Mock;
  let where: jest.Mock;
  let andWhere: jest.Mock;
  let addSelect: jest.Mock;
  let service: ReviewsService;

  beforeEach(() => {
    jest.resetAllMocks();
    getRawMany = jest.fn().mockResolvedValue([]);
    const qb: any = { select: () => qb, groupBy: () => qb, getRawMany };
    qb.where = where = jest.fn(() => qb);
    qb.andWhere = andWhere = jest.fn(() => qb);
    qb.addSelect = addSelect = jest.fn(() => qb);
    service = new ReviewsService(
      { createQueryBuilder: () => qb } as unknown as Repository<Review>,
      {} as Repository<Book>,
      {} as LibraryService,
      // Moderatsiya: standart `POST` rejimi, avto-moderatsiya o'chiq.
      {
        getModeration: jest.fn(async () => DEFAULT_REVIEW_MODERATION),
        getRewardRule: jest.fn(async () => ({ code: 'REVIEW', amount: 15, isActive: true })),
      } as never,
      { awardByRule: jest.fn(async () => ({ awarded: false, amount: 0 })) } as never,
      { emit: jest.fn() } as never,
      { record: jest.fn() } as never,
      { transaction: jest.fn() } as never,
      templates as never,
    );
  });

  // Security review (2026-10-25): mock butun QueryBuilder'ni yutib
  // yuborgani uchun SQL interpolyatsiya bilan yozilsa ham test o'tardi.
  it("bookId bog'langan parametr sifatida uzatiladi", async () => {
    await service.summaryForBook(BOOK);

    expect(where).toHaveBeenCalledWith('r.bookId = :bookId', { bookId: BOOK });
    // Yashirilgan sharh o'rtacha bahoga kirmaydi.
    expect(andWhere).toHaveBeenCalledWith('r.status IN (:...statuses)', {
      statuses: visibleStatuses(DEFAULT_REVIEW_MODERATION.mode),
    });
    // Kitob id'si SQL matniga qo'shib yuborilmasin.
    for (const [sql] of [...where.mock.calls, ...addSelect.mock.calls]) {
      expect(String(sql)).not.toContain(BOOK);
    }
  });

  it('sharhsiz kitob uchun nollar, lekin beshta qator bor', async () => {
    const result = await service.summaryForBook(BOOK);

    expect(result).toEqual({
      avgRating: 0,
      ratingCount: 0,
      reviewCount: 0,
      distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    });
  });

  it("o'rtacha baho va sonlar hisoblanadi", async () => {
    getRawMany.mockResolvedValue([
      { rating: 5, count: 6, texts: 4 },
      { rating: 4, count: 2, texts: 2 },
      { rating: 1, count: 2, texts: 0 },
    ]);

    const result = await service.summaryForBook(BOOK);

    // (5×6 + 4×2 + 1×2) / 10 = 4.0
    expect(result.avgRating).toBe(4);
    expect(result.ratingCount).toBe(10);
    // Matn yozilganlari — baho sonidan kam.
    expect(result.reviewCount).toBe(6);
  });

  it('taqsimot foizda qaytadi', async () => {
    getRawMany.mockResolvedValue([
      { rating: 5, count: 3, texts: 3 },
      { rating: 4, count: 1, texts: 1 },
    ]);

    const { distribution } = await service.summaryForBook(BOOK);

    expect(distribution).toEqual({ '1': 0, '2': 0, '3': 0, '4': 25, '5': 75 });
  });

  it("o'rtacha baho ikki xonagacha yaxlitlanadi", async () => {
    getRawMany.mockResolvedValue([
      { rating: 5, count: 2, texts: 2 },
      { rating: 4, count: 1, texts: 1 },
    ]);

    // 14/3 = 4.666… → 4.67
    expect((await service.summaryForBook(BOOK)).avgRating).toBe(4.67);
  });

  it("bahosi yo'q yulduz ham 0 bo'lib qaytadi", async () => {
    getRawMany.mockResolvedValue([{ rating: 5, count: 1, texts: 1 }]);

    const { distribution } = await service.summaryForBook(BOOK);

    // Ilova doim beshta qator chizadi.
    expect(Object.keys(distribution).sort()).toEqual(['1', '2', '3', '4', '5']);
    expect(distribution['3']).toBe(0);
  });
});
