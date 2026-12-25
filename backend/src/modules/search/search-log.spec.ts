import { SearchLogService } from './search-log.service';
import { SearchReportType } from './dto/search-report.dto';

describe('SearchLogService', () => {
  let repo: Record<string, jest.Mock>;
  let qb: Record<string, jest.Mock>;
  let rows: unknown[];
  let service: SearchLogService;
  let settings: Record<string, jest.Mock>;

  beforeEach(() => {
    rows = [];
    qb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      having: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawMany: jest.fn(() => Promise.resolve(rows)),
    };
    repo = {
      insert: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => qb),
    };
    settings = {
      getRules: jest.fn().mockResolvedValue({
        latinCyrillic: false,
        pairs: [{ from: 'ʻ', to: "'" }],
        synonyms: [],
      }),
    };
    service = new SearchLogService(repo as never, settings as never);
  });

  describe('record', () => {
    it('so‘rovni yozadi', async () => {
      await service.record('ruhiyat', 4, 'u1');

      expect(repo.insert).toHaveBeenCalledWith({
        query: 'ruhiyat',
        resultCount: 4,
        userId: 'u1',
      });
    });

    // Hisobot `query` bo'yicha guruhlaydi: xom matn saqlansa
    // `Ruhiyat` va `ruhiyat` alohida qatorlarga bo'linib, mashhur
    // so'rov hech qachon birinchi o'ringa chiqmasdi.
    it('so‘rov normallashtirilib saqlanadi', async () => {
      await service.record('  Qulogʻim  ', 1, null);

      expect(repo.insert.mock.calls[0][0].query).toBe("qulog'im");
    });

    it('mehmon so‘rovida userId null', async () => {
      await service.record('ruhiyat', 0, null);

      expect(repo.insert.mock.calls[0][0].userId).toBeNull();
    });

    it('bo‘sh so‘rov yozilmaydi', async () => {
      await service.record('   ', 0, null);

      expect(repo.insert).not.toHaveBeenCalled();
    });

    it('uzun so‘rov kesiladi', async () => {
      await service.record('x'.repeat(500), 0, null);

      expect(repo.insert.mock.calls[0][0].query).toHaveLength(200);
    });

    // Qoidalarni o'qib bo'lmasa ham qidiruv natijasi yo'qolmasin.
    it('qoidalarni o‘qishdagi xato ham yutiladi', async () => {
      settings.getRules.mockRejectedValue(new Error('settings down'));

      await expect(service.record('x', 1, null)).resolves.toBeUndefined();
      expect(repo.insert).not.toHaveBeenCalled();
    });

    // Jurnal nosozligi foydalanuvchining natijasini yo'qotmasligi kerak.
    it('yozuv xatosi yutiladi', async () => {
      repo.insert.mockRejectedValue(new Error('db down'));

      await expect(service.record('x', 1, null)).resolves.toBeUndefined();
    });
  });

  describe('report', () => {
    it('sanoqlar songa o‘giriladi', async () => {
      rows = [{ query: 'ruhiyat', count: '37', uniqueUsers: '29', lastSearchedAt: new Date(0) }];

      const [item] = await service.report({});

      expect(item).toMatchObject({ query: 'ruhiyat', count: 37, uniqueUsers: 29 });
    });

    // Bitta marta natija bergan so'rov "topilmadi" ro'yxatiga tushsa,
    // admin bor kitobni yo'q deb o'ylardi.
    it('NO_RESULTS da barcha urinishlar natijasiz bo‘lishi shart', async () => {
      await service.report({ type: SearchReportType.NO_RESULTS });

      expect(qb.having).toHaveBeenCalledWith('MAX(q.result_count) = 0');
    });

    it('POPULAR da having qo‘shilmaydi', async () => {
      await service.report({ type: SearchReportType.POPULAR });

      expect(qb.having).not.toHaveBeenCalled();
    });

    it('standart davr 7 kun', async () => {
      const before = Date.now();
      await service.report({});

      const since = qb.where.mock.calls[0][1].since as Date;
      const days = (before - since.getTime()) / 86_400_000;
      expect(Math.round(days)).toBe(7);
    });

    it('davr va chegara uzatiladi', async () => {
      await service.report({ days: 90, limit: 10 });

      const since = qb.where.mock.calls[0][1].since as Date;
      expect(Math.round((Date.now() - since.getTime()) / 86_400_000)).toBe(90);
      expect(qb.limit).toHaveBeenCalledWith(10);
    });

    it('standart chegara 50', async () => {
      await service.report({});

      expect(qb.limit).toHaveBeenCalledWith(50);
    });

    // §10: shaxsiy ma'lumot — faqat agregat ko'rsatiladi.
    it('javobda foydalanuvchi identifikatori yo‘q', async () => {
      rows = [{ query: 'x', count: '1', uniqueUsers: '1', lastSearchedAt: new Date(0) }];

      const [item] = await service.report({});

      expect(Object.keys(item)).toEqual(['query', 'count', 'uniqueUsers', 'lastSearchedAt']);
    });
  });
});
