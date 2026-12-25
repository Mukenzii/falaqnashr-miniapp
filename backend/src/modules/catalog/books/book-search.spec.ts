/**
 * Qidiruv shartining shakli (BACKEND_API.md §3.22).
 *
 * Jonli tekshiruv hujjatdagi misollarni qamraydi; bu yerda esa shart
 * qaysi ustunlarni qamrashi va tartib qoidasi qotiriladi — ular
 * beixtiyor torayib qolmasin.
 */
describe('BooksService — qidiruv sharti', () => {
  let qb: Record<string, jest.Mock>;
  let whereSql: string;
  let whereParams: Record<string, unknown>;
  let whereCalls: string[];
  let orderCalls: string[];
  let selectCalls: string[];
  let service: any;

  const build = async (rules: Record<string, unknown>) => {
    whereSql = '';
    whereParams = {};
    whereCalls = [];
    orderCalls = [];
    selectCalls = [];
    qb = {
      andWhere: jest.fn((sql: string, params?: Record<string, unknown>) => {
        whereCalls.push(sql);
        if (sql.includes('LIKE')) {
          whereSql = sql;
          whereParams = params ?? {};
        }
        return qb;
      }),
      innerJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn((sql: string) => {
        selectCalls.push(sql);
        return qb;
      }),
      orderBy: jest.fn((sql: string) => {
        orderCalls.push(sql);
        return qb;
      }),
      addOrderBy: jest.fn((sql: string) => {
        orderCalls.push(sql);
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
      { getRules: jest.fn().mockResolvedValue(rules) } as never,
    );
  };

  const RULES = { latinCyrillic: false, pairs: [{ from: 'ʻ', to: "'" }], synonyms: [] };

  it('nom, tavsif va muallif ismi qamraladi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'oila' });

    expect(whereSql).toContain("book.title->>'uz'");
    expect(whereSql).toContain("book.description->>'uz'");
    expect(whereSql).toContain("a.name->>'uz'");
  });

  // `innerJoin` qo'shilsa, bir nechta mualliflik kitob takrorlanib
  // `meta.total` buzilardi.
  it('muallif bo‘yicha moslik EXISTS bilan (JOIN emas)', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'oila' });

    expect(whereSql).toContain('EXISTS');
    expect(qb.innerJoin).not.toHaveBeenCalledWith('book.authors', expect.anything());
  });

  it('o‘chirilgan muallif hisobga olinmaydi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'oila' });

    expect(whereSql).toContain('a.deleted_at IS NULL');
  });

  it('nomdagi moslik birinchi tartiblanadi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'oila' });

    // Ifoda `orderBy` ga BERILMAYDI: `take` + join bo'lganda TypeORM
    // DISTINCT pastki so'rov quradi va ORDER BY kalitini nuqtagacha
    // bo'lgan qismi bo'yicha taxallus deb izlab, 500 berardi
    // (`search=...&categoryId=...` jonli tasdiqlandi).
    expect(orderCalls[0]).toBe('title_rank');
    expect(selectCalls[0]).toContain('CASE WHEN');
    expect(selectCalls[0]).toContain('book.title');
    expect(selectCalls[0]).not.toContain('book.description');
  });

  it('qidiruvsiz so‘rovda odatdagi tartib', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0 });

    expect(orderCalls[0]).toBe('book.sortOrder');
  });

  // Almashtiriladigan belgilar sozlamadan keladi — SQL matniga emas,
  // parametrga tushishi shart.
  it('normalizatsiya belgilari parametr sifatida uzatiladi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'oila' });

    expect(Object.values(whereParams)).toContain('ʻ');
    expect(whereSql).not.toContain('ʻ');
  });

  it('transliteratsiya varianti ham shartga kiradi', async () => {
    service = await build({ ...RULES, latinCyrillic: true });

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'sharq' });

    // Folding'dan keyin: `q→k`, `қ→к` (`search-fold.ts`).
    expect(Object.values(whereParams)).toContain('%shark%');
    expect(Object.values(whereParams)).toContain('%шарк%');
  });

  /**
   * `'` dan iborat so'rov folding'dan keyin bo'sh bo'lib qoladi
   * (`buildVariants` → `[]`). Shart tashlab ketilsa **butun katalog**
   * "qidiruv natijasi" bo'lib qaytardi — `@IsNotEmpty()` buni
   * ushlamaydi, chunki apostrof bo'sh satr emas.
   */
  it('faqat apostrofdan iborat so‘rov hech narsa topmaydi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: "'" });

    expect(whereCalls).toContain('1 = 0');
    expect(whereSql).toBe('');
  });

  it('apostrof variantlari ham xuddi shunday', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: 'ʻʻʻ' });

    expect(whereCalls).toContain('1 = 0');
  });

  // Faqat bo'shliqdan iborat so'rov ilgaridan shartsiz o'tadi — v1
  // shartnomasi o'zgarmasligi kerak.
  it('faqat bo‘shliqli so‘rov ilgaridek shartsiz o‘tadi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: '   ' });

    expect(whereCalls).not.toContain('1 = 0');
    expect(whereSql).toBe('');
  });

  it('bo‘sh qidiruvda shart qo‘shilmaydi', async () => {
    service = await build(RULES);

    await service.listPublic({ page: 1, limit: 20, skip: 0, search: '   ' });

    expect(whereSql).toBe('');
  });
});
