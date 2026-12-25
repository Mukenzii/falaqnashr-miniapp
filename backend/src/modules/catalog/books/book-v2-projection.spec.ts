import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { BookFormat } from './book-format.enum';
import { BookStatus } from './book-status.enum';
import { EditionAvailability } from './edition-availability.enum';
import { BookV2Meta } from './book-v2-meta.entity';
import { BookV2ProjectionService, comingSoonFormatsOf } from './book-v2-projection.service';

const BOOK = 'b1111111-1111-4111-8111-111111111111';
const SERIES = 's1111111-1111-4111-8111-111111111111';
const AUDIO_EDITION = 'e1111111-1111-4111-8111-111111111111';

const meta = (overrides: Partial<BookV2Meta> = {}): BookV2Meta =>
  ({
    bookId: BOOK,
    language: 'ru',
    publisherLine: { uz: 'Falaq Nashr' },
    includedInTiers: [SubscriptionTier.GOLD],
    ebookStatus: EditionAvailability.AVAILABLE,
    ebookReadingMinutes: 360,
    audioStatus: EditionAvailability.AVAILABLE,
    seriesId: null,
    seriesIndex: null,
    similarBookIds: [],
    ...overrides,
  }) as BookV2Meta;

const book = (editions: unknown[] = [], status = BookStatus.PUBLISHED): any => ({
  id: BOOK,
  status,
  editions,
});

describe('comingSoonFormatsOf', () => {
  // v1 va v2 ilovalari `hasAudio` ni `editions.any(isAudio)` bilan
  // aniqlaydi va `status` ga qaramaydi — stub nashr qo'shilsa ilova
  // "Tinglash" tugmasini ko'rsatib, `POST /content` xato berardi.
  it('COMING_SOON formatlar alohida maydonga chiqadi', () => {
    expect(comingSoonFormatsOf(meta({ audioStatus: EditionAvailability.COMING_SOON }))).toEqual([
      BookFormat.AUDIO,
    ]);
  });

  it('ikkalasi ham tayyor bo‘lsa bo‘sh', () => {
    expect(comingSoonFormatsOf(meta())).toEqual([]);
  });

  it('ikkalasi ham tez orada', () => {
    const value = meta({
      ebookStatus: EditionAvailability.COMING_SOON,
      audioStatus: EditionAvailability.COMING_SOON,
    });
    expect(comingSoonFormatsOf(value)).toEqual([BookFormat.EBOOK, BookFormat.AUDIO]);
  });
});

describe('BookV2ProjectionService', () => {
  let metaRepo: Record<string, jest.Mock>;
  let seriesRepo: Record<string, jest.Mock>;
  let assetRepo: Record<string, jest.Mock>;
  let metaRows: BookV2Meta[];
  let countRows: { seriesId: string; count: string }[];
  let assetRows: { editionId: string; count: string }[];
  let previewRows: { editionId: string }[];
  let service: BookV2ProjectionService;

  const qb = (rows: () => unknown[]) => ({
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(() => Promise.resolve(rows())),
  });

  beforeEach(() => {
    metaRows = [];
    countRows = [];
    assetRows = [];
    previewRows = [];
    metaRepo = {
      find: jest.fn(() => Promise.resolve(metaRows)),
      createQueryBuilder: jest.fn(() => qb(() => countRows)),
    };
    seriesRepo = { find: jest.fn().mockResolvedValue([{ id: SERIES, name: { uz: 'Binafsha' } }]) };
    assetRepo = {
      createQueryBuilder: jest.fn(() => qb(() => assetRows)),
      find: jest.fn(() => Promise.resolve(previewRows)),
    };
    service = new BookV2ProjectionService(
      metaRepo as never,
      seriesRepo as never,
      assetRepo as never,
    );
  });

  // Meta qatori yo'q kitob ham to'liq javob olishi kerak, aks holda
  // ilova maydon yo'qligini "xato" deb o'qirdi.
  it("meta yo'q kitob standart qiymat oladi", async () => {
    const [result] = await service.attach([book()]);

    expect(result).toMatchObject({
      language: 'uz',
      publisherLine: null,
      includedInTiers: ['SILVER', 'GOLD'],
      comingSoonFormats: [],
      series: null,
    });
  });

  it('saqlangan meta maydonlari qaytadi', async () => {
    metaRows = [meta()];

    const [result] = await service.attach([book()]);

    expect(result).toMatchObject({
      language: 'ru',
      publisherLine: { uz: 'Falaq Nashr' },
      includedInTiers: ['GOLD'],
    });
  });

  it('turkum nomi va kitoblar soni biriktiriladi', async () => {
    metaRows = [meta({ seriesId: SERIES, seriesIndex: 2 })];
    countRows = [{ seriesId: SERIES, count: '3' }];

    const [result] = await service.attach([book()]);

    expect((result as never as { series: unknown }).series).toEqual({
      id: SERIES,
      name: { uz: 'Binafsha' },
      index: 2,
      bookCount: 3,
    });
  });

  // Turkumdagi sanoq ommaviy — chiqmagan kitob hisoblanmasin.
  it("turkum sanog'i faqat PUBLISHED kitoblarni oladi", async () => {
    metaRows = [meta({ seriesId: SERIES, seriesIndex: 1 })];

    await service.attach([book()]);

    const joinArgs = metaRepo.createQueryBuilder.mock.results[0].value.innerJoin.mock.calls[0];
    expect(joinArgs[2]).toContain("status = 'PUBLISHED'");
    expect(joinArgs[2]).toContain('deleted_at IS NULL');
  });

  describe('nashr qo‘shimchalari', () => {
    it('EBOOK — mundarija bandlari soni va o‘qish daqiqasi', async () => {
      metaRows = [meta()];
      const edition = { id: 'x', format: BookFormat.EBOOK, toc: [{}, {}, {}] };

      await service.attach([book([edition])]);

      expect(edition).toMatchObject({ chapterCount: 3, estimatedReadingMinutes: 360 });
    });

    it('mundarijasiz EBOOK da chapterCount null', async () => {
      const edition = { id: 'x', format: BookFormat.EBOOK, toc: null };

      await service.attach([book([edition])]);

      expect(edition).toMatchObject({ chapterCount: null });
    });

    it('AUDIO — tayyor boblar soni', async () => {
      assetRows = [{ editionId: AUDIO_EDITION, count: '18' }];
      const edition = { id: AUDIO_EDITION, format: BookFormat.AUDIO };

      await service.attach([book([edition])]);

      expect(edition).toMatchObject({ chapterCount: 18 });
    });

    it('boblari yuklanmagan AUDIO — 0', async () => {
      const edition = { id: AUDIO_EDITION, format: BookFormat.AUDIO };

      await service.attach([book([edition])]);

      expect(edition).toMatchObject({ chapterCount: 0 });
    });

    // `estimatedReadingMinutes` faqat EBOOK ga tegishli.
    it('AUDIO ga o‘qish daqiqasi qo‘shilmaydi', async () => {
      metaRows = [meta()];
      const edition = { id: AUDIO_EDITION, format: BookFormat.AUDIO };

      await service.attach([book([edition])]);

      expect(edition).not.toHaveProperty('estimatedReadingMinutes');
    });

    it('`hasPreview` — namunasi bor nashrda `true` (§4)', async () => {
      const ebook = { id: 'e-ebook', format: BookFormat.EBOOK, toc: [] };
      const audio = { id: AUDIO_EDITION, format: BookFormat.AUDIO };
      previewRows = [{ editionId: ebook.id }];

      await service.attach([book([ebook, audio])]);

      // Ilova ilgari har kitob sahifasida ikkala formatni alohida
      // so'rov bilan tekshirardi; endi javobdan o'qiydi.
      expect(ebook).toMatchObject({ hasPreview: true });
      expect(audio).toMatchObject({ hasPreview: false });
    });

    it('nashr etilmagan kitobda `hasPreview: false`', async () => {
      const ebook = { id: 'e-ebook', format: BookFormat.EBOOK, toc: [] };
      previewRows = [{ editionId: ebook.id }];

      // `GET /books/:id/preview` DRAFT kitobda 404 beradi, ya'ni
      // maydon ham `false` bo'lishi kerak — admin javobida ham,
      // aks holda maydonning ma'nosi ikki xil bo'lardi.
      await service.attach([book([ebook], BookStatus.DRAFT)], { forAdmin: true });

      expect(ebook).toMatchObject({ hasPreview: false });
    });

    it('`hasPreview` sharti `GET /preview` 200 sharti bilan bir xil', async () => {
      await service.attach([book([{ id: 'e-ebook', format: BookFormat.EBOOK, toc: [] }])]);

      // Qulflangan yoki tayyor bo'lmagan namuna 403/404 beradi,
      // ya'ni `hasPreview` ham `false` bo'lishi kerak — shart
      // so'rovning o'zida.
      expect(assetRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            kind: AssetKind.PREVIEW,
            status: AssetStatus.READY,
            previewLocked: false,
          }),
        }),
      );
    });

    it("audio nashri yo'q kitobda asset so'rovi qilinmaydi", async () => {
      await service.attach([book([{ id: 'x', format: BookFormat.EBOOK, toc: [] }])]);

      expect(assetRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  // BACKEND_API.md §3.17: ilova `hasAudio` ni `editions.any(isAudio)`
  // bilan aniqlaydi va `status` ga qaramaydi — nashr qolsa "Tinglash"
  // tugmasi ko'rinib, `POST /content` xato berardi.
  describe('"Tez orada" nashri', () => {
    const withAudio = () => [
      { id: 'e-ebook', format: BookFormat.EBOOK, toc: [] },
      { id: AUDIO_EDITION, format: BookFormat.AUDIO },
    ];

    it('ommaviy javobdan olib tashlanadi', async () => {
      metaRows = [meta({ audioStatus: EditionAvailability.COMING_SOON })];
      const value = book(withAudio());

      await service.attach([value]);

      expect(value.editions.map((e: { format: string }) => e.format)).toEqual([BookFormat.EBOOK]);
      expect(value.comingSoonFormats).toEqual([BookFormat.AUDIO]);
    });

    it('admin javobida qoladi (adminka nashrni boshqaradi)', async () => {
      metaRows = [meta({ audioStatus: EditionAvailability.COMING_SOON })];
      const value = book(withAudio());

      await service.attach([value], { forAdmin: true });

      expect(value.editions).toHaveLength(2);
    });

    it('tayyor format olib tashlanmaydi', async () => {
      metaRows = [meta()];
      const value = book(withAudio());

      await service.attach([value]);

      expect(value.editions).toHaveLength(2);
    });
  });

  it("bo'sh ro'yxatda hech qanday so'rov yo'q", async () => {
    await service.attach([]);

    expect(metaRepo.find).not.toHaveBeenCalled();
  });
});
