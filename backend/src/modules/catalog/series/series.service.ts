import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { BaseService } from '@common/services';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { BookV2Meta } from '@modules/catalog/books/book-v2-meta.entity';
import { Series } from './series.entity';
import { countBooksBySeries } from './series-book-count';

@Injectable()
export class SeriesService extends BaseService<Series> {
  constructor(
    @InjectRepository(Series)
    repository: Repository<Series>,
    @InjectRepository(BookV2Meta)
    private readonly metaRepo: Repository<BookV2Meta>,
  ) {
    super(repository, 'series');
  }

  /** Admin ro'yxati — kitoblar soni bilan (content.md §8). */
  async paginateWithCounts(pagination: PaginationDto): Promise<PaginatedResult<Series>> {
    const page = await this.searchPaginate(pagination, ['name'], {}, { createdAt: 'DESC' });
    page.items = await this.attachBookCounts(page.items);
    return page;
  }

  async findByIdWithCount(id: string): Promise<Series> {
    const series = await this.findById(id);
    const [withCount] = await this.attachBookCounts([series]);
    return withCount;
  }

  /**
   * Turkumni o'chiradi (soft-delete). Ichida kitob bo'lsa — `409`,
   * admin avval kitoblardan olib tashlashi kerak (content.md §8).
   *
   * Sanoqda **o'chirilgan kitoblar hisoblanmaydi**: ular adminga
   * ko'rinmaydi, aks holda "turkum bo'sh ko'rinadi-yu o'chirilmaydi"
   * degan holat chiqardi.
   *
   * Turkum **soft-delete** qilinadi, ya'ni FK dagi `ON DELETE RESTRICT`
   * hech qachon ishlamaydi va baza himoya bera olmaydi. Shu sababli
   * tekshiruv va o'chirish bitta tranzaksiyada, turkum qatori
   * `pessimistic_write` bilan qulflangan holda bajariladi: aks holda
   * bir admin turkumni o'chirayotganda ikkinchisi unga kitob qo'shib
   * ulgurardi va kitob hech qayerda ko'rinmaydigan turkumga ishora
   * qilib qolardi.
   */
  async removeSeries(id: string): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      const series = await manager.findOne(Series, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!series) {
        throw new NotFoundException(this.notFoundMessage());
      }

      const counts = await countBooksBySeries(manager.getRepository(BookV2Meta), [id], false);
      if ((counts.get(id) ?? 0) > 0) {
        throw new ConflictException('catalog.series_has_books');
      }

      await manager.update(BookV2Meta, { seriesId: id }, { seriesId: null, seriesIndex: null });
      await manager.softRemove(series);
    });
  }

  /**
   * Bitta `GROUP BY` so'rovi bilan sanoqlarni biriktiradi — har turkum
   * uchun alohida `count()` qilinsa, 20 elementli sahifa 20 ta so'rov
   * bo'lardi (N+1).
   */
  private async attachBookCounts(items: Series[]): Promise<Series[]> {
    const counts = await countBooksBySeries(
      this.metaRepo,
      items.map((item) => item.id),
      false,
    );
    for (const item of items) {
      item.bookCount = counts.get(item.id) ?? 0;
    }
    return items;
  }
}
