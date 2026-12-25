import { Repository } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { SavedBook } from './saved-book.entity';
import { Bookmark } from './bookmark.entity';
import { ReadingProgress } from './reading-progress.entity';
import { LibraryService } from './library.service';
import { ProgressRules } from './progress-rules';
import { UpsertProgressDto } from './dto/library.dto';

/**
 * `PUT /books/:id/progress` yozuv semantikasi (§3.18) — oflayn tartiblash,
 * server hisoblagan AUDIO foizi va o'chmaydigan `finishedAt`.
 */
describe('LibraryService — progress yozuvi', () => {
  const USER = 'u1';
  const BOOK = 'b1';

  let stored: ReadingProgress | null;
  let saved: ReadingProgress | undefined;
  let assetFind: jest.Mock;
  let service: LibraryService;

  /**
   * Nisbiy vaqt: `MAX_OFFLINE_AGE_MS` (7 kun) oynasi bugundan
   * hisoblanadi, ya'ni qat'iy sana yozilsa test bir hafta
   * o'tgach o'z-o'zidan qizarib qolardi.
   */
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

  const dto = (over: Partial<UpsertProgressDto> = {}): UpsertProgressDto =>
    Object.assign(new UpsertProgressDto(), {
      format: BookFormat.EBOOK,
      position: 100,
      percent: 50,
      ...over,
    });

  /** Audio boblari: 100 + 200 + 700 = 1000 sekund. */
  const chapters = (
    rows: { order: number; durationSeconds: number | null }[] = [
      { order: 0, durationSeconds: 100 },
      { order: 1, durationSeconds: 200 },
      { order: 2, durationSeconds: 700 },
    ],
  ) => assetFind.mockResolvedValue(rows.map((r) => ({ ...r, kind: AssetKind.CONTENT })));

  beforeEach(() => {
    jest.resetAllMocks();
    stored = null;
    saved = undefined;
    assetFind = jest.fn().mockResolvedValue([]);

    const progressRepo = {
      findOne: async () => stored,
      // TypeORM yangi yozuvda ustunlarni `null` bilan yaratadi. Shusiz
      // `toBeUndefined()` kod maydonga umuman tegmaganda ham o'tardi.
      create: (row: Partial<ReadingProgress>) =>
        ({
          finishedAt: null,
          chapterIndex: null,
          printPage: null,
          deviceId: null,
          ...row,
        }) as ReadingProgress,
      save: async (row: ReadingProgress) => {
        saved = row;
        return row;
      },
      count: jest.fn(),
    } as unknown as Repository<ReadingProgress>;

    service = new LibraryService(
      {} as Repository<SavedBook>,
      progressRepo,
      {} as Repository<Bookmark>,
      {} as Repository<Book>,
      { find: assetFind } as unknown as Repository<EncryptedAsset>,
      {
        completionPercent: async () => 95,
        maxClockSkewMinutes: async () => 5,
      } as unknown as ProgressRules,
      {} as never,
    );
  });

  describe('oflayn tartiblash (clientUpdatedAt)', () => {
    it("eskiroq yozuv saqlanmaydi, javob joriy progress bo'ladi", async () => {
      stored = {
        userId: USER,
        bookId: BOOK,
        format: BookFormat.EBOOK,
        position: 500,
        percent: 80,
        clientUpdatedAt: hoursAgo(3),
      } as ReadingProgress;

      const result = await service.upsertProgress(
        USER,
        BOOK,
        dto({ position: 10, percent: 5, clientUpdatedAt: hoursAgo(6).toISOString() }),
      );

      expect(saved).toBeUndefined();
      expect(result.percent).toBe(80);
      expect(result.position).toBe(500);
    });

    it('yangiroq yozuv saqlanadi', async () => {
      stored = {
        position: 500,
        percent: 80,
        clientUpdatedAt: new Date('2026-10-20T09:00:00Z'),
      } as ReadingProgress;

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ position: 600, percent: 85, clientUpdatedAt: '2026-10-20T12:00:00Z' }),
      );

      expect(saved?.percent).toBe(85);
    });

    it('soati oldinda ketgan qurilma vaqti qabul qilinmaydi', async () => {
      const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      await service.upsertProgress(USER, BOOK, dto({ clientUpdatedAt: future }));

      // Server vaqti olinadi — aks holda bu qurilma boshqalarni doim bosardi.
      expect(saved!.clientUpdatedAt!.getTime()).toBeLessThan(Date.now() + 60_000);
    });

    it('clientUpdatedAt berilmasa server vaqti yoziladi', async () => {
      await service.upsertProgress(USER, BOOK, dto());

      expect(saved?.clientUpdatedAt).toBeInstanceOf(Date);
    });
  });

  describe('AUDIO foizini server hisoblaydi', () => {
    it('oldingi boblar + joriy pozitsiya', async () => {
      chapters();

      // 2-bob (0+1 = 300s) + 200s = 500 / 1000 = 50%
      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 2, position: 200, percent: 28 }),
      );

      expect(saved?.percent).toBe(50);
    });

    it('ilova yuborgan bob foiziga tayanilmaydi', async () => {
      chapters();

      // Ilova 1-bobning 95% ini yuboradi — bu butun kitob emas.
      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 0, position: 95, percent: 95 }),
      );

      expect(saved?.percent).toBe(9.5);
      expect(saved?.finishedAt).toBeFalsy();
    });

    it("o'nlik aniqlik saqlanadi", async () => {
      chapters([{ order: 0, durationSeconds: 3 }]);

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 0, position: 1, percent: 33 }),
      );

      expect(saved?.percent).toBe(33.33);
    });

    it("davomiyligi noma'lum boblar 0 deb olinadi", async () => {
      chapters([
        { order: 0, durationSeconds: null },
        { order: 1, durationSeconds: 100 },
      ]);

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 1, position: 50, percent: 1 }),
      );

      expect(saved?.percent).toBe(50);
    });

    it("bob yo'q bo'lsa ilova qiymati olinadi, lekin tugatilmaydi", async () => {
      assetFind.mockResolvedValue([]);

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 0, position: 10, percent: 100 }),
      );

      expect(saved?.percent).toBe(100);
      expect(saved?.finishedAt).toBeFalsy();
    });

    it('yagona bobni oxirigacha tinglash 100% beradi', async () => {
      chapters([{ order: 0, durationSeconds: 100 }]);

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 0, position: 100, percent: 100 }),
      );

      expect(saved?.percent).toBe(100);
    });

    it('EBOOK foizi ilovadan olinadi (u butun kitobni biladi)', async () => {
      await service.upsertProgress(USER, BOOK, dto({ format: BookFormat.EBOOK, percent: 51.5 }));

      expect(saved?.percent).toBe(51.5);
      expect(assetFind).not.toHaveBeenCalled();
    });
  });

  describe('soxta bob raqami', () => {
    // Security review (2026-10-24): mavjud bo'lmagan katta raqam "oldingi
    // boblar" yig'indisini jamiga tenglashtirib, foizni 100 qilardi va
    // `finishedAt` ni abadiy qo'yib yuborardi — kitobni ochmasdan ham.
    it("kitobda yo'q bob 100% bermaydi va tugatilgan qilmaydi", async () => {
      chapters();

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 999999, position: 0, percent: 0 }),
      );

      expect(saved?.percent).toBe(0);
      expect(saved?.finishedAt).toBeFalsy();
    });

    it('pozitsiya bob davomiyligidan oshsa kesiladi', async () => {
      chapters();

      // 1-bob 100s, lekin 10 000s "tinglandi" deb yuborilyapti.
      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 0, position: 10_000, percent: 99 }),
      );

      expect(saved?.percent).toBe(10);
      expect(saved?.finishedAt).toBeFalsy();
    });

    it("boblar orasida bo'shliq bo'lsa ham to'g'ri ishlaydi", async () => {
      // 2-bob o'chirilgan: order 0, 2, 3 qolgan (order massiv indeksi emas).
      chapters([
        { order: 0, durationSeconds: 100 },
        { order: 2, durationSeconds: 300 },
        { order: 3, durationSeconds: 600 },
      ]);

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 2, position: 300, percent: 1 }),
      );

      expect(saved?.percent).toBe(40);
    });
  });

  describe('finishedAt', () => {
    it("chegaraga yetganda qo'yiladi", async () => {
      await service.upsertProgress(USER, BOOK, dto({ percent: 95 }));

      expect(saved?.finishedAt).toBeInstanceOf(Date);
    });

    it("chegaradan past bo'lsa qo'yilmaydi", async () => {
      await service.upsertProgress(USER, BOOK, dto({ percent: 94.99 }));

      expect(saved?.finishedAt).toBeFalsy();
    });

    it("qayta o'qishda o'chmaydi", async () => {
      const first = new Date('2026-01-01T00:00:00Z');
      stored = { percent: 100, finishedAt: first } as ReadingProgress;

      await service.upsertProgress(USER, BOOK, dto({ percent: 3 }));

      expect(saved?.finishedAt).toBe(first);
      expect(saved?.percent).toBe(3);
    });

    it("ko'p bobli AUDIO da chapterIndex kelmasa qo'yilmaydi", async () => {
      // Eski ilova bob foizini yuboradi: 1-bobning 97% i kitob emas.
      chapters();

      await service.upsertProgress(USER, BOOK, dto({ format: BookFormat.AUDIO, percent: 97 }));

      expect(saved?.percent).toBe(97);
      expect(saved?.finishedAt).toBeFalsy();
    });

    // §3.18 cheklovni ataylab "ko'p bobli" audio bilan chegaralaydi: bitta
    // fayldan iborat kitobda ilova yuborgan foiz butun kitob foizi.
    it('bitta bobli AUDIO chapterIndex siz ham tugatiladi', async () => {
      chapters([{ order: 0, durationSeconds: 3600 }]);

      await service.upsertProgress(USER, BOOK, dto({ format: BookFormat.AUDIO, percent: 100 }));

      expect(saved?.finishedAt).toBeInstanceOf(Date);
    });

    it("boblar ro'yxati bo'sh bo'lsa tugatilmaydi (tuzilma noma'lum)", async () => {
      assetFind.mockResolvedValue([]);

      await service.upsertProgress(USER, BOOK, dto({ format: BookFormat.AUDIO, percent: 100 }));

      expect(saved?.finishedAt).toBeFalsy();
    });

    it('chapterIndex bilan AUDIO tugatilishi mumkin', async () => {
      chapters([{ order: 0, durationSeconds: 100 }]);

      await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.AUDIO, chapterIndex: 0, position: 100, percent: 100 }),
      );

      expect(saved?.finishedAt).toBeInstanceOf(Date);
    });
  });

  describe('yangi maydonlar', () => {
    it('chapterIndex va printPage saqlanadi', async () => {
      await service.upsertProgress(USER, BOOK, dto({ chapterIndex: 3, printPage: 259 }));

      expect(saved).toMatchObject({ chapterIndex: 3, printPage: 259 });
    });

    it("berilmagan maydon eski qiymatni o'chirmaydi", async () => {
      stored = { chapterIndex: 7, printPage: 300, deviceId: 'd-eski' } as ReadingProgress;

      await service.upsertProgress(USER, BOOK, dto());

      expect(saved).toMatchObject({ chapterIndex: 7, printPage: 300, deviceId: 'd-eski' });
    });

    it('deviceId yangilanadi', async () => {
      await service.upsertProgress(USER, BOOK, dto({ deviceId: 'd-1' }));

      expect(saved?.deviceId).toBe('d-1');
    });

    it("eski ilovaning so'rovi avvalgidek ishlaydi", async () => {
      const result = await service.upsertProgress(
        USER,
        BOOK,
        dto({ format: BookFormat.EBOOK, position: 259, percent: 51 }),
      );

      expect(result).toMatchObject({ position: 259, percent: 51, format: BookFormat.EBOOK });
    });
  });
});
