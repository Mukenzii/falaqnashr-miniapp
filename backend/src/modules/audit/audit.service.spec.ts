import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { AuditService } from './audit.service';
import { AuditLog } from './audit-log.entity';
import { AuditLogFilterDto } from './dto/audit-log-filter.dto';

describe('AuditService', () => {
  const filter = (overrides: Partial<AuditLogFilterDto>): AuditLogFilterDto =>
    Object.assign(new AuditLogFilterDto(), overrides);

  describe('paginate', () => {
    let params: Record<string, any>;
    let repo: Repository<AuditLog>;
    let service: AuditService;

    beforeEach(() => {
      params = {};
      const qb: any = {
        leftJoinAndSelect: () => qb,
        orderBy: () => qb,
        skip: () => qb,
        take: () => qb,
        andWhere: (_sql: string, bound?: Record<string, any>) => {
          Object.assign(params, bound);
          return qb;
        },
        getManyAndCount: async () => [[], 0],
      };
      repo = { createQueryBuilder: () => qb } as any;
      service = new AuditService(repo);
    });

    it('sanadan iborat dateTo kun oxiriga suriladi', async () => {
      await service.paginate(filter({ dateTo: '2026-10-23' }));

      expect(params.dateTo).toBe('2026-10-23T23:59:59.999');
    });

    it("to'liq vaqt berilsa tegilmaydi", async () => {
      await service.paginate(filter({ dateTo: '2026-10-23T09:00:00Z' }));

      expect(params.dateTo).toBe('2026-10-23T09:00:00Z');
    });

    it("faqat berilgan filtrlar bog'lanadi", async () => {
      await service.paginate(filter({ entityType: 'SETTING', search: 'levels' }));

      expect(params).toEqual({ entityType: 'SETTING', q: '%levels%' });
    });
  });

  describe('record', () => {
    it('jurnal xatosi asosiy amalni yiqitmaydi', async () => {
      // Xato ataylab keltiriladi — test chiqishini ifloslantirmasin.
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const repo = {
        create: (entry: any) => entry,
        insert: async () => {
          throw new Error('baza yiqildi');
        },
      } as any;

      await expect(
        new AuditService(repo).record({
          actorId: null,
          action: 'UPDATE',
          entityType: 'SETTING',
          entityId: 'levels',
        }),
      ).resolves.toBeUndefined();
      expect(log).toHaveBeenCalled();
      log.mockRestore();
    });
  });
});
