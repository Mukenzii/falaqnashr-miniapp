import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { Series } from '../series/series.entity';
import { countBooksBySeries } from '../series/series-book-count';
import { Book } from './book.entity';
import { BookEdition } from './book-edition.entity';
import { BookFormat } from './book-format.enum';
import { BookStatus } from './book-status.enum';
import { BookV2Meta } from './book-v2-meta.entity';
import { EditionAvailability } from './edition-availability.enum';
import { DEFAULT_BOOK_V2_META } from './book-v2-meta.service';

/** Kitobga biriktiriladigan turkum ma'lumoti (BACKEND_API.md §3.17). */
export interface BookSeriesRef {
  id: string;
  name: LocalizedText;
  index: number | null;
  bookCount: number;
}

/**
 * Ommaviy `BookDto` ga v2 meta'sidan keladigan maydonlar.
 *
 * Hammasi **qo'shimcha**: mavjud maydonlarning birortasi o'zgarmaydi,
 * shuning uchun do'konlardagi v1 ilova buzilmaydi.
 */
export interface BookV2Projection {
  language: string;
  publisherLine: LocalizedText | null;
  includedInTiers: SubscriptionTier[];
  /** "Tez orada" formatlari — `editions[]` ga qo'shilmaydi, pastga qarang. */
  comingSoonFormats: BookFormat[];
  series: BookSeriesRef | null;
}

@Injectable()
export class BookV2ProjectionService {
  constructor(
    @InjectRepository(BookV2Meta)
    private readonly metaRepo: Repository<BookV2Meta>,
    @InjectRepository(Series)
    private readonly seriesRepo: Repository<Series>,
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
  ) {}

  /**
   * Kitoblarga v2 maydonlarini biriktiradi (joyida o'zgartiradi).
   *
   * Meta qatori yo'q kitob ham to'liq javob oladi — standart qiymat
   * (`DEFAULT_BOOK_V2_META`), aks holda ilova maydon yo'qligini
   * "noma'lum" deb emas, "xato" deb o'qirdi.
   */
  async attach(books: Book[], opts: { forAdmin?: boolean } = {}): Promise<Book[]> {
    if (!books.length) {
      return books;
    }

    const metas = await this.metaRepo.find({
      where: { bookId: In(books.map((book) => book.id)) },
    });
    const byBook = new Map(metas.map((meta) => [meta.bookId, meta]));
    const [seriesById, chapterCounts, previewEditions] = await Promise.all([
      this.loadSeries(metas),
      this.countAudioChapters(books),
      this.findPreviewEditions(books),
    ]);

    for (const book of books) {
      const meta = byBook.get(book.id);
      const projection = this.project(meta, seriesById);
      Object.assign(book, projection);
      this.attachEditionExtras(book, meta, chapterCounts, previewEditions);
      if (!opts.forAdmin) {
        hideComingSoonEditions(book, projection.comingSoonFormats);
      }
    }
    return books;
  }

  private project(
    meta: BookV2Meta | undefined,
    seriesById: Map<string, BookSeriesRef>,
  ): BookV2Projection {
    if (!meta) {
      return {
        language: DEFAULT_BOOK_V2_META.language,
        publisherLine: DEFAULT_BOOK_V2_META.publisherLine,
        includedInTiers: DEFAULT_BOOK_V2_META.includedInTiers,
        comingSoonFormats: [],
        series: null,
      };
    }

    const series = meta.seriesId ? (seriesById.get(meta.seriesId) ?? null) : null;
    return {
      language: meta.language,
      publisherLine: meta.publisherLine,
      includedInTiers: meta.includedInTiers,
      comingSoonFormats: comingSoonFormatsOf(meta),
      series: series && { ...series, index: meta.seriesIndex },
    };
  }

  /**
   * `estimatedReadingMinutes` (EBOOK) va `chapterCount` — nashr
   * elementiga qo'shiladi, chunki ilova ularni o'sha yerda kutadi.
   */
  private attachEditionExtras(
    book: Book,
    meta: BookV2Meta | undefined,
    chapterCounts: Map<string, number>,
    previewEditions: Set<string>,
  ): void {
    for (const edition of book.editions ?? []) {
      const extras: Record<string, unknown> = {
        chapterCount: chapterCountOf(edition, chapterCounts),
        // Kitob holati ham shartga kiradi: `getPreview` nashr
        // etilmagan kitobda 404 beradi. Tekshiruv xotirada —
        // kitob allaqachon qo'lda, qo'shimcha so'rov kerak emas.
        hasPreview: book.status === BookStatus.PUBLISHED && previewEditions.has(edition.id),
      };
      if (edition.format === BookFormat.EBOOK) {
        extras.estimatedReadingMinutes = meta?.ebookReadingMinutes ?? null;
      }
      Object.assign(edition, extras);
    }
  }

  /**
   * Kitobning "Tez orada" formatlari.
   *
   * Qoidaning yagona manbai: ommaviy javobdan nashrni yashirish ham,
   * o'sha formatning boblari/mundarijasini bermaslik ham shu ro'yxatga
   * tayanadi. Ikki joyda qayta hisoblansa, biri yashirib, ikkinchisi
   * ko'rsatib qo'yardi.
   */
  async comingSoonFormats(bookId: string): Promise<BookFormat[]> {
    const meta = await this.metaRepo.findOne({ where: { bookId } });
    return meta ? comingSoonFormatsOf(meta) : [];
  }

  /**
   * Turkum nomi va undagi kitoblar soni.
   *
   * Nofaol turkum (`isActive: false`) ommaviy javobga tushmaydi —
   * admin uni ataylab yashirgan, kitob sahifasida esa u blok bo'lib
   * ko'rinib turardi (loyihada muallif/kolleksiya uchun ham shunday).
   */
  private async loadSeries(metas: BookV2Meta[]): Promise<Map<string, BookSeriesRef>> {
    const ids = [...new Set(metas.map((meta) => meta.seriesId).filter((id): id is string => !!id))];
    if (!ids.length) {
      return new Map();
    }

    const [rows, counts] = await Promise.all([
      this.seriesRepo.find({ where: { id: In(ids), isActive: true } }),
      countBooksBySeries(this.metaRepo, ids, true),
    ]);

    return new Map(
      rows.map((series) => [
        series.id,
        { id: series.id, name: series.name, index: null, bookCount: counts.get(series.id) ?? 0 },
      ]),
    );
  }

  /**
   * Bepul namunasi **bor** nashrlar (§4, `hasPreview`).
   *
   * Shart `GET /books/:id/preview` 200 qaytaradigan holat bilan
   * **aynan bir xil** bo'lishi kerak: tayyor PREVIEW asset, `r2Key`
   * bor va `previewLocked` emas. Aks holda ilova "Tanishish"
   * tugmasini ko'rsatib, bosilganda 404/403 olardi. Endpoint kitob
   * `PUBLISHED` bo'lishini ham talab qiladi — u `attachEditionExtras`
   * da, xotirada tekshiriladi (admin javobida ham shu qoida: maydon
   * bitta ma'noga ega bo'lsin).
   *
   * Nega bitta so'rov: ilova ilgari har kitob sahifasida ikkala
   * formatni alohida so'rov bilan tekshirardi (§4) — ro'yxatda
   * bu har kitob uchun ikki so'rov degani.
   */
  private async findPreviewEditions(books: Book[]): Promise<Set<string>> {
    const editionIds = books.flatMap((book) => (book.editions ?? []).map((e) => e.id));
    if (!editionIds.length) {
      return new Set();
    }

    const rows = await this.assetRepo.find({
      where: {
        editionId: In(editionIds),
        kind: AssetKind.PREVIEW,
        status: AssetStatus.READY,
        previewLocked: false,
        r2Key: Not(IsNull()),
      },
      select: { editionId: true },
    });

    return new Set(rows.map((row) => row.editionId));
  }

  /** AUDIO boblari soni = tayyor CONTENT assetlar (nashr bo'yicha). */
  private async countAudioChapters(books: Book[]): Promise<Map<string, number>> {
    const audioEditionIds = books
      .flatMap((book) => book.editions ?? [])
      .filter((edition) => edition.format === BookFormat.AUDIO)
      .map((edition) => edition.id);
    if (!audioEditionIds.length) {
      return new Map();
    }

    const rows = await this.assetRepo
      .createQueryBuilder('asset')
      .select('asset.editionId', 'editionId')
      .addSelect('COUNT(*)', 'count')
      .where({
        editionId: In(audioEditionIds),
        kind: AssetKind.CONTENT,
        status: AssetStatus.READY,
      })
      .groupBy('asset.editionId')
      .getRawMany<{ editionId: string; count: string }>();

    return new Map(rows.map((row) => [row.editionId, Number(row.count)]));
  }
}

/**
 * "Tez orada" formatlari.
 *
 * **Nashr `editions[]` ga qo'shilmaydi** (BACKEND_API.md §3.17): v1 va v2
 * ilovalari `hasAudio` ni `editions.any(isAudio)` bilan aniqlaydi va
 * `status` ga qaramaydi — stub nashr qo'shilsa, ilova "Tinglash"
 * tugmasini ko'rsatib, `POST /content` xato berardi. Shuning uchun
 * alohida maydon. (`content.md` §6 dagi stub varianti shu sababdan
 * tanlanmadi.)
 */
export function comingSoonFormatsOf(meta: BookV2Meta): BookFormat[] {
  const formats: BookFormat[] = [];
  if (meta.ebookStatus === EditionAvailability.COMING_SOON) {
    formats.push(BookFormat.EBOOK);
  }
  if (meta.audioStatus === EditionAvailability.COMING_SOON) {
    formats.push(BookFormat.AUDIO);
  }
  return formats;
}

/**
 * "Tez orada" formatining nashrini ommaviy javobdan olib tashlaydi.
 *
 * BACKEND_API.md §3.17: nashr yozuvi mavjud bo'lsa ham qo'shilmaydi.
 * Ilova (v1 ham, v2 ham) `hasAudio` ni `editions.any(isAudio)` bilan
 * aniqlaydi va `status` ga qaramaydi — nashr qolsa, ilova "Tinglash"
 * tugmasini ko'rsatib, `POST /content` xato berardi. "Tez orada"
 * yozuvi uchun alohida `comingSoonFormats` maydoni bor.
 *
 * Admin javobida olib tashlanmaydi — adminka nashrni boshqarishi kerak.
 */
function hideComingSoonEditions(book: Book, comingSoon: BookFormat[]): void {
  if (!comingSoon.length || !book.editions?.length) {
    return;
  }
  book.editions = book.editions.filter((edition) => !comingSoon.includes(edition.format));
}

/**
 * EBOOK — mundarija bandlari soni, AUDIO — tayyor boblar soni.
 *
 * Diqqat: `stripTocFromList` mundarijani tozalaydi, shuning uchun bu
 * proyeksiya undan **oldin** ishlashi kerak — aks holda EBOOK uchun
 * `chapterCount` doim `null` bo'lib qolardi.
 */
function chapterCountOf(edition: BookEdition, audioCounts: Map<string, number>): number | null {
  if (edition.format === BookFormat.AUDIO) {
    return audioCounts.get(edition.id) ?? 0;
  }
  return edition.toc?.length ?? null;
}
