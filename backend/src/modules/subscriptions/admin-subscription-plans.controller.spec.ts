import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { AdminSubscriptionPlansController } from './admin-subscription-plans.controller';
import { SubscriptionsService } from './subscriptions.service';
import { AuditService } from '@modules/audit/audit.service';
import { SubscriptionTier } from './subscription-tier.enum';
import { UpdatePlanV2Dto } from './dto/plan-v2.dto';

describe('AdminSubscriptionPlansController', () => {
  const ACTOR = '11111111-1111-1111-1111-111111111111';
  const PLAN_ID = '22222222-2222-2222-2222-222222222222';
  const UPDATED_AT = new Date('2026-10-23T09:00:00Z');
  const req = { ip: '10.0.0.1', get: () => 'jest' } as unknown as Request;

  let plan: any;
  let subscriptions: any;
  let audit: any;
  let controller: AdminSubscriptionPlansController;

  const dto = (fields: Partial<UpdatePlanV2Dto>) => Object.assign(new UpdatePlanV2Dto(), fields);

  beforeEach(() => {
    plan = {
      id: PLAN_ID,
      name: { uz: 'Gold · 1 yil' },
      formats: [BookFormat.EBOOK, BookFormat.AUDIO],
      periodDays: 365,
      periodMonths: null,
      tier: null,
      badge: null,
      isRecommended: false,
      isActive: true,
      updatedAt: UPDATED_AT,
    };
    subscriptions = {
      findById: jest.fn(async () => plan),
      findAll: jest.fn(async () => [plan]),
      update: jest.fn(async (_id: string, patch: any) => ({ ...plan, ...patch })),
    };
    audit = { record: jest.fn(async () => undefined) };
    controller = new AdminSubscriptionPlansController(
      subscriptions as SubscriptionsService,
      audit as AuditService,
    );
  });

  describe('listV2', () => {
    it("v2 maydonlari saqlanmagan tarif ro'yxatda bo'lmaydi", async () => {
      await expect(controller.listV2()).resolves.toEqual([]);
    });

    it('saqlangan tarif shartnomadagi shaklda qaytadi', async () => {
      plan.tier = SubscriptionTier.GOLD;
      plan.periodMonths = 12;
      plan.badge = { uz: 'Eng foydali' };
      plan.isRecommended = true;

      await expect(controller.listV2()).resolves.toEqual([
        {
          planId: PLAN_ID,
          tier: SubscriptionTier.GOLD,
          periodMonths: 12,
          badge: { uz: 'Eng foydali' },
          isRecommended: true,
          updatedAt: UPDATED_AT,
        },
      ]);
    });
  });

  describe('updateV2', () => {
    it('mos qiymatlar saqlanadi, birinchi saqlashda audit CREATE', async () => {
      const result = await controller.updateV2(
        PLAN_ID,
        dto({
          tier: SubscriptionTier.GOLD,
          periodMonths: 12,
          badge: { uz: 'Eng foydali' } as any,
          isRecommended: true,
        }),
        ACTOR,
        req,
      );

      expect(result.planId).toBe(PLAN_ID);
      expect(result.tier).toBe(SubscriptionTier.GOLD);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: ACTOR,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.PLAN,
          entityId: PLAN_ID,
          entityLabel: 'Gold · 1 yil',
          before: null,
        }),
      );
    });

    it('butun qiymat almashadi: berilmagan badge tozalanadi', async () => {
      plan.tier = SubscriptionTier.GOLD;
      plan.periodMonths = 12;
      plan.badge = { uz: 'Eng foydali' };
      plan.isRecommended = true;

      await controller.updateV2(
        PLAN_ID,
        dto({ tier: SubscriptionTier.GOLD, periodMonths: 12 }),
        ACTOR,
        req,
      );

      expect(subscriptions.update).toHaveBeenCalledWith(PLAN_ID, {
        tier: SubscriptionTier.GOLD,
        periodMonths: 12,
        badge: null,
        isRecommended: false,
      });
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.UPDATE }),
      );
    });

    it("audit `after` da undefined bo'lmaydi", async () => {
      await controller.updateV2(
        PLAN_ID,
        dto({ tier: SubscriptionTier.GOLD, periodMonths: 12 }),
        ACTOR,
        req,
      );

      const { after } = audit.record.mock.calls[0][0];
      expect(Object.values(after).every((value) => value !== undefined)).toBe(true);
    });

    describe('mos kelmaydigan qiymat', () => {
      it("audio qamramaydigan tarifni GOLD qilib bo'lmaydi", async () => {
        plan.formats = [BookFormat.EBOOK];

        await expect(
          controller.updateV2(
            PLAN_ID,
            dto({ tier: SubscriptionTier.GOLD, periodMonths: 12 }),
            ACTOR,
            req,
          ),
        ).rejects.toBeInstanceOf(BadRequestException);
      });

      it('hech narsa saqlanmaydi va audit yozilmaydi', async () => {
        await controller
          .updateV2(PLAN_ID, dto({ tier: SubscriptionTier.GOLD, periodMonths: 1 }), ACTOR, req)
          .catch(() => undefined);

        expect(subscriptions.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
      });

      it("xatolar errors[] bo'lib ketadi", async () => {
        plan.formats = [BookFormat.EBOOK];

        const error = await controller
          .updateV2(PLAN_ID, dto({ tier: SubscriptionTier.GOLD, periodMonths: 1 }), ACTOR, req)
          .catch((e: BadRequestException) => e);

        expect((error as BadRequestException).getResponse()).toEqual({
          message: [expect.stringContaining('GOLD'), expect.stringContaining('periodMonths')],
        });
      });
    });
  });
});
