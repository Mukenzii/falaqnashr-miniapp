import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { LocalizedTextDto } from '@common/localization';
import { SubscriptionStatus } from '../subscription-status.enum';
import { SubscriptionSource } from '../subscription-source.enum';
import { SubscriptionTier } from '../subscription-tier.enum';
import { PaymeCard } from '@modules/payment/payme/subscribe/payme-card.entity';
import { UserSubscription } from '../user-subscription.entity';
import { SubscriptionPlan } from '../subscription-plan.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { resolveFormats } from '../subscriptions.service';

/** Obuna bo'lishni boshlash (tarif tanlash). */
export class SubscribeDto {
  @ApiProperty({ description: 'Tanlangan tarif id' })
  @IsUUID()
  planId: string;

  /**
   * Promokod (ixtiyoriy). Chegirma **serverda** hisoblanadi va
   * buyurtmaga biriktiriladi — ilova yakuniy narxni o'zi yubormaydi.
   * Kod yaroqsiz bo'lsa buyurtma umuman yaratilmaydi (`400`), ya'ni
   * foydalanuvchi to'liq narxga jimgina o'tib ketmaydi.
   *
   * **Bo'sh qator — "kod yo'q".** Chiqib ketgan ilovalar kiritilmagan
   * maydonni `""` qilib yuborishi mumkin, ularni `400` bilan to'lovdan
   * mahrum qilib bo'lmaydi. Ilova yuborgan kod qo'llanganini javobdagi
   * yechiladigan summa (`amount`) bilan tekshiradi.
   */
  @ApiPropertyOptional({
    example: 'FALAQ10',
    description: "Promokod — ixtiyoriy. Bo'sh qator — promokodsiz buyurtma",
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  @IsString()
  @MaxLength(32)
  promoCode?: string;
}

/**
 * Obuna ichida qaytadigan tarif ma'lumoti (§3.31). Faqat ilova kartada
 * ko'rsatadigan to'rtta maydon — narx va `formats` bu yerda takrorlanmaydi
 * (narx tarif tahrirlansa o'zgaradi, obunadagi `formats` esa snapshot).
 *
 * `name` — to'liq `LocalizedText`, `GET /subscriptions/plans` dagidek:
 * ilovada tarif nomini yoyish mantiqi bitta joyda qolsin.
 */
export class SubscriptionPlanEmbedDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({ enum: SubscriptionTier, nullable: true })
  tier: SubscriptionTier | null;

  @ApiProperty({ type: LocalizedTextDto })
  name: LocalizedTextDto;

  @ApiPropertyOptional({ nullable: true, description: 'Muddat oyda (1/3/12)' })
  periodMonths: number | null;

  static from(plan: SubscriptionPlan): SubscriptionPlanEmbedDto {
    return {
      id: plan.id,
      tier: plan.tier,
      name: plan.name as LocalizedTextDto,
      periodMonths: plan.periodMonths,
    };
  }
}

/** Foydalanuvchi obunasi ko'rinishi (javob). */
/**
 * Avtomatik yangilash qaysi kartadan yechilishini ko'rsatadi
 * (mobil so'rovi 2026-11-06 §2.1).
 *
 * Ilova "20-dekabr kuni •• 6311 kartasidan yechiladi" deb yozishi
 * kerak — `autoRenew: true` yolg'iz o'zi buni aytib bera olmaydi.
 * Token **chiqmaydi**, faqat Payme qaytargan maskalangan raqam.
 */
export class SubscriptionRenewCardDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '860006******6311' })
  maskedNumber: string;

  static from(card: PaymeCard): SubscriptionRenewCardDto {
    const dto = new SubscriptionRenewCardDto();
    dto.id = card.id;
    dto.maskedNumber = card.maskedNumber;
    return dto;
  }
}

export class SubscriptionDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional({
    nullable: true,
    description: "Tarif id. Tarif topilmasa (o'chirilgan, sinov obunasi) — null",
  })
  planId: string | null;

  @ApiProperty({ enum: SubscriptionStatus })
  status: SubscriptionStatus;

  @ApiPropertyOptional()
  startsAt: Date | null;

  @ApiPropertyOptional()
  expiresAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  autoRenew: boolean;

  @ApiProperty({
    enum: BookFormat,
    isArray: true,
    description: 'Obuna qamraydigan formatlar (xarid vaqtidagi snapshot)',
  })
  formats: BookFormat[];

  @ApiProperty({
    enum: SubscriptionSource,
    description: "Obuna qanday paydo bo'lgani — to'lov, sovg'a, sovrin yoki sinov",
  })
  source: SubscriptionSource;

  @ApiPropertyOptional({ type: SubscriptionPlanEmbedDto, nullable: true })
  plan: SubscriptionPlanEmbedDto | null;

  @ApiPropertyOptional({
    type: SubscriptionRenewCardDto,
    nullable: true,
    description: "Avtomatik yangilash kartasi. `autoRenew: false` bo'lsa doim `null`",
  })
  renewCard: SubscriptionRenewCardDto | null;

  @ApiPropertyOptional({
    example: 45000,
    description:
      "Faqat `POST /subscriptions/subscribe` javobida: Payme'dan **yechiladigan** summa, so'm " +
      "(promokod va kirish narxi qo'llangandan keyin). Ilova uni `validate` dagi " +
      "`finalPrice` bilan solishtiradi: farq bo'lsa to'lovdan oldin ogohlantiradi.",
  })
  amount?: number;

  /**
   * `plan` va `renewCard` ataylab **majburiy** argument: chaqiruvchi
   * ularni allaqachon qo'lida ushlab turadi, shuning uchun unutib
   * qoldirish mumkin emas — aks holda ilova jimgina `plan: null` olib,
   * tarif nomini ko'rsatmasdi (`renewCard` da esa "qaysi kartadan
   * yechiladi" yozuvi yo'qolardi).
   */
  static from(
    s: UserSubscription,
    plan: SubscriptionPlan | null,
    renewCard: PaymeCard | null,
  ): SubscriptionDto {
    const dto = new SubscriptionDto();
    dto.id = s.id;
    // Tarif topilmasa `planId` ham null — shartnoma shunday (§3.31).
    dto.planId = plan ? plan.id : null;
    dto.status = s.status;
    dto.startsAt = s.startsAt;
    dto.expiresAt = s.expiresAt;
    dto.createdAt = s.createdAt;
    dto.autoRenew = s.autoRenew;
    // Eski yozuvlarda `formats` null — ikkala format deb qaytaramiz.
    dto.formats = resolveFormats(s.formats);
    dto.source = s.source ?? SubscriptionSource.PAYMENT;
    dto.plan = plan ? SubscriptionPlanEmbedDto.from(plan) : null;
    // Bayroq o'chiq bo'lsa karta ko'rsatilmaydi: `renewCardId` tozalanishi
    // bilan bayroq o'chadi, lekin chaqiruvchi eski kartani uzatib qo'ysa
    // ilova "yechiladi" deb yolg'on yozardi.
    dto.renewCard = s.autoRenew && renewCard ? SubscriptionRenewCardDto.from(renewCard) : null;
    return dto;
  }
}

/**
 * `POST /subscriptions/restore` javobi.
 *
 * Shartnomada "javob = `GET /subscriptions/me` massivi (+ `restoredCount`)"
 * deyilgan, lekin massiv skalyar maydonni ko'tara olmaydi. Shuning uchun
 * massiv `items` ga o'raladi — ilova bu endpointni hali chaqirmaydi
 * (hozir `GET /subscriptions/me` ni keshsiz qayta o'qiydi), demak shakl
 * mobil tomonda hali qotib qolmagan.
 */
export class RestoreSubscriptionsDto {
  @ApiProperty({ type: [SubscriptionDto], description: 'GET /subscriptions/me bilan bir xil' })
  items: SubscriptionDto[];

  @ApiProperty({ description: 'Shu chaqiruvda faollashtirilgan buyurtmalar soni' })
  restoredCount: number;
}
