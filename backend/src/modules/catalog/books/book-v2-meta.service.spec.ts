import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { BookV2MetaService, DEFAULT_BOOK_V2_META } from './book-v2-meta.service';
import { EditionAvailability } from './edition-availability.enum';
import { PutBookV2MetaDto } from './dto/book-v2-meta.dto';

const BOOK = 'b1111111-1111-4111-8111-111111111111';
const OTHER = 'b2222222-2222-4222-8222-222222222222';
const SERIES = 's1111111-1111-4111-8111-111111111111';

const dto = (overrides: Partial<PutBookV2MetaDto> = {}): PutBookV2MetaDto => ({
  language: 'uz',
  publisherLine: null,
  includedInTiers: [SubscriptionTier.SILVER, SubscriptionTier.GOLD],
  editions: {
    EBOOK: { status: EditionAvailability.AVAILABLE, estimatedReadingMinutes: 360 },
    AUDIO: { status: EditionAvailability.COMING_SOON },
  },
  seriesId: null,
  seriesIndex: null,
  similarBookIds: [],
  ...overrides,
});

describe('BookV2MetaService', () => {
  let repo: Record<string, jest.Mock>;
  let bookRepo: Record<string, jest.Mock>;
  let seriesRepo: Record<string, jest.Mock>;
  let service: BookV2MetaService;
  let bookCache: Record<string, jest.Mock>;
  let saved: Record<string, unknown> | null;

  beforeEach(() => {
    saved = null;
    repo = {
      findOne: jest.fn().mockImplementation(() => Promise.resolve(saved)),
      findOneOrFail: jest.fn().mockImplementation(() => Promise.resolve(saved)),
      create: jest.fn().mockImplementation((value) => value),
      upsert: jest.fn().mockImplementation((value) => {
        saved = { ...value, updatedAt: new Date('2026-10-25T00:00:00Z') };
        return Promise.resolve(undefined);
      }),
      exists: jest.fn().mockResolvedValue(false),
    };
    bookRepo = {
      exists: jest.fn().mockResolvedValue(true),
      count: jest.fn().mockResolvedValue(0),
      findOne: jest.fn().mockResolvedValue({ id: BOOK, slug: 'test-kitob' }),
    };
    seriesRepo = { findOne: jest.fn().mockResolvedValue({ id: SERIES }) };
    bookCache = { invalidate: jest.fn().mockResolvedValue(undefined) };
    service = new BookV2MetaService(
      repo as never,
      bookRepo as never,
      seriesRepo as never,
      bookCache as never,
    );
  });

  describe('find', () => {
    it("saqlanmagan bo'lsa null (404 emas)", async () => {
      await expect(service.find(BOOK)).resolves.toBeNull();
    });

    it("kitob yo'q bo'lsa 404", async () => {
      bookRepo.exists.mockResolvedValue(false);
      await expect(service.find(BOOK)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('put', () => {
    it('saqlaydi va DTO shaklida qaytaradi', async () => {
      const result = await service.put(BOOK, dto());

      expect(result).toMatchObject({
        bookId: BOOK,
        language: 'uz',
        editions: {
          EBOOK: { status: 'AVAILABLE', estimatedReadingMinutes: 360 },
          AUDIO: { status: 'COMING_SOON' },
        },
      });
    });

    // GOLD eng yuqori daraja: ["SILVER"] saqlansa, Gold obunachisi o'zi
    // pul to'lagan kitobni ocholmay qolardi.
    it('GOLD siz daraja ro’yxati rad etiladi', async () => {
      await expect(
        service.put(BOOK, dto({ includedInTiers: [SubscriptionTier.SILVER] })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('turkum tanlanib raqam berilmasa 400', async () => {
      await expect(
        service.put(BOOK, dto({ seriesId: SERIES, seriesIndex: null })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("turkum mavjud bo'lmasa 400", async () => {
      seriesRepo.findOne.mockResolvedValue(null);
      await expect(
        service.put(BOOK, dto({ seriesId: SERIES, seriesIndex: 1 })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    // Bazada partial unique indeks bor, lekin u 500 berardi.
    it('band tartib raqami 409', async () => {
      repo.exists.mockResolvedValue(true);
      await expect(
        service.put(BOOK, dto({ seriesId: SERIES, seriesIndex: 2 })),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    // Aks holda turkumdagi kitobni qayta saqlash o'zining raqamini
    // "band" deb topib, har PUT da 409 berardi.
    it("o'sha kitobning o'z raqami band hisoblanmaydi", async () => {
      await service.put(BOOK, dto({ seriesId: SERIES, seriesIndex: 2 }));

      const bookIdWhere = repo.exists.mock.calls[0][0].where.bookId;
      expect(bookIdWhere.type).toBe('not');
      expect(bookIdWhere.value).toBe(BOOK);
      expect(repo.upsert.mock.calls[0][0]).toMatchObject({ seriesId: SERIES, seriesIndex: 2 });
    });

    // Turkumsiz kitobda raqam ma'nosiz — unutilgan qiymat qolib ketmasin.
    it('turkum yo’q bo’lsa raqam tozalanadi', async () => {
      await service.put(BOOK, dto({ seriesId: null, seriesIndex: 7 }));

      expect(repo.upsert.mock.calls[0][0]).toMatchObject({ seriesId: null, seriesIndex: null });
    });

    it("kitobning o'zi o'xshashlar ro'yxatida bo'lsa 400", async () => {
      await expect(service.put(BOOK, dto({ similarBookIds: [BOOK] }))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("mavjud bo'lmagan o'xshash kitob 400", async () => {
      bookRepo.count.mockResolvedValue(0);
      await expect(service.put(BOOK, dto({ similarBookIds: [OTHER] }))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("hammasi mavjud bo'lsa o'tadi", async () => {
      bookRepo.count.mockResolvedValue(1);
      await expect(service.put(BOOK, dto({ similarBookIds: [OTHER] }))).resolves.toMatchObject({
        similarBookIds: [OTHER],
      });
    });

    // Ommaviy `GET /books/:id` javobi 5 daqiqa keshlanadi — kesh
    // tozalanmasa, "Tez orada" belgisi shuncha vaqt eskirgan ko'rinardi.
    it('kitob keshi tozalanadi', async () => {
      await service.put(BOOK, dto());

      expect(bookCache.invalidate).toHaveBeenCalledWith({ id: BOOK, slug: 'test-kitob' });
    });

    it('saqlanmasa kesh ham tozalanmaydi', async () => {
      await expect(service.put(BOOK, dto({ similarBookIds: [BOOK] }))).rejects.toBeInstanceOf(
        BadRequestException,
      );

      expect(bookCache.invalidate).not.toHaveBeenCalled();
    });

    it("bo'sh ro'yxatda baza so'rovi qilinmaydi", async () => {
      await service.put(BOOK, dto({ similarBookIds: [] }));

      expect(bookRepo.count).not.toHaveBeenCalled();
    });
  });

  // Ommaviy `GET /books/:id` meta qatori yo'q kitobda ham to'liq javob
  // berishi kerak, shuning uchun standart bitta joyda turadi.
  describe('DEFAULT_BOOK_V2_META', () => {
    it('hujjatdagi standart bilan bir xil (content.md §6)', () => {
      expect(DEFAULT_BOOK_V2_META).toEqual({
        language: 'uz',
        publisherLine: null,
        includedInTiers: ['SILVER', 'GOLD'],
        editions: {
          EBOOK: { status: 'AVAILABLE', estimatedReadingMinutes: null },
          AUDIO: { status: 'AVAILABLE' },
        },
        seriesId: null,
        seriesIndex: null,
        similarBookIds: [],
      });
    });
  });
});
