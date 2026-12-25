import { BookStatus } from './book-status.enum';

const BOOK = 'b0000000-0000-4000-8000-000000000000';
const M1 = 'b1111111-1111-4111-8111-111111111111';
const M2 = 'b2222222-2222-4222-8222-222222222222';
const AUTO = 'b3333333-3333-4333-8333-333333333333';
const CATEGORY = 'c1111111-1111-4111-8111-111111111111';

describe('BooksService.listSimilar', () => {
  let service: any;
  let repoFind: jest.Mock;
  let managerFindOne: jest.Mock;
  let autoRows: { id: string }[];
  let hydrateIds: string[][];
  let autoQb: Record<string, jest.Mock>;

  const setup = async (opts: {
    similar?: string[];
    published?: string[];
    categories?: boolean;
  }) => {
    autoRows = [{ id: AUTO }];
    hydrateIds = [];

    managerFindOne = jest
      .fn()
      .mockResolvedValue(opts.similar ? { bookId: BOOK, similarBookIds: opts.similar } : null);
    repoFind = jest
      .fn()
      .mockImplementation(() => Promise.resolve((opts.published ?? []).map((id) => ({ id }))));
    autoQb = {
      select: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(() => Promise.resolve(autoRows)),
    };

    const { BooksService } = await import('./books.service');
    service = new BooksService(
      {
        find: repoFind,
        manager: { findOne: managerFindOne },
        createQueryBuilder: jest.fn(() => autoQb),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      { attach: jest.fn(async (books: unknown[]) => books) } as never,
      { invalidate: jest.fn(), key: (id: string) => `cache:books:detail:${id}` } as never,
      {
        getRules: jest.fn().mockResolvedValue({ latinCyrillic: true, pairs: [], synonyms: [] }),
      } as never,
    );

    jest.spyOn(service, 'findDetailedByIdOrSlug').mockResolvedValue({
      id: BOOK,
      categories: opts.categories === false ? [] : [{ id: CATEGORY, sortOrder: 0 }],
    });
    service.hydrate = jest.fn((ids: string[]) => {
      hydrateIds.push(ids);
      return Promise.resolve(ids.map((id) => ({ id })));
    });
  };

  // `similarBookIds` ga qoralama kitob ham yozilishi mumkin — admin uni
  // nashrga tayyorlayotgan bo'lishi mumkin; ommaviy javobda ko'rinmasin.
  it("qo'lda tanlanganlardan faqat PUBLISHED qaytadi", async () => {
    await setup({ similar: [M1, M2], published: [M1] });

    const result = await service.listSimilar(BOOK, 10);

    expect(repoFind.mock.calls[0][0].where.status).toBe(BookStatus.PUBLISHED);
    expect(result.map((b: { id: string }) => b.id)).toContain(M1);
    expect(result.map((b: { id: string }) => b.id)).not.toContain(M2);
  });

  it('admin bergan tartib saqlanadi', async () => {
    await setup({ similar: [M2, M1], published: [M1, M2] });

    await service.listSimilar(BOOK, 10);

    expect(hydrateIds[0]).toEqual([M2, M1]);
  });

  it("kitobning o'zi ro'yxatdan chiqariladi", async () => {
    await setup({ similar: [BOOK, M1], published: [M1] });

    await service.listSimilar(BOOK, 10);

    expect(repoFind.mock.calls[0][0].where.id.value).toEqual([M1]);
  });

  it("yetmagani kategoriya bo'yicha to'ldiriladi", async () => {
    await setup({ similar: [M1], published: [M1] });

    const result = await service.listSimilar(BOOK, 3);

    expect(autoQb.take).toHaveBeenCalledWith(2);
    expect(result.map((b: { id: string }) => b.id)).toEqual([M1, AUTO]);
  });

  it("avtomatik to'ldirish faqat PUBLISHED", async () => {
    await setup({});

    await service.listSimilar(BOOK, 5);

    expect(autoQb.where).toHaveBeenCalledWith('book.status = :status', {
      status: BookStatus.PUBLISHED,
    });
  });

  it("avtomatik to'ldirishda o'zi va qo'lda tanlanganlar chiqariladi", async () => {
    await setup({ similar: [M1], published: [M1] });

    await service.listSimilar(BOOK, 5);

    expect(autoQb.andWhere).toHaveBeenCalledWith('book.id NOT IN (:...excluded)', {
      excluded: [BOOK, M1],
    });
  });

  it("qo'lda tanlanganlar yetarli bo'lsa avtomatik qidiruv yo'q", async () => {
    await setup({ similar: [M1, M2], published: [M1, M2] });

    const result = await service.listSimilar(BOOK, 2);

    expect(autoQb.getMany).not.toHaveBeenCalled();
    expect(result).toHaveLength(2);
  });

  it("kategoriyasi yo'q kitobda faqat qo'lda tanlanganlar", async () => {
    await setup({ similar: [M1], published: [M1], categories: false });

    const result = await service.listSimilar(BOOK, 10);

    expect(result.map((b: { id: string }) => b.id)).toEqual([M1]);
  });

  // TypeORM join + `take` da DISTINCT subquery quradi va ORDER BY
  // ustunlariga murojaat qiladi. Ular `select` da bo'lmasa so'rov
  // "column distinctAlias.book_avgRating does not exist" bilan yiqiladi
  // — jonli bazada 500. `homeFeedQuery` da ham xuddi shu tuzoq bor.
  it("tartiblash ustunlari select'ga kiritiladi", async () => {
    await setup({});

    await service.listSimilar(BOOK, 5);

    const selected = autoQb.select.mock.calls[0][0];
    expect(selected).toEqual(expect.arrayContaining(['book.avgRating', 'book.createdAt']));
  });

  // Kategoriyalar M2M tartibsiz yuklanadi — barqaror tanlov bo'lmasa
  // o'xshashlar ro'yxati kesh muddati tugagach sababsiz almashardi.
  it('kategoriya barqaror tanlanadi (sortOrder, keyin id)', async () => {
    await setup({});
    service.findDetailedByIdOrSlug.mockResolvedValue({
      id: BOOK,
      categories: [
        { id: 'ccc', sortOrder: 5 },
        { id: 'aaa', sortOrder: 1 },
        { id: 'bbb', sortOrder: 1 },
      ],
    });

    await service.listSimilar(BOOK, 5);

    expect(autoQb.innerJoin).toHaveBeenCalledWith('book.categories', 'c', 'c.id = :categoryId', {
      categoryId: 'aaa',
    });
  });

  it("meta yo'q kitob ham ishlaydi", async () => {
    await setup({});

    await expect(service.listSimilar(BOOK, 10)).resolves.toEqual([{ id: AUTO }]);
  });
});
