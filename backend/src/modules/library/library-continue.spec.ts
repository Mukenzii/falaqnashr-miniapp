import { IsNull, LessThan, Repository } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { SavedBook } from './saved-book.entity';
import { Bookmark } from './bookmark.entity';
import { ReadingProgress } from './reading-progress.entity';
import { LibraryService } from './library.service';
import { ProgressRules } from './progress-rules';

/** `GET /library/continue` — §3.18 boyitilgan javobi. */
describe('LibraryService.continueReading', () => {
  const USER = 'u1';
  const BOOK = 'b1';

  let progressFindOne: jest.Mock;
  let progressFind: jest.Mock;
  let assetFind: jest.Mock;
  let service: LibraryService;

  const book = (pageCount: number | null = 507): Book =>
    ({
      id: BOOK,
      title: { uz: 'Kitob' },
      editions: [
        { format: BookFormat.EBOOK, pageCount },
        { format: BookFormat.AUDIO, durationSeconds: 1000 },
      ],
    }) as unknown as Book;

  const progress = (over: Partial<ReadingProgress> = {}): ReadingProgress =>
    ({
      bookId: BOOK,
      format: BookFormat.EBOOK,
      position: 259,
      percent: 51,
      chapterIndex: null,
      printPage: 259,
      finishedAt: null,
      updatedAt: new Date('2026-10-14T20:41:00Z'),
      book: book(),
      ...over,
    }) as ReadingProgress;

  /** 100 + 200 + 700 = 1000 sekund. */
  const chapters = () =>
    assetFind.mockResolvedValue(
      [
        { order: 0, durationSeconds: 100 },
        { order: 1, durationSeconds: 200 },
        { order: 2, durationSeconds: 700 },
      ].map((r) => ({ ...r, kind: AssetKind.CONTENT })),
    );

  beforeEach(() => {
    jest.resetAllMocks();
    progressFindOne = jest.fn();
    progressFind = jest.fn().mockResolvedValue([]);
    assetFind = jest.fn().mockResolvedValue([]);

    service = new LibraryService(
      {} as Repository<SavedBook>,
      { findOne: progressFindOne, find: progressFind } as unknown as Repository<ReadingProgress>,
      {} as Repository<Bookmark>,
      {} as Repository<Book>,
      { find: assetFind } as unknown as Repository<EncryptedAsset>,
      {} as ProgressRules,
      {} as never,
    );
  });

  it("progressi yo'q bo'lsa null", async () => {
    progressFindOne.mockResolvedValue(null);

    expect(await service.continueReading(USER)).toBeNull();
  });

  // Tugatilgan yozuv so'rovning o'zida chiqarib tashlanadi — keyin
  // filtrlansa, `?format=` da bitta tugatilgan kitob butun kartani
  // o'chirib qo'yardi.
  it("so'rov faqat tugatilmagan yozuvni oladi", async () => {
    progressFindOne.mockResolvedValue(null);

    await service.continueReading(USER);

    expect(progressFindOne.mock.calls[0][0].where).toMatchObject({
      userId: USER,
      percent: LessThan(100),
    });
  });

  it("kitob soft-delete qilingan bo'lsa null (500 emas)", async () => {
    // Soft-delete kaskad emas: progress qatori qoladi, bog'lanish `null`.
    progressFindOne.mockResolvedValue(progress({ book: null as never }));

    expect(await service.continueReading(USER)).toBeNull();
  });

  describe('mavjud shakl buzilmaydi', () => {
    it('book va progress avvalgi joyida qoladi', async () => {
      const p = progress();
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);

      const result = await service.continueReading(USER);

      // v1 ilova aynan shu ikki maydonni o'qiydi.
      expect(result!.book.id).toBe(BOOK);
      expect(result!.progress).toMatchObject({
        bookId: BOOK,
        format: BookFormat.EBOOK,
        position: 259,
        percent: 51,
      });
    });

    it("kitob editions bilan yuklanadi (ilova qo'shimcha so'rov qilmasin)", async () => {
      progressFindOne.mockResolvedValue(progress());
      progressFind.mockResolvedValue([progress()]);

      await service.continueReading(USER);

      expect(progressFindOne.mock.calls[0][0].relations).toEqual({
        book: { authors: true, editions: true },
      });
    });
  });

  describe('tugatilgan kitob (#27)', () => {
    it("`finishedAt` bor yozuv so'rovdan chiqarib tashlanadi", async () => {
      // Kitob **100% da emas**, `BOOK_FINISHED` chegarasida (95%)
      // tugatilgan hisoblanadi: `finishedAt` qo'yiladi, `percent` esa
      // 95–99 bo'lib qoladi. Faqat `percent < 100` ga qarasak,
      // tugatilgan kitob "davom ettirish" kartasida turardi.
      progressFindOne.mockResolvedValue(null);

      await service.continueReading(USER);

      expect(progressFindOne.mock.calls[0][0].where).toMatchObject({
        finishedAt: IsNull(),
      });
    });
  });

  describe('format filtri', () => {
    it("berilsa so'rovga qo'shiladi", async () => {
      progressFindOne.mockResolvedValue(null);

      await service.continueReading(USER, BookFormat.AUDIO);

      expect(progressFindOne.mock.calls[0][0].where).toEqual({
        userId: USER,
        percent: LessThan(100),
        finishedAt: IsNull(),
        book: { status: BookStatus.PUBLISHED },
        format: BookFormat.AUDIO,
      });
    });

    it("berilmasa format bo'yicha cheklanmaydi", async () => {
      progressFindOne.mockResolvedValue(null);

      await service.continueReading(USER);

      expect(progressFindOne.mock.calls[0][0].where).toEqual({
        userId: USER,
        percent: LessThan(100),
        finishedAt: IsNull(),
        book: { status: BookStatus.PUBLISHED },
      });
    });
  });

  // `upsertProgress` bookId'ni tekshirmaydi: istalgan foydalanuvchi
  // qoralama kitobga progress yozib, uni shu yerdan mundarijasi bilan
  // o'qib olardi.
  describe('nashr qilinmagan kitob', () => {
    it("so'rovda PUBLISHED filtri bor", async () => {
      progressFindOne.mockResolvedValue(null);

      await service.continueReading(USER);

      expect(progressFindOne.mock.calls[0][0].where).toMatchObject({
        book: { status: BookStatus.PUBLISHED },
      });
    });

    it('mundarija javobga tushmaydi', async () => {
      const p = progress({});
      p.book.editions = [{ format: BookFormat.EBOOK, toc: [{ anchor: 'matn' }] }] as never;
      progressFindOne.mockResolvedValue(p);

      const result = await service.continueReading(USER);

      expect(result?.book.editions[0].toc).toBeNull();
    });
  });

  describe("EBOOK qo'shimchalari", () => {
    it('qolgan daqiqa sahifalar sonidan hisoblanadi', async () => {
      const p = progress({ percent: 50 });
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);

      const { ebookProgress } = (await service.continueReading(USER))!;

      // 507 bet × 1.2 daqiqa × 50% qolgan = 304.2 → 305
      expect(ebookProgress).toMatchObject({
        printPageTotal: 507,
        remainingMinutes: 305,
        remainingSeconds: null,
        completedChapters: [],
      });
    });

    it("sahifalar soni noma'lum bo'lsa null", async () => {
      const p = progress({ book: book(null) });
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);

      const { ebookProgress } = (await service.continueReading(USER))!;

      expect(ebookProgress!.remainingMinutes).toBeNull();
      expect(ebookProgress!.printPageTotal).toBeNull();
    });
  });

  describe("AUDIO qo'shimchalari", () => {
    const audio = (over: Partial<ReadingProgress> = {}) =>
      progress({ format: BookFormat.AUDIO, chapterIndex: 1, position: 50, percent: 15, ...over });

    it("qolgan vaqt joriy bob qoldig'i + keyingi boblar", async () => {
      const p = audio();
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);
      chapters();

      const { audioProgress } = (await service.continueReading(USER))!;

      // 2-bob: 200 − 50 = 150 qoldi, keyin 3-bob 700 → 850s = 15 daqiqa
      expect(audioProgress).toMatchObject({
        remainingSeconds: 850,
        remainingMinutes: 15,
        chapterDurationSeconds: 200,
        printPageTotal: null,
      });
    });

    it("oxirgi bobda keyingi boblar qo'shilmaydi", async () => {
      const p = audio({ chapterIndex: 2, position: 700 });
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);
      chapters();

      const { audioProgress } = (await service.continueReading(USER))!;

      expect(audioProgress!.remainingSeconds).toBe(0);
    });

    it("chapterIndex bo'lmasa qolgan vaqt taxmin qilinmaydi", async () => {
      const p = audio({ chapterIndex: null });
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);
      chapters();

      const { audioProgress } = (await service.continueReading(USER))!;

      expect(audioProgress!.remainingSeconds).toBeNull();
      expect(audioProgress!.remainingMinutes).toBeNull();
      expect(audioProgress!.completedChapters).toEqual([]);
    });

    // Bob tugatilganini aniqlaydigan jurnal 5-bosqichda paydo bo'ladi;
    // ungacha taxmin qilish ilovada yolg'on "Tinglangan ✓" chiqarardi.
    it("completedChapters hozircha doim bo'sh", async () => {
      const p = audio({ chapterIndex: 2 });
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);
      chapters();

      const { audioProgress } = (await service.continueReading(USER))!;

      expect(audioProgress!.completedChapters).toEqual([]);
    });

    it("kitobda yo'q bob uchun ham yiqilmaydi", async () => {
      const p = audio({ chapterIndex: 999 });
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);
      chapters();

      const { audioProgress } = (await service.continueReading(USER))!;

      expect(audioProgress!.remainingSeconds).toBeNull();
      expect(audioProgress!.chapterDurationSeconds).toBeNull();
    });
  });

  describe('ikkala format', () => {
    it('ikkalasi ham qaytadi, lastFormat oxirgi ochilgani', async () => {
      const ebook = progress({ format: BookFormat.EBOOK, percent: 51 });
      const audioP = progress({
        format: BookFormat.AUDIO,
        chapterIndex: 0,
        position: 10,
        percent: 1,
      });
      progressFindOne.mockResolvedValue(audioP);
      progressFind.mockResolvedValue([ebook, audioP]);
      chapters();

      const result = (await service.continueReading(USER))!;

      expect(result.lastFormat).toBe(BookFormat.AUDIO);
      expect(result.lastOpenedAt).toEqual(audioP.updatedAt);
      expect(result.ebookProgress!.percent).toBe(51);
      expect(result.audioProgress!.percent).toBe(1);
    });

    it("faqat bitta format bo'lsa ikkinchisi null", async () => {
      const p = progress();
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);

      const result = (await service.continueReading(USER))!;

      expect(result.ebookProgress).not.toBeNull();
      expect(result.audioProgress).toBeNull();
    });

    it("audio progressi bo'lmasa boblar umuman so'ralmaydi", async () => {
      const p = progress();
      progressFindOne.mockResolvedValue(p);
      progressFind.mockResolvedValue([p]);

      await service.continueReading(USER);

      expect(assetFind).not.toHaveBeenCalled();
    });
  });
});
