import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { normalizeQuery } from './search-query';
import { SearchSettingsService } from './search-settings.service';
import { SearchQueryLog } from './search-query-log.entity';
import {
  SearchReportItemDto,
  SearchReportQueryDto,
  SearchReportType,
} from './dto/search-report.dto';

/** So'rov matni ustun uzunligidan oshmasin. */
const MAX_QUERY_LENGTH = 200;

const DEFAULT_DAYS = 7;
const DEFAULT_LIMIT = 50;

@Injectable()
export class SearchLogService {
  private readonly logger = new Logger(SearchLogService.name);

  constructor(
    @InjectRepository(SearchQueryLog)
    private readonly repo: Repository<SearchQueryLog>,
    private readonly settings: SearchSettingsService,
  ) {}

  /**
   * Qidiruvni jurnalga yozadi.
   *
   * Xato **yutiladi**: jurnal nosozligi foydalanuvchining qidiruv
   * natijasini yo'qotmasligi kerak (audit jurnalidagi bilan bir xil
   * qoida).
   */
  async record(query: string, resultCount: number, userId: string | null): Promise<void> {
    try {
      // **Normallashtirilgan** shaklda saqlanadi (content.md §10):
      // hisobot `query` bo'yicha guruhlaydi, xom matn saqlansa
      // `Ruhiyat`, `ruhiyat` va `Qulogʻim`/`Qulog'im` alohida
      // qatorlarga bo'linib, mashhur so'rov hech qachon birinchi
      // o'ringa chiqmasdi, `NO_RESULTS` esa bir yozuvda bor,
      // boshqasida yo'q bo'lardi.
      const rules = await this.settings.getRules();
      const normalized = normalizeQuery(query, rules).slice(0, MAX_QUERY_LENGTH);
      if (!normalized) {
        return;
      }

      await this.repo.insert({ query: normalized, resultCount, userId });
    } catch (error) {
      this.logger.error(
        'Qidiruv jurnaliga yozib bo‘lmadi',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Adminka hisoboti (content.md §10).
   *
   * Faqat agregat qaytadi — kim qidirgani hech qachon chiqmaydi.
   * `NO_RESULTS` da **so'rovning barcha urinishlari** natijasiz
   * bo'lishi shart: bitta marta natija bergan so'rov "topilmadi"
   * ro'yxatiga tushsa, admin bor kitobni yo'q deb o'ylardi.
   */
  async report(filter: SearchReportQueryDto): Promise<SearchReportItemDto[]> {
    const days = filter.days ?? DEFAULT_DAYS;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const qb = this.repo
      .createQueryBuilder('q')
      .select('q.query', 'query')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COUNT(DISTINCT q.user_id)', 'uniqueUsers')
      .addSelect('MAX(q.created_at)', 'lastSearchedAt')
      .where('q.created_at >= :since', { since })
      .groupBy('q.query')
      .orderBy('"count"', 'DESC')
      .addOrderBy('"lastSearchedAt"', 'DESC')
      .limit(filter.limit ?? DEFAULT_LIMIT);

    if ((filter.type ?? SearchReportType.POPULAR) === SearchReportType.NO_RESULTS) {
      qb.having('MAX(q.result_count) = 0');
    }

    const rows = await qb.getRawMany<{
      query: string;
      count: string;
      uniqueUsers: string;
      lastSearchedAt: Date;
    }>();

    // `COUNT` pg'dan matn bo'lib keladi.
    return rows.map((row) => ({
      query: row.query,
      count: Number(row.count),
      uniqueUsers: Number(row.uniqueUsers),
      lastSearchedAt: row.lastSearchedAt,
    }));
  }
}
