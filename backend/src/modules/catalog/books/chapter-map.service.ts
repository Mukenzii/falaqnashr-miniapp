import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { TocEntry } from '@modules/content/toc.types';
import { Book } from './book.entity';
import { BookEdition } from './book-edition.entity';
import { BookFormat } from './book-format.enum';
import { BookStatus } from './book-status.enum';
import { BookChapterMap } from './book-chapter-map.entity';
import { BookV2ProjectionService } from './book-v2-projection.service';
import { ChapterMapRow } from './chapter-map.types';
import {
  ChapterMapDto,
  EbookChapterItemDto,
  PutChapterMapDto,
  SyncMapDto,
  SyncPointDto,
} from './dto/chapter-map.dto';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ChapterMapService {
  constructor(
    @InjectRepository(BookChapterMap)
    private readonly repo: Repository<BookChapterMap>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(BookEdition)
    private readonly editionRepo: Repository<BookEdition>,
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
    private readonly v2Projection: BookV2ProjectionService,
  ) {}

  /** Saqlanmagan bo'lsa `null` (404 emas — content.md §1). */
  async find(bookId: string): Promise<ChapterMapDto | null> {
    await this.assertBookExists(bookId);
    const map = await this.repo.findOne({ where: { bookId } });
    return map ? { rows: map.rows, version: map.version, updatedAt: map.updatedAt } : null;
  }

  /** Butun jadval almashadi (content.md §1). */
  async put(bookId: string, dto: PutChapterMapDto): Promise<ChapterMapDto> {
    await this.assertBookExists(bookId);
    const rows = await this.validateRows(bookId, dto.rows);

    // `version` o'qib-oshirib-yozish bo'lgani uchun qulf ostida: ikki
    // admin bir vaqtda saqlasa, ikkalasi ham N ni o'qib N+1 yozardi va
    // ikkinchi saqlash raqam bo'yicha keshlaydigan klient uchun
    // ko'rinmay qolardi.
    const saved = await this.repo.manager.transaction(async (manager) => {
      const existing = await manager.findOne(BookChapterMap, {
        where: { bookId },
        lock: { mode: 'pessimistic_write' },
      });

      await manager.upsert(
        BookChapterMap,
        { bookId, rows, version: (existing?.version ?? 0) + 1, updatedAt: new Date() },
        ['bookId'],
      );
      return manager.findOneOrFail(BookChapterMap, { where: { bookId } });
    });

    return { rows: saved.rows, version: saved.version, updatedAt: saved.updatedAt };
  }

  /**
   * Ommaviy sinxron xaritasi (BACKEND_API.md §3.19).
   *
   * Faqat audio bog'langan qatorlar nuqtaga aylanadi — mosliksiz
   * kitobda `points` bo'sh bo'ladi va ilova "Sinxron" blokini
   * yashiradi (Qaror Q14).
   */
  async syncMap(idOrSlug: string): Promise<SyncMapDto> {
    const bookId = await this.resolvePublishedBookId(idOrSlug);
    const map = await this.repo.findOne({ where: { bookId } });
    if (!map) {
      return { version: 0, points: [] };
    }

    // Sinxron ikkala formatni talab qiladi: biri hali chiqmagan bo'lsa
    // xarita ma'nosiz, ustiga ustak `ebookAnchor` chiqmagan e-kitob
    // matnining parchasini ochib qo'yardi.
    //
    // `version: 0` — "xarita yo'q" bilan bir xil qiymat. Aks holda
    // format keyin ochilganda raqam o'zgarmasdi va bo'sh javobni
    // keshlagan klient "Sinxron" blokini abadiy yashirib yurardi.
    const comingSoon = await this.v2Projection.comingSoonFormats(bookId);
    if (comingSoon.length) {
      return { version: 0, points: [] };
    }

    const toc = await this.loadToc(bookId);
    const points: SyncPointDto[] = map.rows
      .filter((row) => row.audioChapterOrder !== null)
      .map((row): SyncPointDto | null => {
        // Mundarija qayta yaratilgan bo'lishi mumkin — bandni **anchor
        // bo'yicha** topamiz. Faqat `tocIndex` ga ishonilsa, bitta
        // nuqtada saqlangan `ebookAnchor` eski bobni, `ebookPercent`
        // esa yangi bobni ko'rsatib turardi.
        const entry = resolveTocEntry(toc, row);
        if (!entry) {
          return null;
        }
        return {
          // **0 dan** — `/content` dagi `chapters[].order` va
          // progressdagi `chapterIndex` bilan bir xil
          // (BACKEND_API.md §3.19). `content.md` §7 dagi `+1` varianti
          // olinmadi: u butun API'dagi yagona 1-dan boshlanadigan bob
          // raqami bo'lib qolardi.
          audioChapter: row.audioChapterOrder as number,
          audioSeconds: row.audioOffsetSec ?? 0,
          ebookAnchor: row.anchor || null,
          ebookPercent: entry.percent ?? null,
          printPage: row.printPage,
        };
      })
      .filter((point): point is SyncPointDto => point !== null)
      // Klient joriy pozitsiyadan oldingi oxirgi nuqtani qidiradi —
      // tartib adminning kiritish tartibiga bog'liq bo'lmasin.
      .sort((a, b) => a.audioChapter - b.audioChapter || a.audioSeconds - b.audioSeconds);

    return { version: map.version, points };
  }

  /**
   * Ommaviy e-kitob boblari — mundarija + moslik jadvalidagi bosma bet.
   *
   * Mundarijaning o'zi `GET /books/:id` da allaqachon ochiq; bu yerda
   * qo'shiladigani faqat `printPage`.
   */
  async listEbookChapters(idOrSlug: string): Promise<EbookChapterItemDto[]> {
    const bookId = await this.resolvePublishedBookId(idOrSlug);

    // E-kitob "Tez orada" bo'lsa, uning nashri ommaviy javobdan
    // allaqachon olib tashlanadi — mundarijasi ham ko'rinmasligi kerak.
    // `toc[].anchor` kitob matnining parchalarini saqlaydi.
    if ((await this.v2Projection.comingSoonFormats(bookId)).includes(BookFormat.EBOOK)) {
      return [];
    }

    const [toc, map] = await Promise.all([
      this.loadToc(bookId),
      this.repo.findOne({ where: { bookId } }),
    ]);
    // Bet raqami ham anchor bo'yicha biriktiriladi: mundarija
    // o'zgarganda `tocIndex` siljib, bet boshqa bobga tushib qolardi.
    const pageByIndex = new Map<number, number | null>();
    for (const row of map?.rows ?? []) {
      const index = resolveTocIndex(toc, row);
      if (index !== null) {
        pageByIndex.set(index, row.printPage ?? null);
      }
    }

    return toc.map((entry, index) => ({
      order: index,
      title: entry.title ?? null,
      anchor: entry.anchor ?? null,
      percent: entry.percent ?? null,
      printPage: pageByIndex.get(index) ?? null,
    }));
  }

  /**
   * Qatorlarni tekshiradi va normallashtiradi.
   *
   * Audio bob raqami **mavjud va tayyor** bob bo'lishi shart: admin
   * qo'lda terib kiritadi, noto'g'ri raqam esa ilovani mavjud bo'lmagan
   * bobga olib borardi.
   */
  private async validateRows(
    bookId: string,
    rows: PutChapterMapDto['rows'],
  ): Promise<ChapterMapRow[]> {
    const seen = new Set<number>();
    for (const row of rows) {
      if (seen.has(row.tocIndex)) {
        throw new BadRequestException('catalog.chapter_map_duplicate_toc_index');
      }
      seen.add(row.tocIndex);
    }

    // Mundarija mavjud bo'lsa, `tocIndex` undan chiqib ketmasin:
    // adminning terish xatosi (3 bandli mundarijada `tocIndex: 99`)
    // jimgina qabul qilinib, keyin hamma joyda tashlab yuborilardi.
    const toc = await this.loadToc(bookId);
    if (toc.length) {
      const outOfRange = rows.find((row) => row.tocIndex >= toc.length);
      if (outOfRange) {
        throw new BadRequestException('catalog.chapter_map_toc_index_out_of_range');
      }
    }

    const audioChapters = await this.loadAudioChapters(bookId);

    return rows.map((row) => {
      const order = row.audioChapterOrder ?? null;
      if (order === null) {
        // Audio bog'lanmagan qatorda siljish ma'nosiz — unutilgan qiymat
        // qolib ketmasligi uchun ataylab tashlanadi.
        return { ...normalize(row), audioChapterOrder: null, audioOffsetSec: null };
      }

      const duration = audioChapters.get(order);
      if (duration === undefined) {
        throw new BadRequestException('catalog.chapter_map_audio_not_found');
      }

      const offset = row.audioOffsetSec ?? 0;
      // Davomiyligi noma'lum bob (hali hisoblanmagan) cheklanmaydi.
      if (duration !== null && offset > duration) {
        throw new BadRequestException('catalog.chapter_map_offset_too_large');
      }

      return { ...normalize(row), audioChapterOrder: order, audioOffsetSec: offset };
    });
  }

  /** Tayyor audio boblar: `order` → davomiylik (noma'lum bo'lsa null). */
  private async loadAudioChapters(bookId: string): Promise<Map<number, number | null>> {
    const assets = await this.assetRepo.find({
      where: {
        kind: AssetKind.CONTENT,
        status: AssetStatus.READY,
        edition: { bookId, format: BookFormat.AUDIO },
      },
      select: { id: true, order: true, durationSeconds: true },
    });
    return new Map(assets.map((asset) => [asset.order, asset.durationSeconds]));
  }

  private async loadToc(bookId: string): Promise<TocEntry[]> {
    const edition = await this.editionRepo.findOne({
      where: { bookId, format: BookFormat.EBOOK },
      select: { id: true, toc: true },
    });
    return edition?.toc ?? [];
  }

  private async assertBookExists(bookId: string): Promise<void> {
    if (!(await this.bookRepo.exists({ where: { id: bookId } }))) {
      throw new NotFoundException('content.book_not_found');
    }
  }

  /**
   * Ochiq endpointlar uchun kitob id'sini aniqlaydi.
   *
   * Slug ham qabul qilinadi (`GET /books/:idOrSlug` kabi): kitob
   * sahifasi ulashilgan havoladan ochiladi va ilova o'sha
   * identifikatorni qolgan so'rovlarga ham uzatadi.
   *
   * Nashr qilinmagan va o'chirilgan kitob ko'rinmaydi.
   */
  private async resolvePublishedBookId(idOrSlug: string): Promise<string> {
    const identity = UUID_PATTERN.test(idOrSlug)
      ? { id: idOrSlug.toLowerCase() }
      : { slug: idOrSlug };

    const book = await this.bookRepo.findOne({
      where: { ...identity, status: BookStatus.PUBLISHED },
      select: { id: true },
    });
    if (!book) {
      throw new NotFoundException('content.book_not_found');
    }
    return book.id;
  }
}

/**
 * Anchor matnini solishtirishga tayyorlaydi.
 *
 * Mundarija qayta yaratilganda bo'shliqlar o'zgarishi mumkin, matnning
 * o'zi esa o'sha bo'lib qoladi — qat'iy tenglik behuda nomuvofiqlik
 * berardi.
 */
function normalizeAnchor(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Moslik qatoriga mos mundarija bandini topadi.
 *
 * Avval `tocIndex` dagi band tekshiriladi (odatdagi holat), mos
 * kelmasa anchor bo'yicha qidiriladi — bob siljigan bo'lsa moslik
 * o'zi tiklanadi. Hech narsa topilmasa `null`: eskirgan qatorni
 * ko'rsatgandan ko'ra umuman ko'rsatmagan ma'qul.
 */
function resolveTocIndex(toc: TocEntry[], row: ChapterMapRow): number | null {
  const anchor = normalizeAnchor(row.anchor);
  const atIndex = toc[row.tocIndex];
  if (atIndex && normalizeAnchor(atIndex.anchor) === anchor) {
    return row.tocIndex;
  }
  if (!anchor) {
    return null;
  }
  const found = toc.findIndex((entry) => normalizeAnchor(entry.anchor) === anchor);
  return found >= 0 ? found : null;
}

function resolveTocEntry(toc: TocEntry[], row: ChapterMapRow): TocEntry | null {
  const index = resolveTocIndex(toc, row);
  return index === null ? null : toc[index];
}

function normalize(row: PutChapterMapDto['rows'][number]): ChapterMapRow {
  return {
    tocIndex: row.tocIndex,
    title: row.title,
    anchor: row.anchor,
    printPage: row.printPage ?? null,
    audioChapterOrder: null,
    audioOffsetSec: null,
  };
}
