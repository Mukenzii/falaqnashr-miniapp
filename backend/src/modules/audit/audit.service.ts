import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { PaginatedResult } from '@common/dto';
import { AuditLog } from './audit-log.entity';
import { AuditLogFilterDto } from './dto/audit-log-filter.dto';
import { AuditLogDto } from './dto/audit-log.dto';

/** Audit yozuvi uchun kerakli ma'lumot. */
export interface AuditRecord {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel?: string | null;
  before?: any;
  after?: any;
  reason?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `dateTo=2026-10-23` yarim tunga aylanadi va o'sha kunning yozuvlari
 * filtrdan tushib qolardi — sanadan iborat qiymat kun oxiriga suriladi.
 */
function endOfDayIfDateOnly(value: string): string {
  return DATE_ONLY.test(value) ? `${value}T23:59:59.999` : value;
}

/** So'rovdan IP va User-Agent ni oladi (ikkalasi ham ixtiyoriy). */
export function requestContext(req: Request): Pick<AuditRecord, 'ip' | 'userAgent'> {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent')?.slice(0, 500) ?? null,
  };
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly repo: Repository<AuditLog>,
  ) {}

  /**
   * Jurnalga yozadi. Audit asosiy amalni **to'xtatmasligi kerak**, shuning
   * uchun xato yutiladi va loglanadi — aks holda muvaffaqiyatli saqlangan
   * sozlama jurnal nosozligi tufayli xato qaytargan bo'lardi.
   */
  async record(entry: AuditRecord): Promise<void> {
    try {
      await this.repo.insert(this.repo.create(entry));
    } catch (error) {
      this.logger.error(
        `Audit yozib bo'lmadi (${entry.entityType}:${entry.entityId}, ${entry.action})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Jurnalni filtrlab, sahifalab qaytaradi (eng yangisi birinchi). */
  async paginate(filter: AuditLogFilterDto): Promise<PaginatedResult<AuditLogDto>> {
    const qb = this.repo
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.actor', 'actor')
      .orderBy('log.createdAt', 'DESC')
      .skip(filter.skip)
      .take(filter.limit);

    const exact: Record<string, string | undefined> = {
      actorId: filter.actorId,
      entityType: filter.entityType,
      entityId: filter.entityId,
      action: filter.action,
    };
    for (const [column, value] of Object.entries(exact)) {
      if (value) qb.andWhere(`log.${column} = :${column}`, { [column]: value });
    }

    if (filter.dateFrom) qb.andWhere('log.createdAt >= :dateFrom', { dateFrom: filter.dateFrom });
    if (filter.dateTo) {
      qb.andWhere('log.createdAt <= :dateTo', { dateTo: endOfDayIfDateOnly(filter.dateTo) });
    }

    if (filter.search) {
      qb.andWhere('(log.reason ILIKE :q OR log.entityLabel ILIKE :q OR log.entityId ILIKE :q)', {
        q: `%${filter.search}%`,
      });
    }

    const [items, total] = await qb.getManyAndCount();
    return new PaginatedResult<AuditLogDto>(
      items.map(AuditLogDto.from),
      total,
      filter.page,
      filter.limit,
    );
  }
}
