import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { currentLang, LocalizedText } from '@common/localization';
import { Author } from '@modules/catalog/authors/author.entity';
import { AuthorsService } from '@modules/catalog/authors/authors.service';
import { AuthorStatsService } from '@modules/catalog/authors/author-stats.service';
import { BooksService } from '@modules/catalog/books/books.service';
import { Book } from '@modules/catalog/books/book.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookV2Meta } from '@modules/catalog/books/book-v2-meta.entity';
import { Category } from '@modules/catalog/categories/category.entity';
import { Series } from '@modules/catalog/series/series.entity';
import { countBooksBySeries } from '@modules/catalog/series/series-book-count';
import { findMatch, SearchMatch } from './match-highlight';
import { buildVariants } from './search-query';
import { SearchSettingsService, SuggestionItem } from './search-settings.service';
import { SearchAuthorDto, SearchCountsDto, SearchType, SuggestionDto } from './dto/search.dto';

/**
 * "Hammasi" tabida nechta muallif kartasi ko'rsatiladi.
 *
 * `type=authors` da esa so'rovdagi sahifalash ishlatiladi — tabdagi
 * sanoq o'nlab bo'lsa ham hammasi ko'rinsin.
 */
const AUTHOR_CARD_PAGE = { page: 1, limit: 10, skip: 0 } as PaginationDto;

/**
 * Natijadagi kitob — `BookDto` Swagger izohi, bu yerda esa xom
 * entity qaytadi (loyihada serializatsiya qatlami yo'q).
 */
interface SearchBookItem {
  book: Book;
  match: SearchMatch | null;
}

export interface SearchResult {
  counts: SearchCountsDto;
  authors: SearchAuthorDto[];
  books: PaginatedResult<SearchBookItem>;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly books: BooksService,
    private readonly authors: AuthorsService,
    private readonly authorStats: AuthorStatsService,
    private readonly settings: SearchSettingsService,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(Series)
    private readonly seriesRepo: Repository<Series>,
    @InjectRepository(BookV2Meta)
    private readonly metaRepo: Repository<BookV2Meta>,
  ) {}

  /**
   * Birlashgan qidiruv (BACKEND_API.md §3.22).
   *
   * Kitoblar qismi `BooksService` ning o'sha ommaviy so'rovidan
   * foydalanadi: normalizatsiya, sinonimlar, tartib va v2
   * proyeksiyasi bir joyda qoladi, `GET /books?search=` bilan natija
   * ham ajralib ketmaydi.
   */
  async search(query: string, type: SearchType, pagination: PaginationDto): Promise<SearchResult> {
    const base = { page: 1, limit: 1, skip: 0, search: query };

    const [books, authorPage, ebook, audio] = await Promise.all([
      type === SearchType.AUTHORS
        ? Promise.resolve(
            new PaginatedResult<SearchBookItem>([], 0, pagination.page, pagination.limit),
          )
        : this.searchBooks(query, type, pagination),
      // Mualliflar tabida sahifalash ishlashi kerak; boshqa tablarda
      // kartalar soni cheklangan, lekin sanoq baribir to'liq.
      this.authorPage(query, type === SearchType.AUTHORS ? pagination : AUTHOR_CARD_PAGE),
      this.books.countPublic({ ...base, format: BookFormat.EBOOK }),
      this.books.countPublic({ ...base, format: BookFormat.AUDIO }),
    ]);

    // "Hammasi" tabida jami allaqachon `getManyAndCount` dan ma'lum —
    // qayta so'rash eng og'ir so'rovni bekorga takrorlardi.
    const all = type === SearchType.ALL ? books.meta.total : await this.books.countPublic(base);

    const authors =
      type === SearchType.ALL || type === SearchType.AUTHORS
        ? await this.decorateAuthors(authorPage.items)
        : [];

    return {
      counts: { all, ebook, audio, authors: authorPage.meta.total },
      authors,
      // Mualliflar tabida sahifa ma'lumoti mualliflarniki bo'lsin —
      // aks holda klientda "keyingi sahifa" belgisi yo'qolardi.
      books:
        type === SearchType.AUTHORS
          ? new PaginatedResult<SearchBookItem>(
              [],
              authorPage.meta.total,
              pagination.page,
              pagination.limit,
            )
          : books,
    };
  }

  private async searchBooks(
    query: string,
    type: SearchType,
    pagination: PaginationDto,
  ): Promise<PaginatedResult<SearchBookItem>> {
    const format =
      type === SearchType.EBOOK
        ? BookFormat.EBOOK
        : type === SearchType.AUDIO
          ? BookFormat.AUDIO
          : undefined;

    const page = await this.books.listPublic({
      page: pagination.page,
      limit: pagination.limit,
      skip: pagination.skip,
      search: query,
      format,
    });

    const rules = await this.settings.getRules();
    const variants = buildVariants(query, rules);
    // Til aniqlanmasa o'zbekcha — `findMatch` ham shunday fallback qiladi.
    const locale = currentLang() ?? 'uz';

    const items: SearchBookItem[] = page.items.map((book) => ({
      book,
      match: findMatch(book.title, book.description, variants, rules, locale),
    }));

    return new PaginatedResult<SearchBookItem>(
      items,
      page.meta.total,
      pagination.page,
      pagination.limit,
    );
  }

  private authorPage(query: string, pagination: PaginationDto) {
    return this.authors.findPublicAuthors({
      page: pagination.page,
      limit: pagination.limit,
      skip: pagination.skip,
      search: query,
    } as PaginationDto);
  }

  /** Muallif kartalari: kitoblar soni va eng katta turkumi bilan. */
  private async decorateAuthors(items: Author[]): Promise<SearchAuthorDto[]> {
    const page = { items };
    if (!page.items.length) {
      return [];
    }

    const ids = page.items.map((author) => author.id);
    const [stats, series] = await Promise.all([
      this.authorStats.forAuthors(ids),
      this.largestSeries(ids),
    ]);

    return page.items.map((author) => ({
      id: author.id,
      name: author.name,
      initials: initialsOf(author.name),
      bookCount: stats.get(author.id)?.bookCount ?? 0,
      // §6: kartada rasm kerak, ilgari faqat `initials` kelardi.
      photoUrl: author.photoUrl ?? null,
      series: series.get(author.id) ?? null,
    }));
  }

  /**
   * Har muallif uchun eng ko'p kitobli turkum.
   *
   * Muallif bir nechta turkumda qatnashishi mumkin, kartada esa
   * bittasi ko'rsatiladi ("«Binafsha shu'lasi» turkumi · 2 ta kitob").
   */
  private async largestSeries(
    authorIds: string[],
  ): Promise<Map<string, { name: LocalizedText; bookCount: number }>> {
    const rows = await this.metaRepo
      .createQueryBuilder('meta')
      .innerJoin('book_authors', 'ba', 'ba."booksId" = meta.book_id')
      .innerJoin(
        'books',
        'b',
        "b.id = meta.book_id AND b.deleted_at IS NULL AND b.status = 'PUBLISHED'",
      )
      // Turkum **shu yerda** filtrlanadi: avval eng kattasi tanlanib,
      // keyin nofaoli tashlansa, muallifda faol turkum bo'lsa ham
      // karta `series: null` bo'lib qolardi.
      .innerJoin('series', 's', 's.id = meta.series_id AND s.deleted_at IS NULL AND s."isActive"')
      .select('ba."authorsId"', 'authorId')
      .addSelect('meta.series_id', 'seriesId')
      .addSelect('COUNT(*)', 'count')
      .where('ba."authorsId" IN (:...authorIds)', { authorIds })
      .andWhere('meta.series_id IS NOT NULL')
      .groupBy('ba."authorsId"')
      .addGroupBy('meta.series_id')
      .getRawMany<{ authorId: string; seriesId: string; count: string }>();

    if (!rows.length) {
      return new Map();
    }

    // Har muallif uchun eng kattasi.
    const best = new Map<string, { seriesId: string; count: number }>();
    for (const row of rows) {
      const count = Number(row.count);
      const current = best.get(row.authorId);
      if (!current || count > current.count) {
        best.set(row.authorId, { seriesId: row.seriesId, count });
      }
    }

    const seriesIds = [...new Set([...best.values()].map((item) => item.seriesId))];
    const [seriesRows, totals] = await Promise.all([
      this.seriesRepo.find({ where: { id: In(seriesIds) } }),
      countBooksBySeries(this.metaRepo, seriesIds, true),
    ]);
    const byId = new Map(seriesRows.map((row) => [row.id, row]));

    const result = new Map<string, { name: LocalizedText; bookCount: number }>();
    for (const [authorId, { seriesId }] of best) {
      const series = byId.get(seriesId);
      if (series) {
        // Kartadagi son — turkumdagi **barcha** kitoblar, faqat shu
        // muallifnikilari emas ("turkumi · 2 ta kitob").
        result.set(authorId, { name: series.name, bookCount: totals.get(seriesId) ?? 0 });
      }
    }
    return result;
  }

  /**
   * Qidiruv takliflari (content.md §3).
   *
   * Faol qoidalar tartibda tekshiriladi: normallashtirilgan so'rov
   * ichida trigger uchrasa, o'sha qoidaning takliflari qo'shiladi;
   * keyin `fallback`. Takrorlar olib tashlanadi, `maxItems` ta
   * qaytadi.
   */
  async suggestions(query: string | undefined): Promise<SuggestionDto[]> {
    const [rules, config] = await Promise.all([
      this.settings.getRules(),
      this.settings.getSuggestions(),
    ]);

    const variants = query ? buildVariants(query, rules) : [];
    const picked: SuggestionItem[] = [];

    for (const rule of config.rules) {
      const hit = rule.triggers.some((trigger) => {
        const normalized = buildVariants(trigger, rules)[0];
        return !!normalized && variants.some((variant) => variant.includes(normalized));
      });
      if (hit) {
        picked.push(...rule.suggestions);
      }
    }
    picked.push(...config.fallback);

    return this.materialize(picked, config.maxItems);
  }

  /**
   * Takliflarni javob shakliga o'tkazadi.
   *
   * `CATEGORY` turi uchun kategoriya nomi bazadan olinadi: admin
   * yorliq yozmasligi mumkin, o'chirilgan yoki nofaol kategoriya esa
   * umuman tashlanadi — ilova bosilganda bo'sh ro'yxatga tushmasin.
   */
  private async materialize(items: SuggestionItem[], maxItems: number): Promise<SuggestionDto[]> {
    const categoryIds = [
      ...new Set(
        items
          .filter((item) => item.type === 'CATEGORY' && item.categoryId)
          .map((item) => item.categoryId as string),
      ),
    ];
    const categories = categoryIds.length
      ? await this.categoryRepo.find({ where: { id: In(categoryIds), isActive: true } })
      : [];
    const byId = new Map(categories.map((category) => [category.id, category]));

    const result: SuggestionDto[] = [];
    const seen = new Set<string>();

    for (const item of items) {
      if (result.length >= maxItems) {
        break;
      }

      if (item.type === 'CATEGORY') {
        const category = item.categoryId ? byId.get(item.categoryId) : undefined;
        if (!category || seen.has(`c:${category.id}`)) {
          continue;
        }
        seen.add(`c:${category.id}`);
        result.push({ type: 'CATEGORY', id: category.id, label: category.name });
        continue;
      }

      const label = item.label as LocalizedText | null;
      const key = `q:${label?.uz ?? JSON.stringify(label)}`;
      if (!label || seen.has(key)) {
        continue;
      }
      seen.add(key);
      result.push({ type: 'QUERY', id: null, label });
    }

    return result;
  }
}

/** "Usoma Muslim" → "UM"; bitta so'zda bitta harf. */
export function initialsOf(name: LocalizedText | null): string {
  const text = (name?.uz ?? Object.values(name ?? {})[0] ?? '').trim();
  if (!text) {
    return '';
  }
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase() ?? '')
    .join('');
}
