import { BookFormat } from './book-format.enum';
import { BookSort, normalizeBookSort, normalizePopularPeriod } from './book-sort.enum';

/**
 * `?sort=` va `?maxDurationSeconds=` shartlari (BACKEND_API.md
 * §3.21, mobil feedback §5).
 *
 * Mock'li test: QueryBuilder soxta, ya'ni SQL **bajarilmaydi** —
 * shu sababli jonli bazada ham sinaladi. Bu yerda tartib qoidasi
 * va shart shakli qotiriladi: standart tartib beixtiyor
 * o'zgarmasin (adminka ro'yxati ham shu so'rovdan).
 */
describe('BooksService — saralash va davomiylik filtri', () => {
  let qb: Record<string, jest.Mock>;
  let orderCalls: [string, string, string | undefined][];
  let firstOrderBy: string | null;
  let conditions: { sql: string; params?: Record<string, unknown> }[];
  let service: any;

  const build = async () => {
    orderCalls = [];
    firstOrderBy = null;
    conditions = [];
    qb = {
      andWhere: jest.fn((sql: string, params?: Record<string, unknown>) => {
        conditions.push({ sql, params });
        return qb;
      }),
      innerJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      // Uchinchi argument (`NULLS FIRST`/`NULLS LAST`) ham
      // yoziladi: narx bo'yicha tartibda `null` ning o'rni
      // qoidaning bir qismi, qo'shimcha emas.
      orderBy: jest.fn((field: string, dir: string, nulls?: string) => {
        firstOrderBy = field;
        orderCalls.push([field, dir, nulls]);
        return qb;
      }),
      addOrderBy: jest.fn((field: string, dir: string, nulls?: string) => {
        orderCalls.push([field, dir, nulls]);
        return qb;
      }),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    const { BooksService } = await import('./books.service');
    return new BooksService(
      { createQueryBuilder: jest.fn(() => qb), find: jest.fn().mockResolvedValue([]) } as never,
      {} as never,
      {} as never,
      {} as never,
      { attach: jest.fn(async (b: unknown[]) => b) } as never,
      { invalidate: jest.fn(), key: (id: string) => id } as never,
      {
        getRules: jest.fn().mockResolvedValue({ latinCyrillic: false, pairs: [], synonyms: [] }),
      } as never,
    );
  };

  beforeEach(async () => {
    service = await build();
  });

  const fields = () => orderCalls.map(([field]) => field);

  describe('tartib', () => {
    it('`sort` berilmasa standart tartib — `sortOrder` ↑ (adminka ham shundan)', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0 });

      expect(firstOrderBy).toBe('book.sortOrder');
      expect(orderCalls).toEqual([
        ['book.sortOrder', 'ASC'],
        ['book.createdAt', 'DESC'],
        ['book.id', 'ASC'],
      ]);
    });

    it('`newest` — faqat sana bo‘yicha', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort: BookSort.NEWEST });

      expect(orderCalls).toEqual([
        ['book.createdAt', 'DESC'],
        ['book.id', 'ASC'],
      ]);
      // Standart `sortOrder` **qo'shilmaydi**: aks holda admin
      // qo'ygan tartib "eng yangi" ni bosib ketardi.
      expect(fields()).not.toContain('book.sortOrder');
    });

    it('`rating` — reyting, keyin sharh soni', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort: BookSort.RATING });

      expect(orderCalls).toEqual([
        ['book.avgRating', 'DESC'],
        ['book.reviewCount', 'DESC'],
        ['book.createdAt', 'DESC'],
        ['book.id', 'ASC'],
      ]);
    });

    it('`popular` — sharh soni, keyin reyting', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort: BookSort.POPULAR });

      expect(orderCalls).toEqual([
        ['book.reviewCount', 'DESC'],
        ['book.avgRating', 'DESC'],
        ['book.createdAt', 'DESC'],
        ['book.id', 'ASC'],
      ]);
    });

    /**
     * `title` — JSONB `title->>'uz'`, ya'ni **so'rov tilidan
     * qat'i nazar bitta til** (sababi `TITLE_SORT_EXPRESSION`
     * izohida). Ifoda `orderBy` ga emas, taxallus bilan `select`
     * ga qo'shiladi: `take` + join bo'lganda TypeORM DISTINCT
     * pastki so'rov quradi va nuqtali ifodani taxallus deb
     * izlab, 500 berardi.
     */
    it('`title` — taxallus bilan, nuqtali ifoda `orderBy` ga tushmaydi', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort: BookSort.TITLE });

      expect(qb.addSelect).toHaveBeenCalledWith("lower(book.title->>'uz')", 'title_sort');
      expect(orderCalls).toEqual([
        ['title_sort', 'ASC', undefined],
        ['book.id', 'ASC', undefined],
      ]);
      expect(fields()).not.toContain("lower(book.title->>'uz')");
    });

    /** `lower()` bo'lmasa `C.UTF-8` da "Zulfiya" "alpomish" dan oldin chiqardi. */
    it('`title` ifodasi `lower()` bilan', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort: BookSort.TITLE });

      const [expression] = qb.addSelect.mock.calls.find(
        ([, alias]: [string, string]) => alias === 'title_sort',
      );
      expect(expression).toContain('lower(');
    });

    /**
     * **`NULLS LAST` ikki yo'nalishda ham.** `price = null`
     * "bepul" emas, "alohida sotilmaydi" degani (`FREE` yoki
     * `SUBSCRIPTION`). Yo'nalishga qarab bir marta boshida, bir
     * marta oxirida chiqsa, "arzondan qimmatga" tugmasi
     * bosilganda ro'yxatning yarmi almashib ketardi.
     */
    it.each([
      [BookSort.PRICE_ASC, 'ASC'],
      [BookSort.PRICE_DESC, 'DESC'],
    ])('`%s` — narx, `null` doim oxirida', async (sort, direction) => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort });

      expect(orderCalls).toEqual([
        ['book.price', direction, 'NULLS LAST'],
        ['book.createdAt', 'DESC', undefined],
        ['book.id', 'ASC', undefined],
      ]);
    });

    /**
     * Qidiruvda "nomda topildi" kaliti birinchi qoladi: aks holda
     * nomida aniq moslik bor kitob tavsifida topilganidan pastga
     * tushib, qidiruv buzuq ko'rinardi.
     */
    it('qidiruv bilan birga — `title_rank` birinchi, saralash keyin', async () => {
      await service.listPublic({
        page: 1,
        limit: 20,
        skip: 0,
        search: 'qadr',
        sort: BookSort.RATING,
      });

      expect(firstOrderBy).toBe('title_rank');
      expect(fields()).toEqual([
        'title_rank',
        'book.avgRating',
        'book.reviewCount',
        'book.createdAt',
        'book.id',
      ]);
    });

    it('tartib ustunlari nuqtali xom ifoda emas (DISTINCT tuzog‘i)', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, sort: BookSort.POPULAR });

      for (const field of fields()) {
        // `book.<ustun>` yoki taxallus — `CASE WHEN ...` bo'lmasin.
        expect(field).toMatch(/^(book\.[a-zA-Z]+|[a-z_]+)$/);
      }
    });
  });

  describe('`maxDurationSeconds`', () => {
    const durationCondition = () => conditions.find((c) => c.sql.includes('book_editions'));

    it('audio nashri bo‘yicha `EXISTS` sharti qo‘shiladi', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, maxDurationSeconds: 3600 });

      const condition = durationCondition();
      expect(condition).toBeDefined();
      expect(condition!.params).toEqual({
        audioFormat: BookFormat.AUDIO,
        maxDuration: 3600,
      });
    });

    /**
     * `innerJoin` bo'lsa ikki nashrli kitob qatorini takrorlar va
     * `meta.total` buzilardi.
     */
    it('`innerJoin` emas, `EXISTS` ishlatiladi', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, maxDurationSeconds: 3600 });

      expect(durationCondition()!.sql).toContain('EXISTS');
      expect(qb.innerJoin).not.toHaveBeenCalledWith(
        'book.editions',
        expect.anything(),
        expect.anything(),
        expect.anything(),
      );
    });

    /** `NULL` — "bilmayman", "1 soatgacha" esa aniq va'da beradi. */
    it('davomiyligi yozilmagan nashr tushib qoladi', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, maxDurationSeconds: 3600 });

      expect(durationCondition()!.sql).toContain('"durationSeconds" IS NOT NULL');
    });

    it("o'chirilgan nashr hisobga olinmaydi", async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0, maxDurationSeconds: 3600 });

      expect(durationCondition()!.sql).toContain('deleted_at IS NULL');
    });

    it('berilmasa shart umuman qo‘shilmaydi', async () => {
      await service.listPublic({ page: 1, limit: 20, skip: 0 });

      expect(durationCondition()).toBeUndefined();
    });
  });
});

/**
 * Eski nomlar (saralash hisoboti 2026-11-06 §1–2).
 *
 * `MOBILGA_OZGARISHLAR.md` §3 da `newest` va `week`/`month` e'lon
 * qilingan, `BACKEND_API.md` §3.21 da esa `new` va `7d`/`30d` —
 * ikki hujjat bir-biriga mos kelmagan va ilova birinchisiga
 * ishongan. Shuning uchun ikkisi ham qabul qilinadi.
 */
describe('eski nomlar kanonik qiymatga o‘giriladi', () => {
  it.each([
    ['new', BookSort.NEWEST],
    ['newest', BookSort.NEWEST],
    ['rating', BookSort.RATING],
    ['title', BookSort.TITLE],
  ])('sort: %s → %s', (input, expected) => {
    expect(normalizeBookSort(input)).toBe(expected);
  });

  it.each([
    ['week', '7d'],
    ['month', '30d'],
    ['quarter', '90d'],
    ['7d', '7d'],
    ['all', 'all'],
  ])('period: %s → %s', (input, expected) => {
    expect(normalizePopularPeriod(input)).toBe(expected);
  });

  /**
   * Tanimagan qiymat **o'zgarmaydi**, ya'ni `@IsEnum` uni rad
   * etadi. Jimgina `undefined` ga aylantirilsa, xato yozilgan
   * parametr 400 o'rniga standart tartibni berardi va ilova
   * "saralash ishlayapti" deb o'ylab turardi.
   */
  it.each([
    ['sort', normalizeBookSort],
    ['period', normalizePopularPeriod],
  ])('%s: tanimagan qiymat o‘zgarmaydi', (_name, normalize) => {
    expect(normalize('oldest')).toBe('oldest');
    expect(normalize(undefined)).toBeUndefined();
    expect(normalize(7)).toBe(7);
  });
});
