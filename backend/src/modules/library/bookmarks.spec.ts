import { Repository } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { SavedBook } from './saved-book.entity';
import { Bookmark, percentTransformer } from './bookmark.entity';
import { ReadingProgress } from './reading-progress.entity';
import { LibraryService } from './library.service';
import { ProgressRules } from './progress-rules';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateBookmarkDto } from './dto/library.dto';

/** Xatcho'plarning v2 maydonlari (§3.27). */
describe("LibraryService — xatcho'plar", () => {
  const USER = 'u1';
  const BOOK = 'b1';

  let saved: Bookmark | undefined;
  let bookmarkFind: jest.Mock;
  let bookmarkFindOne: jest.Mock;
  let service: LibraryService;

  const dto = (over: Partial<CreateBookmarkDto> = {}): CreateBookmarkDto =>
    Object.assign(new CreateBookmarkDto(), {
      format: BookFormat.EBOOK,
      position: 41,
      ...over,
    });

  beforeEach(() => {
    jest.resetAllMocks();
    saved = undefined;
    bookmarkFind = jest.fn().mockResolvedValue([]);
    bookmarkFindOne = jest.fn().mockResolvedValue(null);

    const bookmarkRepo = {
      create: (row: Partial<Bookmark>) => ({ ...row }) as Bookmark,
      save: async (row: Bookmark) => {
        saved = row;
        return row;
      },
      find: bookmarkFind,
      findOne: bookmarkFindOne,
    } as unknown as Repository<Bookmark>;

    service = new LibraryService(
      {} as Repository<SavedBook>,
      {} as Repository<ReadingProgress>,
      bookmarkRepo,
      {} as Repository<Book>,
      {} as Repository<EncryptedAsset>,
      {} as ProgressRules,
      {} as never,
    );
  });

  describe('idempotentlik — `clientId` (#13)', () => {
    it("`clientId` yo'q — dedup qilinmaydi, eski ilova avvalgidek", async () => {
      await service.addBookmark('u1', 'b1', dto());

      expect(bookmarkFindOne).not.toHaveBeenCalled();
      expect(saved?.clientId).toBeNull();
    });

    it('bir xil `clientId` — yangi yozuv yaratilmaydi', async () => {
      bookmarkFindOne.mockResolvedValue({
        id: 'bm-1',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        note: 'eski',
        locator: { blockStart: 7 },
      } as unknown as Bookmark);

      const result = await service.addBookmark('u1', 'b1', dto({ clientId: 'c-1', position: 99 }));

      expect(bookmarkFindOne).toHaveBeenCalledWith({
        where: { userId: 'u1', clientId: 'c-1' },
      });
      expect(result.id).toBe('bm-1');
      // Yuklangan entity ustiga yozilgani uchun `createdAt` saqlanadi.
      expect(result.createdAt).toEqual(new Date('2026-01-01T00:00:00Z'));
      expect(saved?.position).toBe(99);
    });

    it('yuborilmagan maydon mavjud qiymatni o‘chirmaydi', async () => {
      bookmarkFindOne.mockResolvedValue({
        id: 'bm-1',
        note: 'eski izoh',
        locator: { blockStart: 7 },
        chapterIndex: 3,
        percent: 12,
      } as unknown as Bookmark);

      // Qisqa so'rov: faqat joy, izoh va locator yo'q.
      await service.addBookmark('u1', 'b1', dto({ clientId: 'c-1' }));

      expect(saved?.note).toBe('eski izoh');
      expect(saved?.locator).toEqual({ blockStart: 7 });
      expect(saved?.chapterIndex).toBe(3);
      expect(saved?.percent).toBe(12);
    });

    it("turli boblardagi bir xil `position` to'qnashmaydi", async () => {
      // Kalit `clientId` — `position` emas, shuning uchun AUDIO da
      // 1-bobning 120-soniyasi 5-bobning 120-soniyasini bosmaydi.
      await service.addBookmark(
        'u1',
        'b1',
        dto({ format: BookFormat.AUDIO, position: 120, chapterIndex: 1, clientId: 'c-1' }),
      );
      expect(bookmarkFindOne).toHaveBeenCalledWith({
        where: { userId: 'u1', clientId: 'c-1' },
      });
    });
  });

  describe('yaratish', () => {
    it("eski ilovaning so'rovi avvalgidek ishlaydi", async () => {
      const result = await service.addBookmark(USER, BOOK, dto({ note: 'Izoh' }));

      expect(result).toMatchObject({
        bookId: BOOK,
        format: BookFormat.EBOOK,
        position: 41,
        note: 'Izoh',
      });
      // Yangi maydonlar bo'sh, lekin javobda bor.
      expect(result.chapterIndex).toBeNull();
      expect(result.percent).toBeNull();
      expect(result.locator).toBeNull();
    });

    it("AUDIO xatcho'pi bob raqami bilan saqlanadi", async () => {
      await service.addBookmark(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, position: 492, chapterIndex: 2 }),
      );

      expect(saved).toMatchObject({
        format: BookFormat.AUDIO,
        chapterIndex: 2,
        position: 492,
      });
    });

    it("EBOOK xatcho'pi foiz va locator bilan saqlanadi", async () => {
      await service.addBookmark(
        USER,
        BOOK,
        dto({ percent: 3.8, locator: { blockStart: 41, offStart: 0 } }),
      );

      expect(saved).toMatchObject({
        percent: 3.8,
        locator: { blockStart: 41, offStart: 0 },
      });
    });

    // Shartnoma: server `locator` ni o'zgartirmay saqlaydi (§3.27).
    // Servisga to'g'ridan-to'g'ri berish buni isbotlamaydi — haqiqiy
    // filtr DTO qatlamida, shuning uchun u alohida sinaladi (pastda).
    it("locator o'zgartirilmasdan saqlanadi", async () => {
      const locator = { blockStart: 7, offStart: 123 };

      await service.addBookmark(USER, BOOK, dto({ locator }));

      expect(saved!.locator).toEqual(locator);
    });

    it('bob raqami 0 saqlanadi (birinchi bob)', async () => {
      // `?? null` noto'g'ri yozilsa, 0 falsy bo'lgani uchun yo'qolardi.
      await service.addBookmark(USER, BOOK, dto({ chapterIndex: 0, percent: 0 }));

      expect(saved!.chapterIndex).toBe(0);
      expect(saved!.percent).toBe(0);
    });

    it("egalik so'rovga yoziladi", async () => {
      await service.addBookmark(USER, BOOK, dto());

      expect(saved).toMatchObject({ userId: USER, bookId: BOOK });
    });
  });

  describe("ro'yxat", () => {
    it('yangi maydonlar javobda qaytadi', async () => {
      bookmarkFind.mockResolvedValue([
        {
          id: 'bm-1',
          bookId: BOOK,
          format: BookFormat.AUDIO,
          position: 492,
          note: null,
          chapterIndex: 2,
          percent: null,
          locator: null,
          createdAt: new Date('2026-10-25T10:00:00Z'),
        },
      ]);

      const [item] = await service.listBookmarks(USER, BOOK);

      expect(item).toMatchObject({ chapterIndex: 2, percent: null, locator: null });
    });

    it("faqat o'z xatcho'plari", async () => {
      await service.listBookmarks(USER, BOOK);

      expect(bookmarkFind.mock.calls[0][0].where).toEqual({ userId: USER, bookId: BOOK });
    });

    // AUDIO da `position` — bob ichidagi soniya. Faqat `position` bo'yicha
    // tartiblansa, 5-bobning 10-soniyasi 1-bobning 400-soniyasidan oldin
    // chiqardi.
    it("avval bob, keyin pozitsiya bo'yicha tartiblanadi", async () => {
      await service.listBookmarks(USER, BOOK);

      expect(bookmarkFind.mock.calls[0][0].order).toEqual({
        chapterIndex: { direction: 'ASC', nulls: 'FIRST' },
        position: 'ASC',
      });
    });
  });
});

/**
 * `CreateBookmarkDto` ning o'zi — haqiqiy filtr shu yerda, servisda emas.
 * Global `ValidationPipe` bilan bir xil sozlama ishlatiladi.
 */
describe('CreateBookmarkDto — locator validatsiyasi', () => {
  const check = async (locator: unknown) => {
    const dto = plainToInstance(
      CreateBookmarkDto,
      { format: BookFormat.EBOOK, position: 1, locator },
      { enableImplicitConversion: true },
    );
    return validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  };

  it("§3.26 ning to'liq shakli qabul qilinadi", async () => {
    // Ilova iqtibos serializatorini xatcho'p uchun ham ishlatadi —
    // faqat ikki maydonga cheklasak, har bir xatcho'p 400 olardi.
    const errors = await check({
      blockStart: 41,
      offStart: 0,
      blockEnd: 41,
      offEnd: 74,
      percent: 3.8,
      chapterIndex: 1,
      printPage: 12,
    });

    expect(errors).toHaveLength(0);
  });

  it('eng kam shakl ham yetarli', async () => {
    expect(await check({ blockStart: 0, offStart: 0 })).toHaveLength(0);
  });

  // Security review (2026-10-25): `@ValidateNested()` yolg'iz o'zi
  // massivni o'tkazib yuborardi — bazaga massiv tushib, ilova
  // `locator.blockStart` o'qiganda `undefined` olardi.
  it.each([
    ["bo'sh massiv", []],
    ['locatorlar massivi', [{ blockStart: 1, offStart: 0 }]],
    ['ichma-ich massiv', [[[]]]],
  ])('massiv rad etiladi (%s)', async (_name, locator) => {
    expect((await check(locator)).length).toBeGreaterThan(0);
  });

  it("noma'lum kalit rad etiladi", async () => {
    expect((await check({ blockStart: 1, offStart: 0, qoshimcha: 'x' })).length).toBeGreaterThan(0);
  });

  it('majburiy maydonsiz rad etiladi', async () => {
    expect((await check({ offStart: 0 })).length).toBeGreaterThan(0);
  });
});

/**
 * `numeric` ustuni transformeri. Mock repozitoriy `save` qaytargan
 * obyektni o'zgartirmaydi, ya'ni o'qish yo'li yuqoridagi testlarda
 * umuman ishga tushmaydi — shuning uchun alohida sinaladi.
 */
describe('Bookmark.percent transformeri', () => {
  it.each([
    ['null', null, null],
    ["nol ('0.00')", '0.00', 0],
    ["o'nlik ('3.80')", '3.80', 3.8],
    ['allaqachon number', 42.5, 42.5],
  ])('%s', (_name, input, expected) => {
    expect(percentTransformer.from(input as never)).toBe(expected);
  });

  // `null` va `0` farqlanishi shart: birinchisi "foiz berilmagan"
  // (AUDIO xatcho'pi), ikkinchisi "kitob boshi".
  it('null nolga aylanmaydi', () => {
    expect(percentTransformer.from(null)).not.toBe(0);
  });
});
