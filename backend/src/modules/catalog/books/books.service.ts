import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  EntityTarget,
  In,
  ObjectLiteral,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { BaseService } from '@common/services';
import { PaginatedResult } from '@common/dto';
import { LocalizedText } from '@common/localization';
import { StorageService } from '@storage';
import { cached, RedisService } from '@redis';
import { Author } from '../authors/author.entity';
import { Category } from '../categories/category.entity';
import { Collection } from '../collections/collection.entity';
import { Book } from './book.entity';
import { BookV2Meta } from './book-v2-meta.entity';
import { BookV2ProjectionService } from './book-v2-projection.service';
import { BOOK_DETAIL_CACHE_TTL, BookCacheService } from './book-cache.service';
import { SearchSettingsService } from '@modules/search/search-settings.service';
import {
  buildVariants,
  isUnmatchableQuery,
  likePattern,
  normalizedSql,
} from '@modules/search/search-query';
import { BookEdition } from './book-edition.entity';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { BookSort, POPULAR_PERIOD_DAYS, PopularPeriod } from './book-sort.enum';
import { BookFilterDto } from './dto/book-filter.dto';
import { AdminBookFilterDto } from './dto/admin-book-filter.dto';
import { BookEditionInputDto } from './dto/book-edition-input.dto';
import { SavedBook } from '@modules/library/saved-book.entity';
import { BookStatus } from './book-status.enum';
import { stripTocFromList } from './book-list.util';
import { BookFormat } from './book-format.enum';
import { BookAccessType } from './book-access-type.enum';
import { activeFormats } from './book-pricing';

/** findOne uchun barcha bog'lanishlar bilan. */
const BOOK_RELATIONS = {
  authors: true,
  categories: true,
  collections: true,
  editions: true,
} as const;

/** Bosh sahifa ro'yxatlari keshi (sekund) — yangilanish kechikishi maqbul. */
/**
 * `/books/popular` keshlanadigan ro'yxat uzunligi.
 *
 * Kontrollerdagi eng katta `limit` (50) bilan bir xil: kichikroq
 * bo'lsa `?limit=50` kesh ustidan qolgan qismni olib kelolmasdi.
 */
const POPULAR_CACHE_SIZE = 50;

const HOME_CACHE_TTL = 60;

/**
 * `subscriptionFrom` ni sanaga aylantiradi. DTO formatni tekshiradi,
 * lekin bu yerda ham himoya: noto'g'ri qiymat `Invalid Date` bo'lib
 * bazaga yetib, `500` bermasin.
 */
function parseSubscriptionFrom(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException('catalog.invalid_subscription_from');
  }
  return date;
}

@Injectable()
export class BooksService extends BaseService<Book> {
  constructor(
    @InjectRepository(Book)
    repository: Repository<Book>,
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
    private readonly redis: RedisService,
    private readonly v2Projection: BookV2ProjectionService,
    private readonly bookCache: BookCacheService,
    private readonly searchSettings: SearchSettingsService,
  ) {
    super(repository, 'book');
  }

  /** Kitob muqovasini yuklaydi va eski muqovani almashtiradi. */
  async setCover(id: string, file?: Express.Multer.File): Promise<Book> {
    const book = await this.findById(id);
    book.coverUrl = await this.storage.replaceImage({
      folder: 'books',
      file,
      previousUrl: book.coverUrl,
    });
    await this.repository.save(book);
    // Muqova o'zgardi — keshdagi eski havola qolib ketmasin.
    await this.invalidateDetailCache(book);
    // Muqova odatda kitob nashrdan oldin yuklanadi, shuning uchun admin
    // sifatida o'qiladi: aks holda qoralama kitob uchun fayl saqlanib,
    // javob 404 qaytarardi.
    return this.findDetailedByIdOrSlug(id, true);
  }

  /** Yangi kitob — bog'lanishlar va formatlar bilan (atomar). */
  async create(dto: CreateBookDto): Promise<Book> {
    this.assertDistinctFormats(dto.editions);

    return this.dataSource.transaction(async (manager) => {
      const accessType = dto.accessType ?? BookAccessType.PURCHASE;
      const slug = await this.generateSlug(manager, dto.title);
      const book = manager.create(Book, {
        title: dto.title,
        slug,
        description: dto.description ?? null,
        coverUrl: dto.coverUrl ?? null,
        accessType,
        // Narx faqat PURCHASEda; FREE/SUBSCRIPTION alohida sotilmaydi.
        price: accessType === BookAccessType.PURCHASE ? (dto.price ?? null) : null,
        ebookPrice: accessType === BookAccessType.PURCHASE ? (dto.ebookPrice ?? null) : null,
        audioPrice: accessType === BookAccessType.PURCHASE ? (dto.audioPrice ?? null) : null,
        subscriptionFrom:
          accessType === BookAccessType.PURCHASE
            ? parseSubscriptionFrom(dto.subscriptionFrom)
            : null,
        mxikCode: dto.mxikCode ?? null,
        packageCode: dto.packageCode ?? null,
        vatPercent: dto.vatPercent ?? null,
        publishedYear: dto.publishedYear ?? null,
        isbn: dto.isbn ?? null,
        sortOrder: dto.sortOrder ?? 0,
        status: dto.status ?? BookStatus.DRAFT,
        authors: await this.loadByIds(manager, Author, dto.authorIds),
        categories: await this.loadByIds(manager, Category, dto.categoryIds),
        collections: await this.loadByIds(manager, Collection, dto.collectionIds),
        editions: dto.editions.map((edition) => this.buildEdition(manager, edition)),
      });
      // PUBLISHED kitob muqovasiz bo'lmasligi kerak (muqova alohida yuklanadi).
      this.assertCoverForPublish(book.status, book.coverUrl);
      this.assertFormatPricesComplete(book);
      this.applyDueSubscriptionMove(book);

      const saved = await manager.save(book);
      return this.findDetailed(manager, saved.id);
    });
  }

  /** Kitobni yangilash — berilgan maydonlar/bog'lanishlar/formatlar almashtiriladi. */
  async update(id: string, dto: UpdateBookDto): Promise<Book> {
    if (dto.editions) {
      this.assertDistinctFormats(dto.editions);
    }

    // O'chiriladigan formatlarga tegishli R2 fayl kalitlari — tranzaksiyadan
    // keyin best-effort tozalanadi (DB cascade asset yozuvini o'chiradi, lekin
    // R2'dagi ciphertext yetim qolmasligi uchun).
    const orphanKeys: string[] = [];

    const result = await this.dataSource.transaction(async (manager) => {
      // Qator qulfi: soatlik obunaga o'tkazish (B6) bilan poyga bo'lmasin —
      // aks holda ish `SUBSCRIPTION` + narx `NULL` yozib, bu saqlash eski
      // nusxadan narxni qaytarib qo'yardi. Ish qulfni kutadi va shartini
      // yangi qiymat bo'yicha qayta tekshiradi. Alohida so'rov: relation
      // join'li `FOR UPDATE` Postgres'da yiqiladi.
      await manager.query('SELECT 1 FROM books WHERE id = $1 FOR UPDATE', [id]);
      const book = await manager.findOne(Book, {
        where: { id },
        relations: BOOK_RELATIONS,
        relationLoadStrategy: 'query',
      });
      if (!book) {
        throw new NotFoundException(this.notFoundMessage());
      }

      if (!book.slug) {
        book.slug = await this.generateSlug(manager, dto.title ?? book.title);
      }

      if (dto.title !== undefined) book.title = dto.title;
      if (dto.description !== undefined) book.description = dto.description ?? null;
      if (dto.coverUrl !== undefined) book.coverUrl = dto.coverUrl ?? null;
      this.applyAccessAndPricing(book, dto);
      if (dto.mxikCode !== undefined) book.mxikCode = dto.mxikCode ?? null;
      if (dto.packageCode !== undefined) book.packageCode = dto.packageCode ?? null;
      if (dto.vatPercent !== undefined) book.vatPercent = dto.vatPercent ?? null;
      if (dto.publishedYear !== undefined) book.publishedYear = dto.publishedYear ?? null;
      if (dto.isbn !== undefined) book.isbn = dto.isbn ?? null;
      if (dto.sortOrder !== undefined) book.sortOrder = dto.sortOrder;
      if (dto.status !== undefined) book.status = dto.status;

      if (dto.authorIds) {
        book.authors = await this.loadByIds(manager, Author, dto.authorIds);
      }
      if (dto.categoryIds) {
        book.categories = await this.loadByIds(manager, Category, dto.categoryIds);
      }
      if (dto.collectionIds) {
        book.collections = await this.loadByIds(manager, Collection, dto.collectionIds);
      }

      // Formatlar berilsa — format bo'yicha upsert: mavjudini yangilaymiz
      // (ID saqlanadi, kelajakda fayl/boblar bog'lanishi uzilmaydi), yangisini
      // quramiz, kiruvchida yo'q formatni o'chiramiz.
      if (dto.editions) {
        const existing = book.editions ?? [];
        const incomingFormats = new Set(dto.editions.map((e) => e.format));

        const removeIds = existing
          .filter((edition) => !incomingFormats.has(edition.format))
          .map((edition) => edition.id);
        if (removeIds.length) {
          const assets = await manager.find(EncryptedAsset, {
            where: { editionId: In(removeIds) },
            select: { r2Key: true, rawKey: true },
          });
          for (const asset of assets) {
            if (asset.r2Key) orphanKeys.push(asset.r2Key);
            if (asset.rawKey) orphanKeys.push(asset.rawKey);
          }
          await manager.delete(BookEdition, { id: In(removeIds) });
        }

        book.editions = dto.editions.map((input) => {
          const edition =
            existing.find((e) => e.format === input.format) ?? this.buildEdition(manager, input);
          edition.narrator = input.narrator ?? null;
          edition.durationSeconds = input.durationSeconds ?? null;
          edition.pageCount = input.pageCount ?? null;
          edition.isActive = input.isActive ?? true;
          return edition;
        });
      }

      // PUBLISHED qilishdan oldin muqova mavjudligini talab qilamiz.
      this.assertCoverForPublish(book.status, book.coverUrl);
      this.assertFormatPricesComplete(book);
      this.applyDueSubscriptionMove(book);

      await manager.save(book);
      return this.findDetailed(manager, id);
    });

    // Kesh darhol — R2 tozalashdan OLDIN. Aks holda o'nlab sekundlik
    // tarmoq sikli davomida tranzaksiyadan oldin o'qigan parallel so'rov
    // eskirgan (hali `PUBLISHED`) nusxani keshga yozib ulgurardi va u
    // to'liq TTL (5 daqiqa) yashab qolardi.
    await this.invalidateDetailCache(result);

    // Yetim R2 fayllar (maxfiy bucket) — best-effort, asosiy oqimni buzmaydi.
    for (const key of orphanKeys) {
      await this.storage.deleteContent(key).catch(() => undefined);
    }
    return result;
  }

  private async invalidateDetailCache(book: Book): Promise<void> {
    await this.bookCache.invalidate(book);
  }

  /**
   * Soft-delete — keshni ham tozalaydi.
   *
   * `BaseService.remove` faqat bazaga tegadi; keshsiz o'chirilgan kitob
   * TTL tugaguncha (5 daqiqa) ommaviy o'qilaverardi.
   */
  async remove(id: string): Promise<void> {
    const book = await this.findById(id);

    // Kitob turkumdan ham chiqariladi. `book_v2_meta` da `deleted_at`
    // yo'q, shuning uchun bog'lanish qolsa: turkum "bo'sh" ko'rinib
    // o'chirilmas, o'chirilgan kitobning tartib raqami esa boshqa
    // kitobga berilmay, 409 chiqaverardi. Bitta tranzaksiyada —
    // yarim bajarilgan holat qolmasin.
    await this.dataSource.transaction(async (manager) => {
      await manager.update(BookV2Meta, { bookId: id }, { seriesId: null, seriesIndex: null });
      await manager.softRemove(book);
    });

    await this.invalidateDetailCache(book);
  }

  /** Ommaviy: filtrlangan, sahifalangan ro'yxat (faqat PUBLISHED). */
  async listPublic(filter: BookFilterDto): Promise<PaginatedResult<Book>> {
    return this.queryList(filter, { onlyPublished: true });
  }

  /**
   * "O'xshash kitoblar" (BACKEND_API.md §3.17).
   *
   * Avval admin qo'lda tanlaganlari (`similarBookIds`, o'sha tartibda),
   * keyin yetmagani birinchi kategoriya bo'yicha avtomatik to'ldiriladi
   * — admin har kitobga ro'yxat kiritib chiqishi shart emas.
   *
   * Ikkala manba ham **faqat `PUBLISHED`**: `similarBookIds` ga qoralama
   * kitob ham yozilishi mumkin (admin uni nashrga tayyorlayotgan
   * bo'lishi mumkin), ommaviy javobda esa u ko'rinmasligi kerak.
   */
  async listSimilar(idOrSlug: string, limit: number): Promise<Book[]> {
    const book = await this.findDetailedByIdOrSlug(idOrSlug);
    const meta = await this.repository.manager.findOne(BookV2Meta, {
      where: { bookId: book.id },
      select: { bookId: true, similarBookIds: true },
    });

    const manual = await this.publishedByIds(meta?.similarBookIds ?? [], book.id);
    if (manual.length >= limit) {
      return manual.slice(0, limit);
    }

    // Kategoriyalar M2M tartibsiz yuklanadi: barqaror tanlov bo'lmasa
    // o'xshashlar ro'yxati kesh muddati tugagach sababsiz almashardi.
    const categoryId = [...(book.categories ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
    )[0]?.id;
    if (!categoryId) {
      return manual;
    }

    const excluded = [book.id, ...manual.map((item) => item.id)];
    const auto = await this.repository
      .createQueryBuilder('book')
      // Tartiblash ustunlari ham select'da bo'lishi SHART: join bilan `take`
      // ishlatilganda TypeORM DISTINCT subquery quradi va ORDER BY
      // ustunlariga murojaat qiladi (`homeFeedQuery` da ham xuddi shunday).
      .select(['book.id', 'book.avgRating', 'book.createdAt'])
      .innerJoin('book.categories', 'c', 'c.id = :categoryId', { categoryId })
      .where('book.status = :status', { status: BookStatus.PUBLISHED })
      .andWhere('book.id NOT IN (:...excluded)', { excluded })
      .orderBy('book.avgRating', 'DESC')
      .addOrderBy('book.createdAt', 'DESC')
      .take(limit - manual.length)
      .getMany();

    return [...manual, ...(await this.hydrate(auto.map((item) => item.id)))];
  }

  /** Berilgan tartibni saqlagan holda faqat nashr qilingan kitoblar. */
  private async publishedByIds(ids: string[], excludeId: string): Promise<Book[]> {
    const wanted = ids.filter((id) => id !== excludeId);
    if (!wanted.length) {
      return [];
    }

    const found = await this.repository.find({
      where: { id: In(wanted), status: BookStatus.PUBLISHED },
      select: { id: true },
    });
    const published = new Set(found.map((book) => book.id));
    return this.hydrate(wanted.filter((id) => published.has(id)));
  }

  /** Admin: barcha kitoblar (har holat); `status` bilan filtrlasa bo'ladi. */
  async listAdmin(filter: AdminBookFilterDto): Promise<PaginatedResult<Book>> {
    return this.queryList(filter, { status: filter.status, forAdmin: true });
  }

  /**
   * Kitoblar ro'yxatini quradi. Fasetlar `innerJoin` (select'siz) bilan filtrlaydi
   * — sahifalash to'g'ri ishlaydi; bog'lanishlar alohida hydrate qilinadi.
   */
  private async queryList(
    filter: BookFilterDto,
    opts: { onlyPublished?: boolean; status?: BookStatus; forAdmin?: boolean },
  ): Promise<PaginatedResult<Book>> {
    const qb = await this.buildListQuery(filter, opts);
    qb.skip(filter.skip).take(filter.limit);

    const [books, total] = await qb.getManyAndCount();
    const hydrated = await this.hydrate(
      books.map((book) => book.id),
      { forAdmin: opts.forAdmin },
    );
    return new PaginatedResult<Book>(hydrated, total, filter.page, filter.limit);
  }

  /**
   * Ommaviy ro'yxat so'rovidagi kitoblar soni.
   *
   * `GET /search` tab sanoqlari uchun: so'rov aynan `listPublic`
   * niki bilan bir xil quriladi, shuning uchun sanoq va ro'yxat
   * hech qachon ajralib ketmaydi.
   */
  async countPublic(filter: BookFilterDto): Promise<number> {
    const qb = await this.buildListQuery(filter, { onlyPublished: true });
    return qb.getCount();
  }

  /** Filtr va tartibni qo'llaydi; sahifalash chaqiruvchida. */
  private async buildListQuery(
    filter: BookFilterDto,
    opts: { onlyPublished?: boolean; status?: BookStatus; forAdmin?: boolean },
  ): Promise<SelectQueryBuilder<Book>> {
    const qb = this.repository.createQueryBuilder('book');

    if (opts.onlyPublished) {
      qb.andWhere('book.status = :status', { status: BookStatus.PUBLISHED });
    } else if (opts.status) {
      qb.andWhere('book.status = :status', { status: opts.status });
    }

    if (filter.categoryId) {
      qb.innerJoin('book.categories', 'fc', 'fc.id = :categoryId', {
        categoryId: filter.categoryId,
      });
    }
    if (filter.authorId) {
      qb.innerJoin('book.authors', 'fa', 'fa.id = :authorId', {
        authorId: filter.authorId,
      });
    }
    if (filter.collectionId) {
      qb.innerJoin('book.collections', 'fcol', 'fcol.id = :collectionId', {
        collectionId: filter.collectionId,
      });
    }
    if (filter.format) {
      qb.innerJoin('book.editions', 'fe', 'fe.format = :format', {
        format: filter.format,
      });
    }
    if (filter.accessType !== undefined) {
      qb.andWhere('book.accessType = :accessType', {
        accessType: filter.accessType,
      });
    }
    if (filter.maxDurationSeconds !== undefined) {
      // Filtr **audio davomiyligi** haqida, ya'ni `format=EBOOK`
      // bilan birga kelsa natija ma'nosiz kesishma bo'lardi:
      // "e-kitobi bor **va** bir soatgacha audiosi bor". Jimgina
      // bo'sh ro'yxat qaytarish o'rniga xato aytiladi.
      if (filter.format !== undefined && filter.format !== BookFormat.AUDIO) {
        throw new BadRequestException('catalog.duration_audio_only');
      }
      applyMaxDuration(qb, filter.maxDurationSeconds);
    }
    const titleMatch = filter.search ? await this.applySearch(qb, filter.search) : null;

    // Nomdagi moslik birinchi (BACKEND_API.md §3.22): tavsifda yoki
    // muallif ismida topilgan kitob pastroqda tursin.
    //
    // Ifoda to'g'ridan-to'g'ri `orderBy` ga BERILMAYDI, balki taxallus
    // bilan `select` ga qo'shiladi. Sabab: `take` + relation join
    // bo'lganda TypeORM DISTINCT pastki so'rov quradi va har bir
    // ORDER BY kalitini nuqtagacha bo'lgan qismi bo'yicha taxallus deb
    // izlaydi — ifodadagi `book.title` tufayli "alias was not found"
    // bilan 500 berardi (`search=...&categoryId=...` jonli sinaldi).
    if (titleMatch) {
      qb.addSelect(`CASE WHEN ${titleMatch} THEN 0 ELSE 1 END`, 'title_rank').orderBy(
        'title_rank',
        'ASC',
      );
    }

    // So'ralgan saralash standart tartib **o'rniga** qo'llanadi,
    // lekin qidiruvdagi "nomda topildi" ustunligidan keyin: aks
    // holda nomida aniq moslik bor kitob tavsifida topilganidan
    // pastga tushib, qidiruv buzuq ko'rinardi.
    //
    // `sort` berilmasa hech narsa o'zgarmaydi — adminka kitoblar
    // ro'yxati ham shu so'rovdan oziqlanadi.
    applySort(qb, filter.sort, titleMatch !== null);
    return qb;
  }

  /**
   * Qidiruv shartini qo'shadi va "nomda topildi" ifodasini qaytaradi.
   *
   * Qidiriladigan joylar (BACKEND_API.md §3.22): kitob **nomi**,
   * **tavsifi** va **muallif ismi** — ilgari faqat nom edi, shuning
   * uchun `search=mehmonxona` (tavsifda bor) va `search=Josim`
   * (muallif) hech narsa topmasdi.
   *
   * Muallif bo'yicha moslik `EXISTS` bilan: `innerJoin` qo'shilsa,
   * bir nechta mualliflik kitob takrorlanib, `meta.total` buzilardi.
   */
  private async applySearch(qb: SelectQueryBuilder<Book>, search: string): Promise<string | null> {
    const rules = await this.searchSettings.getRules();
    const variants = buildVariants(search, rules);
    if (!variants.length) {
      // Normalizatsiyadan keyin hech narsa qolmasa shartni tashlab
      // ketmaymiz — sabab `isUnmatchableQuery` izohida.
      if (isUnmatchableQuery(search, variants)) {
        qb.andWhere('1 = 0');
      }
      return null;
    }

    const params: Record<string, unknown> = {};
    const titleExpr = normalizedSql('book.title', rules, params, 'st');
    const descExpr = normalizedSql('book.description', rules, params, 'sd');
    const authorExpr = normalizedSql('a.name', rules, params, 'sa');

    const titleConditions: string[] = [];
    const allConditions: string[] = [];

    variants.forEach((variant, index) => {
      const key = `sq${index}`;
      params[key] = likePattern(variant);
      titleConditions.push(`${titleExpr} LIKE :${key}`);
      allConditions.push(
        `${titleExpr} LIKE :${key}`,
        `${descExpr} LIKE :${key}`,
        `EXISTS (
          SELECT 1 FROM book_authors ba
          JOIN authors a ON a.id = ba."authorsId" AND a.deleted_at IS NULL
          WHERE ba."booksId" = book.id AND ${authorExpr} LIKE :${key}
        )`,
      );
    });

    qb.andWhere(`(${allConditions.join(' OR ')})`, params);
    return `(${titleConditions.join(' OR ')})`;
  }

  /**
   * Bitta kitob (barcha bog'lanishlar bilan).
   *
   * Endpoint ochiq (token shart emas), shuning uchun **nashr qilinmagan
   * kitob oddiy foydalanuvchiga ko'rinmaydi**: aks holda chiqmagan
   * kitobning nomi, tavsifi va mundarijasi tokensiz o'qilardi.
   *
   * Admin esa har holatni ko'radi — adminka tahrirlash ekranini aynan shu
   * endpointdan to'ldiradi (alohida admin detail endpointi yo'q) va
   * fiskal maydonlar unga kerak.
   *
   * Kesh kaliti rolga bog'liq: bitta kalit bo'lsa, adminning so'rovi
   * qoralama kitobni va soliq kodlarini ommaviy keshga yozib qo'yardi.
   */
  async findDetailedByIdOrSlug(
    idOrSlug: string,
    isAdmin = false,
    /** Berilsa javobga `isSaved` qo'shiladi (§3.17, mobil feedback #23). */
    userId?: string,
  ): Promise<Book & { isSaved: boolean }> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    // Kesh kaliti normallashtiriladi: UUID katta harflar bilan kelsa ham
    // `invalidateDetailCache` o'chiradigan kalit bilan bir xil bo'lsin.
    const identifier = isUuid ? idOrSlug.toLowerCase() : idOrSlug;
    const identity = isUuid ? { id: identifier } : { slug: identifier };

    const load = async () => {
      const book = await this.repository.manager.findOne(Book, {
        where: isAdmin ? identity : { ...identity, status: BookStatus.PUBLISHED },
        relations: BOOK_RELATIONS,
        relationLoadStrategy: 'query',
      });
      if (!book) {
        throw new NotFoundException(this.notFoundMessage());
      }
      // Proyeksiya kesh **ichida**: tashqarida bo'lsa, har so'rovda
      // uchta qo'shimcha so'rov ketardi.
      await this.v2Projection.attach([book], { forAdmin: isAdmin });
      return isAdmin ? this.attachFiscalFields(book) : book;
    };

    // Admin keshdan o'qimaydi: tahrirlash ekranida eng yangi holat kerak,
    // va uning javobi ommaviy keshga tushmasligi shart.
    const book = await (isAdmin
      ? load()
      : cached(this.redis, this.bookCache.key(identifier), BOOK_DETAIL_CACHE_TTL, load));

    // `isSaved` **kesh tashqarisida** qo'shiladi va keshdagi obyekt
    // o'zgartirilmaydi (nusxa qaytadi): qiymat foydalanuvchiga xos,
    // keshga tushsa boshqa odamga ko'rinardi. `cached()` qiymatni
    // qaytarishdan **oldin** seriyalaydi, shuning uchun bu yerdagi
    // qo'shimcha keshdagi satrga tushmaydi.
    //
    // Ilgari maydon umuman yo'q edi va ilova belgini saqlangan
    // kitoblar **ro'yxatidan** aniqlardi — ro'yxat sahifalangani
    // uchun 100 tadan ortiq saqlangan kitobda belgi noto'g'ri
    // chiqardi (mobil feedback #23).
    //
    // Tokensiz ham **`false` qaytadi**, maydon tushib qolmaydi:
    // §3.17 da `isSaved` mavjud shartnomaning bir qismi
    // (`book_model.dart`), ya'ni uni ba'zan yubormaslik "browse
    // before login" yo'lida ilovaning dekoderini yiqitardi.
    if (!userId) {
      return { ...book, isSaved: false };
    }

    const saved = await this.dataSource
      .getRepository(SavedBook)
      .count({ where: { userId, bookId: book.id } });
    return { ...book, isSaved: saved > 0 };
  }

  /**
   * Bosh sahifa: yangi kitoblar (chop etilgan, eng so'nggisi birinchi).
   * `format` berilsa — faqat shu formatdagi (AUDIO/EBOOK) kitoblar. Keshlangan.
   */
  listNew(limit: number, format?: BookFormat): Promise<Book[]> {
    return cached(this.redis, this.homeCacheKey('new', limit, format), HOME_CACHE_TTL, async () => {
      const rows = await this.homeFeedQuery(format)
        .orderBy('book.createdAt', 'DESC')
        .take(limit)
        .getMany();
      return this.hydrate(rows.map((row) => row.id));
    });
  }

  /**
   * Bosh sahifa: tavsiya etilganlar — yuqori reyting va ko'p sharhli kitoblar
   * (mashhurlik). Reyting teng bo'lsa yangi kitob ustun. Keshlangan.
   */
  listRecommended(limit: number, format?: BookFormat, categoryId?: string): Promise<Book[]> {
    return cached(
      this.redis,
      this.homeCacheKey('rec', limit, format, categoryId),
      HOME_CACHE_TTL,
      async () => {
        const rows = await this.homeFeedQuery(format, categoryId)
          .orderBy('book.avgRating', 'DESC')
          .addOrderBy('book.reviewCount', 'DESC')
          .addOrderBy('book.createdAt', 'DESC')
          .take(limit)
          .getMany();
        return this.hydrate(rows.map((row) => row.id));
      },
    );
  }

  /**
   * "Eng ko'p tinglangan" (§3.21, mobil feedback §5).
   *
   * Tartib — **haqiqiy tinglash/o'qish daqiqalari**
   * (`activity_sessions.accepted_seconds`), sharh soni emas: ilgari
   * ilova buni qurilmada `reviewCount` + `avgRating` bilan
   * taqlid qilardi, bu esa "ko'p sharh olgan" ni "ko'p tinglangan"
   * deb ko'rsatardi.
   *
   * **Zaxira bilan:** sessiya ma'lumoti yetarli bo'lmasa (yangi
   * katalog yoki tor davr) qolgan o'rinlar sharh soni bo'yicha
   * to'ldiriladi. Aks holda bo'lim ilovada bo'sh ko'rinar va
   * "hali hech kim tinglamagan" degani "bo'lim buzuq" bilan
   * aralashib ketardi.
   *
   * `accepted_seconds` ishlatiladi, `raw_seconds` emas: anti-cheat
   * rad etgan vaqt mashhurlikni ham ko'tarmasligi kerak.
   */
  async listPopular(
    limit: number,
    period: PopularPeriod,
    format?: BookFormat,
    filters: PopularFilters = {},
  ): Promise<Book[]> {
    const { categoryId, maxDurationSeconds } = filters;
    if (maxDurationSeconds !== undefined && format !== undefined && format !== BookFormat.AUDIO) {
      // `queryList` dagi bilan bir xil qoida va bir xil xato kaliti:
      // ikki endpoint bitta chip uchun turlicha javob bermasin.
      throw new BadRequestException('catalog.duration_audio_only');
    }

    // **`limit` kesh kalitida yo'q.** Bo'lsa, bitta natija to'plami
    // 50 xil kalitga yoyilar (50 × 4 davr × 3 format = 600) va
    // `?limit=1..50` ni aylanib chiqqan oddiy, autentifikatsiyasiz
    // klient daqiqada o'nlab **sovuq** yurishni majburlardi — har
    // biri `activity_sessions` bo'yicha to'liq agregat. Shuning
    // uchun har doim eng katta o'lcham keshlanadi va kerakli qism
    // kesiladi: 600 kalit 12 ga tushadi.
    // **Filtrlangan so'rov keshlanmaydi** — aynan shu sabab bilan.
    // `categoryId` har qanday UUID bo'lishi mumkin (mavjudligi
    // tekshirilmaydi) va `maxDurationSeconds` 1..360000 oralig'idagi
    // har qanday son, ya'ni ularni kalitga qo'shish
    // autentifikatsiyasiz klientga Redis'ni cheksiz kalit bilan
    // to'ldirish yo'lini ochardi. Keshlanadigan yo'l — bosh
    // sahifaning filtrsiz chaqiruvi, ya'ni haqiqatan tez-tez
    // keladigani; janr va "1 soatgacha" chiplari esa odam qo'li
    // bilan bosiladi va jonli hisoblanadi.
    const key =
      categoryId || maxDurationSeconds !== undefined
        ? null
        : `cache:books:popular:${period}:${format ?? 'all'}`;
    // **Keshsiz yo'lda ortiqcha olinmaydi.** Keshlanganda har doim
    // eng katta o'lcham olinadi (yuqoridagi izoh), lekin kesh
    // bo'lmasa bu xarajat hech qayerda amortizatsiya qilinmaydi:
    // agregat 50 qator, keyin zaxira so'rovi 50−n, keyin 50 ta
    // kitobning bog'lanishlari yuklanadi — va `slice` ularning
    // 40 tasini tashlab ketadi, ya'ni har janr chipi bosilganda
    // kerakligidan ~5 barobar ko'p ish bajarilardi.
    const cacheSize = key === null ? limit : Math.max(limit, POPULAR_CACHE_SIZE);
    const rows = await cached(this.redis, key, HOME_CACHE_TTL, async () => {
      const days = POPULAR_PERIOD_DAYS[period];
      const since = days === null ? null : new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      // **Enum ustunlarini `::varchar` bilan solishtirib bo'lmaydi**:
      // `operator does not exist: books_status_enum = character
      // varying` — har chaqiruvda 500 bo'lardi. Mock'li test buni
      // ushlamaydi (jonli bazada topildi).
      //
      // `b.status` — **castsiz**: Postgres parametr turini
      // solishtirishdan aniqlaydi va `(status, sortOrder)` indeksi
      // ishlatilaversin. `s.format` esa `::text` ni **talab
      // qiladi**: yonidagi `$3 IS NULL` tekshiruvi tufayli parametr
      // turini aniqlab bo'lmaydi (`could not determine data type`).
      // Ikkalasi ham jonli bazada o'lchab tanlangan.
      //
      // Format so'ralganda **tirik nashr** ham talab qilinadi
      // (ikkinchi `EXISTS`): audio nashri arxivlangan kitob
      // "eshitilgan" bo'lib qolaveradi va ilova ishlamaydigan
      // "Tinglash" tugmasini ko'rsatardi. Oddiy ro'yxat
      // (format bo'yicha join) va pastdagi zaxira yo'li ham
      // o'chirilgan nashrni chiqarib tashlaydi — uchalasi bir xil
      // javob berishi kerak.
      // Filtrlar **agregatdan oldin** qo'llanadi, keyin emas: aks
      // holda "Ilmiy janrdagi eng ko'p tinglangan 10 ta" o'rniga
      // "eng ko'p tinglangan 10 tadan Ilmiy janrdagilari" chiqar va
      // janr chipi ko'pincha bo'm-bo'sh ko'rinardi.
      const rows: { book_id: string }[] = await this.repository.manager.query(
        `SELECT s.book_id
           FROM activity_sessions s
           JOIN books b ON b.id = s.book_id
                       AND b.status = $1
                       AND b.deleted_at IS NULL
          WHERE s.accepted_seconds > 0
            AND ($2::timestamptz IS NULL OR s.started_at >= $2::timestamptz)
            AND ($3::text IS NULL OR s.format::text = $3::text)
            AND (
              $3::text IS NULL
              OR EXISTS (
                   SELECT 1 FROM book_editions e
                    WHERE e."bookId" = b.id
                      AND e.format::text = $3::text
                      AND e.deleted_at IS NULL
                 )
            )
            AND (
              $5::uuid IS NULL
              OR EXISTS (
                   -- Ustun nomlari **TypeORM ko'plik standarti**
                   -- bo'yicha: "booksId" / "categoriesId"
                   -- (jonli bazadan tekshirilgan). Birlikda yozilsa
                   -- mock'li test baribir o'tib ketardi.
                   --
                   -- categories ga join **o'chirilgan turkumni**
                   -- chiqarib tashlash uchun: zaxira yo'li
                   -- (homeFeedQuery dagi innerJoin) va
                   -- GET /books?categoryId= da bu shartni TypeORM
                   -- o'zi qo'shadi, xom SQL esa qo'shmaydi. Usiz
                   -- homeSections.chipCategoryIds da qolib ketgan
                   -- o'chirilgan turkum ikki endpointda boshqacha
                   -- javob berardi — bu o'zgarish bartaraf etmoqchi
                   -- bo'lgan nomuvofiqlikning o'zi.
                   SELECT 1 FROM book_categories bc
                    JOIN categories cat ON cat.id = bc."categoriesId"
                                       AND cat.deleted_at IS NULL
                    WHERE bc."booksId" = b.id
                      AND bc."categoriesId" = $5::uuid
                 )
            )
            AND (
              $6::int IS NULL
              OR EXISTS (
                   SELECT 1 FROM book_editions e
                    WHERE e."bookId" = b.id
                      AND e.format::text = $7::text
                      AND e."durationSeconds" IS NOT NULL
                      AND e."durationSeconds" <= $6::int
                      AND e.deleted_at IS NULL
                 )
            )
          GROUP BY s.book_id
          ORDER BY SUM(s.accepted_seconds) DESC, s.book_id
          LIMIT $4::int`,
        [
          BookStatus.PUBLISHED,
          since,
          format ?? null,
          cacheSize,
          categoryId ?? null,
          maxDurationSeconds ?? null,
          BookFormat.AUDIO,
        ],
      );
      const ids = rows.map((row) => row.book_id);

      if (ids.length < cacheSize) {
        // Parametrga **nusxa** beriladi: pastda `ids` ga qo'shimcha
        // yoziladi va TypeORM parametr obyektiga havola saqlaydi,
        // ya'ni bir xil massivni keyin o'zgartirish keyingi
        // refaktoringda jimgina xatoga aylanishi mumkin.
        const exclude = [...ids];
        // Zaxira yo'li ham **aynan o'sha** filtrlarni oladi: aks
        // holda janr chipi tinglash ma'lumoti yetmaganda boshqa
        // janrdagi kitob bilan to'ldirilardi.
        const filler = await applyMaxDuration(
          this.homeFeedQuery(format, categoryId),
          maxDurationSeconds,
        )
          .andWhere(exclude.length ? 'book.id NOT IN (:...exclude)' : '1 = 1', { exclude })
          .orderBy('book.reviewCount', 'DESC')
          .addOrderBy('book.avgRating', 'DESC')
          .addOrderBy('book.createdAt', 'DESC')
          .take(cacheSize - ids.length)
          .getMany();
        ids.push(...filler.map((row) => row.id));
      }
      return this.hydrate(ids);
    });
    return rows.slice(0, limit);
  }

  /**
   * Bosh sahifa ro'yxatlari uchun umumiy so'rov: faqat chop etilgan kitoblar,
   * `format` berilsa — shu formatdagi edition'i borlari (`queryList` dagi kabi
   * select'siz `innerJoin` — `take` to'g'ri ishlaydi).
   */
  private homeFeedQuery(format?: BookFormat, categoryId?: string): SelectQueryBuilder<Book> {
    const qb = this.repository
      .createQueryBuilder('book')
      // Tartiblash ustunlari ham select'da bo'lishi SHART: join bilan `take`
      // ishlatilganda TypeORM DISTINCT subquery quradi va ORDER BY ustunlariga
      // murojaat qiladi (aks holda "column distinctAlias.book_... does not exist").
      .select(['book.id', 'book.createdAt', 'book.avgRating', 'book.reviewCount'])
      .where('book.status = :status', { status: BookStatus.PUBLISHED });

    if (format) {
      qb.innerJoin('book.editions', 'fe', 'fe.format = :format', { format });
    }
    if (categoryId) {
      qb.innerJoin('book.categories', 'fc', 'fc.id = :categoryId', { categoryId });
    }
    return qb;
  }

  /** Bosh sahifa keshi kaliti — format ham hisobga olinadi (aks holda aralashib ketadi). */
  private homeCacheKey(
    feed: 'new' | 'rec',
    limit: number,
    format?: BookFormat,
    categoryId?: string,
  ): string {
    // `categoryId` ham kalitda: aks holda "Sizga yoqishi mumkin"
    // bir turkum uchun keshlanib, boshqa turkumga ham o'sha
    // ro'yxat berilardi.
    return `cache:books:${feed}:${limit}:${format ?? 'all'}:${categoryId ?? 'all'}`;
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  private async generateSlug(manager: EntityManager, titleObj: LocalizedText): Promise<string> {
    const rawTitle = titleObj.uz || titleObj['uz-Cyrl'] || titleObj.ru || titleObj.en || 'book';
    let baseSlug = rawTitle
      .toLowerCase()
      .replace(/o'|g'/g, (m: string) => (m === "o'" ? 'o' : 'g'))
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    if (!baseSlug) baseSlug = 'book';

    let slug = baseSlug;
    let suffix = 1;
    while (await manager.findOneBy(Book, { slug })) {
      slug = `${baseSlug}-${suffix}`;
      suffix++;
    }
    return slug;
  }

  private buildEdition(manager: EntityManager, input: BookEditionInputDto): BookEdition {
    return manager.create(BookEdition, {
      format: input.format,
      narrator: input.narrator ?? null,
      durationSeconds: input.durationSeconds ?? null,
      pageCount: input.pageCount ?? null,
      isActive: input.isActive ?? true,
    });
  }

  /** ID'lar bo'yicha entity'larni yuklaydi; biror ID topilmasa — 400. */
  private async loadByIds<T extends ObjectLiteral>(
    manager: EntityManager,
    entity: EntityTarget<T>,
    ids?: string[],
  ): Promise<T[]> {
    if (!ids?.length) {
      return [];
    }
    const unique = [...new Set(ids)];
    const found = await manager.findBy(entity, {
      id: In(unique),
    } as never);
    if (found.length !== unique.length) {
      throw new BadRequestException('common.invalid_reference');
    }
    return found;
  }

  /**
   * Muqova alohida (multipart) yuklanadi — kitob yaratilgandan keyin. Shu sabab
   * PUBLISHED holatga o'tkazishdan oldin muqova mavjudligini talab qilamiz
   * (ommaviy katalogda muqovasiz kitob chiqmasligi uchun).
   */
  private assertCoverForPublish(status: BookStatus, coverUrl: string | null): void {
    if (status === BookStatus.PUBLISHED && !coverUrl) {
      throw new BadRequestException('common.cover_required_to_publish');
    }
  }

  /**
   * Kirish turi, narxlar va obunaga o'tish sanasi (B5, B6) — `update`
   * dan ajratilgan: qoidalar bir-biriga bog'liq va alohida test qilinadi.
   */
  private applyAccessAndPricing(book: Book, dto: UpdateBookDto): void {
    const previousAccessType = book.accessType;
    if (dto.accessType !== undefined) book.accessType = dto.accessType;
    if (dto.price !== undefined) book.price = dto.price ?? null;
    if (dto.ebookPrice !== undefined) book.ebookPrice = dto.ebookPrice ?? null;
    if (dto.audioPrice !== undefined) book.audioPrice = dto.audioPrice ?? null;
    if (dto.subscriptionFrom !== undefined) {
      book.subscriptionFrom = parseSubscriptionFrom(dto.subscriptionFrom);
    } else if (
      previousAccessType !== BookAccessType.PURCHASE &&
      book.accessType === BookAccessType.PURCHASE
    ) {
      // Obunaga o'tgan kitob qaytadan sotuvga chiqarilmoqda: eski
      // (o'tgan) sana qolsa, `applyDueSubscriptionMove` uni shu
      // saqlashning o'zida yana obunaga qaytarib, narxni o'chirardi.
      book.subscriptionFrom = null;
    }
    // PURCHASE bo'lmasa narx saqlanmaydi (FREE/SUBSCRIPTION alohida sotilmaydi).
    // `subscriptionFrom` esa tegilmaydi: obunaga o'tgan kitobda u
    // "qachon qo'shilgan" tarixi — oddiy tahrir uni o'chirmasin.
    if (book.accessType !== BookAccessType.PURCHASE) {
      book.price = null;
      book.ebookPrice = null;
      book.audioPrice = null;
    }
  }

  /**
   * Eksklyuziv davri allaqachon tugagan kitob (B6) — saqlashda darhol
   * obunaga o'tadi, soatlik ishni kutmaydi. Qoida
   * `BookExclusivityService.moveDueToSubscription` bilan bir xil.
   */
  private applyDueSubscriptionMove(book: Book, now: Date = new Date()): void {
    if (
      book.accessType === BookAccessType.PURCHASE &&
      book.subscriptionFrom &&
      book.subscriptionFrom <= now
    ) {
      book.accessType = BookAccessType.SUBSCRIPTION;
      book.price = null;
      book.ebookPrice = null;
      book.audioPrice = null;
    }
  }

  /**
   * Ikki formatli kitobda alohida narxlar **ikkalasi birga** (B5).
   *
   * Bittasi qo'yilsa, o'sha formatni olgan odam ikkinchisini hech
   * qanday yo'l bilan ola olmasdi: alohida sotilmaydi, "ikkalasi" esa
   * bir formatga ikki marta to'lamasin deb yopiq. Bitta formatli
   * kitobda bu muammo yo'q.
   */
  private assertFormatPricesComplete(book: Book): void {
    if (book.accessType !== BookAccessType.PURCHASE) return;
    const formats = activeFormats(book);
    const twoFormats = formats.includes(BookFormat.EBOOK) && formats.includes(BookFormat.AUDIO);
    if (twoFormats && (book.ebookPrice === null) !== (book.audioPrice === null)) {
      throw new BadRequestException('catalog.format_prices_incomplete');
    }
  }

  /** Formatlar takrorlanmasligini ta'minlaydi (masalan ikkita AUDIO bo'lmasin). */
  private assertDistinctFormats(editions: BookEditionInputDto[]): void {
    const formats = editions.map((edition) => edition.format);
    if (new Set(formats).size !== formats.length) {
      throw new BadRequestException('common.duplicate_value');
    }
  }

  /**
   * Admin javobiga fiskal maydonlarni qo'shadi.
   *
   * Ular entity'da `select: false` — ommaviy endpointlardan chiqib
   * ketmasligi uchun. Admin ularni ko'rishi shart: `PATCH /books/:id`
   * javobidan forma qayta chizilsa, saqlangan soliq kodlari bo'sh
   * ko'rinib, "saqlanmadi" degan taassurot qolardi.
   *
   * `select` obyektiga qo'shib bo'lmaydi — TypeORM'da u oq ro'yxat, ya'ni
   * qolgan barcha ustunni qo'lda sanab chiqishni talab qilardi.
   */
  private async attachFiscalFields(book: Book, manager?: EntityManager): Promise<Book> {
    const repo = manager ? manager.getRepository(Book) : this.repository;
    const fiscal = await repo.findOne({
      where: { id: book.id },
      select: { id: true, mxikCode: true, packageCode: true, vatPercent: true },
    });
    return Object.assign(book, {
      mxikCode: fiscal?.mxikCode ?? null,
      packageCode: fiscal?.packageCode ?? null,
      vatPercent: fiscal?.vatPercent ?? null,
    });
  }

  /** Admin uchun to'liq kitob (create/update javobi) — fiskal maydonlar bilan. */
  private async findDetailed(manager: EntityManager, id: string): Promise<Book> {
    const book = await manager.findOne(Book, {
      where: { id },
      relations: BOOK_RELATIONS,
      relationLoadStrategy: 'query',
    });
    if (!book) {
      throw new NotFoundException(this.notFoundMessage());
    }
    return this.attachFiscalFields(book, manager);
  }

  /** ID'lar tartibini saqlagan holda kitoblarni bog'lanishlar bilan yuklaydi. */
  private async hydrate(ids: string[], opts: { forAdmin?: boolean } = {}): Promise<Book[]> {
    if (!ids.length) {
      return [];
    }
    const books = await this.repository.find({
      where: { id: In(ids) },
      relations: BOOK_RELATIONS,
      // Har relationni alohida so'rov bilan — ko'p M2M JOIN "satr portlashi"
      // bo'lmaydi (dekart ko'paytma o'rniga).
      relationLoadStrategy: 'query',
    });

    // Proyeksiya **mundarija tozalanishidan oldin**: `chapterCount`
    // EBOOK uchun aynan `toc` uzunligidan olinadi.
    //
    // Ro'yxatlarga ham kerak: "Tez orada" formatining nashri ommaviy
    // javobdan olib tashlanishi shart, aks holda ilova kartochkada
    // "Tinglash" tugmasini ko'rsatib, `POST /content` xato berardi.
    await this.v2Projection.attach(books, opts);

    // Adminka ro'yxatiga ham tegadi — ongli: mundarija o'nlab kilobayt
    // bo'lishi mumkin, ro'yxatda hech kim o'qimaydi. Adminga kerak bo'lsa
    // `GET /books/:id` dan to'liq keladi.
    stripTocFromList(books);
    const byId = new Map(books.map((book) => [book.id, book]));
    return ids.map((id) => byId.get(id)).filter((book): book is Book => book !== undefined);
  }
}

/** `listPopular` ning ixtiyoriy filtrlari (saralash hisoboti §3). */
export interface PopularFilters {
  categoryId?: string;
  maxDurationSeconds?: number;
}

/**
 * "Audiosi shu soniyadan uzun bo'lmagan kitoblar" shartini qo'shadi.
 *
 * Yagona nusxada: `GET /books?maxDurationSeconds=` va
 * `GET /books/popular?maxDurationSeconds=` bitta chipning ("1
 * soatgacha") ikki yo'li, ya'ni ular bir xil kitoblar to'plamini
 * berishi kerak. Ikki joyda alohida yozilsa, biri `NULL` davomiylikni
 * yoki o'chirilgan nashrni boshqacha hisoblab, chip "Barchasi" dan
 * ko'proq kitob ko'rsatib qo'yardi.
 *
 * `EXISTS`, `innerJoin` **emas**: bir kitobda ikki nashr bo'lsa join
 * qatorni takrorlar va `meta.total` buzilardi (`applySearch` dagi
 * muallif sharti bilan bir xil sabab).
 *
 * Davomiyligi yozilmagan audio nashr **tushib qoladi**: "1 soatgacha"
 * chipi aniq va'da beradi, `NULL` esa "bilmayman" degani — uni
 * ro'yxatga qo'shish foydalanuvchini chalg'itardi.
 *
 * Parametr nomlari (`audioFormat`, `maxDuration`) chaqiruvchilarda
 * takrorlanmasin: shart va parametr birga yashaydi.
 */
function applyMaxDuration<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  maxDurationSeconds: number | undefined,
): SelectQueryBuilder<T> {
  if (maxDurationSeconds === undefined) {
    return qb;
  }
  return qb.andWhere(
    `EXISTS (
       SELECT 1 FROM book_editions e
        WHERE e."bookId" = ${qb.alias}.id
          AND e.format = :audioFormat
          AND e."durationSeconds" IS NOT NULL
          AND e."durationSeconds" <= :maxDuration
          AND e.deleted_at IS NULL
     )`,
    { audioFormat: BookFormat.AUDIO, maxDuration: maxDurationSeconds },
  );
}

/**
 * `sort=title` uchun tartiblash kaliti.
 *
 * **Nega `->>'uz'`, ya'ni so'rov tilidan qat'i nazar bitta til.**
 * `title` — `LocalizedText` JSONB va faqat `uz` maydoni majburiy
 * (`LocalizedTextDto`), qolganlari bo'sh bo'lishi mumkin. So'ralgan
 * til bo'yicha saralansa: (1) tili to'ldirilmagan kitoblar
 * `coalesce` tufayli boshqa alifboga tushib, ro'yxat o'rtasida
 * sakrab yurardi; (2) kalit `?lang=` ga bog'lanib, kesh kaliti va
 * `countPublic` ham shuni bilishi shart bo'lardi. Falaq katalogida
 * ruscha nom ko'pincha o'sha nomning transliteratsiyasi, ya'ni
 * tartib deyarli bir xil chiqadi.
 *
 * `lower()` — baza `C.UTF-8` da (`COLLATE` bo'yicha prod jonli
 * tekshirilgan): katta harf baytlar bo'yicha kichigidan oldin
 * keladi, ya'ni `lower()` bo'lmasa "Zulfiya" "alpomish" dan oldin
 * chiqardi.
 *
 * Ifoda `orderBy` ga **to'g'ridan-to'g'ri berilmaydi** — taxallus
 * bilan `addSelect` ga qo'shiladi (`title_rank` bilan bir xil
 * sabab: `take` + join bo'lganda TypeORM DISTINCT pastki so'rov
 * quradi va nuqtali ifodani taxallus deb izlaydi).
 */
const TITLE_SORT_EXPRESSION = "lower(book.title->>'uz')";
const TITLE_SORT_ALIAS = 'title_sort';

/**
 * `?sort=` tartibini qo'llaydi (BACKEND_API.md §3.21).
 *
 * Nega alohida funksiya: tartib qoidasi `listPublic`, `listAdmin` va
 * `countPublic` uchun bitta joyda bo'lishi kerak.
 *
 * `hasTitleRank` — qidiruvdagi "nomda topildi" kaliti allaqachon
 * `orderBy` bo'lib qo'yilgan, ya'ni bu yerdagilari **qo'shimcha**
 * kalit bo'lishi kerak (`addOrderBy`).
 *
 * Ustunlar `book.` prefiksi bilan: ular entity ustunlari, ya'ni
 * TypeORM ularni DISTINCT pastki so'rovida ham xaritalaydi.
 * `CLAUDE.md` dagi tuzoq xom `CASE WHEN ...` ifodalariga tegishli,
 * oddiy ustunlarga emas.
 *
 * **Narx bo'yicha `NULLS LAST` ikki yo'nalishda ham.** `price`
 * `null` bo'lishi "bepul" degani emas — u "alohida sotilmaydi"
 * degani (`accessType` `FREE` yoki `SUBSCRIPTION`), ya'ni bunday
 * kitobni narx o'qiga qo'yib bo'lmaydi. Yo'nalishga qarab bir
 * marta boshida, bir marta oxirida chiqsa, ilovada "arzondan
 * qimmatga" tugmasi bosilganda ro'yxatning yarmi almashib
 * ketardi; doim oxirida turishi oldindan aytiladigan xulq.
 */
function applySort(
  qb: SelectQueryBuilder<Book>,
  sort: BookSort | undefined,
  hasTitleRank: boolean,
): void {
  let isFirst = !hasTitleRank;
  const order = (
    field: string,
    direction: 'ASC' | 'DESC',
    nulls?: 'NULLS FIRST' | 'NULLS LAST',
  ): void => {
    if (isFirst) {
      qb.orderBy(field, direction, nulls);
      isFirst = false;
    } else {
      qb.addOrderBy(field, direction, nulls);
    }
  };

  switch (sort) {
    case BookSort.NEWEST:
      order('book.createdAt', 'DESC');
      break;
    case BookSort.RATING:
      order('book.avgRating', 'DESC');
      order('book.reviewCount', 'DESC');
      order('book.createdAt', 'DESC');
      break;
    case BookSort.POPULAR:
      order('book.reviewCount', 'DESC');
      order('book.avgRating', 'DESC');
      order('book.createdAt', 'DESC');
      break;
    case BookSort.TITLE:
      qb.addSelect(TITLE_SORT_EXPRESSION, TITLE_SORT_ALIAS);
      order(TITLE_SORT_ALIAS, 'ASC');
      break;
    case BookSort.PRICE_ASC:
      // `NULLS LAST` **ikki yo'nalishda ham**: pastdagi izohga qarang.
      order('book.price', 'ASC', 'NULLS LAST');
      order('book.createdAt', 'DESC');
      break;
    case BookSort.PRICE_DESC:
      order('book.price', 'DESC', 'NULLS LAST');
      order('book.createdAt', 'DESC');
      break;
    default:
      // Standart tartib — o'zgarmaydi (adminka ham shu so'rovdan).
      order('book.sortOrder', 'ASC');
      order('book.createdAt', 'DESC');
  }

  // **Oxirgi kalit — unikal `id`.** `createdAt` unikal emas: bitta
  // `save([...])` partiyasi (seed yoki ommaviy import) hamma qatorga
  // bir xil `now()` yozadi, chunki u tranzaksiya vaqti. Reyting ham,
  // sharh soni ham nol bo'lgan katalogda butun natija bitta "teng"
  // guruh bo'lib qolar va Postgres har sahifada boshqa tartib
  // qaytarishga haqli bo'lardi — ilovaning cheksiz varaqlanishi
  // ba'zi kitobni ikki marta, ba'zisini esa hech ko'rsatmasdi.
  // `listPopular` dagi `, s.book_id` ham aynan shu sabab bilan.
  order('book.id', 'ASC');
}
