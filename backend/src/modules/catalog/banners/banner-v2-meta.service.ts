import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { auditLabel } from '@modules/audit/audit-label';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { Banner } from './banner.entity';
import { BannerTarget } from './banner-target.enum';
import { BannerV2Meta } from './banner-v2-meta.entity';
import { BannerAudience, BannerV2Target, BannerVariant } from './banner-v2.enum';
import { BannerV2MetaDto, PutBannerV2MetaDto } from './dto/banner-v2-meta.dto';

/**
 * Saqlanmagan meta — v1 xulqi (content.md §5).
 *
 * Mavjud bannerlar uchun qator yaratilmaydi, shuning uchun standart
 * bitta joyda turadi va ommaviy javob ham shundan to'ldiriladi.
 */
export const DEFAULT_BANNER_V2_META: Omit<BannerV2MetaDto, 'bannerId' | 'updatedAt'> = {
  variant: BannerVariant.IMAGE,
  eyebrow: null,
  ctaLabel: null,
  backgroundColor: null,
  audience: BannerAudience.ALL,
  targetType: null,
  targetPlanId: null,
  autoTitle: false,
  titleTemplate: null,
};

/**
 * `autoTitle` uchun server standarti (content.md §5).
 *
 * Admin o'z shablonini bermasa shu ishlatiladi — har tilda alohida,
 * chunki foiz belgisining o'rni tilga qarab o'zgaradi.
 */
export const DEFAULT_TITLE_TEMPLATE: LocalizedText = {
  uz: '{percent}% tejang',
  'uz-Cyrl': '{percent}% тежанг',
  ru: 'Экономия {percent}%',
  en: 'Save {percent}%',
};

/** Shablonda faqat shu o'rin egasiga ruxsat. */
const PLACEHOLDER = /\{(\w+)\}/g;

@Injectable()
export class BannerV2MetaService {
  constructor(
    @InjectRepository(BannerV2Meta)
    private readonly repo: Repository<BannerV2Meta>,
    @InjectRepository(Banner)
    private readonly bannerRepo: Repository<Banner>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
  ) {}

  /** Saqlanmagan bo'lsa `null` (404 emas — content.md §1). */
  async find(bannerId: string): Promise<BannerV2MetaDto | null> {
    await this.requireBanner(bannerId);
    const meta = await this.repo.findOne({ where: { bannerId } });
    return meta ? toDto(meta) : null;
  }

  /** Butun obyekt almashadi (content.md §1). */
  async put(bannerId: string, dto: PutBannerV2MetaDto): Promise<BannerV2MetaDto> {
    const banner = await this.requireBanner(bannerId);

    const targetType = dto.targetType ?? null;
    const targetPlanId = await this.resolveTargetPlan(targetType, dto.targetPlanId ?? null);
    this.assertBookListenTarget(targetType, banner);
    const autoTitle = this.resolveAutoTitle(dto, targetType);
    this.assertTemplatePlaceholders(dto.titleTemplate);

    await this.repo.upsert(
      {
        bannerId,
        variant: dto.variant,
        eyebrow: dto.eyebrow ?? null,
        ctaLabel: dto.ctaLabel ?? null,
        backgroundColor: dto.backgroundColor ?? null,
        audience: dto.audience,
        targetType,
        targetPlanId,
        autoTitle,
        titleTemplate: dto.titleTemplate ?? null,
        updatedAt: new Date(),
      },
      ['bannerId'],
    );

    return toDto(await this.repo.findOneOrFail({ where: { bannerId } }));
  }

  /** Bir nechta banner uchun meta — ommaviy ro'yxat uchun (N+1 yo'q). */
  async findMany(bannerIds: string[]): Promise<Map<string, BannerV2Meta>> {
    if (!bannerIds.length) {
      return new Map();
    }
    const rows = await this.repo.find({ where: { bannerId: In(bannerIds) } });
    return new Map(rows.map((row) => [row.bannerId, row]));
  }

  /**
   * Audit jurnali uchun banner sarlavhasi (`entityLabel`).
   *
   * Sarlavha majburiy maydon, lekin tarjimasi bo'sh bo'lsa jurnalda
   * ID ko'rinadi — `auditLabel` shuni hal qiladi.
   *
   * Xato yutiladi — sababi `BookV2MetaService.bookLabel` dagidek:
   * saqlash bajarilib bo'lgan, jurnal yorlig'i uchun amal yiqilmaydi.
   */
  async bannerLabel(bannerId: string): Promise<string> {
    try {
      const banner = await this.bannerRepo.findOne({
        where: { id: bannerId },
        select: { id: true, title: true },
      });
      return auditLabel(banner?.title, bannerId);
    } catch {
      return bannerId;
    }
  }

  private async requireBanner(bannerId: string): Promise<Banner> {
    const banner = await this.bannerRepo.findOne({
      where: { id: bannerId },
      select: { id: true, targetType: true, targetBookId: true },
    });
    if (!banner) {
      throw new NotFoundException(this.bannerNotFound());
    }
    return banner;
  }

  private bannerNotFound(): string {
    return 'catalog.banner_not_found';
  }

  /**
   * `targetType=PLAN` da tarif majburiy va mavjud bo'lishi shart;
   * boshqa turlarda `targetPlanId` ataylab tozalanadi — unutilgan
   * qiymat qolib ketsa, ilova noto'g'ri tarif sahifasini ochardi.
   */
  private async resolveTargetPlan(
    targetType: BannerV2Target | null,
    targetPlanId: string | null,
  ): Promise<string | null> {
    if (targetType !== BannerV2Target.PLAN) {
      return null;
    }
    if (!targetPlanId) {
      throw new BadRequestException('catalog.banner_plan_required');
    }
    // Faqat faol tarif: nofaolini tanlasa, banner darhol sotib
    // bo'lmaydigan sahifaga olib borardi. (Keyin o'chirib qo'yilsa,
    // ommaviy javobda maqsad tashlanadi — `resolveTargetType`.)
    if (!(await this.planRepo.exists({ where: { id: targetPlanId, isActive: true } }))) {
      throw new BadRequestException('catalog.banner_plan_not_found');
    }
    return targetPlanId;
  }

  /**
   * `BOOK_LISTEN` manzil sifatida bannerning v1 `targetBookId` sini
   * ishlatadi — demak v1 turi `BOOK` bo'lishi shart, aks holda ilova
   * bosilganda hech qayerga bormasdi.
   */
  private assertBookListenTarget(targetType: BannerV2Target | null, banner: Banner): void {
    if (targetType === BannerV2Target.BOOK_LISTEN && banner.targetType !== BannerTarget.BOOK) {
      throw new BadRequestException('catalog.banner_listen_requires_book');
    }
  }

  /** `autoTitle` faqat tarif reklamasida ma'noli. */
  private resolveAutoTitle(dto: PutBannerV2MetaDto, targetType: BannerV2Target | null): boolean {
    if (!dto.autoTitle) {
      return false;
    }
    if (dto.variant !== BannerVariant.PLAN_PROMO || targetType !== BannerV2Target.PLAN) {
      throw new BadRequestException('catalog.banner_auto_title_requires_plan');
    }
    return true;
  }

  /**
   * Shablonda `{percent}` dan boshqa o'rin egasi bo'lmasin: noma'lumi
   * ilovada xom holda ("{price}") ko'rinib qolardi.
   */
  private assertTemplatePlaceholders(template: LocalizedText | null | undefined): void {
    for (const value of Object.values(template ?? {})) {
      for (const match of String(value).matchAll(PLACEHOLDER)) {
        if (match[1] !== 'percent') {
          throw new BadRequestException('catalog.banner_template_placeholder');
        }
      }
    }
  }
}

function toDto(meta: BannerV2Meta): BannerV2MetaDto {
  return {
    bannerId: meta.bannerId,
    variant: meta.variant,
    eyebrow: meta.eyebrow,
    ctaLabel: meta.ctaLabel,
    backgroundColor: meta.backgroundColor,
    audience: meta.audience,
    targetType: meta.targetType,
    targetPlanId: meta.targetPlanId,
    autoTitle: meta.autoTitle,
    titleTemplate: meta.titleTemplate,
    updatedAt: meta.updatedAt,
  };
}
