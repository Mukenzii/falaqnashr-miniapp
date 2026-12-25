import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { Banner } from './banner.entity';
import { BannerV2Meta } from './banner-v2-meta.entity';
import { BannerTarget } from './banner-target.enum';
import { BannerAudience, BannerV2Target } from './banner-v2.enum';
import {
  BannerV2MetaService,
  DEFAULT_BANNER_V2_META,
  DEFAULT_TITLE_TEMPLATE,
} from './banner-v2-meta.service';

/** Foydalanuvchining obuna holati — auditoriya filtri uchun. */
export interface ViewerSubscription {
  /** Faol obunasi bormi. */
  isSubscriber: boolean;
  /** Gold darajasimi (audio qamrovi bo'yicha, BACKEND_API.md §3.17). */
  isGold: boolean;
}

/** Tokensiz mehmon — obunasi yo'q. */
export const ANONYMOUS_VIEWER: ViewerSubscription = { isSubscriber: false, isGold: false };

@Injectable()
export class BannerV2ProjectionService {
  constructor(
    private readonly metaService: BannerV2MetaService,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
  ) {}

  /**
   * Ommaviy banner ro'yxatini v2 maydonlari bilan boyitadi va
   * auditoriya bo'yicha filtrlaydi (content.md §5).
   *
   * Filtr keshdan **keyin** bajariladi: ro'yxatning o'zi hamma uchun
   * bir xil, ko'rinadigan qismi esa foydalanuvchiga bog'liq — aks
   * holda bitta kesh kaliti bir odamning ko'rinishini boshqasiga
   * berib qo'yardi.
   */
  async enrich(banners: Banner[]): Promise<Banner[]> {
    if (!banners.length) {
      return banners;
    }

    const metas = await this.metaService.findMany(banners.map((banner) => banner.id));
    const plans = await this.loadPlans(banners, metas);

    for (const banner of banners) {
      Object.assign(banner, this.projectOne(banner, metas.get(banner.id), plans));
    }
    return banners;
  }

  /**
   * Auditoriya bo'yicha filtr — **keshdan keyin**.
   *
   * Boyitish hamma uchun bir xil va keshlanadi, ko'rinadigan qism esa
   * foydalanuvchiga bog'liq: bitta kesh kaliti bir odamning
   * ko'rinishini boshqasiga berib qo'ymasin.
   */
  filterByAudience(banners: Banner[], viewer: ViewerSubscription): Banner[] {
    return banners.filter((banner) =>
      isVisibleTo(
        (banner as Banner & { audience?: BannerAudience }).audience ??
          DEFAULT_BANNER_V2_META.audience,
        viewer,
      ),
    );
  }

  /**
   * Ommaviy javobga qo'shiladigan maydonlar (content.md §5).
   *
   * Ikkala tarmoq ham **bir xil kalitlar to'plamini** qaytaradi:
   * meta'si bor va yo'q bannerlar bitta javobda yonma-yon kelganda
   * shakli har xil bo'lsa, qat'iy dekodlaydigan mobil model yiqilardi.
   * `autoTitle` va `titleTemplate` ommaviy javobga tushmaydi — ular
   * faqat admin maydoni.
   */
  private projectOne(
    banner: Banner,
    meta: BannerV2Meta | undefined,
    plans: Map<string, SubscriptionPlan>,
  ): Record<string, unknown> {
    if (!meta) {
      // `targetType` standartdan OLINMAYDI: standart `null`, banner
      // esa v1 maqsadiga ega. Uni ham yoysak, meta'si yo'q mavjud
      // bannerlar v1 ilovada bosilmaydigan bo'lib qolardi.
      return {
        variant: DEFAULT_BANNER_V2_META.variant,
        eyebrow: DEFAULT_BANNER_V2_META.eyebrow,
        ctaLabel: DEFAULT_BANNER_V2_META.ctaLabel,
        backgroundColor: DEFAULT_BANNER_V2_META.backgroundColor,
        audience: DEFAULT_BANNER_V2_META.audience,
        targetPlanId: DEFAULT_BANNER_V2_META.targetPlanId,
        targetType: banner.targetType,
      };
    }

    return {
      variant: meta.variant,
      eyebrow: meta.eyebrow,
      ctaLabel: meta.ctaLabel,
      backgroundColor: meta.backgroundColor,
      audience: meta.audience,
      targetPlanId: usablePlanId(meta, plans),
      // v2 maqsadi berilmagan bo'lsa v1 niki qoladi — eski ilova ham,
      // yangisi ham bitta maydondan o'qiydi.
      targetType: resolveTargetType(banner, meta, plans),
      title: this.resolveTitle(banner, meta, plans),
    };
  }

  /**
   * `autoTitle` yoqilgan bo'lsa sarlavha chegirma foizidan hosil
   * qilinadi — narx o'zgarganda banner eskirmaydi.
   *
   * Chegirma yo'q (yoki tarif topilmadi) bo'lsa qo'lda yozilgan
   * sarlavha qoladi: "0% tejang" degan yozuvdan ko'ra shu yaxshiroq.
   */
  private resolveTitle(
    banner: Banner,
    meta: BannerV2Meta,
    plans: Map<string, SubscriptionPlan>,
  ): LocalizedText {
    if (!meta.autoTitle || !meta.targetPlanId) {
      return banner.title;
    }

    const percent = plans.get(meta.targetPlanId)?.discountPercent;
    if (!percent) {
      return banner.title;
    }

    const template = meta.titleTemplate ?? DEFAULT_TITLE_TEMPLATE;
    const title: LocalizedText = { ...banner.title };
    for (const [locale, text] of Object.entries(template)) {
      // Tur tekshiruvi — himoya qatlami: jsonb ustunida nima saqlangani
      // kafolatlanmaydi (eski qator, qo'lda tahrir), satr bo'lmasa esa
      // butun ommaviy ro'yxat 500 bilan yiqilardi.
      if (typeof text === 'string') {
        title[locale as keyof LocalizedText] = text.replaceAll('{percent}', String(percent));
      }
    }
    return title;
  }

  /**
   * Bannerlar ishora qilayotgan tariflar — bitta so'rov.
   *
   * Faqat **faol** tariflar olinadi: admin tarifni keyin o'chirib
   * qo'ysa, banner sotib bo'lmaydigan tarif sahifasiga olib borardi
   * (yozish paytidagi tekshiruv buni ushlay olmaydi).
   */
  private async loadPlans(
    banners: Banner[],
    metas: Map<string, BannerV2Meta>,
  ): Promise<Map<string, SubscriptionPlan>> {
    const planIds = [
      ...new Set(
        banners
          .map((banner) => metas.get(banner.id)?.targetPlanId)
          .filter((id): id is string => !!id),
      ),
    ];
    if (!planIds.length) {
      return new Map();
    }

    const plans = await this.planRepo.find({ where: { id: In(planIds), isActive: true } });
    return new Map(plans.map((plan) => [plan.id, plan]));
  }
}

/** Ishlatib bo'ladigan tarif bo'lmasa, havola berilmaydi. */
function usablePlanId(meta: BannerV2Meta, plans: Map<string, SubscriptionPlan>): string | null {
  return meta.targetPlanId && plans.has(meta.targetPlanId) ? meta.targetPlanId : null;
}

/**
 * Ommaviy `targetType`.
 *
 * Ikkita holatda v2 maqsadi tashlanadi va v1 niki qaytadi:
 * — `PLAN`, lekin tarif endi faol emas (sotib bo'lmaydigan sahifa);
 * — `BOOK_LISTEN`, lekin banner endi kitobga bog'lanmagan.
 *
 * Ikkalasi ham meta saqlangandan **keyin** yuzaga keladi (admin
 * bannerni yoki tarifni tahrirlaydi), shuning uchun yozishdagi
 * tekshiruv yetarli emas — o'lik havola qolib ketardi.
 */
function resolveTargetType(
  banner: Banner,
  meta: BannerV2Meta,
  plans: Map<string, SubscriptionPlan>,
): BannerV2Target | BannerTarget {
  if (meta.targetType === BannerV2Target.PLAN && !usablePlanId(meta, plans)) {
    return banner.targetType;
  }
  if (meta.targetType === BannerV2Target.BOOK_LISTEN && banner.targetType !== BannerTarget.BOOK) {
    return banner.targetType;
  }
  return meta.targetType ?? banner.targetType;
}

/** Auditoriya qoidasi (content.md §5). */
export function isVisibleTo(audience: BannerAudience, viewer: ViewerSubscription): boolean {
  switch (audience) {
    case BannerAudience.NON_SUBSCRIBER:
      return !viewer.isSubscriber;
    case BannerAudience.NON_GOLD:
      return !viewer.isGold;
    case BannerAudience.SUBSCRIBER:
      return viewer.isSubscriber;
    default:
      return true;
  }
}

/** Faol formatlardan ko'ruvchining darajasini aniqlaydi. */
export function viewerFromFormats(formats: BookFormat[]): ViewerSubscription {
  return {
    isSubscriber: formats.length > 0,
    // "Gold" — audio qamrovi (BACKEND_API.md §3.17: tier `formats` dan).
    isGold: formats.includes(BookFormat.AUDIO),
  };
}
