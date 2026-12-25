import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { auditLabel } from '@modules/audit/audit-label';
import { AuditService, requestContext } from '@modules/audit/audit.service';
import { SubscriptionsService } from './subscriptions.service';
import { PlanV2Dto, UpdatePlanV2Dto } from './dto/plan-v2.dto';
import { validatePlanV2 } from './plan-v2.rules';

/**
 * Tarifning v2 ko'rinish maydonlari
 * (v2-api/commerce-notifications-support.md §6, BACKEND_API.md §3.30).
 *
 * Mavjud `/subscription-plans` CRUD'i o'zgarmaydi — narx, muddat va
 * `formats` o'sha yerda qoladi.
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/subscription-plans')
export class AdminSubscriptionPlansController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly auditService: AuditService,
  ) {}

  @ApiOperation({
    summary: "Saqlangan v2 maydonlari (ro'yxat)",
    description:
      "Faqat v2 maydonlari saqlangan tariflar. Saqlanmagani ro'yxatda " +
      "bo'lmaydi — admin panel ular uchun o'z taxminini taklif sifatida ko'rsatadi.",
  })
  @Get('v2')
  @ResponseMessage('common.ok')
  async listV2(): Promise<PlanV2Dto[]> {
    const plans = await this.subscriptions.findAll({
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });

    return plans.filter(PlanV2Dto.isSaved).map(PlanV2Dto.from);
  }

  @ApiOperation({
    summary: 'Tarifning v2 maydonlarini saqlash',
    description:
      'Butun qiymat almashadi: berilmagan `badge` va `isRecommended` tozalanadi. ' +
      '`tier` tarifning `formats` iga, `periodMonths` esa `periodDays` ga mos ' +
      "bo'lishi kerak (400); bir xil `tier + periodMonths` da boshqa faol tarif " +
      "bo'lsa — 409.",
  })
  @Put(':id/v2')
  @ResponseMessage('common.updated')
  async updateV2(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanV2Dto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ): Promise<PlanV2Dto> {
    const plan = await this.subscriptions.findById(id);

    const errors = validatePlanV2(dto, plan);
    if (errors.length) {
      throw new BadRequestException({ message: errors });
    }

    const before = PlanV2Dto.isSaved(plan) ? PlanV2Dto.from(plan) : null;

    // Patch aniq yig'iladi: `{ ...dto }` berilmagan maydonlarni `undefined`
    // qilib yozardi va audit `after` si tegilmagan qiymatlarni yo'q
    // ko'rsatardi. Bu yerda "butun qiymat almashadi" semantikasi ham shu.
    const saved = await this.subscriptions.update(id, {
      tier: dto.tier,
      periodMonths: dto.periodMonths,
      badge: dto.badge ?? null,
      isRecommended: dto.isRecommended ?? false,
    });

    const after = PlanV2Dto.from(saved);

    await this.auditService.record({
      actorId,
      action: before ? AuditAction.UPDATE : AuditAction.CREATE,
      entityType: AuditEntityType.PLAN,
      entityId: id,
      entityLabel: auditLabel(plan.name, id),
      before,
      after,
      ...requestContext(req),
    });

    return after;
  }
}
