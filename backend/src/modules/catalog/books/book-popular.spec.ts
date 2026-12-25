import { BookFormat } from './book-format.enum';
import { PopularPeriod } from './book-sort.enum';

/**
 * `GET /books/popular` (BACKEND_API.md §3.21, mobil feedback §5).
 *
 * Xom SQL mock'li testda **bajarilmaydi**, shuning uchun bu yerda
 * uning shakli va parametrlari qotiriladi — aynan shu joyda enum
 * ustunlarini `varchar` bilan solishtirish xatosi bo'lgan va u
 * faqat jonli bazada ko'ringan.
 */
describe('BooksService — eng ko‘p tinglangan', () => {
  let queries: { sql: string; params: unknown[] }[];
  let sessionRows: { book_id: string }[];
  let fillerRows: { id: string }[];
  let cacheKeys: string[];
  let qb: Record<string, jest.Mock>;
  let service: any;

  beforeEach(async () => {
    queries = [];
    sessionRows = [];
    fillerRows = [];
    cacheKeys = [];
    qb = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => fillerRows),
    };
    const repository = {
      createQueryBuilder: jest.fn(() => qb),
      // `hydrate` so'ralgan id'lar bo'yicha o'qiydi va tartibni
      // saqlaydi — mock ham shunday qilishi kerak, aks holda
      // kesish (`slice`) tekshirilmay qolardi.
      find: jest.fn(async (opts: any) => {
        const ids: string[] = opts?.where?.id?._value ?? [];
        return ids.map((id) => ({ id }));
      }),
      manager: {
        query: jest.fn(async (sql: string, params: unknown[]) => {
          queries.push({ sql, params });
          return sessionRows;
        }),
      },
    };
    // `cached` Redis servisining o'zini (`get`/`set`) ishlatadi;
    // soxta Redis har doim "topilmadi" deydi, ya'ni kesh chetlab
    // o'tilmaydi va har chaqiruv haqiqiy yo'ldan ketadi.
    const redis = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn(async (key: string) => {
        cacheKeys.push(key);
      }),
    };

    const { BooksService } = await import('./books.service');
    service = new BooksService(
      repository as never,
      {} as never,
      {} as never,
      redis as never,
      { attach: jest.fn(async (b: unknown[]) => b) } as never,
      { invalidate: jest.fn(), key: (id: string) => id } as never,
      {
        getRules: jest.fn().mockResolvedValue({ latinCyrillic: false, pairs: [], synonyms: [] }),
      } as never,
    );
  });

  const sql = () => queries[0].sql;
  const params = () => queries[0].params;

  /**
   * `books.status` va `activity_sessions.format` — Postgres enum
   * ustunlari. `= $1::varchar` bilan solishtirish
   * `operator does not exist: books_status_enum = character varying`
   * bilan yiqilardi, ya'ni endpoint har chaqiruvda 500 berardi.
   */
  it('enum ustunlari `::text` orqali solishtiriladi (regressiya)', async () => {
    await service.listPopular(10, PopularPeriod.MONTH);

    // `b.status` — **castsiz**: Postgres turni solishtirishdan
    // aniqlaydi va `(status, …)` indeksi ishlatilaversin.
    expect(sql()).toContain('b.status = $1');
    // `s.format` esa `::text` ni **talab qiladi**: yonidagi
    // `$3 IS NULL` tufayli parametr turini aniqlab bo'lmaydi.
    expect(sql()).toContain('s.format::text = $3::text');
    // `::varchar` enum ustunida ishlamaydi — jonli bazada 500 edi.
    expect(sql()).not.toContain('::varchar');
  });

  it('anti-cheat rad etgan vaqt hisobga olinmaydi', async () => {
    await service.listPopular(10, PopularPeriod.MONTH);

    expect(sql()).toContain('accepted_seconds');
    expect(sql()).not.toContain('raw_seconds');
  });

  it("o'chirilgan va chop etilmagan kitob chiqmaydi", async () => {
    await service.listPopular(10, PopularPeriod.MONTH);

    expect(sql()).toContain('b.deleted_at IS NULL');
    expect(params()[0]).toBe('PUBLISHED');
  });

  /**
   * Audio nashri arxivlangan kitob "eshitilgan" bo'lib qolaveradi
   * va ilova ishlamaydigan "Tinglash" tugmasini ko'rsatardi.
   * Oddiy ro'yxat va zaxira yo'li ham o'chirilgan nashrni
   * chiqarib tashlaydi — uchalasi bir xil javob berishi kerak.
   */
  it('format so‘ralganda tirik nashr ham talab qilinadi', async () => {
    await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO);

    expect(sql()).toContain('FROM book_editions e');
    expect(sql()).toContain('e.deleted_at IS NULL');
  });

  describe('davr', () => {
    it('`all` — sana sharti `null` (butun tarix)', async () => {
      await service.listPopular(10, PopularPeriod.ALL);

      expect(params()[1]).toBeNull();
    });

    it.each([
      [PopularPeriod.WEEK, 7],
      [PopularPeriod.MONTH, 30],
      [PopularPeriod.QUARTER, 90],
    ])('`%s` → %i kun oldingi sana', async (period, days) => {
      const before = Date.now();
      await service.listPopular(10, period);

      const since = params()[1] as Date;
      const expected = before - days * 24 * 60 * 60 * 1000;
      expect(Math.abs(since.getTime() - expected)).toBeLessThan(5_000);
    });
  });

  it('`format` berilmasa parametr `null` (hamma formatlar)', async () => {
    await service.listPopular(10, PopularPeriod.MONTH);

    expect(params()[2]).toBeNull();
  });

  it('`format` berilsa shu formatdagi sessiyalar sanaladi', async () => {
    await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO);

    expect(params()[2]).toBe(BookFormat.AUDIO);
  });

  describe('zaxira (sharh soni bilan to‘ldirish)', () => {
    it('sessiya ma‘lumoti yetmasa qolgan o‘rinlar to‘ldiriladi', async () => {
      sessionRows = [{ book_id: 'b-1' }, { book_id: 'b-2' }];
      fillerRows = [{ id: 'b-9' }];

      await service.listPopular(5, PopularPeriod.MONTH);

      // Qolgan uch o'rin so'ralgan.
      // Kesh har doim eng katta o'lcham (50) bilan quriladi.
      expect(qb.take).toHaveBeenCalledWith(48);
      // Allaqachon kirganlar chiqarib tashlanadi.
      // Parametr **nusxa**: `ids` keyin o'zgaradi, TypeORM esa
      // obyektga havola saqlaydi.
      expect(qb.andWhere).toHaveBeenCalledWith('book.id NOT IN (:...exclude)', {
        exclude: ['b-1', 'b-2'],
      });
      expect(qb.orderBy).toHaveBeenCalledWith('book.reviewCount', 'DESC');
    });

    it('sessiya umuman bo‘lmasa ham ro‘yxat bo‘sh qolmaydi', async () => {
      sessionRows = [];
      fillerRows = [{ id: 'b-9' }];

      await service.listPopular(5, PopularPeriod.MONTH);

      // Bo'sh `ids` bilan `NOT IN` **berilmaydi** — TypeORM bo'sh
      // massivda yaroqsiz SQL quradi.
      expect(qb.andWhere).toHaveBeenCalledWith('1 = 1', { exclude: [] });
      expect(qb.take).toHaveBeenCalledWith(50);
    });

    it('kesh to‘la bo‘lsa zaxira so‘ralmaydi', async () => {
      sessionRows = Array.from({ length: 50 }, (_, i) => ({ book_id: `b-${i}` }));

      await service.listPopular(10, PopularPeriod.MONTH);

      expect(qb.getMany).not.toHaveBeenCalled();
    });

    /**
     * `limit` kesh kalitida **yo'q**: bo'lsa bitta natija to'plami
     * 50 kalitga yoyilar va `?limit=1..50` ni aylangan klient
     * daqiqada o'nlab sovuq agregatni majburlardi.
     */
    it('`limit` kesh kalitiga kirmaydi, natija kesiladi', async () => {
      sessionRows = Array.from({ length: 50 }, (_, i) => ({ book_id: `b-${i}` }));

      const five = await service.listPopular(5, PopularPeriod.MONTH);
      const ten = await service.listPopular(10, PopularPeriod.MONTH);

      expect(five).toHaveLength(5);
      expect(ten).toHaveLength(10);
      expect(new Set(cacheKeys).size).toBe(1);
    });
  });

  it('kesh kaliti davr va formatni ajratadi', async () => {
    await service.listPopular(10, PopularPeriod.WEEK, BookFormat.AUDIO);
    await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO);
    await service.listPopular(10, PopularPeriod.WEEK);

    expect(cacheKeys).toEqual([
      'cache:books:popular:7d:AUDIO',
      'cache:books:popular:30d:AUDIO',
      'cache:books:popular:7d:all',
    ]);
  });

  /**
   * `categoryId` va `maxDurationSeconds` (saralash hisoboti
   * 2026-11-06 §3).
   *
   * Ilgari ular jimgina e'tiborsiz qolardi: ilovaning janr chipi
   * "Barchasi" bilan **aynan bir xil** ro'yxat ko'rsatardi, xato
   * ham bermasdi — ya'ni buzuqligi hech qayerda bilinmasdi.
   */
  describe('filtrlar', () => {
    const CATEGORY = '00000000-0000-4000-8000-00000000c001';

    it('`categoryId` agregatdan oldin qo‘llanadi', async () => {
      await service.listPopular(10, PopularPeriod.MONTH, undefined, {
        categoryId: CATEGORY,
      });

      // Shart `GROUP BY` dan **oldin**: aks holda "janrdagi eng
      // ko'p tinglangan 10 ta" o'rniga "eng ko'p tinglangan 10
      // tadan janrdagilari" chiqar va chip ko'pincha bo'm-bo'sh
      // ko'rinardi.
      const [where, groupBy] = [sql().indexOf('$5::uuid'), sql().indexOf('GROUP BY')];
      expect(where).toBeGreaterThan(-1);
      expect(where).toBeLessThan(groupBy);
      expect(params()[4]).toBe(CATEGORY);
    });

    /**
     * Ustun nomlari TypeORM ko'plik standarti bo'yicha —
     * `"booksId"` / `"categoriesId"`. Birlikda yozilsa mock'li
     * test o'tib ketar, jonli bazada esa har chaqiruv 500
     * berardi (aynan shu xato yozilib, jonli bazadan topildi).
     */
    it('bog‘lovchi jadval ustunlari ko‘plikda', async () => {
      await service.listPopular(10, PopularPeriod.MONTH, undefined, {
        categoryId: CATEGORY,
      });

      expect(sql()).toContain('book_categories');
      expect(sql()).toContain('"booksId"');
      expect(sql()).toContain('"categoriesId"');
    });

    it('`maxDurationSeconds` — audio nashr davomiyligi bo‘yicha', async () => {
      await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO, {
        maxDurationSeconds: 3600,
      });

      expect(sql()).toContain('"durationSeconds" <= $6::int');
      // `NULL` davomiylik tushib qoladi — `/books` dagi bilan bir
      // xil qoida, aks holda chip ikki endpointda turlicha
      // ro'yxat berardi.
      expect(sql()).toContain('"durationSeconds" IS NOT NULL');
      expect(params()[5]).toBe(3600);
      expect(params()[6]).toBe(BookFormat.AUDIO);
    });

    /** `/books?maxDurationSeconds=` bilan bir xil xato kaliti. */
    it('`maxDurationSeconds` + `format=EBOOK` → xato', async () => {
      await expect(
        service.listPopular(10, PopularPeriod.MONTH, BookFormat.EBOOK, {
          maxDurationSeconds: 3600,
        }),
      ).rejects.toThrow('catalog.duration_audio_only');
    });

    /**
     * **Filtrlangan so'rov keshlanmaydi.** `categoryId` har
     * qanday UUID, `maxDurationSeconds` esa 1..360000 oralig'idagi
     * har qanday son bo'lishi mumkin va endpoint
     * autentifikatsiyasiz — kalitga qo'shilsa, oddiy klient
     * Redis'ni bir martalik kalitlar bilan to'ldirardi.
     */
    it.each([
      ['categoryId', { categoryId: CATEGORY }],
      ['maxDurationSeconds', { maxDurationSeconds: 3600 }],
    ])('%s berilsa kesh kaliti yozilmaydi', async (_name, filters) => {
      await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO, filters);

      expect(cacheKeys).toEqual([]);
    });

    it('filtrsiz so‘rov esa keshlanadi', async () => {
      await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO, {});

      expect(cacheKeys).toEqual(['cache:books:popular:30d:AUDIO']);
    });

    /**
     * **O'chirilgan turkum chiqarib tashlanadi.** Zaxira yo'li
     * (`homeFeedQuery` dagi `innerJoin`) va
     * `GET /books?categoryId=` da bu shartni TypeORM o'zi
     * qo'shadi, xom SQL esa qo'shmaydi — usiz
     * `homeSections.chipCategoryIds` da qolib ketgan o'chirilgan
     * turkum agregat tarmog'idan kitob qaytarar, zaxira
     * tarmog'idan esa nol, ya'ni aynan shu o'zgarish bartaraf
     * etmoqchi bo'lgan nomuvofiqlik qolardi.
     */
    it('o‘chirilgan turkum hisobga olinmaydi', async () => {
      await service.listPopular(10, PopularPeriod.MONTH, undefined, {
        categoryId: CATEGORY,
      });

      expect(sql()).toContain('JOIN categories cat');
      expect(sql()).toContain('cat.deleted_at IS NULL');
    });

    /**
     * **Keshsiz yo'lda ortiqcha olinmaydi.** Keshlanganda har doim
     * eng katta o'lcham olinadi va kerakli qism kesiladi — bu
     * kesh orqali amortizatsiya qilinadi. Kesh bo'lmasa esa har
     * chip bosilganda 50 qatorlik agregat, 50−n lik zaxira va 50
     * kitobning bog'lanishlari yuklanib, `slice` ularning 40
     * tasini tashlab ketardi.
     */
    it('filtrlangan so‘rov faqat kerakli miqdorni oladi', async () => {
      await service.listPopular(10, PopularPeriod.MONTH, undefined, {
        categoryId: CATEGORY,
      });

      expect(params()[3]).toBe(10);
    });

    it('filtrsiz so‘rov esa eng katta o‘lchamni oladi (kesh uchun)', async () => {
      await service.listPopular(10, PopularPeriod.MONTH);

      expect(params()[3]).toBeGreaterThan(10);
    });

    /**
     * Zaxira yo'li (tinglash ma'lumoti yetmaganda sharh soni
     * bo'yicha to'ldirish) ham **aynan o'sha** filtrlarni olishi
     * kerak, aks holda janr chipi boshqa janrdagi kitob bilan
     * to'ldirilardi.
     */
    it('zaxira yo‘li ham filtrlanadi', async () => {
      sessionRows = [];
      fillerRows = [{ id: 'f-1' }];

      await service.listPopular(10, PopularPeriod.MONTH, BookFormat.AUDIO, {
        categoryId: CATEGORY,
        maxDurationSeconds: 3600,
      });

      expect(qb.innerJoin).toHaveBeenCalledWith('book.categories', 'fc', 'fc.id = :categoryId', {
        categoryId: CATEGORY,
      });
      const duration = qb.andWhere.mock.calls.find(([text]: [string]) =>
        text.includes('book_editions'),
      );
      expect(duration).toBeDefined();
      expect(duration[1]).toEqual({ audioFormat: BookFormat.AUDIO, maxDuration: 3600 });
    });
  });
});
