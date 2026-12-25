import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { auditLabel } from '@modules/audit/audit-label';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { Series } from '../series/series.entity';
import { Book } from './book.entity';
import { BookV2Meta } from './book-v2-meta.entity';
import { EditionAvailability } from './edition-availability.enum';
import { BookCacheService } from './book-cache.service';
import { BookV2MetaDto, PutBookV2MetaDto } from './dto/book-v2-meta.dto';

/**
 * Saqlanmagan meta uchun standart qiymat (content.md §6).
 *
 * Ommaviy `GET /books/:id` meta qatori yo'q kitobda ham to'liq javob
 * berishi kerak, shuning uchun standart bitta joyda turadi.
 */
export const DEFAULT_BOOK_V2_META: Omit<BookV2MetaDto, 'bookId' | 'updatedAt'> = {
  language: 'uz',
  publisherLine: null,
  includedInTiers: [SubscriptionTier.SILVER, SubscriptionTier.GOLD],
  editions: {
    EBOOK: { status: EditionAvailability.AVAILABLE, estimatedReadingMinutes: null },
    AUDIO: { status: EditionAvailability.AVAILABLE },
  },
  seriesId: null,
  seriesIndex: null,
  similarBookIds: [],
};

@Injectable()
export class BookV2MetaService {
  constructor(
    @InjectRepository(BookV2Meta)
    private readonly repo: Repository<BookV2Meta>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(Series)
    private readonly seriesRepo: Repository<Series>,
    private readonly bookCache: BookCacheService,
  ) {}

  /** Saqlanmagan bo'lsa `null` (404 emas — content.md §1). */
  async find(bookId: string): Promise<BookV2MetaDto | null> {
    await this.assertBookExists(bookId);
    const meta = await this.repo.findOne({ where: { bookId } });
    return meta ? toDto(meta) : null;
  }

  /** Butun obyekt almashadi (content.md §1). */
  async put(bookId: string, dto: PutBookV2MetaDto): Promise<BookV2MetaDto> {
    await this.assertBookExists(bookId);
    this.assertTiers(dto.includedInTiers);

    const seriesId = dto.seriesId ?? null;
    const seriesIndex = await this.resolveSeriesPlacement(
      bookId,
      seriesId,
      dto.seriesIndex ?? null,
    );
    await this.assertSimilarBooks(bookId, dto.similarBookIds);

    const meta = this.repo.create({
      bookId,
      language: dto.language,
      publisherLine: dto.publisherLine ?? null,
      includedInTiers: dto.includedInTiers,
      ebookStatus: dto.editions.EBOOK.status,
      ebookReadingMinutes: dto.editions.EBOOK.estimatedReadingMinutes ?? null,
      audioStatus: dto.editions.AUDIO.status,
      seriesId,
      seriesIndex,
      similarBookIds: dto.similarBookIds,
      // `upsert` faqat `undefined` bo'lmagan ustunlarni `DO UPDATE SET`
      // ro'yxatiga qo'shadi, ya'ni `@UpdateDateColumn` o'zi yangilanmay
      // qolardi: birinchi saqlashdan keyin `updatedAt` abadiy o'sha
      // vaqtda turib olardi.
      updatedAt: new Date(),
    });

    await this.repo.upsert(meta, ['bookId']);

    // v2 meta ommaviy `GET /books/:id` javobiga proyeksiya qilinadi va
    // o'sha javob 5 daqiqa keshlanadi — kesh tozalanmasa, "Tez orada"
    // belgisi (va turkum, til, o'qish vaqti) shuncha vaqt eskirgan
    // holda ko'rinib turardi.
    await this.invalidateBookCache(bookId);

    return toDto(await this.repo.findOneOrFail({ where: { bookId } }));
  }

  /**
   * Audit jurnali uchun kitob nomi (`entityLabel`).
   *
   * Kitobning v2 meta'si ham, bob jadvali ham shu kitobga tegishli va
   * jurnalda ikkalasi ham kitob nomi bilan ko'rinishi kerak, shuning
   * uchun nom bitta joydan olinadi. Qo'shimcha so'rov admin amalida
   * bir marta bajariladi — birlamchi kalit bo'yicha, arzon.
   *
   * Xato yutiladi: bu yerda saqlash **allaqachon bajarilgan** bo'ladi
   * va `AuditService.record` ning o'z himoyasi bu chaqiruvni qamramaydi
   * (u argument sifatida oldin hisoblanadi). Himoyasiz qoldirilsa,
   * muvaffaqiyatli saqlangan amal faqat nom o'qishdagi nosozlik tufayli
   * `500` qaytarardi va admin uni qaytadan yuborardi.
   */
  async bookLabel(bookId: string): Promise<string> {
    try {
      const book = await this.bookRepo.findOne({
        where: { id: bookId },
        select: { id: true, title: true },
      });
      return auditLabel(book?.title, bookId);
    } catch {
      return bookId;
    }
  }

  /** Kesh kaliti slug bo'yicha ham bor, shuning uchun slug o'qiladi. */
  private async invalidateBookCache(bookId: string): Promise<void> {
    const book = await this.bookRepo.findOne({
      where: { id: bookId },
      select: { id: true, slug: true },
    });
    if (book) {
      await this.bookCache.invalidate(book);
    }
  }

  private async assertBookExists(bookId: string): Promise<void> {
    const exists = await this.bookRepo.exists({ where: { id: bookId } });
    if (!exists) {
      throw new NotFoundException('content.book_not_found');
    }
  }

  /**
   * `GOLD` doim bo'lishi shart: u eng yuqori daraja va qolgan hamma
   * narsani qamraydi. `["SILVER"]` saqlansa, Gold obunachisi o'zi pul
   * to'lagan kitobni ocholmay qolardi.
   */
  private assertTiers(tiers: SubscriptionTier[]): void {
    if (!tiers.includes(SubscriptionTier.GOLD)) {
      throw new BadRequestException('catalog.tiers_must_include_gold');
    }
  }

  /**
   * Turkum va undagi tartib raqamini tekshiradi.
   *
   * Raqam turkum ichida takrorlanmaydi — bazada partial unique indeks
   * bor, lekin u 500 berardi; bu yerda tushunarli `409` qaytadi.
   */
  private async resolveSeriesPlacement(
    bookId: string,
    seriesId: string | null,
    seriesIndex: number | null,
  ): Promise<number | null> {
    if (!seriesId) {
      // Turkumsiz kitobda raqam ma'nosiz — unutilgan qiymat qolib
      // ketmasligi uchun ataylab tashlanadi.
      return null;
    }

    if (seriesIndex === null) {
      throw new BadRequestException('catalog.series_index_required');
    }

    const series = await this.seriesRepo.findOne({ where: { id: seriesId } });
    if (!series) {
      throw new BadRequestException('catalog.series_not_found');
    }

    // O'chirilgan kitob raqamni band qilib turmasligi kerak — uning
    // meta qatori `BooksService.remove` da turkumdan uziladi, bu yerdagi
    // tekshiruv esa qo'shimcha himoya.
    const taken = await this.repo.exists({
      where: { seriesId, seriesIndex, bookId: Not(bookId) },
    });
    if (taken) {
      throw new ConflictException('catalog.series_index_taken');
    }

    return seriesIndex;
  }

  /**
   * O'xshash kitoblar mavjudligini tekshiradi. Kitobning o'zi ro'yxatda
   * bo'lsa — xato: `GET /books/:id/similar` o'sha kitobni qaytarardi.
   */
  private async assertSimilarBooks(bookId: string, similarBookIds: string[]): Promise<void> {
    if (similarBookIds.includes(bookId)) {
      throw new BadRequestException('catalog.similar_includes_self');
    }
    if (!similarBookIds.length) {
      return;
    }

    const found = await this.bookRepo.count({ where: { id: In(similarBookIds) } });
    if (found !== similarBookIds.length) {
      throw new BadRequestException('common.invalid_reference');
    }
  }
}

function toDto(meta: BookV2Meta): BookV2MetaDto {
  return {
    bookId: meta.bookId,
    language: meta.language,
    publisherLine: meta.publisherLine,
    includedInTiers: meta.includedInTiers,
    editions: {
      EBOOK: {
        status: meta.ebookStatus,
        estimatedReadingMinutes: meta.ebookReadingMinutes,
      },
      AUDIO: { status: meta.audioStatus },
    },
    seriesId: meta.seriesId,
    seriesIndex: meta.seriesIndex,
    similarBookIds: meta.similarBookIds,
    updatedAt: meta.updatedAt,
  };
}
