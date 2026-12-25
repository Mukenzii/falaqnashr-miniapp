import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseService } from '@common/services';
import { StorageService } from '@storage';
import { cached, RedisService } from '@redis';
import { PaginationDto } from '@common/dto';
import { Category } from './category.entity';

const CACHE_TTL = 300; // 5 daqiqa

@Injectable()
export class CategoriesService extends BaseService<Category> {
  constructor(
    @InjectRepository(Category)
    repository: Repository<Category>,
    private readonly storage: StorageService,
    private readonly redis: RedisService,
  ) {
    super(repository, 'category');
  }

  /**
   * Ommaviy ro'yxat (keshlangan), har elementda `bookCount`.
   *
   * Sanoq **doim va parametrsiz** qo'shiladi (BACKEND_API.md §3.22):
   * ilova uni allaqachon o'qiydi ("Diniy · 128 ta"), `withCounts`
   * kabi parametr esa kerak emas — ilova uni yubormaydi, backend
   * noma'lum parametrni 400 bilan rad etadi.
   */
  async findPublicCategories(pagination: PaginationDto) {
    const key = `cache:categories:list:${JSON.stringify(pagination)}`;
    return cached(this.redis, key, CACHE_TTL, async () => {
      const page = await this.searchPaginate(
        pagination,
        ['name'],
        { isActive: true },
        { sortOrder: 'ASC', createdAt: 'DESC' },
      );
      page.items = await this.attachBookCounts(page.items);
      return page;
    });
  }

  /**
   * Kategoriyalardagi nashr qilingan kitoblar soni — bitta so'rov.
   *
   * Faqat `PUBLISHED` va o'chirilmagan kitoblar: ro'yxatda
   * ko'rinmaydigan kitob sanoqda turib, "128 ta" yozuvini
   * yolg'on qilib qo'ymasin.
   */
  private async attachBookCounts(items: Category[]): Promise<Category[]> {
    if (!items.length) {
      return items;
    }

    const rows = await this.repository.manager
      .createQueryBuilder()
      .from('book_categories', 'bc')
      .innerJoin(
        'books',
        'b',
        'b.id = bc."booksId" AND b.deleted_at IS NULL AND b.status = \'PUBLISHED\'',
      )
      .select('bc."categoriesId"', 'categoryId')
      .addSelect('COUNT(*)', 'count')
      .where('bc."categoriesId" IN (:...ids)', { ids: items.map((item) => item.id) })
      .groupBy('bc."categoriesId"')
      .getRawMany<{ categoryId: string; count: string }>();

    const byId = new Map(rows.map((row) => [row.categoryId, Number(row.count)]));
    for (const item of items) {
      item.bookCount = byId.get(item.id) ?? 0;
    }
    return items;
  }

  /** Kategoriya ikonkasini yuklaydi va eskisini almashtiradi. */
  async setIcon(id: string, file?: Express.Multer.File): Promise<Category> {
    const category = await this.findById(id);
    category.iconUrl = await this.storage.replaceImage({
      folder: 'categories',
      file,
      previousUrl: category.iconUrl,
    });
    return this.repository.save(category);
  }
}
