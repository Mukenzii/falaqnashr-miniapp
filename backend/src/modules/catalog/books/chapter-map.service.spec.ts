import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ChapterMapService } from './chapter-map.service';
import { BookFormat } from './book-format.enum';
import { PutChapterMapDto } from './dto/chapter-map.dto';

const BOOK = 'b1111111-1111-4111-8111-111111111111';

const row = (over: Partial<PutChapterMapDto['rows'][number]> = {}) => ({
  tocIndex: 0,
  title: 'Muqaddima',
  anchor: 'Muqaddima Bu kitob…',
  printPage: 1,
  audioChapterOrder: 0,
  audioOffsetSec: 0,
  ...over,
});

describe('ChapterMapService', () => {
  let repo: Record<string, any>;
  let transaction: jest.Mock;
  let upserts: any[];
  let txManager: Record<string, jest.Mock>;
  let bookRepo: Record<string, jest.Mock>;
  let editionRepo: Record<string, jest.Mock>;
  let assetRepo: Record<string, jest.Mock>;
  let service: ChapterMapService;
  let projection: Record<string, jest.Mock>;
  let saved: Record<string, unknown> | null;
  let assets: { order: number; durationSeconds: number | null }[];
  let toc: { title: string; anchor: string; percent: number }[];

  beforeEach(() => {
    saved = null;
    upserts = [];
    assets = [
      { order: 0, durationSeconds: 760 },
      { order: 1, durationSeconds: 1445 },
    ];
    toc = [
      { title: 'Muqaddima', anchor: 'Muqaddima Bu kitob…', percent: 0 },
      { title: "Uzoq yo'l", anchor: "Uzoq yo'l boshi Erta…", percent: 5.6 },
      { title: 'Suhbat', anchor: "Bog'dagi suhbat…", percent: 21.8 },
    ];

    txManager = {
      findOne: jest.fn(() => Promise.resolve(saved)),
      findOneOrFail: jest.fn(() => Promise.resolve(saved)),
      upsert: jest.fn((_entity, value) => {
        upserts.push(value);
        saved = { ...value, updatedAt: new Date('2026-10-26T00:00:00Z') };
        return Promise.resolve(undefined);
      }),
    };
    transaction = jest.fn((cb) => cb(txManager));
    repo = {
      findOne: jest.fn(() => Promise.resolve(saved)),
      findOneOrFail: jest.fn(() => Promise.resolve(saved)),
      manager: { transaction },
    };
    bookRepo = {
      exists: jest.fn().mockResolvedValue(true),
      findOne: jest.fn().mockResolvedValue({ id: BOOK }),
    };
    editionRepo = { findOne: jest.fn(() => Promise.resolve({ id: 'e1', toc })) };
    assetRepo = { find: jest.fn(() => Promise.resolve(assets)) };
    projection = { comingSoonFormats: jest.fn().mockResolvedValue([]) };

    service = new ChapterMapService(
      repo as never,
      bookRepo as never,
      editionRepo as never,
      assetRepo as never,
      projection as never,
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
    it('saqlaydi', async () => {
      const result = await service.put(BOOK, { rows: [row()] });

      expect(result.rows[0]).toMatchObject({ tocIndex: 0, printPage: 1, audioChapterOrder: 0 });
    });

    // Ilova xaritani keshlaydi va eskirganini shu raqamdan biladi.
    it('har saqlashda version oshadi', async () => {
      await service.put(BOOK, { rows: [row()] });
      expect(upserts[0].version).toBe(1);

      await service.put(BOOK, { rows: [row()] });
      expect(upserts[1].version).toBe(2);
    });

    it('takrorlangan tocIndex 400', async () => {
      await expect(
        service.put(BOOK, { rows: [row(), row({ printPage: 9 })] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    // Admin raqamni qo'lda teradi — noto'g'ri raqam ilovani mavjud
    // bo'lmagan bobga olib borardi.
    it("mavjud bo'lmagan audio bob 400", async () => {
      await expect(
        service.put(BOOK, { rows: [row({ audioChapterOrder: 7 })] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('tayyor bo‘lmagan bob ham topilmagan hisoblanadi', async () => {
      assets = [];
      await expect(service.put(BOOK, { rows: [row()] })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('siljish bob davomiyligidan katta bo‘lsa 400', async () => {
      await expect(
        service.put(BOOK, { rows: [row({ audioOffsetSec: 761 })] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('chegaradagi siljish qabul qilinadi', async () => {
      await expect(
        service.put(BOOK, { rows: [row({ audioOffsetSec: 760 })] }),
      ).resolves.toBeDefined();
    });

    // Davomiyligi hali hisoblanmagan bob cheklanmaydi.
    it("davomiyligi noma'lum bobda siljish tekshirilmaydi", async () => {
      assets = [{ order: 0, durationSeconds: null }];

      await expect(
        service.put(BOOK, { rows: [row({ audioOffsetSec: 99999 })] }),
      ).resolves.toBeDefined();
    });

    // Audio bog'lanmagan qatorda siljish ma'nosiz.
    it('audio bog‘lanmagan qatorda siljish tozalanadi', async () => {
      await service.put(BOOK, {
        rows: [row({ audioChapterOrder: null, audioOffsetSec: 42 })],
      });

      expect(upserts[0].rows[0]).toMatchObject({
        audioChapterOrder: null,
        audioOffsetSec: null,
      });
    });

    // Adminning terish xatosi jimgina qabul qilinib, keyin hamma
    // joyda tashlab yuborilardi.
    it('mundarija chegarasidan chiqqan tocIndex 400', async () => {
      await expect(service.put(BOOK, { rows: [row({ tocIndex: 99 })] })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("mundarijasi yo'q kitobda tocIndex cheklanmaydi", async () => {
      editionRepo.findOne.mockResolvedValue(null);

      await expect(service.put(BOOK, { rows: [row({ tocIndex: 99 })] })).resolves.toBeDefined();
    });

    // Ikki admin bir vaqtda saqlasa, ikkalasi ham N ni o'qib N+1
    // yozardi va ikkinchi saqlash klient uchun ko'rinmay qolardi.
    it('saqlash tranzaksiya va qulf ostida', async () => {
      await service.put(BOOK, { rows: [row()] });

      expect(transaction).toHaveBeenCalledTimes(1);
      expect(txManager.findOne.mock.calls[0][1]).toMatchObject({
        lock: { mode: 'pessimistic_write' },
      });
    });

    it('siljish berilmasa 0 bo‘ladi', async () => {
      await service.put(BOOK, { rows: [row({ audioOffsetSec: undefined })] });

      expect(upserts[0].rows[0].audioOffsetSec).toBe(0);
    });
  });

  describe('syncMap', () => {
    it("moslik yo'q — bo'sh points (ilova blokni yashiradi)", async () => {
      await expect(service.syncMap(BOOK)).resolves.toEqual({ version: 0, points: [] });
    });

    it('faqat audio bog‘langan qatorlar nuqtaga aylanadi', async () => {
      saved = {
        version: 3,
        rows: [row({ tocIndex: 0 }), row({ tocIndex: 1, audioChapterOrder: null })],
      };

      const result = await service.syncMap(BOOK);

      expect(result.points).toHaveLength(1);
      expect(result.version).toBe(3);
    });

    // BACKEND_API.md §3.19: `audioChapter` 0 dan — `/content` dagi
    // `order` va progressdagi `chapterIndex` bilan bir xil.
    it('audioChapter 0 dan sanaladi', async () => {
      saved = {
        version: 1,
        rows: [
          row({
            tocIndex: 1,
            anchor: "Uzoq yo'l boshi Erta…",
            audioChapterOrder: 1,
            audioOffsetSec: 492,
          }),
        ],
      };

      const [point] = (await service.syncMap(BOOK)).points;

      expect(point).toMatchObject({ audioChapter: 1, audioSeconds: 492, ebookPercent: 5.6 });
    });

    // Mundarija qayta yaratilgan bo'lishi mumkin: faqat `tocIndex` ga
    // ishonilsa, bitta nuqtada `ebookAnchor` eski bobni, `ebookPercent`
    // esa yangi bobni ko'rsatib turardi.
    it('bob siljisa anchor bo‘yicha topiladi', async () => {
      saved = { version: 1, rows: [row({ tocIndex: 0, anchor: "Bog'dagi suhbat…" })] };

      expect((await service.syncMap(BOOK)).points[0].ebookPercent).toBe(21.8);
    });

    it('mundarijadan yo‘qolgan bob nuqta bermaydi', async () => {
      saved = { version: 1, rows: [row({ anchor: 'butunlay boshqa matn' })] };

      expect((await service.syncMap(BOOK)).points).toEqual([]);
    });

    // Klient joriy pozitsiyadan oldingi oxirgi nuqtani qidiradi.
    it('nuqtalar bob va soniya bo‘yicha tartiblanadi', async () => {
      saved = {
        version: 1,
        rows: [
          row({
            tocIndex: 2,
            anchor: "Bog'dagi suhbat…",
            audioChapterOrder: 1,
            audioOffsetSec: 10,
          }),
          row({ tocIndex: 0, audioChapterOrder: 0, audioOffsetSec: 5 }),
          row({
            tocIndex: 1,
            anchor: "Uzoq yo'l boshi Erta…",
            audioChapterOrder: 0,
            audioOffsetSec: 1,
          }),
        ],
      };

      const points = (await service.syncMap(BOOK)).points;

      expect(points.map((p) => [p.audioChapter, p.audioSeconds])).toEqual([
        [0, 1],
        [0, 5],
        [1, 10],
      ]);
    });

    it('nashr qilinmagan kitob 404', async () => {
      bookRepo.findOne.mockResolvedValue(null);
      await expect(service.syncMap(BOOK)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // Kitob sahifasi ulashilgan havoladan (`/book/<slug>`) ochiladi va
  // ilova o'sha identifikatorni qolgan so'rovlarga ham uzatadi.
  describe('slug bilan murojaat', () => {
    it('slug UUID emas deb rad etilmaydi', async () => {
      await service.syncMap('binafsha-shulasi');

      expect(bookRepo.findOne.mock.calls[0][0].where).toMatchObject({
        slug: 'binafsha-shulasi',
      });
    });

    it('UUID id sifatida qidiriladi', async () => {
      await service.syncMap(BOOK.toUpperCase());

      expect(bookRepo.findOne.mock.calls[0][0].where).toMatchObject({ id: BOOK });
    });
  });

  describe('listEbookChapters', () => {
    it('mundarija bandlari va bosma bet qaytadi', async () => {
      saved = {
        version: 1,
        rows: [row({ tocIndex: 1, anchor: "Uzoq yo'l boshi Erta…", printPage: 14 })],
      };

      const items = await service.listEbookChapters(BOOK);

      expect(items).toHaveLength(3);
      expect(items[1]).toMatchObject({ order: 1, title: "Uzoq yo'l", printPage: 14 });
    });

    it('moslik yo‘q bandda printPage null', async () => {
      const items = await service.listEbookChapters(BOOK);

      expect(items.every((item) => item.printPage === null)).toBe(true);
    });

    it("mundarijasiz kitobda bo'sh ro'yxat", async () => {
      editionRepo.findOne.mockResolvedValue(null);

      await expect(service.listEbookChapters(BOOK)).resolves.toEqual([]);
    });

    it('nashr qilinmagan kitob 404', async () => {
      bookRepo.findOne.mockResolvedValue(null);
      await expect(service.listEbookChapters(BOOK)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // "Tez orada" e-kitobning nashri ommaviy javobdan allaqachon olib
  // tashlanadi; mundarija shu yerdan sizib chiqsa, `toc[].anchor` hali
  // chiqmagan kitob matnining parchalarini ochib qo'yardi.
  describe('"Tez orada" e-kitob', () => {
    beforeEach(() => {
      projection.comingSoonFormats.mockResolvedValue([BookFormat.EBOOK]);
    });

    it('mundarija berilmaydi', async () => {
      await expect(service.listEbookChapters(BOOK)).resolves.toEqual([]);
    });

    it("mundarija umuman o'qilmaydi", async () => {
      await service.listEbookChapters(BOOK);

      expect(editionRepo.findOne).not.toHaveBeenCalled();
    });

    // Sinxron ikkala formatni talab qiladi.
    // `version: 0` — "xarita yo'q" bilan bir xil: aks holda format
    // keyin ochilganda raqam o'zgarmasdi va bo'sh javobni keshlagan
    // klient "Sinxron" blokini abadiy yashirib yurardi.
    it("sync-map bo'sh va version 0 qaytadi", async () => {
      saved = { version: 4, rows: [row()] };

      await expect(service.syncMap(BOOK)).resolves.toEqual({ version: 0, points: [] });
    });

    it('tayyor kitobda mundarija beriladi', async () => {
      projection.comingSoonFormats.mockResolvedValue([]);

      await expect(service.listEbookChapters(BOOK)).resolves.toHaveLength(3);
    });
  });
});
