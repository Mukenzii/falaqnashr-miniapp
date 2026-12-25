import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import { PaginatedResult } from '@common/dto';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookRequest } from './book-request.entity';
import { BookRequestAlias } from './book-request-alias.entity';
import { BookRequestGroup } from './book-request-group.entity';
import { BookRequestStatus } from './book-request.enum';
import { bookRequestKey } from './book-request-key';
import {
  BOOK_REQUEST_NOTIFY_JOB,
  BOOK_REQUESTS_QUEUE,
  BookRequestNotifyJob,
} from './book-requests.constants';
import {
  AdminBookRequestFilterDto,
  BookRequestGroupDto,
  CreateBookRequestDto,
  MergeBookRequestsDto,
  UpdateBookRequestDto,
} from './dto/book-request.dto';

/** Tafsilotda ko'rsatiladigan so'rovlar soni (§5.2). */
const MAX_DETAIL_REQUESTS = 500;

/**
 * Kitob so'rovlari (`moderation.md` §5).
 *
 * Har so'rov alohida qator, lekin operator **guruh** bilan
 * ishlaydi: bir kitobning o'nlab yozilishi bitta ish bo'lib
 * ko'rinishi kerak.
 */
@Injectable()
export class BookRequestsService {
  private readonly logger = new Logger(BookRequestsService.name);

  constructor(
    @InjectRepository(BookRequestGroup)
    private readonly groups: Repository<BookRequestGroup>,
    @InjectRepository(BookRequest)
    private readonly requests: Repository<BookRequest>,
    @InjectRepository(BookRequestAlias)
    private readonly aliases: Repository<BookRequestAlias>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @InjectQueue(BOOK_REQUESTS_QUEUE)
    private readonly queue: Queue,
  ) {}

  /**
   * `POST /book-requests` — foydalanuvchi so'rovi.
   *
   * Bir odam bir guruhga bir necha marta yozsa, `requestCount`
   * o'smaydi: u **noyob foydalanuvchilar** soni (§5).
   */
  async create(userId: string, dto: CreateBookRequestDto): Promise<{ id: string }> {
    const key = bookRequestKey(dto.query);
    if (!key) {
      throw new BadRequestException('catalog.book_request_empty');
    }

    return this.dataSource.transaction(async (em) => {
      const group = await this.findOrCreateGroup(em, key, dto.query.trim());

      await em.insert(BookRequest, {
        groupId: group.id,
        userId,
        query: dto.query.trim(),
        note: dto.note?.trim() || null,
      });

      // Sanoq **jadvaldan** qayta hisoblanadi, xotiradagi
      // qiymatga bir qo'shib emas: u noyob foydalanuvchilar
      // soni (takroriy so'rov oshirmaydi) va ikkita parallel
      // so'rov bir xil eski qiymatni o'qib, bittasini
      // yo'qotardi.
      await em.query(
        `UPDATE book_request_groups g
            SET request_count = (
                  SELECT COUNT(DISTINCT user_id)::int
                    FROM book_requests WHERE group_id = g.id
                ),
                last_requested_at = now(),
                updated_at = now()
          WHERE g.id = $1::uuid`,
        [group.id],
      );
      return { id: group.id };
    });
  }

  /** Kalit bo'yicha guruh: alias ham hisobga olinadi (§5.4). */
  private async findOrCreateGroup(
    em: EntityManager,
    key: string,
    query: string,
  ): Promise<BookRequestGroup> {
    const alias = await em.findOne(BookRequestAlias, { where: { key } });
    if (alias) {
      const target = await em.findOne(BookRequestGroup, { where: { id: alias.groupId } });
      if (target) return target;
    }

    const existing = await em.findOne(BookRequestGroup, { where: { key } });
    if (existing) return existing;

    // Parallel ikki so'rov bir vaqtda yangi guruh yaratmasin —
    // unikal kalit ushlaydi, biz esa mavjudini qaytaramiz.
    const inserted = await em
      .createQueryBuilder()
      .insert()
      .into(BookRequestGroup)
      .values({ key, query, requestCount: 0, lastRequestedAt: new Date() })
      .orIgnore()
      .returning('*')
      .execute();

    const rows = inserted.raw as BookRequestGroup[];
    if (Array.isArray(rows) && rows.length) return rows[0];
    return em.findOneOrFail(BookRequestGroup, { where: { key } });
  }

  /** `GET /admin/book-requests` (§5.1). */
  async list(filter: AdminBookRequestFilterDto): Promise<PaginatedResult<BookRequestGroupDto>> {
    const qb = this.groups
      .createQueryBuilder('g')
      .leftJoinAndSelect('g.book', 'b')
      .skip(filter.skip)
      .take(filter.limit);

    if (filter.status) qb.andWhere('g.status = :status', { status: filter.status });
    if (filter.search) {
      // Kalit bo'yicha ham: guruh kirillcha yozilishdan
      // yaratilgan bo'lsa, `query` da o'sha matn turadi va
      // lotincha qidiruv uni topmasdi — kalit aynan shu
      // farqni yo'q qilish uchun bor.
      qb.andWhere('(g.query ILIKE :search OR g.key LIKE :key)', {
        search: `%${filter.search}%`,
        key: `%${bookRequestKey(filter.search)}%`,
      });
    }

    // `recent` — yangi so'rov kelgani bo'yicha; standart esa
    // eng ko'p so'ralgani (operator shuni birinchi ko'radi).
    if (filter.sort === 'recent') {
      qb.orderBy('g.lastRequestedAt', 'DESC');
    } else {
      qb.orderBy('g.requestCount', 'DESC').addOrderBy('g.lastRequestedAt', 'DESC');
    }

    const [items, total] = await qb.getManyAndCount();
    return new PaginatedResult(items.map(toGroupDto), total, filter.page, filter.limit);
  }

  /** `GET /admin/book-requests/:id` (§5.2). */
  async detail(id: string): Promise<BookRequestGroupDto> {
    const group = await this.groups.findOne({ where: { id }, relations: { book: true } });
    if (!group) {
      throw new NotFoundException('catalog.book_request_not_found');
    }

    const requests = await this.requests.find({
      where: { groupId: id },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      take: MAX_DETAIL_REQUESTS,
    });

    return {
      ...toGroupDto(group),
      requests: requests.map((request) => ({
        id: request.id,
        user: {
          id: request.userId,
          fullName: request.user?.fullName ?? null,
          phone: request.user?.phone ?? null,
        },
        query: request.query,
        note: request.note,
        createdAt: request.createdAt,
      })),
    };
  }

  /** `PATCH /admin/book-requests/:id` (§5.3). */
  async update(
    id: string,
    adminId: string,
    dto: UpdateBookRequestDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<BookRequestGroupDto> {
    const group = await this.groups.findOne({ where: { id } });
    if (!group) {
      throw new NotFoundException('catalog.book_request_not_found');
    }

    const status = dto.status ?? group.status;
    // `PUBLISHED` — yakuniy: kitob chiqqandan keyin "rejada"
    // yoki "rad etilgan" deyish foydalanuvchiga yuborilgan
    // xabarga zid bo'lardi. Izohni yangilash mumkin.
    if (group.status === BookRequestStatus.PUBLISHED && status !== BookRequestStatus.PUBLISHED) {
      throw new BadRequestException('catalog.book_request_published_final');
    }

    let bookId = group.bookId;
    let book: Book | null = null;
    if (status === BookRequestStatus.PUBLISHED) {
      // Chiqqan deb belgilash uchun kitob **chop etilgan**
      // bo'lishi shart: foydalanuvchiga "ilovada" deb xabar
      // ketadi.
      book = await this.loadBook(dto.bookId ?? group.bookId, true);
      bookId = book.id;
    } else if (dto.bookId !== undefined) {
      // Boshqa holatlarda faqat **mavjudligi** tekshiriladi:
      // `PLANNED` aynan tayyorlanayotgan (`DRAFT`) kitobni
      // biriktirish uchun bor, chop etilganini talab qilsak
      // operator uni umuman ulay olmasdi. Tekshiruvsiz esa
      // noto'g'ri id FK buzilishi bilan `500` berardi.
      book = dto.bookId === null ? null : await this.loadBook(dto.bookId, false);
      bookId = book?.id ?? null;
    }

    const before = { status: group.status, bookId: group.bookId, note: group.note };
    const note = dto.note === undefined ? group.note : dto.note?.trim() || null;

    await this.groups.update({ id }, { status, bookId, note });

    // Xabar **birinchi** `PUBLISHED` da va bir marta. Bayroq
    // shartli yangilash bilan qo'yiladi: oddiy tekshiruv
    // yetmasdi — ikkita parallel `PATCH` ikkalasi ham
    // `notifiedAt === null` ni ko'rib, har bir so'raganga
    // xabarni **ikki marta** yuborardi.
    const notify =
      status === BookRequestStatus.PUBLISHED &&
      (await this.groups.update({ id, notifiedAt: IsNull() }, { notifiedAt: new Date() }))
        .affected === 1;

    await this.audit.record({
      actorId: adminId,
      action: 'BOOK_REQUEST_STATUS',
      entityType: 'BOOK_REQUEST',
      entityId: id,
      entityLabel: group.query,
      before,
      after: { status, bookId, note },
      reason: note ?? undefined,
      ...context,
    });

    if (notify && book) {
      // Navbatga: guruhda minglab so'ragan bo'lishi mumkin.
      await this.queue.add(
        BOOK_REQUEST_NOTIFY_JOB,
        { groupId: id, bookId: book.id, bookTitle: book.title } satisfies BookRequestNotifyJob,
        {
          // Guruh bo'yicha bitta ish: takroriy `PATCH` ikkinchi
          // tarqatishni boshlamasin.
          jobId: `book-request-${id}`,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    }
    return this.detail(id);
  }

  /** Kitobni yuklaydi; `mustBePublished` — chop etilgan bo'lishi shart (§5.3). */
  private async loadBook(bookId: string | null, mustBePublished: boolean): Promise<Book> {
    if (!bookId) {
      throw new BadRequestException('catalog.book_request_book_required');
    }
    const book = await this.books.findOne({ where: { id: bookId } });
    if (!book || (mustBePublished && book.status !== BookStatus.PUBLISHED)) {
      throw new BadRequestException('catalog.book_request_book_invalid');
    }
    return book;
  }

  /** `POST /admin/book-requests/:id/merge` (§5.4). */
  async merge(
    id: string,
    adminId: string,
    dto: MergeBookRequestsDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<BookRequestGroupDto> {
    if (!dto.sourceIds.length || dto.sourceIds.includes(id)) {
      throw new BadRequestException('catalog.book_request_merge_invalid');
    }

    const target = await this.groups.findOne({ where: { id } });
    if (!target) {
      throw new NotFoundException('catalog.book_request_not_found');
    }

    const sources = await this.groups.find({ where: { id: In(dto.sourceIds) } });
    if (sources.length !== dto.sourceIds.length) {
      throw new NotFoundException('catalog.book_request_not_found');
    }
    // Chiqqan kitobni boshqa guruhga qo'shish — uning
    // foydalanuvchilariga yuborilgan xabarni yo'qotardi.
    if (
      target.status === BookRequestStatus.PUBLISHED ||
      sources.some((source) => source.status === BookRequestStatus.PUBLISHED)
    ) {
      // Maqsad guruh ham tekshiriladi: unga ko'chgan
      // foydalanuvchilar `notifiedAt` allaqachon qo'yilgan
      // guruhga tushar va "so'ragan kitobingiz chiqdi" xabarini
      // **hech qachon** olmasdi (`PUBLISHED` esa yakuniy).
      throw new BadRequestException('catalog.book_request_merge_published');
    }

    const before = {
      requestCount: target.requestCount,
      sources: sources.map((source) => ({
        id: source.id,
        query: source.query,
        requestCount: source.requestCount,
      })),
    };

    await this.dataSource.transaction(async (em) => {
      const sourceIds = sources.map((source) => source.id);
      await em.update(BookRequest, { groupId: In(sourceIds) }, { groupId: id });

      // Manba kalitlari asosiy guruhga ishora qilib qoladi.
      for (const source of sources) {
        await em
          .createQueryBuilder()
          .insert()
          .into(BookRequestAlias)
          .values({ key: source.key, groupId: id })
          .orIgnore()
          .execute();
      }
      await em.update(BookRequestAlias, { groupId: In(sourceIds) }, { groupId: id });
      await em.delete(BookRequestGroup, { id: In(sourceIds) });

      // Sanoq **noyob foydalanuvchilar** bo'yicha qayta
      // hisoblanadi: ikki guruhda bir odam bo'lsa, qo'shish
      // uni ikki marta sanardi.
      await em.query(
        `UPDATE book_request_groups g
            SET request_count = s.total,
                first_requested_at = LEAST(g.first_requested_at, s.first_at),
                last_requested_at = GREATEST(g.last_requested_at, s.last_at),
                updated_at = now()
           FROM (
             SELECT COUNT(DISTINCT user_id)::int AS total,
                    MIN(created_at) AS first_at,
                    MAX(created_at) AS last_at
               FROM book_requests WHERE group_id = $1::uuid
           ) s
          WHERE g.id = $1::uuid`,
        [id],
      );
    });

    const merged = await this.groups.findOneOrFail({ where: { id } });
    await this.audit.record({
      actorId: adminId,
      action: 'BOOK_REQUEST_MERGE',
      entityType: 'BOOK_REQUEST',
      entityId: id,
      entityLabel: target.query,
      before,
      after: { requestCount: merged.requestCount },
      ...context,
    });

    return this.detail(id);
  }
}

function toGroupDto(group: BookRequestGroup): BookRequestGroupDto {
  return {
    id: group.id,
    query: group.query,
    requestCount: group.requestCount,
    firstRequestedAt: group.firstRequestedAt,
    lastRequestedAt: group.lastRequestedAt,
    status: group.status,
    book: group.book ? { id: group.book.id, title: group.book.title } : null,
    note: group.note,
    notifiedAt: group.notifiedAt,
    updatedAt: group.updatedAt,
  };
}
