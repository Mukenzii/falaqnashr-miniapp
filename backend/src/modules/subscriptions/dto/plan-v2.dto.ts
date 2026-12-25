import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsOptional, ValidateNested } from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { SubscriptionTier } from '../subscription-tier.enum';
import { SubscriptionPlan } from '../subscription-plan.entity';
import { ALLOWED_PERIOD_MONTHS } from '../plan-v2.rules';

/**
 * `PUT /admin/subscription-plans/:id/v2` tanasi
 * (v2-api/commerce-notifications-support.md §6.2).
 *
 * **Butun qiymat almashadi** (PATCH emas): `tier` va `periodMonths`
 * majburiy, berilmagan `badge` va `isRecommended` esa tozalanadi. Shuning
 * uchun admin nishonni o'chirsa, u haqiqatan ham yo'qoladi.
 *
 * Narx, muddat va `formats` bu yerdan o'zgarmaydi — ular mavjud
 * `PATCH /subscription-plans/:id` da qoladi, shunda kirish huquqi
 * tasodifan buzilmaydi.
 */
export class UpdatePlanV2Dto {
  @ApiProperty({ enum: SubscriptionTier })
  @IsEnum(SubscriptionTier)
  tier: SubscriptionTier;

  @ApiProperty({ description: 'Muddat oyda', enum: ALLOWED_PERIOD_MONTHS, example: 3 })
  @IsIn(ALLOWED_PERIOD_MONTHS)
  periodMonths: number;

  @ApiPropertyOptional({
    type: LocalizedTextDto,
    nullable: true,
    description: '"Eng foydali". Berilmasa yoki null — nishon olib tashlanadi.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  badge?: LocalizedTextDto | null;

  @ApiPropertyOptional({
    description: "Ajratib ko'rsatilsinmi. Berilmasa — false.",
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isRecommended?: boolean;
}

/**
 * Saqlangan v2 maydonlari (§6.1 namunasi bilan bir xil shakl).
 * Tarifning o'zi haqidagi ma'lumot bu yerda yo'q — admin uni mavjud
 * `GET /subscription-plans` dan oladi.
 */
export class PlanV2Dto {
  @ApiProperty() planId: string;
  @ApiProperty({ enum: SubscriptionTier }) tier: SubscriptionTier;
  @ApiProperty() periodMonths: number;
  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  badge: LocalizedTextDto | null;
  @ApiProperty() isRecommended: boolean;
  @ApiProperty() updatedAt: Date;

  static from(plan: SubscriptionPlan): PlanV2Dto {
    return {
      planId: plan.id,
      tier: plan.tier as SubscriptionTier,
      periodMonths: plan.periodMonths as number,
      badge: plan.badge as LocalizedTextDto | null,
      isRecommended: plan.isRecommended,
      updatedAt: plan.updatedAt,
    };
  }

  /** v2 maydonlari saqlanganmi — `tier` majburiy, demak u bor bo'lsa saqlangan. */
  static isSaved(plan: SubscriptionPlan): boolean {
    return plan.tier !== null && plan.periodMonths !== null;
  }
}
