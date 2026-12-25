import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { BaseService } from '@common/services';
import { StorageService } from '@storage';
import { cached, RedisService } from '@redis';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { SearchSettingsService } from '@modules/search/search-settings.service';
import {
  buildVariants,
  isUnmatchableQuery,
  likePattern,
  normalizedSql,
} from '@modules/search/search-query';
import { Author } from './author.entity';
import { AuthorSort } from './author-sort.enum';
import { AuthorFollow } from './author-follow.entity';
import { AuthorFollowDto } from './dto/author-stats.dto';

const CACHE_TTL = 300; // 5 daqiqa

@Injectable()
export class AuthorsService extends BaseService<Author> {
  constructor(
    @InjectRepository(Author)
    repository: Repository<Author>,
    private readonly storage: StorageService,
    private readonly redis: RedisService,
    private readonly searchSettings: SearchSettingsService,
    @InjectRepository(AuthorFollow)
    private readonly followRepo: Repository<AuthorFollow>,
  ) {
    super(repository, 'author');
  }

  /**
   * Ommaviy ro'yxat (keshlangan).
   *
   * Qidiruv kitoblarnikidek normallashtiriladi (BACKEND_API.md §3.22
   * P0 ikkala endpointni ham nomlaydi): apostrof variantlari bitta
   * shaklga keladi va lotin ↔ kirill o'giriladi — `Qulogʻ…` yoki
   * kirillda yozilgan so'rov ilgari hech narsa topmasdi.
   */
  async findPublicAuthors(pagination: PaginationDto, sort?: AuthorSort) {
    // "Ommabop" tartibda kesh kalitiga **pinlar ham** kiradi: admin
    // pin qo'shsa kalit o'zgaradi va natija darhol yangilanadi, ayni
    // paytda takroriy so'rovlar keshdan keladi. Bu tartib har
    // so'rovda `reading_progress` bo'yicha korrelyatsion pastki
    // so'rov bajaradi — ochiq endpointda keshsiz qoldirib bo'lmaydi.
    const suffix = sort === AuthorSort.POPULAR ? `:popular:${await this.pinnedFingerprint()}` : '';
    const key = `cache:authors:list:${JSON.stringify(pagination)}${suffix}`;
    return cached(this.redis, key, CACHE_TTL, () => this.searchAuthors(pagination, sort));
  }

  /** Pin sozlamasining qisqa izi — kesh kalitiga qo'shiladi. */
  private async pinnedFingerprint(): Promise<string> {
    const { pinnedAuthorIds, autoFill } = await this.searchSettings.getPopularAuthors();
    return createHash('sha1')
      .update(`${autoFill}:${pinnedAuthorIds.join(',')}`)
      .digest('hex')
      .slice(0, 12);
  }

  private async searchAuthors(
    pagination: PaginationDto,
    sort?: AuthorSort,
  ): Promise<PaginatedResult<Author>> {
    const qb = this.repository
      .createQueryBuilder('author')
      .where('author.isActive = true')
      .skip(pagination.skip)
      .take(pagination.limit);

    if (sort === AuthorSort.POPULAR) {
      await this.applyPopularOrder(qb);
    } else {
      // Standart tartib O'ZGARMAYDI: adminka mualliflar ro'yxati ham
      // shu endpointdan oziqlanadi (BACKEND_API.md §3.22).
      qb.orderBy('author.createdAt', 'DESC');
    }

    if (pagination.search) {
      const rules = await this.searchSettings.getRules();
      const variants = buildVariants(pagination.search, rules);
      if (variants.length) {
        const params: Record<string, unknown> = {};
        const nameExpr = normalizedSql('author.name', rules, params, 'an');
        const conditions = variants.map((variant, index) => {
          params[`aq${index}`] = likePattern(variant);
          return `${nameExpr} LIKE :aq${index}`;
        });
        qb.andWhere(`(${conditions.join(' OR ')})`, params);
      } else if (isUnmatchableQuery(pagination.search, variants)) {
        // Shartni tashlab ketsak butun ro'yxat "natija" bo'lib
        // qaytardi — sabab `isUnmatchableQuery` izohida.
        qb.andWhere('1 = 0');
      }
    }

    const [items, total] = await qb.getManyAndCount();
    return new PaginatedResult<Author>(items, total, pagination.page, pagination.limit);
  }

  /**
   * "Ommabop mualliflar" tartibi (content.md §3).
   *
   * Avval adminning pinlangan mualliflari — **o'sha tartibda**, keyin
   * `autoFill` yoqilgan bo'lsa qolganlari o'quvchilar soni bo'yicha.
   * `autoFill` o'chiq bo'lsa faqat pinlar ko'rsatiladi.
   *
   * Tartib ifodasi `orderBy` ga emas, taxallus bilan `select` ga
   * qo'shiladi: ifodada nuqta bo'lsa, TypeORM DISTINCT pastki
   * so'rovida uni taxallus deb izlab yiqilardi.
   */
  private async applyPopularOrder(qb: SelectQueryBuilder<Author>): Promise<void> {
    const { pinnedAuthorIds, autoFill } = await this.searchSettings.getPopularAuthors();

    if (!autoFill) {
      if (!pinnedAuthorIds.length) {
        // Pin ham, avtomatik to'ldirish ham yo'q — bo'sh ro'yxat.
        qb.andWhere('1 = 0');
        return;
      }
      qb.andWhere('author.id IN (:...pinned)', { pinned: pinnedAuthorIds });
    }

    if (pinnedAuthorIds.length) {
      qb.addSelect(
        `CASE WHEN author.id IN (:...pinned) THEN array_position(CAST(:pinnedOrder AS uuid[]), author.id) ELSE 1000000 END`,
        'pin_rank',
      )
        .setParameter('pinned', pinnedAuthorIds)
        .setParameter('pinnedOrder', pinnedAuthorIds)
        .orderBy('pin_rank', 'ASC');
    }

    // O'quvchilar soni — `reading_progress` dagi unikal foydalanuvchilar
    // (gamifikatsiya sessiyalari yig'ilmaguncha, §3.23).
    qb.addSelect(
      `(SELECT COUNT(DISTINCT rp."userId")
          FROM book_authors ba
          JOIN books b ON b.id = ba."booksId"
                      AND b.deleted_at IS NULL
                      AND b.status = 'PUBLISHED'
          JOIN reading_progress rp ON rp."bookId" = b.id AND rp.deleted_at IS NULL
         WHERE ba."authorsId" = author.id)`,
      'readers_rank',
    );
    if (pinnedAuthorIds.length) {
      qb.addOrderBy('readers_rank', 'DESC');
    } else {
      qb.orderBy('readers_rank', 'DESC');
    }
    qb.addOrderBy('author.createdAt', 'DESC');
  }

  /**
   * Muallifni kuzatishni yoqadi (idempotent).
   *
   * Takroriy bosishda yangi qator yaratilmaydi — unikal indeks
   * konflikti jimgina o'tkazib yuboriladi, aks holda ikki marta
   * bosilgan tugma sanoqni ikki baravar oshirardi.
   */
  async follow(userId: string, authorId: string): Promise<AuthorFollowDto> {
    const author = await this.findById(authorId);
    // Katalogdan yashirilgan muallifni kuzatishni BOSHLAB bo'lmaydi.
    // Bekor qilish esa mumkin — aks holda foydalanuvchi eski
    // kuzatuvdan qutula olmasdi.
    if (!author.isActive) {
      throw new NotFoundException(this.notFoundMessage());
    }
    await this.followRepo
      .createQueryBuilder()
      .insert()
      .into(AuthorFollow)
      .values({ userId, authorId })
      .orIgnore()
      .execute();

    return this.followState(userId, authorId);
  }

  /** Kuzatishni bekor qiladi (idempotent). */
  async unfollow(userId: string, authorId: string): Promise<AuthorFollowDto> {
    await this.findById(authorId);
    await this.followRepo.delete({ userId, authorId });
    return this.followState(userId, authorId);
  }

  /** Foydalanuvchi kuzatayotgan mualliflar (eng yangisi birinchi). */
  async followedAuthors(
    userId: string,
    pagination: PaginationDto,
  ): Promise<PaginatedResult<Author>> {
    // Sahifalash **mualliflar jadvali ustida**, kuzatuv qatorlari
    // ustida emas: muallif soft-delete qilinganda kuzatuv qatori
    // qoladi (FK CASCADE soft-delete'da ishlamaydi), shunda `total`
    // 20 ko'rsatilib, ro'yxat bo'sh qaytardi. Nofaol muallif esa
    // qoladi — foydalanuvchi uni ataylab kuzatgan.
    const [items, total] = await this.repository
      .createQueryBuilder('author')
      // Entity bilan birikmada **xossa** nomlari ishlatiladi
      // (`authorId`), ustun nomlari (`author_id`) emas — aks holda
      // TypeORM ustunni topa olmay yiqiladi.
      .innerJoin(AuthorFollow, 'f', 'f.authorId = author.id AND f.userId = :userId', { userId })
      // Tartiblash **taxallus** bo'yicha: `take` + join bo'lganda
      // TypeORM DISTINCT pastki so'rov quradi va nuqtali kalitni
      // (`f.createdAt`) o'sha so'rovda topa olmay yiqiladi
      // ("column distinctAlias.f_created_at does not exist").
      .addSelect('f.createdAt', 'followed_at')
      .orderBy('followed_at', 'DESC')
      .skip(pagination.skip)
      .take(pagination.limit)
      .getManyAndCount();

    return new PaginatedResult<Author>(items, total, pagination.page, pagination.limit);
  }

  private async followState(userId: string, authorId: string): Promise<AuthorFollowDto> {
    const [followersCount, isFollowedByMe] = await Promise.all([
      this.followRepo.count({ where: { authorId } }),
      this.followRepo.exists({ where: { userId, authorId } }),
    ]);
    return { followersCount, isFollowedByMe };
  }

  /** Muallif rasmini yuklaydi va eski rasmni almashtiradi. */
  async setPhoto(id: string, file?: Express.Multer.File): Promise<Author> {
    const author = await this.findById(id);
    author.photoUrl = await this.storage.replaceImage({
      folder: 'authors',
      file,
      previousUrl: author.photoUrl,
    });
    return this.repository.save(author);
  }
}
