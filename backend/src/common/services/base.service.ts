import { NotFoundException } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import {
  Brackets,
  DeepPartial,
  FindManyOptions,
  FindOneOptions,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { PaginatedResult, PaginationDto } from '@common/dto';

/**
 * Generic CRUD xizmati. Har bir modul service'i shundan voris oladi va
 * faqat o'ziga xos logikani qo'shadi. Soft-delete, sahifalash va i18n
 * "topilmadi" xabari shu yerda markazlashgan.
 *
 * @example
 * @Injectable()
 * export class AuthorsService extends BaseService<Author> {
 *   constructor(@InjectRepository(Author) repo: Repository<Author>) {
 *     super(repo, 'author');
 *   }
 * }
 */
export abstract class BaseService<T extends BaseEntity> {
  protected constructor(
    protected readonly repository: Repository<T>,
    /** i18n "not found" xabari uchun resurs nomi (masalan 'book', 'author'). */
    protected readonly resourceName = 'resource',
  ) {}

  create(dto: DeepPartial<T>): Promise<T> {
    const entity = this.repository.create(dto);
    return this.repository.save(entity);
  }

  findAll(options?: FindManyOptions<T>): Promise<T[]> {
    return this.repository.find(options);
  }

  /** Sahifalangan ro'yxat. Qo'shimcha where/relations options sifatida beriladi. */
  async paginate(
    pagination: PaginationDto,
    options?: FindManyOptions<T>,
  ): Promise<PaginatedResult<T>> {
    const [items, total] = await this.repository.findAndCount({
      ...options,
      skip: pagination.skip,
      take: pagination.limit,
    });

    return new PaginatedResult<T>(items, total, pagination.page, pagination.limit);
  }

  /**
   * Qidiruvli sahifalash. `search` berilsa, `searchColumns` ustunlari matnga
   * o'girilib (jsonb lokalizatsiya ham qamraladi) ILIKE bo'yicha qidiriladi.
   *
   * @example
   * this.searchPaginate(dto, ['name'], { isActive: true }, { sortOrder: 'ASC' });
   */
  async searchPaginate(
    pagination: PaginationDto,
    searchColumns: string[] = [],
    where: FindOptionsWhere<T> = {},
    order: Record<string, 'ASC' | 'DESC'> = { createdAt: 'DESC' },
  ): Promise<PaginatedResult<T>> {
    const qb = this.repository.createQueryBuilder('entity');

    for (const [key, value] of Object.entries(where)) {
      qb.andWhere(`entity.${key} = :w_${key}`, { [`w_${key}`]: value });
    }

    if (pagination.search && searchColumns.length) {
      const q = this.likeContains(pagination.search);
      qb.andWhere(
        new Brackets((b) => {
          searchColumns.forEach((col) => {
            b.orWhere(`CAST(entity.${col} AS text) ILIKE :q`, { q });
          });
        }),
      );
    }

    Object.entries(order).forEach(([key, dir], index) => {
      if (index === 0) {
        qb.orderBy(`entity.${key}`, dir);
      } else {
        qb.addOrderBy(`entity.${key}`, dir);
      }
    });

    qb.skip(pagination.skip).take(pagination.limit);

    const [items, total] = await qb.getManyAndCount();
    return new PaginatedResult<T>(items, total, pagination.page, pagination.limit);
  }

  /**
   * ILIKE uchun "ichida bor" naqshini quradi va maxsus belgilarni
   * (`%`, `_`, `\`) escape qiladi — foydalanuvchi kiritgan matn wildcard
   * sifatida talqin qilinmaydi.
   */
  protected likeContains(search: string): string {
    const escaped = search.replace(/[\\%_]/g, (char) => `\\${char}`);
    return `%${escaped}%`;
  }

  /** Topilmasa null qaytaradi. */
  findOne(options: FindOneOptions<T>): Promise<T | null> {
    return this.repository.findOne(options);
  }

  /** Topilmasa NotFoundException tashlaydi (i18n xabar bilan). */
  async findById(id: string, options?: FindOneOptions<T>): Promise<T> {
    const entity = await this.repository.findOne({
      where: { id } as FindOptionsWhere<T>,
      ...options,
    });

    if (!entity) {
      throw new NotFoundException(this.notFoundMessage());
    }

    return entity;
  }

  /**
   * Yozuvni **qisman** yangilaydi.
   *
   * `undefined` qiymatli kalitlar tashlab yuboriladi, va bu
   * shart: `class-transformer` DTO'ning **barcha** e'lon qilingan
   * maydonlarini, klient yubormaganlarini ham, `undefined`
   * qiymat bilan obyektga qo'yadi. `Object.assign` esa bunday
   * kalitni ham ko'chiradi — natijada `PATCH` bitta maydonni
   * yangilab, qolganlarini **jimgina NULL qilib qo'yardi**
   * (`PATCH /users/me { regionCode }` → `fullName`, `email`,
   * `language` o'chib ketardi; mobil feedback #5).
   *
   * Maydonni ataylab bo'shatish uchun `null` yuboriladi — JSON
   * `undefined` ni ifodalay olmaydi, shuning uchun bu yo'qotish
   * emas.
   *
   * Tozalash **sayoz**: loyihada ichma-ich obyektlar (jsonb)
   * butunlay almashtiriladi, qisman yig'ilmaydi.
   */
  async update(id: string, dto: DeepPartial<T>): Promise<T> {
    const entity = await this.findById(id);
    Object.assign(entity, withoutUndefined(dto));
    return this.repository.save(entity);
  }

  /** Soft-delete (deletedAt to'ldiriladi). */
  async remove(id: string): Promise<void> {
    const entity = await this.findById(id);
    await this.repository.softRemove(entity);
  }

  /** O'chirilgan yozuvni tiklaydi. */
  async restore(id: string): Promise<void> {
    await this.repository.restore(id);
  }

  /**
   * "Topilmadi" xabari — resurs nomi **ham** tarjima qilinadi.
   *
   * Ilgari `resourceName` xom holda shablonga qo'yilardi, natijada
   * javob aralash tilda chiqardi: `"book topilmadi"`,
   * `"book не найден"` (mobil feedback #22).
   *
   * Tarjima yo'q bo'lsa `nestjs-i18n` kalitning o'zini qaytaradi —
   * shuning uchun natija kalitga teng bo'lsa xom nom ishlatiladi.
   * Yangi resurs qo'shilganda javob buzilmaydi, faqat tarjimasiz
   * qoladi.
   */
  protected notFoundMessage(): string {
    const i18n = I18nContext.current();
    if (!i18n) {
      return `${this.resourceName} not found`;
    }

    const key = `common.resource.${this.resourceName}`;
    const translated = i18n.t(key);
    const resource = translated === key ? this.resourceName : translated;

    return i18n.t('common.not_found', { args: { resource } });
  }
}

/** `undefined` qiymatli kalitlarni olib tashlaydi (sayoz). */
function withoutUndefined<T>(dto: DeepPartial<T>): DeepPartial<T> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(dto as Record<string, unknown>)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as DeepPartial<T>;
}
