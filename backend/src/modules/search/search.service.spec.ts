import { PaginatedResult } from '@common/dto';
import { initialsOf, SearchService } from './search.service';
import { parseSuggestions } from './search-settings.service';
import { SearchType } from './dto/search.dto';

const CATEGORY = 'c1111111-1111-4111-8111-111111111111';

describe('initialsOf', () => {
  it.each([
    [{ uz: 'Usoma Muslim' }, 'UM'],
    [{ uz: 'Ahmad' }, 'A'],
    [{ uz: 'Uch so‘zli ism' }, 'US'],
    [{ uz: '  ' }, ''],
    [null, ''],
  ])('%o → %s', (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });
});

describe('parseSuggestions', () => {
  it('sozlanmagan holatda standart', () => {
    expect(parseSuggestions(null)).toEqual({ maxItems: 3, fallback: [], rules: [] });
  });

  // `isActive: false` — admin qoidani vaqtincha o'chirgan.
  it('nofaol qoida tashlanadi', () => {
    const parsed = parseSuggestions({
      suggestions: {
        rules: [
          {
            triggers: ['a'],
            isActive: false,
            suggestions: [{ type: 'QUERY', label: { uz: 'x' } }],
          },
          { triggers: ['b'], suggestions: [{ type: 'QUERY', label: { uz: 'y' } }] },
        ],
      },
    });

    expect(parsed.rules).toHaveLength(1);
    expect(parsed.rules[0].triggers).toEqual(['b']);
  });

  // CATEGORY — kategoriya id'siz, QUERY — yorliqsiz ma'nosiz.
  it('to‘liqsiz element tashlanadi', () => {
    const parsed = parseSuggestions({
      suggestions: {
        fallback: [
          { type: 'CATEGORY', categoryId: null },
          { type: 'QUERY', label: null },
          { type: 'QUERY', label: { uz: 'Oila' } },
        ],
      },
    });

    expect(parsed.fallback).toHaveLength(1);
  });

  it('maxItems chegaradan tashqarida bo‘lsa standart', () => {
    expect(parseSuggestions({ suggestions: { maxItems: 0 } }).maxItems).toBe(3);
    expect(parseSuggestions({ suggestions: { maxItems: 99 } }).maxItems).toBe(3);
    expect(parseSuggestions({ suggestions: { maxItems: 5 } }).maxItems).toBe(5);
  });

  // `categoryId` keyinroq `In()` ga tushadi va `categories.id`
  // haqiqiy `uuid` ustuni — yaroqsiz satr ochiq endpointni doimiy
  // 500 ga aylantirardi (jonli tasdiqlangan).
  it('UUID bo‘lmagan categoryId tashlanadi', () => {
    const parsed = parseSuggestions({
      suggestions: {
        fallback: [
          { type: 'CATEGORY', categoryId: 'psixologiya' },
          { type: 'CATEGORY', categoryId: CATEGORY },
        ],
      },
    });

    expect(parsed.fallback).toEqual([{ type: 'CATEGORY', label: null, categoryId: CATEGORY }]);
  });

  it('triggersiz qoida tashlanadi', () => {
    const parsed = parseSuggestions({
      suggestions: {
        rules: [{ triggers: [], suggestions: [{ type: 'QUERY', label: { uz: 'x' } }] }],
      },
    });

    expect(parsed.rules).toHaveLength(0);
  });
});

describe('SearchService', () => {
  let books: Record<string, jest.Mock>;
  let authors: Record<string, jest.Mock>;
  let authorStats: Record<string, jest.Mock>;
  let settings: Record<string, jest.Mock>;
  let categoryRepo: Record<string, jest.Mock>;
  let service: SearchService;

  const emptyPage = <T>() => new PaginatedResult<T>([], 0, 1, 20);

  beforeEach(() => {
    books = {
      countPublic: jest.fn().mockResolvedValue(0),
      listPublic: jest.fn().mockResolvedValue(emptyPage()),
    };
    authors = { findPublicAuthors: jest.fn().mockResolvedValue(emptyPage()) };
    authorStats = { forAuthors: jest.fn().mockResolvedValue(new Map()) };
    settings = {
      getRules: jest.fn().mockResolvedValue({ latinCyrillic: false, pairs: [], synonyms: [] }),
      getSuggestions: jest.fn().mockResolvedValue({ maxItems: 3, fallback: [], rules: [] }),
    };
    categoryRepo = { find: jest.fn().mockResolvedValue([]) };

    service = new SearchService(
      books as never,
      authors as never,
      authorStats as never,
      settings as never,
      categoryRepo as never,
      { find: jest.fn().mockResolvedValue([]) } as never,
      {
        // `largestSeries` uchun: muallif kartasi turkumsiz ham
        // yasalishi kerak.
        createQueryBuilder: jest.fn(() => ({
          innerJoin: jest.fn().mockReturnThis(),
          select: jest.fn().mockReturnThis(),
          addSelect: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          groupBy: jest.fn().mockReturnThis(),
          addGroupBy: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          addOrderBy: jest.fn().mockReturnThis(),
          getRawMany: jest.fn().mockResolvedValue([]),
        })),
      } as never,
    );
  });

  describe('mualliflar kartasi', () => {
    it('rasm va bosh harflar birga keladi (§6)', async () => {
      // Ilgari faqat `initials` kelardi, ya'ni ilova rasmi bor
      // muallifni ham harflar bilan chizardi.
      authors.findPublicAuthors.mockResolvedValue(
        new PaginatedResult(
          [{ id: 'a1', name: { uz: 'Abdulla Qodiriy' }, photoUrl: 'https://x/a.jpg' }],
          1,
          1,
          1,
        ),
      );
      authorStats.forAuthors.mockResolvedValue(new Map([['a1', { bookCount: 3 }]]));

      const result = await service.search('qodiriy', SearchType.ALL, {
        page: 1,
        limit: 20,
        skip: 0,
      });

      expect(result.authors[0]).toMatchObject({
        id: 'a1',
        initials: 'AQ',
        photoUrl: 'https://x/a.jpg',
        bookCount: 3,
      });
    });

    it("rasmi yo'q muallifda `photoUrl: null`", async () => {
      authors.findPublicAuthors.mockResolvedValue(
        new PaginatedResult([{ id: 'a2', name: { uz: 'Cho‘lpon' }, photoUrl: null }], 1, 1, 1),
      );

      const result = await service.search('cholpon', SearchType.ALL, {
        page: 1,
        limit: 20,
        skip: 0,
      });

      expect(result.authors[0].photoUrl).toBeNull();
    });
  });

  describe('counts', () => {
    it('to‘rtta sanoq hisoblanadi', async () => {
      books.listPublic.mockResolvedValue(new PaginatedResult([], 4, 1, 20));
      books.countPublic.mockResolvedValueOnce(3).mockResolvedValueOnce(1);
      authors.findPublicAuthors.mockResolvedValue(new PaginatedResult([], 1, 1, 1));

      const result = await service.search('Binaf', SearchType.ALL, { page: 1, limit: 20, skip: 0 });

      expect(result.counts).toEqual({ all: 4, ebook: 3, audio: 1, authors: 1 });
    });

    // Boshqa tabda ro'yxat toraygan, shuning uchun jami alohida.
    it('boshqa tabda umumiy sanoq alohida so‘raladi', async () => {
      await service.search('x', SearchType.EBOOK, { page: 1, limit: 20, skip: 0 });

      expect(books.countPublic).toHaveBeenCalledTimes(3);
      expect(books.countPublic.mock.calls[2][0].format).toBeUndefined();
    });

    // "Hammasi" tabida jami allaqachon `getManyAndCount` dan ma'lum —
    // qayta so'rash eng og'ir so'rovni bekorga takrorlardi.
    it('hammasi tabida umumiy sanoq qayta so‘ralmaydi', async () => {
      await service.search('x', SearchType.ALL, { page: 1, limit: 20, skip: 0 });

      expect(books.countPublic).toHaveBeenCalledTimes(2);
      expect(
        books.countPublic.mock.calls.map((c: unknown[]) => (c[0] as { format?: string }).format),
      ).toEqual(['EBOOK', 'AUDIO']);
    });
  });

  describe('type', () => {
    it('authors tanlanganda kitoblar so‘ralmaydi', async () => {
      const result = await service.search('x', SearchType.AUTHORS, {
        page: 1,
        limit: 20,
        skip: 0,
      });

      expect(books.listPublic).not.toHaveBeenCalled();
      expect(result.books.items).toEqual([]);
    });

    it('ebook tanlanganda format filtri qo‘shiladi', async () => {
      await service.search('x', SearchType.EBOOK, { page: 1, limit: 20, skip: 0 });

      expect(books.listPublic.mock.calls[0][0].format).toBe('EBOOK');
    });

    // Muallif kartasi faqat "hammasi" va "mualliflar" tabida; sanoq
    // esa har doim kerak.
    it('ebook tabida kartalar bezatilmaydi, sanoq esa bor', async () => {
      authors.findPublicAuthors.mockResolvedValue(
        new PaginatedResult([{ id: 'a1', name: { uz: 'X' } }], 7, 1, 10),
      );

      const result = await service.search('x', SearchType.EBOOK, { page: 1, limit: 20, skip: 0 });

      expect(result.authors).toEqual([]);
      expect(result.counts.authors).toBe(7);
      expect(authorStats.forAuthors).not.toHaveBeenCalled();
    });

    // Tab "Mualliflar · 42" desa, ikkinchi sahifa ham ko'rinishi kerak.
    it('mualliflar tabida sahifalash uzatiladi', async () => {
      await service.search('x', SearchType.AUTHORS, { page: 2, limit: 5, skip: 5 });

      expect(authors.findPublicAuthors.mock.calls[0][0]).toMatchObject({
        page: 2,
        limit: 5,
        skip: 5,
      });
    });

    it('mualliflar tabida sahifa ma‘lumoti mualliflarniki', async () => {
      authors.findPublicAuthors.mockResolvedValue(new PaginatedResult([], 42, 2, 5));

      const result = await service.search('x', SearchType.AUTHORS, { page: 2, limit: 5, skip: 5 });

      expect(result.books.meta.total).toBe(42);
    });
  });

  describe('suggestions', () => {
    it('qoida mos kelsa uning takliflari, keyin fallback', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 5,
        fallback: [{ type: 'QUERY', label: { uz: 'Oila' }, categoryId: null }],
        rules: [
          {
            triggers: ['ruhiyat'],
            suggestions: [{ type: 'QUERY', label: { uz: 'Ruhiy salomatlik' }, categoryId: null }],
          },
        ],
      });

      const result = await service.suggestions('ruhiyat ilmi');

      expect(result.map((item) => item.label.uz)).toEqual(['Ruhiy salomatlik', 'Oila']);
    });

    it('mos kelmasa faqat fallback', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 5,
        fallback: [{ type: 'QUERY', label: { uz: 'Oila' }, categoryId: null }],
        rules: [
          {
            triggers: ['ruhiyat'],
            suggestions: [{ type: 'QUERY', label: { uz: 'X' }, categoryId: null }],
          },
        ],
      });

      const result = await service.suggestions('kitob');

      expect(result.map((item) => item.label.uz)).toEqual(['Oila']);
    });

    // Ilova bosilganda bo'sh ro'yxatga tushmasin.
    it('nofaol yoki o‘chirilgan kategoriya tashlanadi', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 5,
        fallback: [{ type: 'CATEGORY', label: null, categoryId: CATEGORY }],
        rules: [],
      });

      await expect(service.suggestions('x')).resolves.toEqual([]);
      expect(categoryRepo.find.mock.calls[0][0].where.isActive).toBe(true);
    });

    it('kategoriya nomi bazadan olinadi', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 5,
        fallback: [{ type: 'CATEGORY', label: { uz: 'Eskirgan' }, categoryId: CATEGORY }],
        rules: [],
      });
      categoryRepo.find.mockResolvedValue([{ id: CATEGORY, name: { uz: 'Psixologiya' } }]);

      const [item] = await service.suggestions('x');

      expect(item).toEqual({ type: 'CATEGORY', id: CATEGORY, label: { uz: 'Psixologiya' } });
    });

    it('takrorlar olib tashlanadi', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 5,
        fallback: [
          { type: 'QUERY', label: { uz: 'Oila' }, categoryId: null },
          { type: 'QUERY', label: { uz: 'Oila' }, categoryId: null },
        ],
        rules: [],
      });

      await expect(service.suggestions('x')).resolves.toHaveLength(1);
    });

    it('maxItems ta bilan cheklanadi', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 2,
        fallback: [1, 2, 3].map((n) => ({
          type: 'QUERY' as const,
          label: { uz: `T${n}` },
          categoryId: null,
        })),
        rules: [],
      });

      await expect(service.suggestions('x')).resolves.toHaveLength(2);
    });

    it('so‘rovsiz ham fallback qaytadi', async () => {
      settings.getSuggestions.mockResolvedValue({
        maxItems: 3,
        fallback: [{ type: 'QUERY', label: { uz: 'Oila' }, categoryId: null }],
        rules: [],
      });

      await expect(service.suggestions(undefined)).resolves.toHaveLength(1);
    });
  });
});
