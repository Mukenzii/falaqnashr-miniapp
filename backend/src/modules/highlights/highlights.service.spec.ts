import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { DEFAULT_EARN_RULES } from '@modules/gamification/earn-rules';
import { DEFAULT_GENERAL_RULES } from '@modules/gamification/general-settings';
import { QUOTE_CATEGORIES_DEFAULT } from '@modules/settings/defaults/quote-categories.defaults';
import { HighlightsService } from './highlights.service';
import { CreateHighlightDto } from './dto/highlight.dto';

const USER = 'u-1';
const BOOK = '11111111-1111-4111-8111-111111111111';

const LOCATOR = { blockStart: 41, offStart: 0, blockEnd: 41, offEnd: 74 };

function dto(over: Partial<CreateHighlightDto> = {}): CreateHighlightDto {
  return {
    categoryCode: 'IMPORTANT',
    text: "Odamning qadri gapirgan so'zida emas, va'dasiga sodiq qolganida.",
    locator: LOCATOR,
    ...over,
  } as CreateHighlightDto;
}

describe('HighlightsService', () => {
  let repo: any;
  let books: any;
  let dataSource: any;
  let access: any;
  let settings: any;
  let gamification: any;
  let ledger: any;
  let badges: any;
  let em: any;
  let saved: any;
  let service: HighlightsService;

  beforeEach(() => {
    saved = null;
    em = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((_entity: any, data: any) => ({ ...data })),
      save: jest.fn(async (_entity: any, row: any) => {
        saved = {
          id: 'h-1',
          createdAt: new Date('2026-11-02T10:00:00Z'),
          updatedAt: new Date('2026-11-02T10:00:00Z'),
          deletedAt: null,
          ...row,
        };
        return saved;
      }),
    };
    repo = {
      findOne: jest.fn(),
      find: jest.fn(),
      findAndCount: jest.fn(),
      save: jest.fn(async (r: any) => r),
      softRemove: jest.fn(),
    };
    books = { findOne: jest.fn().mockResolvedValue({ id: BOOK, status: 'PUBLISHED' }) };
    dataSource = { transaction: jest.fn((run: any) => run(em)) };
    access = { resolveAccess: jest.fn().mockResolvedValue({ allowed: true }) };
    settings = { get: jest.fn().mockResolvedValue(QUOTE_CATEGORIES_DEFAULT) };
    gamification = {
      getEarnRules: jest.fn().mockResolvedValue(DEFAULT_EARN_RULES),
      getGeneral: jest.fn().mockResolvedValue(DEFAULT_GENERAL_RULES),
    };
    ledger = { awardByRule: jest.fn().mockResolvedValue({ awarded: true, amount: 2 }) };
    badges = { unlock: jest.fn().mockResolvedValue([]) };
    service = new HighlightsService(
      repo,
      books,
      dataSource,
      access,
      settings,
      gamification,
      ledger,
      badges,
    );
  });

  describe('yaratish', () => {
    it("+2 yong'oq beradi va to'liq DTO qaytaradi", async () => {
      const result = await service.create(USER, BOOK, dto());

      expect(result.acornsAwarded).toBe(2);
      expect(result.categoryCode).toBe('IMPORTANT');
      expect(result.locator).toEqual(LOCATOR);
      expect(result.deletedAt).toBeNull();
      // `clientId` yo'q — kalit **mazmundan** (kitob + joy + matn
      // hash'i), server id'sidan emas: aks holda o'chirib qayta
      // yaratish har safar yangi yozuv berardi.
      expect(ledger.awardByRule).toHaveBeenCalledWith(
        DEFAULT_EARN_RULES[AcornCode.HIGHLIGHT],
        expect.objectContaining({
          userId: USER,
          idempotencyKey: expect.stringMatching(new RegExp(`^HL:${USER}:${BOOK}:[0-9a-f]{40}$`)),
        }),
        em,
      );
    });

    it("`clientId` yo'q bo'lsa kalit mazmunga barqaror", async () => {
      await service.create(USER, BOOK, dto());
      const first = ledger.awardByRule.mock.calls[0][1].idempotencyKey;

      // Boshqa qator (yangi id), lekin o'sha matn va joy.
      em.save.mockImplementation(async (_e: any, row: any) => ({
        id: 'h-2',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        ...row,
      }));
      await service.create(USER, BOOK, dto());
      const second = ledger.awardByRule.mock.calls[1][1].idempotencyKey;

      expect(second).toBe(first);
    });

    it("matn o'zgarsa kalit ham o'zgaradi", async () => {
      await service.create(USER, BOOK, dto());
      await service.create(USER, BOOK, dto({ text: 'Butunlay boshqa uzun matn bu yerda.' }));

      const [a, b] = ledger.awardByRule.mock.calls.map((c: any[]) => c[1].idempotencyKey);
      expect(a).not.toBe(b);
    });

    it('`clientId` berilsa idempotentlik kaliti shundan olinadi', async () => {
      await service.create(USER, BOOK, dto({ clientId: '1762000000_ab12' }));

      expect(ledger.awardByRule).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ idempotencyKey: 'HL:u-1:1762000000_ab12' }),
        em,
      );
    });

    /**
     * Qator o'chirilgani bilan ham olinadi: aks holda unikal
     * indeks ikkinchi nusxani rad etardi.
     */
    it("o'sha `clientId` qayta kelsa mavjudi yangilanadi va tiklanadi", async () => {
      em.findOne.mockResolvedValue({
        id: 'h-old',
        userId: USER,
        bookId: BOOK,
        clientId: 'c-1',
        categoryCode: 'IDEA',
        text: 'eski',
        note: 'eski izoh',
        locator: LOCATOR,
        clientCreatedAt: new Date('2026-10-01T00:00:00Z'),
        createdAt: new Date('2026-10-01T00:00:00Z'),
        deletedAt: new Date('2026-10-05T00:00:00Z'),
      });

      const result = await service.create(USER, BOOK, dto({ clientId: 'c-1' }));

      expect(em.create).not.toHaveBeenCalled();
      expect(result.id).toBe('h-old');
      expect(result.deletedAt).toBeNull();
      // Berilmagan maydon tegilmaydi.
      expect(result.note).toBe('eski izoh');
      expect(result.createdAt).toEqual(new Date('2026-10-01T00:00:00Z'));
    });

    it("qisqa matn rad etilmaydi, faqat yong'oq berilmaydi", async () => {
      const result = await service.create(USER, BOOK, dto({ text: 'qisqa' }));

      expect(result.acornsAwarded).toBe(0);
      expect(result.id).toBe('h-1');
      expect(ledger.awardByRule).not.toHaveBeenCalled();
    });

    /** Q18: ilk sinxronda kelgan eski Hive iqtiboslari. */
    it("juda eski iqtibos (ilk sinxron) yong'oq olmaydi", async () => {
      const result = await service.create(USER, BOOK, dto({ createdAt: '2026-01-01T00:00:00Z' }));

      expect(result.acornsAwarded).toBe(0);
      expect(ledger.awardByRule).not.toHaveBeenCalled();
      // Lekin saqlanadi va ilovadagi vaqti bilan qaytadi.
      expect(result.createdAt).toEqual(new Date('2026-01-01T00:00:00Z'));
    });

    it("oynaga sig'adigan oflayn iqtibos mukofot oladi", async () => {
      const recent = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

      const result = await service.create(USER, BOOK, dto({ createdAt: recent }));

      expect(result.acornsAwarded).toBe(2);
    });

    it('kunlik chegarada 0 qaytadi', async () => {
      ledger.awardByRule.mockResolvedValue({ awarded: false, amount: 0, capped: true });

      const result = await service.create(USER, BOOK, dto());

      expect(result.acornsAwarded).toBe(0);
      expect(badges.unlock).not.toHaveBeenCalled();
    });

    it('nishon ochilsa javobda hodisa qaytadi', async () => {
      badges.unlock.mockResolvedValue([{ id: 'c-1', type: 'BADGE_UNLOCKED' }]);

      const result = await service.create(USER, BOOK, dto());

      expect(result.celebrations).toHaveLength(1);
    });

    it('boshqa kitobdagi `clientId` qayta ishlatilsa — 400', async () => {
      em.findOne.mockResolvedValue({
        id: 'h-old',
        userId: USER,
        bookId: '22222222-2222-4222-8222-222222222222',
        clientId: 'c-1',
        locator: LOCATOR,
      });

      await expect(service.create(USER, BOOK, dto({ clientId: 'c-1' }))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    /**
     * Qisman unikal indeks ikkinchi parallel so'rovni rad etadi —
     * unda bir marta qayta urinamiz va yangilash yo'liga tushadi.
     */
    it("parallel ikkinchi so'rov unikal indeksga urilsa qayta urinadi", async () => {
      const racedRow = {
        id: 'h-raced',
        userId: USER,
        bookId: BOOK,
        clientId: 'c-1',
        categoryCode: 'IMPORTANT',
        text: 'matn',
        note: null,
        locator: LOCATOR,
        clientCreatedAt: new Date(),
        createdAt: new Date(),
        deletedAt: null,
      };
      let attempt = 0;
      dataSource.transaction.mockImplementation(async (run: any) => {
        attempt += 1;
        if (attempt === 1) {
          throw Object.assign(new Error('duplicate'), { code: '23505' });
        }
        em.findOne.mockResolvedValue(racedRow);
        return run(em);
      });
      // Musobaqa g'olibi yong'oqni allaqachon olgan.
      ledger.awardByRule.mockResolvedValue({ awarded: false, amount: 0 });

      const result = await service.create(USER, BOOK, dto({ clientId: 'c-1' }));

      expect(attempt).toBe(2);
      expect(result.id).toBe('h-raced');
      expect(result.acornsAwarded).toBe(0);
    });

    it("`clientId` yo'q bo'lsa unikal xato yutilmaydi", async () => {
      dataSource.transaction.mockRejectedValue(
        Object.assign(new Error('duplicate'), { code: '23505' }),
      );

      await expect(service.create(USER, BOOK, dto())).rejects.toThrow('duplicate');
    });

    it("noma'lum turkum — 400", async () => {
      await expect(
        service.create(USER, BOOK, dto({ categoryCode: 'NOPE' })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('arxivdagi turkum qabul qilinadi', async () => {
      settings.get.mockResolvedValue({
        categories: [{ code: 'OLD', index: 9, isActive: false }],
      });

      await expect(service.create(USER, BOOK, dto({ categoryCode: 'OLD' }))).resolves.toBeDefined();
    });

    it('kitobga kirish huquqi yo‘q — 403', async () => {
      access.resolveAccess.mockResolvedValue({ allowed: false });

      await expect(service.create(USER, BOOK, dto())).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('kitob topilmasa — 404', async () => {
      books.findOne.mockResolvedValue(null);

      await expect(service.create(USER, BOOK, dto())).rejects.toBeInstanceOf(NotFoundException);
    });

    it("sozlama buzuq bo'lsa iqtibos yo'qolmaydi", async () => {
      settings.get.mockResolvedValue({ categories: 'buzuq' });

      await expect(service.create(USER, BOOK, dto())).resolves.toBeDefined();
    });
  });

  describe('tahrirlash va o‘chirish', () => {
    const row = () => ({
      id: 'h-1',
      userId: USER,
      bookId: BOOK,
      clientId: 'c-1',
      categoryCode: 'IMPORTANT',
      text: 'matn',
      note: 'izoh',
      locator: LOCATOR,
      clientCreatedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });

    it('turkum va izohni yangilaydi', async () => {
      repo.findOne.mockResolvedValue(row());

      const result = await service.update(USER, 'h-1', {
        categoryCode: 'FAVORITE',
        note: 'yangi',
      });

      expect(result.categoryCode).toBe('FAVORITE');
      expect(result.note).toBe('yangi');
    });

    it('berilmagan maydon tegilmaydi', async () => {
      repo.findOne.mockResolvedValue(row());

      const result = await service.update(USER, 'h-1', { categoryCode: 'IDEA' });

      expect(result.note).toBe('izoh');
    });

    it('`null` izohni o‘chiradi', async () => {
      repo.findOne.mockResolvedValue(row());

      const result = await service.update(USER, 'h-1', { note: null });

      expect(result.note).toBeNull();
    });

    /** Oflaynda yaratilgan iqtibosda ilovada server id'si yo'q. */
    it('`clientId` bilan ham topadi', async () => {
      repo.findOne.mockImplementation(async ({ where }: any) =>
        where.clientId === 'c-1' ? row() : null,
      );

      await expect(service.update(USER, 'c-1', { categoryCode: 'IDEA' })).resolves.toBeDefined();
      // UUID bo'lmagan qiymat `id` bo'yicha **so'ralmaydi** ham.
      expect(repo.findOne).toHaveBeenCalledWith({ where: { userId: USER, clientId: 'c-1' } });
    });

    it('boshqa odamning iqtibosi topilmaydi', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.remove(USER, 'h-9')).rejects.toBeInstanceOf(NotFoundException);
    });

    it("o'chirish soft-delete", async () => {
      repo.findOne.mockResolvedValue(row());

      await service.remove(USER, 'h-1');

      expect(repo.softRemove).toHaveBeenCalled();
    });
  });

  describe('ro‘yxatlar', () => {
    it("kitob bo'yicha o'chirilganlar qaytmaydi", async () => {
      repo.find.mockResolvedValue([]);

      await service.listForBook(USER, BOOK, {});

      expect(repo.find).toHaveBeenCalledWith(expect.objectContaining({ withDeleted: false }));
    });

    it("`updatedSince` berilsa o'chirilganlar ham qaytadi", async () => {
      repo.find.mockResolvedValue([]);

      await service.listForBook(USER, BOOK, { updatedSince: '2026-11-01T00:00:00Z' });

      expect(repo.find).toHaveBeenCalledWith(expect.objectContaining({ withDeleted: true }));
    });

    it('filtrlar `where` ga tushadi', async () => {
      repo.find.mockResolvedValue([]);

      await service.listForBook(USER, BOOK, { category: 'IDEA', hasNote: true });

      const where = repo.find.mock.calls[0][0].where;
      expect(where.categoryCode).toBe('IDEA');
      expect(where.note).toBeDefined();
    });

    it('`/me/highlights` sahifalanadi', async () => {
      repo.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.listMine(USER, { page: 1, limit: 20, skip: 0 } as any);

      expect(result.meta.page).toBe(1);
      expect(result.items).toEqual([]);
    });
  });
});
