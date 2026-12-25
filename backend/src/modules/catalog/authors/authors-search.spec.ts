import { AuthorsService } from './authors.service';

/**
 * Muallif qidiruvining sharti (BACKEND_API.md §3.22).
 *
 * Kitoblar yo'li `book-search.spec.ts` da qoplangan; mualliflar
 * yo'li ham **aynan shu** normalizatsiyadan o'tadi, shuning uchun
 * shart beixtiyor torayib yoki butunlay yo'qolib qolmasin.
 */
describe('AuthorsService — qidiruv sharti', () => {
  let whereCalls: string[];
  let likeSql: string;
  let likeParams: Record<string, unknown>;

  const RULES = { latinCyrillic: true, pairs: [{ from: 'ʻ', to: "'" }], synonyms: [] };

  const build = () => {
    whereCalls = [];
    likeSql = '';
    likeParams = {};

    const qb: Record<string, jest.Mock> = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn((sql: string, params?: Record<string, unknown>) => {
        whereCalls.push(sql);
        if (sql.includes('LIKE')) {
          likeSql = sql;
          likeParams = params ?? {};
        }
        return qb;
      }),
      addSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    const service = new AuthorsService(
      { createQueryBuilder: jest.fn(() => qb) } as never,
      {} as never,
      // Keshni chetlab o'tamiz: `cached` to'g'ridan-to'g'ri hisoblaydi.
      { get: jest.fn().mockResolvedValue(null), set: jest.fn() } as never,
      { getRules: jest.fn().mockResolvedValue(RULES) } as never,
      {} as never,
    );
    return service as any;
  };

  const search = (value: string) =>
    build().findPublicAuthors({ page: 1, limit: 20, skip: 0, search: value });

  it('nom bo‘yicha shart qo‘shiladi va belgilar parametr bo‘lib ketadi', async () => {
    await search('oila');

    expect(likeSql).toContain("author.name->>'uz'");
    expect(likeSql).not.toContain('ʻ');
    expect(Object.values(likeParams)).toContain('%oila%');
  });

  // Folding ikkala tomonga ham qo'llanadi (`search-fold.ts`).
  it('apostrofsiz so‘rov folding‘dan o‘tadi', async () => {
    await search("o'tkan");

    expect(likeSql).toContain('translate(');
    expect(Object.values(likeParams)).toContain('%otkan%');
  });

  /**
   * `'` dan iborat so'rov folding'dan keyin bo'sh bo'lib qoladi.
   * Shart tashlab ketilsa **butun muallif ro'yxati** "qidiruv
   * natijasi" bo'lib qaytardi.
   */
  it('faqat apostrofdan iborat so‘rov hech narsa topmaydi', async () => {
    await search("'");

    expect(whereCalls).toContain('1 = 0');
    expect(likeSql).toBe('');
  });

  // Faqat bo'shliqli so'rov ilgaridek shartsiz o'tadi (v1 shartnomasi).
  it('faqat bo‘shliqli so‘rov shartsiz o‘tadi', async () => {
    await search('   ');

    expect(whereCalls).not.toContain('1 = 0');
    expect(likeSql).toBe('');
  });
});
