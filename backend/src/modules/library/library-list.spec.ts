import { Repository } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { SavedBook } from './saved-book.entity';
import { Bookmark } from './bookmark.entity';
import { ReadingProgress } from './reading-progress.entity';
import { LibraryService } from './library.service';
import { ProgressRules } from './progress-rules';
import { BookProgressStatus, LibrarySort, LibraryTab } from './dto/library.dto';
import { PaginationDto } from '@common/dto';

/** Kutubxona ro'yxati: tablar, tartib va `myProgress` (§3.20). */
describe("LibraryService — kutubxona ro'yxati", () => {
  const USER = 'u1';

  let progressFind: jest.Mock;
  let assetFind: jest.Mock;
  let bookFind: jest.Mock;
  let query: jest.Mock;
  let service: LibraryService;

  const book = (id: string, over: Partial<Book> = {}): Book =>
    ({
      id,
      title: { uz: 'Kitob ' + id },
      status: BookStatus.PUBLISHED,
      editions: [{ format: BookFormat.EBOOK, pageCount: 100, toc: null }],
      ...over,
    }) as unknown as Book;

  const progress = (over: Partial<ReadingProgress> = {}): ReadingProgress =>
    ({
      bookId: 'b1',
      format: BookFormat.EBOOK,
      position: 10,
      percent: 40,
      chapterIndex: null,
      finishedAt: null,
      updatedAt: new Date('2026-10-20T10:00:00Z'),
      ...over,
    }) as ReadingProgress;

  const pagination = (over: Partial<PaginationDto> = {}) =>
    Object.assign(new PaginationDto(), over);

  /** Birinchi so'rov — sahifa, ikkinchisi — jami. */
  const sqlReturns = (bookIds: string[], total = bookIds.length) =>
    query.mockImplementation(async (sql: string) =>
      sql.includes('COUNT(*)') ? [{ total }] : bookIds.map((id) => ({ book_id: id })),
    );

  beforeEach(() => {
    jest.resetAllMocks();
    progressFind = jest.fn().mockResolvedValue([]);
    assetFind = jest.fn().mockResolvedValue([]);
    bookFind = jest.fn().mockResolvedValue([]);
    query = jest.fn().mockResolvedValue([]);

    service = new LibraryService(
      {} as Repository<SavedBook>,
      { find: progressFind } as unknown as Repository<ReadingProgress>,
      {} as Repository<Bookmark>,
      { find: bookFind } as unknown as Repository<Book>,
      { find: assetFind } as unknown as Repository<EncryptedAsset>,
      {} as ProgressRules,
      { query } as never,
    );
  });

  describe('tablar', () => {
    it("FINISHED tugatilgan vaqt bo'yicha o'qiydi", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.FINISHED, pagination());

      const sql = query.mock.calls[0][0] as string;
      expect(sql).toContain('"finishedAt" IS NOT NULL');
      expect(sql).toContain('"finishedAt" AS ts');
      // Faqat shu manba — saqlangan/sotib olingan aralashmasin.
      expect(sql).not.toContain('saved_books');
    });

    it('AUDIO "Barchasi" to\'plamini audio nashri borlar bilan cheklaydi', async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.AUDIO, pagination());

      const sql = query.mock.calls[0][0] as string;
      expect(sql).toContain('saved_books');
      expect(sql).toContain('book_editions');
      expect(sql).toContain("format = 'AUDIO'");
    });

    it("boshqa tablarda audio sharti qo'shilmaydi", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.ALL, pagination());

      expect(query.mock.calls[0][0]).not.toContain('book_editions');
    });

    // Code review (2026-10-24): `reading` manbasi `percent < 100` bilan
    // cheklangani uchun oxirigacha o'qilgan kitob "Barchasi" dan g'oyib
    // bo'lardi — tugatganlik mukofoti sifatida.
    it("ALL tugatilganlarni ham qamraydi (FINISHED ning ustto'plami)", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.ALL, pagination());

      expect(query.mock.calls[0][0]).toContain('"finishedAt" IS NOT NULL');
    });

    // Mobil E2E (2026-11-05, #27): tugatilgan kitob "Hozir o'qilyapti"
    // da turib qolardi. Sababi — kitob **100% da emas**,
    // `BOOK_FINISHED` chegarasida (95%) tugatilgan hisoblanadi: ya'ni
    // `finishedAt` qo'yiladi, `percent` esa 95–99 bo'lib qoladi.
    it('NOW_READING tugatilgan kitobni chiqarib tashlaydi', async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.NOW_READING, pagination());

      const sql = query.mock.calls[0][0] as string;
      expect(sql).toContain('percent < 100');
      expect(sql).toContain('"finishedAt" IS NULL');
    });

    it("FINISHED tabi tegilmaydi (tugatilganlar o'z joyida)", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.FINISHED, pagination());

      expect(query.mock.calls[0][0]).toContain('"finishedAt" IS NOT NULL');
    });

    it("o'chirilgan kitoblar ro'yxatdan ham, sanoqdan ham chiqadi", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.ALL, pagination());

      for (const call of query.mock.calls) {
        expect(call[0]).toContain('b."deleted_at" IS NULL');
      }
    });
  });

  describe('tartib', () => {
    it.each([
      [LibrarySort.RECENT, 'g.ts DESC'],
      [LibrarySort.TITLE, "b.title->>'uz' ASC"],
      [LibrarySort.PROGRESS, 'COALESCE(p.pct, 0) DESC'],
    ])('%s → %s', async (sort, expected) => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.ALL, pagination(), sort);

      expect(query.mock.calls[0][0]).toContain(expected);
    });

    it("standart tartib — so'nggi faollik", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.ALL, pagination());

      expect(query.mock.calls[0][0]).toContain('g.ts DESC');
    });

    // Teng qiymatli qatorlar sahifalar orasida o'rin almashsa, bitta
    // kitob ikki marta chiqib, boshqasi umuman tushib qolardi.
    it.each([LibrarySort.RECENT, LibrarySort.TITLE, LibrarySort.PROGRESS])(
      '%s da unikal ikkinchi kalit bor',
      async (sort) => {
        sqlReturns([]);

        await service.list(USER, LibraryTab.ALL, pagination(), sort);

        expect(query.mock.calls[0][0]).toContain('g.book_id ASC');
      },
    );

    it("progress tartibi ko'rsatiladigan foiz bilan bir xil manbadan", async () => {
      sqlReturns([]);

      await service.list(USER, LibraryTab.ALL, pagination(), LibrarySort.PROGRESS);

      const sql = query.mock.calls[0][0] as string;
      // `MAX(percent)` emas, eng so'nggi yozuv: ikki formatli kitob 90%
      // bo'yicha turib, kartada 5% ko'rsatilardi.
      expect(sql).not.toContain('SELECT MAX(percent)');
      expect(sql).toContain('SELECT percent AS pct');
      expect(sql).toContain('ORDER BY rp."updated_at" DESC LIMIT 1');
    });
  });

  describe('myProgress', () => {
    const listOne = async (rows: ReadingProgress[], b: Book = book('b1')) => {
      sqlReturns(['b1']);
      bookFind.mockResolvedValue([b]);
      progressFind.mockResolvedValue(rows);
      const result = await service.list(USER, LibraryTab.ALL, pagination());
      return (result.items[0] as Book & { myProgress: any }).myProgress;
    };

    it("progressi yo'q kitob — Boshlanmagan", async () => {
      const mp = await listOne([]);

      expect(mp).toMatchObject({
        percent: 0,
        status: BookProgressStatus.NOT_STARTED,
        lastFormat: null,
        lastOpenedAt: null,
      });
    });

    it('boshlangan kitob — IN_PROGRESS', async () => {
      const mp = await listOne([progress({ percent: 40 })]);

      expect(mp).toMatchObject({
        percent: 40,
        status: BookProgressStatus.IN_PROGRESS,
        lastFormat: BookFormat.EBOOK,
      });
    });

    /**
     * Mobil feedback #27: ilgari bir marta tugatilgan kitob abadiy
     * `FINISHED` qolardi, natijada qayta o'qilayotgan kitob "Hozir
     * o'qilyapti" tabida `FINISHED` bo'lib ko'rinar va ilova uni shu
     * tabdan chiqarib tashlardi — kitob yo'qolib qolardi.
     */
    it("qayta o'qish `IN_PROGRESS` ga qaytaradi", async () => {
      const mp = await listOne([progress({ percent: 3, finishedAt: new Date() })]);

      expect(mp.status).toBe(BookProgressStatus.IN_PROGRESS);
      expect(mp.percent).toBe(3);
    });

    it('tugatilgan va oxirida turgan kitob FINISHED qoladi', async () => {
      const mp = await listOne([progress({ percent: 100, finishedAt: new Date() })]);

      expect(mp.status).toBe(BookProgressStatus.FINISHED);
    });

    it('tugatilgan, lekin boshiga qaytgan kitob ham FINISHED', async () => {
      // Foiz nolga tushgan — bu qayta o'qish emas, hali boshlanmagan.
      const mp = await listOne([progress({ percent: 0, finishedAt: new Date() })]);

      expect(mp.status).toBe(BookProgressStatus.FINISHED);
    });

    /**
     * Qator tartibiga bog'liq bo'lmasligi kerak: "Hozir o'qilyapti"
     * tabi istalgan qatorga qaraydi, `status` esa faqat eng
     * yangisiga qarasa, kitob tabda `FINISHED` bo'lib turardi.
     */
    it("eng yangi qator tugagan bo'lsa ham, boshqasi davom etsa `IN_PROGRESS`", async () => {
      const mp = await listOne([
        // Eng yangi — e-kitob, tugatilgan.
        progress({
          format: BookFormat.EBOOK,
          percent: 100,
          finishedAt: new Date(),
          updatedAt: new Date('2026-11-05'),
        }),
        // Audio esa yarmida qolgan.
        progress({ format: BookFormat.AUDIO, percent: 50, updatedAt: new Date('2026-10-28') }),
      ]);

      expect(mp.status).toBe(BookProgressStatus.IN_PROGRESS);
    });

    it("boshqa formatni qayta o'qish ham `IN_PROGRESS`", async () => {
      const mp = await listOne([
        progress({ format: BookFormat.EBOOK, percent: 10, updatedAt: new Date('2026-10-21') }),
        progress({ format: BookFormat.AUDIO, percent: 100, finishedAt: new Date() }),
      ]);

      // Foiz oxirgi ochilgan formatdan (EBOOK); holat esa joriy
      // faollikdan — odam hozir o'qiyapti.
      expect(mp.percent).toBe(10);
      expect(mp.lastFormat).toBe(BookFormat.EBOOK);
      expect(mp.status).toBe(BookProgressStatus.IN_PROGRESS);
    });

    it('EBOOK bob sarlavhasi mundarijadan olinadi', async () => {
      const withToc = book('b1', {
        editions: [
          {
            format: BookFormat.EBOOK,
            pageCount: 100,
            toc: [{ title: 'Kirish' }, { title: 'Ikkinchi bob' }],
          },
        ],
      } as unknown as Partial<Book>);

      const mp = await listOne([progress({ chapterIndex: 1 })], withToc);

      expect(mp.chapterTitle).toBe('Ikkinchi bob');
    });

    it("bob raqami yo'q bo'lsa sarlavha null", async () => {
      const mp = await listOne([progress({ chapterIndex: null })]);

      expect(mp.chapterTitle).toBeNull();
    });

    it('har kitob uchun alohida obyekt (umumiy nusxa emas)', async () => {
      sqlReturns(['b1', 'b2']);
      bookFind.mockResolvedValue([book('b1'), book('b2')]);
      progressFind.mockResolvedValue([]);

      const { items } = await service.list(USER, LibraryTab.ALL, pagination());
      const [a, b] = items as (Book & { myProgress: any })[];

      expect(a.myProgress).not.toBe(b.myProgress);
    });
  });

  // Audio bob nomlari §3.17 bo'yicha ochiq ma'lumot: ochiq
  // `GET /books/:id/chapters` ularni tokensiz ham beradi, shuning uchun
  // bu yerda egalik tekshirilmaydi — aks holda ikki endpoint bir xil
  // kitob uchun bir-biriga zid javob berardi. (2026-10-24 dagi security
  // review ularni pullik deb hisoblagandi; §3.17 ochiq ekanini belgiladi.)
  // Ochiq endpoint qo'yadigan ikki cheklov esa bu yerda ham amal qiladi:
  // faqat nashr qilingan kitob va faqat tayyor boblar.
  describe('audio bob sarlavhasi', () => {
    const audioBook = book('b1', {
      editions: [{ format: BookFormat.AUDIO }],
    } as unknown as Partial<Book>);

    const listAudio = async () => {
      sqlReturns(['b1']);
      bookFind.mockResolvedValue([audioBook]);
      progressFind.mockResolvedValue([
        progress({ format: BookFormat.AUDIO, chapterIndex: 0, percent: 10 }),
      ]);
      assetFind.mockResolvedValue([
        {
          order: 0,
          durationSeconds: 600,
          title: { uz: 'Birinchi bob' },
          edition: { bookId: 'b1' },
        },
      ]);
      const result = await service.list(USER, LibraryTab.ALL, pagination());
      return (result.items[0] as Book & { myProgress: any }).myProgress;
    };

    it('bob nomi obunasiz ham qaytadi (§3.17)', async () => {
      const mp = await listAudio();

      expect(mp.chapterTitle).toBe('Birinchi bob');
      expect(mp.percent).toBe(10);
      expect(mp.lastFormat).toBe(BookFormat.AUDIO);
    });

    // Ochiq endpoint nashr qilinmagan kitobga 404 beradi. Bu yerda
    // to'smasak, DRAFT kitobga progress yozib qo'yib (u yerda kitob
    // holati tekshirilmaydi) bob nomlarini o'qib olish mumkin bo'lardi.
    it('nashr qilinmagan kitobning bob nomi berilmaydi', async () => {
      sqlReturns(['b1']);
      bookFind.mockResolvedValue([
        book('b1', {
          status: BookStatus.DRAFT,
          editions: [{ format: BookFormat.AUDIO }],
        } as unknown as Partial<Book>),
      ]);
      progressFind.mockResolvedValue([
        progress({ format: BookFormat.AUDIO, chapterIndex: 0, percent: 10 }),
      ]);
      assetFind.mockResolvedValue([
        { order: 0, durationSeconds: 600, title: { uz: 'Sirli' }, edition: { bookId: 'b1' } },
      ]);

      const { items } = await service.list(USER, LibraryTab.ALL, pagination());
      const mp = (items[0] as Book & { myProgress: any }).myProgress;

      expect(mp.chapterTitle).toBeNull();
      // Qolgan maydonlar o'z joyida.
      expect(mp.percent).toBe(10);
    });

    // Shuningdek ochiq endpoint faqat `READY` boblarni beradi — chiqmagan
    // bobning nomi kutubxona kartasida ham ko'rinmasligi kerak.
    it("sarlavha so'rovi faqat tayyor boblarni oladi", async () => {
      await listAudio();

      expect(assetFind.mock.calls[0][0].where).toMatchObject({
        status: AssetStatus.READY,
      });
    });

    it("sahifadagi hamma kitob uchun bitta progress so'rovi", async () => {
      sqlReturns(['b1', 'b2', 'b3']);
      bookFind.mockResolvedValue([book('b1'), book('b2'), book('b3')]);
      progressFind.mockResolvedValue([progress({ bookId: 'b1' })]);

      await service.list(USER, LibraryTab.ALL, pagination());

      expect(progressFind).toHaveBeenCalledTimes(1);
    });

    it("progress umuman yo'q bo'lsa boblar so'ralmaydi", async () => {
      sqlReturns(['b1']);
      bookFind.mockResolvedValue([book('b1')]);
      progressFind.mockResolvedValue([]);

      await service.list(USER, LibraryTab.ALL, pagination());

      expect(assetFind).not.toHaveBeenCalled();
    });
  });

  describe('counts', () => {
    it("oltita tab sanaladi, DOWNLOADED yo'q", async () => {
      query.mockResolvedValue([{ total: 3 }]);

      const result = await service.counts(USER);

      expect(Object.keys(result).sort()).toEqual([
        'ALL',
        'AUDIO',
        'FINISHED',
        'NOW_READING',
        'PURCHASED',
        'SAVED',
      ]);
      expect(result.ALL).toBe(3);
    });

    it("natija yo'q bo'lsa nol", async () => {
      query.mockResolvedValue([]);

      expect((await service.counts(USER)).SAVED).toBe(0);
    });
  });
});
