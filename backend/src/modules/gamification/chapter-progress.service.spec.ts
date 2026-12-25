import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { ChapterProgressService } from './chapter-progress.service';

describe('ChapterProgressService.findFinished', () => {
  let service: ChapterProgressService;
  let em: any;

  const toc = [
    { title: '1-bob', anchor: 'a', percent: 0 },
    { title: '2-bob', anchor: 'b', percent: 50 },
  ];

  beforeEach(() => {
    service = new ChapterProgressService();
    em = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      query: jest.fn().mockResolvedValue([]),
    };
  });

  const input = {
    userId: 'user-1',
    editionId: 'edition-1',
    format: BookFormat.EBOOK,
    candidates: [0, 1],
    rules: DEFAULT_ANTI_CHEAT,
  };

  /** `estimatedReadingMinutes` = 60 daqiqa, boblar 30/30 daqiqa. */
  const ebookSetup = (attributed: Array<{ chapter: number; seconds: number }>) => {
    em.findOne.mockImplementation((entity: any) => {
      const name = entity.name ?? entity;
      if (name === 'BookEdition') {
        return Promise.resolve({ id: 'edition-1', bookId: 'book-1', toc });
      }
      if (name === 'BookV2Meta') {
        return Promise.resolve({ bookId: 'book-1', ebookReadingMinutes: 60 });
      }
      return Promise.resolve(null);
    });
    em.query.mockResolvedValue(attributed);
  };

  it('qoplamaga yetgan bob tugagan hisoblanadi', async () => {
    // Bob 1800 soniya, minChapterCoverage 0.5 → 900 kerak.
    ebookSetup([{ chapter: 0, seconds: 900 }]);

    const finished = await service.findFinished(em, input);

    expect(finished).toEqual([{ chapterIndex: 0, attributedSeconds: 900, expectedSeconds: 1800 }]);
  });

  it('qoplamaga yetmagan bob hisoblanmaydi', async () => {
    ebookSetup([{ chapter: 0, seconds: 300 }]);

    expect(await service.findFinished(em, input)).toEqual([]);
  });

  it("ilova aytgan, lekin vaqt o'tmagan bob yong'oq bermaydi", async () => {
    // `chaptersCompleted` faqat maslahat (§4.3).
    ebookSetup([]);

    expect(await service.findFinished(em, { ...input, candidates: [0, 1] })).toEqual([]);
  });

  it("nomzod ro'yxatidan tashqari bob tekshirilmaydi", async () => {
    ebookSetup([
      { chapter: 0, seconds: 1800 },
      { chapter: 1, seconds: 1800 },
    ]);

    const finished = await service.findFinished(em, { ...input, candidates: [1] });

    expect(finished.map((row) => row.chapterIndex)).toEqual([1]);
  });

  it("kutilgan o'qish vaqti yo'q bo'lsa bob tugatish o'tkazib yuboriladi", async () => {
    // Admin `estimatedReadingMinutes` ni to'ldirmagan va audio
    // nashri ham yo'q — o'lchov yo'q, taxmin qilinmaydi.
    em.findOne.mockImplementation((entity: any) => {
      const name = entity.name ?? entity;
      if (name === 'BookEdition') {
        return Promise.resolve({ id: 'edition-1', bookId: 'book-1', toc, durationSeconds: null });
      }
      return Promise.resolve(null);
    });
    em.query.mockResolvedValue([{ chapter: 0, seconds: 100_000 }]);

    expect(await service.findFinished(em, input)).toEqual([]);
  });

  it('audio bobining davomiyligi aynan ishlatiladi', async () => {
    em.find.mockResolvedValue([
      { order: 0, durationSeconds: 600 },
      { order: 1, durationSeconds: 600 },
    ]);
    em.query.mockResolvedValue([{ chapter: 1, seconds: 300 }]);

    const finished = await service.findFinished(em, {
      ...input,
      format: BookFormat.AUDIO,
    });

    // Kutilgan — bobning to'liq davomiyligi (600 s). Iste'mol
    // qilingan kontent 300 s, ya'ni yarmi — qoplamaga yetdi.
    // Tezlik bu yerda emas, `content_seconds` da hisobga olinadi.
    expect(finished).toEqual([{ chapterIndex: 1, attributedSeconds: 300, expectedSeconds: 600 }]);
  });

  it("nomzod bo'lmasa baza so'rovi ham yuborilmaydi", async () => {
    expect(await service.findFinished(em, { ...input, candidates: [] })).toEqual([]);
    expect(em.query).not.toHaveBeenCalled();
  });
});
