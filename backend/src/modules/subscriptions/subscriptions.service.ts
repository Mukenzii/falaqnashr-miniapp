import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  DeepPartial,
  EntityManager,
  In,
  IsNull,
  MoreThan,
  Not,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { BaseService } from '@common/services';
import { PAYMENT_PROVIDER, PaymentProvider } from '@modules/payment/payment-provider.interface';
import { PaymentInfo } from '@modules/payment/payment-info.interface';
import { PaymeOrderType } from '@modules/payment/payme/payme-order-type.enum';
import { PaymeCard } from '@modules/payment/payme/subscribe/payme-card.entity';
import { recordMockPayment } from '@modules/payment/payme/mock-transaction';
import { ConfigService } from '@nestjs/config';
import { User } from '@modules/users/entities/user.entity';
import { LocalizedText, localize } from '@common/localization';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { StorageService } from '@storage';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { SettingsService } from '@modules/settings/settings.service';
import {
  GAMIFICATION_QUEUE,
  SUBSCRIPTION_ACORNS_JOB,
  SubscriptionAcornsJobData,
} from '@modules/gamification/gamification.constants';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionTier } from './subscription-tier.enum';
import { PublicPlan, attachPlanTierInfo } from './public-plan.projection';
import { UserSubscription } from './user-subscription.entity';
import { SubscriptionStatus } from './subscription-status.enum';
import { SubscriptionSource } from './subscription-source.enum';
import { PromoCodesService } from '@modules/promo-codes/promo-codes.service';
import { PromoRedemptionKind } from '@modules/promo-codes/promo-code.enum';
import { SubscribeDto, SubscriptionDto } from './dto/subscription.dto';
import { validatePlanV2 } from './plan-v2.rules';
import { effectivePlanPrice, introOfferErrors, loadIntroEligibility } from './plan-pricing';
import { attachIntroOffer } from './public-plan.projection';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Barcha formatlar — `formats` berilmagan (eski) yozuvlar uchun default. */
const ALL_FORMATS: readonly BookFormat[] = [BookFormat.AUDIO, BookFormat.EBOOK];

/**
 * Yozuvdagi `formats`ni o'qiydi. `null`/bo'sh bo'lsa — ikkala format
 * (migratsiyadan oldingi obunalar hech narsa yo'qotmasligi uchun).
 */
export function resolveFormats(formats: BookFormat[] | null | undefined): BookFormat[] {
  return formats && formats.length > 0 ? formats : [...ALL_FORMATS];
}

/**
 * Obuna moduli xizmati. Tarif CRUD (admin) — `BaseService` orqali; foydalanuvchi
 * obunasi (subscribe/confirm/cancel) va `hasActiveSubscription` — AccessService
 * uchun. To'lov `PAYMENT_PROVIDER` (hozir mock) orqali.
 */
/** Daraja sozlamasi keshi (ms) — boshqa sozlama servislari bilan bir xil. */
const TIER_CACHE_TTL_MS = 60_000;

/**
 * Voris tariflar zanjirining eng ko'p uzunligi. Amalda 1–2 bo'g'in
 * (Gold → yangi yillik); chegara noto'g'ri sozlangan zanjirda
 * cheksiz so'rovdan himoya.
 */
const SUCCESSOR_MAX_HOPS = 5;
@Injectable()
export class SubscriptionsService extends BaseService<SubscriptionPlan> {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    @InjectRepository(SubscriptionPlan)
    planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(UserSubscription)
    private readonly subRepo: Repository<UserSubscription>,
    @Inject(PAYMENT_PROVIDER)
    private readonly payment: PaymentProvider,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
    @InjectQueue(GAMIFICATION_QUEUE)
    private readonly gamificationQueue: Queue,
    private readonly promos: PromoCodesService,
  ) {
    super(planRepo, 'subscription_plan');
  }

  /**
   * Ommaviy: faol tariflar + darajaga xos maydonlar
   * (`commerce-notifications-support.md` §6.3).
   *
   * `tierName`, `tagline`, `comparison` va `pricePerMonth`
   * **shu yerda qo'shiladi**: ular `subscription` sozlamasida, tarif
   * jadvalida emas. Ilgari ular hujjatda bor, javobda yo'q edi —
   * ya'ni ilova Silver/Gold taqqoslash ekranini to'ldira olmasdi
   * (mobil blocker #1.3).
   *
   * Sozlama **bir marta** o'qiladi: har tarif uchun alohida so'rov
   * qilish ro'yxatni tarif soniga ko'paytirardi.
   */
  private tierCache?: { value: unknown; expiresAt: number };

  /**
   * Faol tariflar. `userId` berilsa (token bilan so'ralsa) — har
   * tarifga shu foydalanuvchining **kirish narxi** qo'shiladi.
   *
   * Endpoint ommaviy, shuning uchun mehmon ham ko'radi: unga kirish
   * narxi ko'rsatilmaydi (`introPrice: null`) — oyna ro'yxatdan
   * o'tgandan keyin boshlanadi va uning oxirini aytib bo'lmaydi.
   */
  async listActivePlans(userId?: string | null): Promise<PublicPlan[]> {
    const plans = await this.findAll({
      where: { isActive: true },
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
    const eligibility = userId ? await loadIntroEligibility(this.dataSource.manager, userId) : null;
    return attachIntroOffer(
      attachPlanTierInfo(plans, await this.tierSettings()),
      eligibility,
      new Date(),
    );
  }

  /**
   * `subscription` sozlamasi — qisqa muddatli keshda.
   *
   * `SettingsService.get` har chaqiruvda bazaga boradi, bu esa
   * ommaviy endpointga qo'shimcha so'rov qo'shardi. Loyihadagi
   * naqsh shu (`NotificationTemplateService`, gamifikatsiya
   * sozlamalari ham 60 soniyalik TTL bilan).
   *
   * **Narxga ta'siri yo'q:** narx tarif jadvalidan, har so'rovda
   * jonli o'qiladi — ya'ni adminka narxni o'zgartirsa darhol
   * ko'rinadi. Keshda faqat daraja nomlari va taqqoslash jadvali,
   * ular esa kuniga bir marta ham o'zgarmaydi.
   */
  private async tierSettings(): Promise<unknown> {
    if (this.tierCache && this.tierCache.expiresAt > Date.now()) {
      return this.tierCache.value;
    }
    const value = await this.settings.get('subscription');
    this.tierCache = { value, expiresAt: Date.now() + TIER_CACHE_TTL_MS };
    return value;
  }

  /** Foydalanuvchining faol obunasi bormi (AccessService uchun). */
  async hasActiveSubscription(userId: string): Promise<boolean> {
    return (await this.getActive(userId)) !== null;
  }

  /**
   * Tarif yaratish — `oldPrice` to'g'riligini tekshirib, `BaseService`ga beradi.
   */
  async create(dto: DeepPartial<SubscriptionPlan>): Promise<SubscriptionPlan> {
    this.assertValidOldPrice(dto.price, dto.oldPrice);
    this.assertValidIntro(dto as SubscriptionPlan);
    await this.assertValidSuccessor(null, dto.successorPlanId ?? null);
    return super.create(dto);
  }

  /**
   * Tarifni yangilash. `oldPrice`/`price` dan faqat bittasi yuborilishi mumkin,
   * shuning uchun tekshiruvdan oldin mavjud qiymatlar bilan birlashtiramiz.
   */
  async update(id: string, dto: DeepPartial<SubscriptionPlan>): Promise<SubscriptionPlan> {
    const current = await this.findById(id);
    this.assertValidOldPrice(
      dto.price ?? current.price,
      dto.oldPrice !== undefined ? dto.oldPrice : current.oldPrice,
    );

    const merged = { ...current, ...dto } as SubscriptionPlan;
    this.assertValidIntro(merged);
    if (dto.successorPlanId !== undefined) {
      await this.assertValidSuccessor(id, dto.successorPlanId ?? null);
    }
    await this.assertPlanV2Consistent(merged);
    await this.assertTierPeriodFree(merged, id);

    return super.update(id, dto);
  }

  /**
   * Saqlangan `tier`/`periodMonths` tarifning yangi holatiga mos qolsinmi.
   *
   * `formats` yoki `periodDays` mavjud `PATCH /subscription-plans/:id`
   * orqali o'zgarishi mumkin — shunda v2 endpointdagi tekshiruv chetlab
   * o'tilgan bo'lardi va kartada "Gold" yozilgan, lekin audio ochmaydigan
   * tarif qolardi.
   */
  private async assertPlanV2Consistent(plan: SubscriptionPlan): Promise<void> {
    const errors = validatePlanV2(
      { tier: plan.tier, periodMonths: plan.periodMonths },
      { formats: plan.formats, periodDays: plan.periodDays },
    );

    if (errors.length) {
      throw new BadRequestException({ message: errors });
    }
  }

  /**
   * Har `tier + periodMonths` uchun bitta faol tarif (commerce §6.2).
   * Ikkita bo'lsa ilova bir xil ikki kartani ko'rsatadi.
   */
  private async assertTierPeriodFree(plan: SubscriptionPlan, excludeId: string): Promise<void> {
    if (!plan.isActive || !plan.tier || !plan.periodMonths) return;

    const clash = await this.repository.findOne({
      where: {
        id: Not(excludeId),
        isActive: true,
        tier: plan.tier,
        periodMonths: plan.periodMonths,
      },
    });

    if (clash) {
      throw new ConflictException('subscription.tier_period_taken');
    }
  }

  /**
   * To'lov va faollashtirish uchun tarif — **o'chirilgani ham** qaytadi.
   *
   * Admin tarifni katalogdan olib tashlasa, o'sha tarif uchun allaqachon
   * to'lov boshlagan odamning buyurtmasi faollashmay qolmasligi kerak:
   * `findById` soft-delete qilingan qatorni ko'rmaydi va 404 tashlardi,
   * natijada Payme qayta urinishlari ham, tiklash ham abadiy yiqilib,
   * "pul olingan, mol yo'q" holati tuzalmay qolardi.
   */
  private async getPlanForFulfillment(planId: string): Promise<SubscriptionPlan> {
    const plan = await this.repository.findOne({ where: { id: planId }, withDeleted: true });
    if (!plan) {
      throw new NotFoundException('subscription_plan.not_found');
    }
    return plan;
  }

  /** Kirish narxi maydonlari bir-biriga va asosiy narxga mosmi. */
  private assertValidIntro(plan: SubscriptionPlan): void {
    const errors = introOfferErrors({
      price: plan.price,
      introPrice: plan.introPrice ?? null,
      introWindowHours: plan.introWindowHours ?? null,
    });
    if (errors.length) {
      throw new BadRequestException({ message: errors });
    }
  }

  /**
   * Voris tarif mavjud, o'zi emas va zanjir **aylanmaydi**.
   *
   * Aylana (A → B → A) bo'lsa yangilash qaysi tarifda to'xtashini
   * bilmasdi; `resolveRenewalPlan` himoyalangan bo'lsa ham, xato
   * sozlamani saqlash paytida ushlash yaxshiroq — admin sababini
   * darhol ko'radi.
   */
  private async assertValidSuccessor(
    planId: string | null,
    successorId: string | null,
  ): Promise<void> {
    if (!successorId) return;
    if (successorId === planId) {
      throw new BadRequestException('subscription.successor_invalid');
    }

    const seen = new Set<string>(planId ? [planId] : []);
    let cursor: string | null = successorId;
    for (let hop = 0; cursor && hop < SUCCESSOR_MAX_HOPS; hop += 1) {
      if (seen.has(cursor)) {
        throw new BadRequestException('subscription.successor_cycle');
      }
      seen.add(cursor);
      const next = await this.repository.findOne({ where: { id: cursor } });
      if (!next) {
        // Faqat birinchi bo'g'in majburiy: zanjirning keyingi qismi
        // keyinchalik o'chirilishi mumkin va yangilash buni hisobga
        // oladi.
        if (cursor === successorId) {
          throw new NotFoundException('subscription_plan.not_found');
        }
        return;
      }
      cursor = next.successorPlanId;
    }
  }

  /**
   * Yangilash qaysi tarifda davom etadi.
   *
   * Tarif sotuvda bo'lsa — o'zi. Sotuvdan olingan bo'lsa — voris
   * zanjiri bo'ylab birinchi **faol** tarif (Gold → yangi yillik).
   * Topilmasa `null`: skaner pul yechmaydi va bayroqni o'chiradi.
   */
  async resolveRenewalPlan(planId: string): Promise<SubscriptionPlan | null> {
    const seen = new Set<string>();
    let cursor: string | null = planId;
    for (let hop = 0; cursor && hop <= SUCCESSOR_MAX_HOPS; hop += 1) {
      if (seen.has(cursor)) return null;
      seen.add(cursor);
      const plan = await this.findPlanOrNull(cursor);
      if (!plan) return null;
      // `findPlanOrNull` o'chirilganlarni ham o'qiydi (to'lov uchun
      // kerak), lekin **o'chirilgan** tarif sotuvda emas: o'chirish
      // `isActive` ga tegmaydi, ya'ni usiz skaner katalogda yo'q
      // tarif narxini kartadan yechardi.
      if (plan.isActive && !plan.deletedAt) return plan;
      cursor = plan.successorPlanId;
    }
    return null;
  }

  /** Chegirmagacha narx joriy narxdan katta bo'lishi shart. */
  private assertValidOldPrice(price?: number | null, oldPrice?: number | null): void {
    if (oldPrice !== null && oldPrice !== undefined && price !== null && price !== undefined) {
      if (oldPrice <= price) {
        throw new BadRequestException('subscription.invalid_old_price');
      }
    }
  }

  /** Tarif ikonkasini yuklaydi va eskisini almashtiradi. */
  async setIcon(id: string, file?: Express.Multer.File): Promise<SubscriptionPlan> {
    const plan = await this.findById(id);
    plan.iconUrl = await this.storage.replaceImage({
      folder: 'subscription-plans',
      file,
      previousUrl: plan.iconUrl,
    });
    return this.repository.save(plan);
  }

  /**
   * Foydalanuvchining faol obunalari qamragan formatlar **birlashmasi**.
   * Bir vaqtda bir nechta obuna bo'lishi mumkin (masalan audio + to'liq),
   * shuning uchun `getActive()` (bitta yozuv) yetarli emas.
   */
  async getActiveFormats(userId: string): Promise<BookFormat[]> {
    const subs = await this.findActiveSubs(userId);
    const formats = new Set<BookFormat>();
    for (const sub of subs) {
      for (const format of resolveFormats(sub.formats)) {
        formats.add(format);
      }
    }
    return [...formats];
  }

  /**
   * Berilgan formatni qamraydigan faol obunalarning eng kech tugash vaqti
   * (litsenziya muddatini hisoblash uchun). Qamramasa — `null`.
   */
  async getActiveExpiryForFormat(userId: string, format: BookFormat): Promise<Date | null> {
    const covering = (await this.findActiveSubs(userId)).filter((sub) =>
      resolveFormats(sub.formats).includes(format),
    );
    if (covering.length === 0) {
      return null;
    }
    return covering.reduce<Date>(
      (latest, sub) => (sub.expiresAt && sub.expiresAt > latest ? sub.expiresAt : latest),
      covering[0].expiresAt!,
    );
  }

  /** Hozir amal qilayotgan barcha obunalar (formats/expiresAt bilan). */
  private findActiveSubs(
    userId: string,
    repo: Repository<UserSubscription> = this.subRepo,
  ): Promise<UserSubscription[]> {
    return repo.find({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: MoreThan(new Date()),
      },
      select: { id: true, formats: true, expiresAt: true },
    });
  }

  /**
   * Sovg'a sifatida obuna beradi (BACKEND_API.md §3.11, Q11).
   *
   * Tarif emas, **kun soni** beriladi: sovg'a ta'rifida
   * `{ tier, days }` bo'ladi va unga mos tarif bo'lmasligi
   * mumkin (3 kunlik Gold sinovi sotuvda yo'q). Shuning uchun
   * o'sha darajadagi faol tarifdan `formats` olinadi, muddat esa
   * sovg'adagi kundan hisoblanadi.
   *
   * **Qachon boshlanishi** kirish huquqi bo'yicha hal qilinadi,
   * daraja nomi bo'yicha emas: huquqni `formats` beradi
   * (`tier` — faqat ko'rinish uchun).
   * - Foydalanuvchining faol obunasi sovg'a formatlarini
   *   allaqachon qamrasa — sovg'a **oxiriga qo'shiladi**, aks
   *   holda kunlar parallel ketib yo'qolardi.
   * - Qamramasa (masalan Silver ustiga Gold sinovi) — **darhol**
   *   boshlanadi va mavjud obuna buzilmaydi: ikkalasi birga
   *   amal qiladi, `getActiveFormats` ularni birlashtiradi.
   */
  async grantRewardDays(
    userId: string,
    tier: SubscriptionTier,
    days: number,
    manager?: EntityManager,
  ): Promise<SubscriptionDto> {
    // Chaqiruvchining tranzaksiyasi ichida ishlaydi: aks holda
    // obuna o'z ulanishida **commit bo'lib**, sovg'ani
    // "ishlatilgan" deb belgilash esa tashqi tranzaksiya bilan
    // orqaga qaytishi mumkin edi — foydalanuvchida bepul obuna
    // ham, qayta faollashtiriladigan sovg'a ham qolardi.
    const plans = manager ? manager.getRepository(SubscriptionPlan) : this.repository;
    const subs = manager ? manager.getRepository(UserSubscription) : this.subRepo;

    const plan = await plans.findOne({
      where: { tier, isActive: true },
      order: { periodDays: 'ASC' },
    });
    if (!plan) {
      // Admin shu darajadagi barcha tariflarni o'chirgan: sovg'ani
      // berib bo'lmaydi, lekin inventardagi yozuv saqlanib qoladi.
      throw new BadRequestException('subscription.no_plan_for_tier');
    }

    const sub = await this.grantFreePeriod(userId, plan, days, 'reward', subs, manager);
    // Sovg'a/sovrin obunasi — yechib olinadigan karta yo'q.
    return SubscriptionDto.from(sub, plan, null);
  }

  /**
   * Do'st sovg'a qilgan obuna (B13): tarifning to'liq davri, to'lovsiz.
   * Chaqiruvchi tranzaksiyasi ichida — sovg'ani "ishlatildi" deb
   * belgilash bilan birga commit bo'ladi.
   *
   * `amount` nol: pul sovg'a **xaridida** olingan va tushum o'sha
   * yerda hisoblanadi; bu yerda yana yozilsa ikki marta sanalardi.
   */
  async grantGiftedPlan(
    userId: string,
    planId: string,
    manager: EntityManager,
  ): Promise<UserSubscription> {
    const plan = await manager
      .getRepository(SubscriptionPlan)
      .findOne({ where: { id: planId }, withDeleted: true });
    if (!plan) {
      throw new BadRequestException('subscription.plan_not_found');
    }
    return this.grantFreePeriod(
      userId,
      plan,
      plan.periodDays,
      'gift',
      manager.getRepository(UserSubscription),
      manager,
    );
  }

  /**
   * Sovg'a (B13) yoki referal sinovi (B11) bekor qilindi: obuna darhol
   * to'xtaydi. Idempotent.
   *
   * Sovg'a davridan **keyin** navbatga qo'yilgan obunalar (oluvchi
   * sovg'ani olgach o'zi to'lagan, `activateByProvider` uni sovg'a
   * tugashidan boshlagan) olib tashlangan kunlar soniga **oldinga
   * suriladi**. Aks holda pul qaytgan sovg'aning kunlari keyingi
   * obunaning kech tugash sanasida yashab qolardi (12 oylik sovg'a +
   * 1 oy to'lov = 13 oy).
   */
  async revokeGiftedPlan(subId: string, manager: EntityManager): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 2))', [subId]);
    const sub = await manager.findOne(UserSubscription, {
      where: { id: subId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!sub || sub.status !== SubscriptionStatus.ACTIVE || !sub.expiresAt) {
      return;
    }
    const now = new Date();
    const giftEnd = sub.expiresAt;
    const giftStart = sub.startsAt && sub.startsAt > now ? sub.startsAt : now;
    const removedMs = Math.max(0, giftEnd.getTime() - giftStart.getTime());

    await manager.update(
      UserSubscription,
      { id: sub.id },
      { status: SubscriptionStatus.CANCELLED, expiresAt: now, autoRenew: false },
    );
    if (removedMs > 0) {
      // Ustunlar camelCase — jadval eski (`"startsAt"`, `"expiresAt"`).
      await manager.query(
        `UPDATE user_subscriptions
            SET "startsAt" = "startsAt" - ($1::bigint * interval '1 millisecond'),
                "expiresAt" = "expiresAt" - ($1::bigint * interval '1 millisecond')
          WHERE "userId" = $2
            AND id <> $3
            AND status = $4
            AND deleted_at IS NULL
            AND "startsAt" >= $5`,
        [removedMs, sub.userId, sub.id, SubscriptionStatus.ACTIVE, giftEnd],
      );
    }
  }

  /**
   * To'lovsiz davr (mukofot, do'st sovg'asi) — `source: REWARD`.
   *
   * Foydalanuvchining faol obunasi shu formatlarni allaqachon
   * qamrasa — davr **oxiriga qo'shiladi**, aks holda darhol
   * boshlanadi (batafsil: `grantRewardDays`).
   */
  private async grantFreePeriod(
    userId: string,
    plan: SubscriptionPlan,
    days: number,
    txnId: string,
    subs: Repository<UserSubscription>,
    manager?: EntityManager,
    source: SubscriptionSource = SubscriptionSource.REWARD,
  ): Promise<UserSubscription> {
    // Foydalanuvchi bo'yicha qulf: ikki **turli** sovg'a bir
    // vaqtda faollashtirilsa, ikkalasi ham bir xil `latest` ni
    // o'qib, davrlari ustma-ust tushar va bir sovg'aning kunlari
    // jimgina yo'qolardi.
    if (manager) {
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 2))', [userId]);
    }

    const rewardFormats = resolveFormats(plan.formats);
    const covering = (await this.findActiveSubs(userId, subs)).filter((sub) => {
      const formats = resolveFormats(sub.formats);
      return rewardFormats.every((format) => formats.includes(format));
    });
    const latest = covering.reduce<Date | null>(
      (max, sub) => (max === null || sub.expiresAt! > max ? sub.expiresAt! : max),
      null,
    );

    const now = new Date();
    const startsAt = latest && latest > now ? latest : now;
    return subs.save(
      subs.create({
        userId,
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        startsAt,
        expiresAt: new Date(startsAt.getTime() + days * DAY_MS),
        autoRenew: false,
        txnId,
        // Narx nol: bu to'lov emas, sovg'a. Hisobotlarda
        // sovg'a obunalari daromadga qo'shilib ketmasligi kerak.
        amount: 0,
        formats: plan.formats,
        source,
      }),
    );
  }

  /** Kamida bitta faol tarif bormi (referal sinovidan oldin, B11). */
  async hasActivePlan(manager: EntityManager): Promise<boolean> {
    return manager.getRepository(SubscriptionPlan).exists({ where: { isActive: true } });
  }

  /**
   * Referal dasturi (B11): do'stga sinov (`TRIAL`) yoki taklif
   * qilganga mukofot (`REWARD`) kunlari.
   *
   * Tarif — eng **keng** faol tarif (eng ko'p format, teng bo'lsa eng
   * qisqa davr): dastur "audio + elektron" va'da qiladi, tarif esa
   * faqat formatlar va nom uchun kerak — davr `days` dan.
   * Chaqiruvchi tranzaksiyasi ichida.
   */
  async grantReferralDays(
    userId: string,
    days: number,
    source: SubscriptionSource.TRIAL | SubscriptionSource.REWARD,
    txnId: string,
    manager: EntityManager,
  ): Promise<UserSubscription> {
    const plans = await manager.getRepository(SubscriptionPlan).find({
      where: { isActive: true },
      order: { periodDays: 'ASC' },
    });
    if (!plans.length) {
      throw new BadRequestException('subscription.plan_inactive');
    }
    const widest = plans.reduce((best, plan) =>
      resolveFormats(plan.formats).length > resolveFormats(best.formats).length ? plan : best,
    );
    return this.grantFreePeriod(
      userId,
      widest,
      days,
      txnId,
      manager.getRepository(UserSubscription),
      manager,
      source,
    );
  }

  /** Foydalanuvchining hozir amal qilayotgan obunasi (yo'q bo'lsa null). */
  getActive(userId: string): Promise<UserSubscription | null> {
    return this.subRepo.findOne({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: MoreThan(new Date()),
      },
      order: { expiresAt: 'DESC' },
    });
  }

  /** Obunani boshlaydi (PENDING) — keyin `confirm` bilan to'lanadi. */
  async subscribe(userId: string, dto: SubscribeDto): Promise<SubscriptionDto> {
    const plan = await this.findById(dto.planId);
    if (!plan.isActive) {
      throw new BadRequestException('subscription.plan_inactive');
    }
    await this.assertNoDowngrade(userId, plan);

    // Buyurtma va promokod **bitta tranzaksiyada**: kod band
    // qilinmasa (limit tugagan, muddati o'tgan) buyurtma ham
    // yaratilmaydi, aks holda egasiz `PENDING` qator qolardi va
    // foydalanuvchi to'liq narxni ko'rib hayron bo'lardi.
    const sub = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(UserSubscription, {
          userId,
          planId: plan.id,
          status: SubscriptionStatus.PENDING,
          source: SubscriptionSource.PAYMENT,
        }),
      );
      if (!dto.promoCode) {
        // Kirish narxi (B4) — promokodsiz ham buyurtmaga yoziladi:
        // `getPaymentInfo` va Payme cheki `chargeAmount` dan quriladi.
        // Narx **shu paytda** serverda hisoblanadi, mijoz yubormaydi.
        const price = effectivePlanPrice(
          plan,
          await loadIntroEligibility(manager, userId),
          new Date(),
        );
        if (price === plan.price) {
          return created;
        }
        created.chargeAmount = price;
        created.introPriceApplied = true;
        return manager.save(created);
      }

      // Promokod kirish narxi **ustiga** qo'shiladi (qaror 2026-12-12):
      // `reserve` asosiy narxni o'zi hisoblaydi (`plan-pricing.ts`),
      // ya'ni bu yerda alohida hisoblash ikki manba bo'lib qolardi.
      const reservation = await this.promos.reserve(
        userId,
        {
          code: dto.promoCode,
          kind: PromoRedemptionKind.SUBSCRIPTION,
          targetId: plan.id,
          orderId: created.id,
        },
        manager,
      );
      created.chargeAmount = reservation.finalAmount;
      created.promoCodeId = reservation.promoCodeId;
      // Asos narx tarif narxidan past — demak kirish narxi qo'llangan.
      created.introPriceApplied = reservation.orderAmount < plan.price;
      return manager.save(created);
    });

    // Hali to'lanmagan: bayroq keyin, `activateByProvider` da qo'yiladi.
    const result = SubscriptionDto.from(sub, plan, null);
    // Payme cheki bilan bitta manba (`getPaymentInfo`): ilova shu
    // summani ko'rsatadi va `validate` natijasidan farq qilsa ogohlantiradi.
    result.amount = sub.chargeAmount ?? plan.price;
    return result;
  }

  /**
   * Pastga tushirishni to'sadi (Q11, mobil feedback §2.1).
   *
   * Qoida **`formats` bo'yicha**, `tier` yorlig'i bo'yicha emas:
   * kirish huquqini aynan `formats` hal qiladi, `tier` esa faqat
   * ko'rsatish uchun va to'ldirilmagan bo'lishi ham mumkin.
   *
   * Tanlangan tarif foydalanuvchining hozirgi faol formatlariga
   * **qat'iy ichki to'plam** bo'lsa — xarid unga hech narsa
   * qo'shmaydi (Gold faol paytda Silver), shuning uchun rad
   * etiladi. Teng bo'lsa rad etilmaydi: bu uzaytirish
   * (`renewalAddsToCurrent`). Kengroq bo'lsa — yuksaltirish, ruxsat.
   *
   * Ilova buni allaqachon bloklaydi (tugma o'chiq), bu esa eski
   * ilova versiyalari uchun server himoyasi.
   */
  private async assertNoDowngrade(userId: string, plan: SubscriptionPlan): Promise<void> {
    const target = new Set(resolveFormats(plan.formats));
    const subs = await this.findActiveSubs(userId);

    const blocked = subs.some((sub) => {
      // **Faqat to'langan obuna to'sadi.** Sovg'a va sovrin
      // (`REWARD`, `PRIZE`, `TRIAL`) vaqtinchalik: 3 kunlik Gold
      // sovg'asi olgan odam 30 kunlik Silver ni **uzaytira
      // olmasdi** va sovg'a tugagach umuman obunasiz qolardi —
      // ya'ni xarid qilishni xohlagan odamga to'lovning oldi
      // to'silardi.
      if (sub.source !== SubscriptionSource.PAYMENT) {
        return false;
      }
      // Qoida **har bir obuna bo'yicha alohida**, hammasining
      // birlashmasi bo'yicha emas: faqat-audio va faqat-e-kitob
      // obunalari birga faol bo'lsa, birlashma ikkisini ham
      // "qamragan" bo'lib chiqar va **ikkalasini ham** uzaytirib
      // bo'lmasdi.
      const covered = new Set(resolveFormats(sub.formats));
      const coversAll = [...target].every((format) => covered.has(format));
      // Teng bo'lsa — uzaytirish, ruxsat (`renewalAddsToCurrent`).
      return coversAll && target.size < covered.size;
    });

    if (blocked) {
      throw new ConflictException({
        message: 'subscription.downgrade_not_allowed',
        code: 'DOWNGRADE_NOT_ALLOWED',
      });
    }
  }

  /**
   * Checkout oldidan: PENDING obuna hamon to'lanishi mumkinmi.
   *
   * Nega alohida kerak: buyurtma Gold xarid qilinishidan **oldin**
   * yaratilgan bo'lishi mumkin — o'shanda `subscribe` dagi tekshiruv
   * o'tib ketgan bo'ladi, lekin to'lov sahifasini ochish paytida
   * xarid allaqachon ma'nosiz.
   */
  async assertSubscriptionPayable(userId: string, subId: string): Promise<void> {
    const sub = await this.subRepo.findOne({ where: { id: subId, userId } });
    if (!sub) {
      return;
    }
    const plan = await this.findPlanOrNull(sub.planId);
    if (plan) {
      await this.assertNoDowngrade(userId, plan);
    }
  }

  /**
   * Obuna to'lovini tasdiqlaydi (mock) va faollashtiradi. Qator
   * pessimistic_write qulf bilan o'qiladi — bir vaqtda kelgan ikkita confirm
   * to'lovni ikki marta amalga oshirmaydi (double-charge himoyasi).
   */
  async confirm(userId: string, subId: string): Promise<SubscriptionDto> {
    // `awarded` — bu chaqiruvda haqiqiy to'lov bo'ldimi. Faqat shu
    // holatda yong'oq beriladi: allaqachon faol obunada (sovrin,
    // trial yoki takroriy `confirm`) hech kim pul to'lamagan, lekin
    // avval bu yerda ham ish navbatga tushib, 100 yong'oq berilardi.
    let paidNow = false;
    const dto = await this.dataSource.transaction(async (manager) => {
      const sub = await manager.findOne(UserSubscription, {
        where: { id: subId, userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!sub) {
        throw new NotFoundException('subscription.not_found');
      }
      if (sub.status === SubscriptionStatus.ACTIVE) {
        // Tarif o'chirilgan bo'lsa ham faol obuna qaytadi (`findById` 404
        // tashlardi) — pulini to'lagan obunachi javob o'rniga xato olmasin.
        return SubscriptionDto.from(
          sub,
          await this.findPlanOrNull(sub.planId),
          await this.loadRenewCard(sub),
        );
      }
      if (sub.status !== SubscriptionStatus.PENDING) {
        throw new BadRequestException('subscription.not_pending');
      }

      // Bundan keyin tarif majburiy: narx va muddat undan olinadi.
      const plan = await this.findById(sub.planId);
      // Summa buyurtmadan olinadi, tarifdan emas: promokod qo'llangan
      // bo'lsa `chargeAmount` da chegirmali narx turadi. Payme yo'li
      // (`getPaymentInfo` + `activateByProvider`) ham aynan shu
      // qiymatni ishlatadi — ikki yo'l bir xil summani yozishi kerak,
      // aks holda stagingda promokodni sinab bo'lmasdi.
      const chargeAmount = sub.chargeAmount ?? plan.price;
      const result = await this.payment.charge({
        userId,
        amount: chargeAmount,
        description: `subscription:${plan.id}`,
      });
      if (!result.success) {
        throw new BadRequestException('subscription.payment_failed');
      }

      const activeSub = await manager.findOne(UserSubscription, {
        where: {
          userId,
          status: SubscriptionStatus.ACTIVE,
          expiresAt: MoreThan(new Date()),
        },
        order: { expiresAt: 'DESC' },
      });

      const now = new Date();
      const baseDate = activeSub
        ? new Date(Math.max(now.getTime(), activeSub.expiresAt!.getTime()))
        : now;

      sub.status = SubscriptionStatus.ACTIVE;
      sub.startsAt = activeSub ? activeSub.expiresAt : now;
      sub.expiresAt = new Date(baseDate.getTime() + plan.periodDays * DAY_MS);
      // `autoRenew` ga **tegilmaydi** — `activateByProvider` bilan
      // bir xil qoida. Ilgari mock `confirm` bu yerda `true`, Payme
      // yo'li esa `false` yozardi va ikkisi ajralib ketgan edi
      // (mobil feedback #8). Endi ikkisi ham qatorda nima bo'lsa
      // shuni qoldiradi: oddiy xaridda `false`, avtomatik yangilash
      // qatorida `true`.
      sub.amount = chargeAmount;
      sub.formats = plan.formats;
      // To'lov tarixi va chek `payme_transactions` dan quriladi,
      // mock esa hech narsa yozmasdi — stagingda xaridlar tarixi
      // bo'sh qolardi (mobil feedback #6). Faqat mock yo'li:
      // marshrut `NonProductionGuard` bilan himoyalangan.
      //
      // `txnId` **tranzaksiya id'siga tenglashtiriladi**: chekdagi
      // "Amal muddati" bo'limi `sub.txnId === txn.paymeId` shartida
      // ko'rsatiladi, mock provider bergan id esa boshqa qiymat edi
      // — natijada sanalar bo'sh chiqar va stagingda chekni sinab
      // bo'lmasdi.
      sub.txnId = await recordMockPayment(manager, {
        orderType: PaymeOrderType.SUBSCRIPTION,
        orderId: sub.id,
        userId: sub.userId,
        amountSom: chargeAmount,
      });
      await manager.save(sub);
      await this.promos.markPaid(sub.id, sub.txnId, manager);
      paidNow = true;
      // Karta tranzaksiya ichidan o'qiladi: bayroq shu yerda ko'chgan
      // bo'lishi mumkin (`activateByProvider` bilan bir xil mantiq).
      return SubscriptionDto.from(sub, plan, await this.loadRenewCard(sub, manager));
    });

    if (paidNow) {
      await this.enqueueSubscriptionAcorns(userId, subId);
    }
    return dto;
  }

  /**
   * Yo'qolgan obuna yong'oqini qayta navbatga qo'yadi (§6).
   *
   * Nega kerak: navbatga qo'yish xatosi **yutiladi** (pul to'langan
   * obunani yong'oq uchun bekor qilib bo'lmaydi), ya'ni Redis bir
   * lahza yo'q bo'lsa mukofot yo'qolardi. Faollashtirish esa
   * takrorlanmaydi — webhook qayta kelsa obuna allaqachon ACTIVE.
   * Shuning uchun `POST /subscriptions/restore` ("to'lov tushgan,
   * lekin yetib kelmagan" tugmasi) shu yo'lni ham tiklaydi.
   *
   * Faqat **to'langan** obuna: sovrin/trial obunasiga yong'oq
   * berilmaydi. Ish va ledger kaliti idempotent, shuning uchun
   * allaqachon berilgan bo'lsa hech narsa o'zgarmaydi.
   */
  async ensureSubscriptionAcorns(userId: string, subscriptionId: string): Promise<void> {
    const sub = await this.subRepo.findOne({
      where: { id: subscriptionId, userId },
      select: { id: true, userId: true, status: true, source: true },
    });
    if (
      !sub ||
      sub.status !== SubscriptionStatus.ACTIVE ||
      sub.source !== SubscriptionSource.PAYMENT
    ) {
      return;
    }

    await this.enqueueSubscriptionAcorns(userId, subscriptionId);
  }

  /**
   * Obuna xaridi uchun yong'oqni navbatga qo'yadi (§6).
   *
   * **Tranzaksiyadan keyin**: ish darhol boshqa ulanishda
   * bajarilishi mumkin, commit bo'lmagan obunani esa ko'rmasdi.
   *
   * Navbat orqali, chunki mukofotni shu yerda berish
   * `SubscriptionsModule` ni `GamificationModule` ga bog'lardi —
   * teskari bog'liqlik allaqachon bor (aylanma import).
   *
   * Xato **yutiladi**: yong'oq bermaslik obunani faollashtirishni
   * bekor qilish uchun sabab emas (foydalanuvchi pul to'lagan).
   * Ish idempotent, shuning uchun keyin qo'lda ham qo'yish mumkin.
   */
  private async enqueueSubscriptionAcorns(userId: string, subscriptionId: string): Promise<void> {
    const data: SubscriptionAcornsJobData = { userId, subscriptionId };
    try {
      await this.gamificationQueue.add(SUBSCRIPTION_ACORNS_JOB, data, {
        // BullMQ `jobId` da `:` ni **qabul qilmaydi** ("Custom Id
        // cannot contain :") — mock'li test buni ko'rsatmadi,
        // jonli stagingda chiqdi.
        jobId: `${SUBSCRIPTION_ACORNS_JOB}-${subscriptionId}`,
        removeOnComplete: true,
        // Standart `attempts` — 1 ta: bitta o'tkinchi baza xatosi
        // mukofotni **abadiy** yo'qotardi. `removeOnFail` ham
        // shart: yiqilgan ish o'sha `jobId` bilan turib qolsa,
        // keyingi `add` jimgina e'tiborsiz qolardi
        // (`POST /subscriptions/restore` ham yordam bermasdi).
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnFail: true,
      });
    } catch (error) {
      this.logger.error(
        `Obuna yong'oqini navbatga qo'yib bo'lmadi (${subscriptionId}): ${String(error)}`,
      );
    }
  }

  /**
   * Admin tomonidan **to'lovsiz** obuna biriktirish (comp/grant). Darhol ACTIVE
   * bo'ladi, muddat tarif `periodDays`idan hisoblanadi. `txnId='admin_grant'`
   * (to'langan obuna `mock_...`dan farqlash uchun), `autoRenew=false` (qaytadan
   * pul yechilmaydi). Foydalanuvchida allaqachon faol obuna bo'lsa — rad etadi.
   */
  async grantSubscription(userId: string, planId: string): Promise<SubscriptionDto> {
    const plan = await this.findById(planId);
    if (!plan.isActive) {
      throw new BadRequestException('subscription.plan_inactive');
    }
    const activeSub = await this.getActive(userId);

    const now = new Date();
    const baseDate = activeSub
      ? new Date(Math.max(now.getTime(), activeSub.expiresAt!.getTime()))
      : now;

    const sub = await this.subRepo.save(
      this.subRepo.create({
        userId,
        planId: plan.id,
        status: SubscriptionStatus.ACTIVE,
        startsAt: activeSub ? activeSub.expiresAt : now,
        expiresAt: new Date(baseDate.getTime() + plan.periodDays * DAY_MS),
        autoRenew: false,
        txnId: 'admin_grant',
        // Bu **pul emas**, berilgan sovg'aning qiymati (tarif narxining
        // snapshot'i): "qancha sovg'a qildik" degan hisob uchun qoladi.
        // Tushum hisobi faqat `source = PAYMENT` qatorlarni oladi
        // (`AdminService.subRevenue`), shuning uchun bu qiymat hech qayerda
        // daromad sifatida qo'shilmaydi.
        amount: plan.price,
        formats: plan.formats,
        // Enumda admin sovg'asi uchun alohida qiymat yo'q (§3.31), `REWARD`
        // esa ilovada aynan "to'lovsiz berilgan obuna" deb ko'rsatiladi.
        source: SubscriptionSource.REWARD,
      }),
    );
    // Sovg'a/sovrin obunasi — yechib olinadigan karta yo'q.
    return SubscriptionDto.from(sub, plan, null);
  }

  /**
   * To'lov provayderi (Payme) uchun obuna ma'lumoti. Obuna topilmasa `null`.
   * `amountSom` — tarif narxi (so'mda). Fiskalizatsiya maydonlari tarifdan.
   */
  async getPaymentInfo(subId: string): Promise<PaymentInfo | null> {
    const sub = await this.subRepo.findOne({ where: { id: subId } });
    if (!sub) {
      return null;
    }
    const plan = await this.getPlanForFulfillment(sub.planId);
    return {
      userId: sub.userId,
      // Promokod bilan kelishilgan summa ustun: chek aynan shu
      // qiymatga yaratiladi. `null` bo'lsa — chegirmasiz buyurtma.
      amountSom: sub.chargeAmount ?? plan.price,
      status: sub.status,
      title: localize(plan.name, 'uz'),
      mxikCode: plan.mxikCode ?? null,
      packageCode: plan.packageCode ?? null,
      vatPercent: plan.vatPercent ?? null,
    };
  }

  /**
   * Kirish narxli buyurtmaning egasi — buyurtma hali `PENDING` va
   * kirish narxi bilan yaratilgan bo'lsa; aks holda `null` (tekshirish
   * kerak emas). To'lovdan oldingi tekshiruv (`PaymeOrderService.
   * assertIntroPriceUnused`) shundan boshlanadi.
   */
  async introOrderOwner(
    subId: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<string | null> {
    const sub = await manager.findOne(UserSubscription, { where: { id: subId } });
    return sub?.introPriceApplied && sub.status === SubscriptionStatus.PENDING ? sub.userId : null;
  }

  /** Foydalanuvchida pulli obuna bormi (kirish narxi faqat birinchisiga). */
  async hasPaidSubscription(
    userId: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<boolean> {
    return (await loadIntroEligibility(manager, userId))?.hasPaidSubscription ?? false;
  }

  /**
   * To'lov provayderi (Payme) obunani faollashtiradi. Idempotent: allaqachon
   * ACTIVE bo'lsa qaytadi. Muddat tarif `periodDays`idan hisoblanadi.
   *
   * `autoRenew` ga **tegilmaydi**: oddiy xaridda qator `false` bilan
   * yaratiladi (`subscribe`), avtomatik yangilash qatorida esa `true`
   * bo'ladi va shu bayroq keyingi davrga o'tishi kerak. Ilgari bu yerda
   * `false` qo'yilardi — o'shanda birinchi avtomatik yangilanishdan
   * keyin zanjir uzilib qolardi.
   */
  async activateByProvider(subId: string, txnId: string): Promise<void> {
    // Allaqachon ACTIVE bo'lsa `undefined` qaytadi — takroriy
    // webhook ikkinchi marta yong'oq bermasin (ish ham idempotent).
    const userId = await this.dataSource.transaction(async (manager) => {
      const sub = await manager.findOne(UserSubscription, {
        where: { id: subId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!sub) {
        throw new NotFoundException('subscription.not_found');
      }
      if (sub.status === SubscriptionStatus.ACTIVE) {
        return;
      }
      if (sub.status !== SubscriptionStatus.PENDING) {
        throw new BadRequestException('subscription.not_pending');
      }
      const plan = await this.getPlanForFulfillment(sub.planId);

      const activeSub = await manager.findOne(UserSubscription, {
        where: {
          userId: sub.userId,
          status: SubscriptionStatus.ACTIVE,
          expiresAt: MoreThan(new Date()),
        },
        order: { expiresAt: 'DESC' },
      });

      const now = new Date();
      const baseDate = activeSub
        ? new Date(Math.max(now.getTime(), activeSub.expiresAt!.getTime()))
        : now;

      sub.status = SubscriptionStatus.ACTIVE;
      sub.startsAt = activeSub ? activeSub.expiresAt : now;
      sub.expiresAt = new Date(baseDate.getTime() + plan.periodDays * DAY_MS);
      sub.txnId = txnId;
      // **Haqiqatda to'langan summa.** Chegirmali buyurtmada Payme
      // `chargeAmount` ni oladi, shuning uchun tarif narxini yozish
      // tushumni oshirib ko'rsatardi.
      sub.amount = sub.chargeAmount ?? plan.price;
      sub.formats = plan.formats;
      await manager.save(sub);

      // Promokod foydalanishi to'langan deb belgilanadi — shu
      // paytdan u hisobotga kiradi. Qator bo'lmasa hech narsa
      // bo'lmaydi (chegirmasiz buyurtma).
      await this.promos.markPaid(sub.id, txnId, manager);

      if (!sub.renewedFromId) {
        // **Qo'lda** uzaytirish: bayroq eski qatorda qolsa, muddat
        // tugaganda skaner eskisini olib **yana bir davr** sotib
        // olardi (yangi qator allaqachon to'langan bo'lsa ham).
        // Shuning uchun bayroq doim **oxirgi faollashgan** qatorda
        // yashaydi.
        const flagged = await manager.findOne(UserSubscription, {
          where: { userId: sub.userId, autoRenew: true, id: Not(sub.id) },
          order: { expiresAt: 'DESC' },
        });
        if (flagged) {
          sub.autoRenew = true;
          sub.renewCardId = flagged.renewCardId;
          await manager.save(sub);
          await manager.update(
            UserSubscription,
            { id: flagged.id },
            { autoRenew: false, renewAttempts: 0, renewCardId: null },
          );
        }
      }

      if (sub.renewedFromId) {
        // Avtomatik yangilash bayroqni **shu yerda** ko'chiradi, ya'ni
        // faollashtirish bilan bir tranzaksiyada.
        //
        // Nega skanerda emas: yangilanishni skanerdan **boshqa** yo'l
        // ham faollashtirishi mumkin (chek holatini so'rash ishi yoki
        // "Obunani tiklash"). O'shanda eski qatorda bayroq qolib
        // ketardi va u `ACTIVE` bo'lib turganidan (jadvalda `ACTIVE`
        // ni `EXPIRED` ga o'tkazadigan ish yo'q) skaner ertasi kuni
        // uni qayta olib, **ikkinchi marta pul yechardi**.
        await manager.update(
          UserSubscription,
          { id: sub.renewedFromId },
          { autoRenew: false, renewAttempts: 0, renewCardId: null },
        );
      }
      return sub.userId;
    });

    if (userId) {
      await this.enqueueSubscriptionAcorns(userId, subId);
    }
  }

  // ── Avtomatik yangilash ────────────────────────────────────────────

  /**
   * Avtomatik yangilash qoidalari (`subscription.autoRenew`).
   *
   * Sozlama **keshdan** o'qiladi (`tierSettings`): skaner har obuna
   * uchun alohida so'rov qilmasin. Noto'g'ri yoki yo'q qiymat
   * xavfsiz standartga tushadi — sozlamadagi xato pulni yechishga
   * sabab bo'lmasligi kerak, shuning uchun `isEnabled` faqat aniq
   * `true` bo'lganda yoqiladi.
   */
  async autoRenewRules(): Promise<{
    isEnabled: boolean;
    reminderDays: number;
    maxAttempts: number;
  }> {
    const source = (await this.tierSettings()) as { autoRenew?: Record<string, unknown> } | null;
    const block = source?.autoRenew ?? {};
    return {
      isEnabled: block.isEnabled === true,
      reminderDays: positiveInt(block.reminderDays, 3),
      maxAttempts: positiveInt(block.maxAttempts, 3),
    };
  }

  /**
   * Bildirishnoma matni uchun tarif nomi va narxi. Tarif o'chirilgan
   * bo'lsa `null` — xabar yuborilmaydi (nomsiz matn chiqmasin).
   *
   * **Yangilash qaysi tarifda bo'lsa, o'shaniki** (B3): Gold sotuvdan
   * olinib vorisga bog'langan bo'lsa, "3 kundan keyin yangilanadi"
   * eslatmasi **yangi** narxni aytishi shart — odamdan boshqa summa
   * yechiladi va bu haqda oldindan xabar berish kerak (qaror,
   * 2026-12-12; oferta 4.6-a). Voris topilmasa asl tarif nomi.
   */
  async planForNotice(planId: string): Promise<{ name: LocalizedText; price: number } | null> {
    const plan = (await this.resolveRenewalPlan(planId)) ?? (await this.findPlanOrNull(planId));
    return plan ? { name: plan.name, price: plan.price } : null;
  }

  /**
   * Avtomatik yangilashni yoqadi/o'chiradi.
   *
   * Karta egaligini **chaqiruvchi** tekshiradi (kartalar Payme
   * modulida): bu yerda faqat obuna topiladi va bayroq yoziladi.
   *
   * ── O'chirishda bayroq **hamma** qatordan olinadi ──
   *
   * Foydalanuvchida bir vaqtda ikkita faol to'langan qator bo'lishi
   * mumkin (muddatidan oldin uzaytirsa: eskisi o'z muddati bilan
   * qoladi, yangisi ustiga qo'yiladi). Bayroq esa **eskisida**
   * bo'lishi mumkin. Bitta qatorga yozsak, "o'chirdim" degan
   * foydalanuvchidan baribir pul yechilaverardi.
   *
   * O'chirishda **muddat ham tekshirilmaydi**: skaner aynan muddati
   * o'tgan qatorlar bilan ishlaydi (yangilanish urinishlari davom
   * etayotgan bo'lishi mumkin), ya'ni `expiresAt > now` sharti
   * foydalanuvchini o'z pulini to'xtatish imkonidan mahrum qilardi.
   */
  async setAutoRenew(
    userId: string,
    enabled: boolean,
    cardId: string | null,
  ): Promise<SubscriptionDto> {
    const target = await this.findAutoRenewTarget(userId);
    if (!target) {
      throw new NotFoundException('subscription.not_found');
    }

    // Bayroq har doim **bitta** qatorda bo'lishi kerak — yoqishda ham
    // eskilari tozalanadi.
    await this.subRepo.update(
      { userId, autoRenew: true },
      { autoRenew: false, renewCardId: null, renewAttempts: 0 },
    );

    target.autoRenew = enabled;
    target.renewCardId = enabled ? cardId : null;
    // Hisoblagich nolga qaytadi: ilgari uchta urinish yiqilib
    // o'chirilgan bo'lsa, qayta yoqqanda darhol "chegaraga yetdi"
    // bo'lib qolmasligi kerak.
    target.renewAttempts = 0;
    await this.subRepo.save(target);
    return SubscriptionDto.from(
      target,
      await this.findPlanOrNull(target.planId),
      await this.loadRenewCard(target),
    );
  }

  /**
   * Bayroq qo'yiladigan qator: hozir amal qilayotgan **to'langan**
   * obuna (eng kech tugaydigani).
   *
   * Yo'q bo'lsa — bayroqli qator, **muddati o'tgan bo'lsa ham**:
   * yangilanish urinishlari davom etayotgan bo'lishi mumkin va
   * foydalanuvchi uni to'xtatishi yoki kartani almashtirishi kerak.
   *
   * Sovg'a va sovrin obunalari (`source ≠ PAYMENT`) hisobga olinmaydi:
   * ularni yangilash uchun yechib olinadigan pul yo'q.
   */
  private async findAutoRenewTarget(userId: string): Promise<UserSubscription | null> {
    const active = await this.subRepo.findOne({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
        expiresAt: MoreThan(new Date()),
        source: SubscriptionSource.PAYMENT,
      },
      order: { expiresAt: 'DESC' },
    });
    if (active) {
      return active;
    }
    return this.subRepo.findOne({
      where: { userId, autoRenew: true, source: SubscriptionSource.PAYMENT },
      order: { expiresAt: 'DESC' },
    });
  }

  /**
   * Avtomatik yangilash skaneri uchun umumiy shart.
   *
   * Ikki guard shu yerda, ya'ni **hamma** skaner so'rovida:
   *
   * 1. `source = PAYMENT` — sovg'a va sovrin obunalarini yangilash
   *    uchun yechib olinadigan pul yo'q.
   * 2. "undan keyin tugaydigan boshqa faol obuna yo'q" — foydalanuvchi
   *    muddatidan **oldin** qo'lda uzaytirgan bo'lsa, eski qator
   *    `ACTIVE` holicha qoladi (yangisi ustiga qo'yiladi). Guard
   *    bo'lmasa skaner eskisini olib **yana bir davr** sotib olardi.
   *    Aynan shu guard `SUBSCRIPTION_EXPIRY` skanerida ham bor.
   *
   * `limit` (nafaqat `take`): relation join'siz so'rovda u to'g'ridan
   * SQL `LIMIT` ga tushadi va TypeORM'ning DISTINCT pastki so'rovi
   * paydo bo'lmaydi (CLAUDE.md dagi `ORDER BY` tuzog'i).
   */
  private renewalScanQuery(limit: number): SelectQueryBuilder<UserSubscription> {
    return this.subRepo
      .createQueryBuilder('s')
      .where('s.status = :status', { status: SubscriptionStatus.ACTIVE })
      .andWhere('s."autoRenew" = true')
      .andWhere('s.source = :source', { source: SubscriptionSource.PAYMENT })
      .andWhere(
        `NOT EXISTS (
           SELECT 1 FROM user_subscriptions later
            WHERE later."userId" = s."userId"
              AND later.status = 'ACTIVE'
              AND later.deleted_at IS NULL
              AND later."expiresAt" > s."expiresAt"
         )`,
      )
      .orderBy('s.expiresAt', 'ASC')
      .limit(limit);
  }

  /**
   * Karta **mavjud va o'chirilmagan** degan shart.
   *
   * `renewCardId IS NOT NULL` yetmaydi: kartalar **soft-delete**
   * qilinadi, ya'ni qator o'chmaydi va FK `ON DELETE SET NULL` ishga
   * tushmaydi. Faqat `IS NOT NULL` ga qarasak, o'chirilgan kartadan
   * pul yechishga urinib, uch kun davomida yiqilib turardi.
   */
  private static readonly LIVE_CARD_JOIN = 'c.id = s."renewCardId" AND c.deleted_at IS NULL';

  /** Muddati tugagan va avtomatik yangilanishi kerak bo'lgan obunalar. */
  findDueForRenewal(dueUntil: Date, limit: number): Promise<UserSubscription[]> {
    return this.renewalScanQuery(limit)
      .innerJoin(PaymeCard, 'c', SubscriptionsService.LIVE_CARD_JOIN)
      .andWhere('s."expiresAt" <= :dueUntil', { dueUntil })
      .getMany();
  }

  /**
   * Kartasi yo'q yoki o'chirilgan, lekin yangilanishi kerak bo'lganlar —
   * ular yangilanmaydi, bayroq o'chiriladi va foydalanuvchiga xabar
   * beriladi.
   */
  findAutoRenewWithoutCard(dueUntil: Date, limit: number): Promise<UserSubscription[]> {
    return this.renewalScanQuery(limit)
      .leftJoin(PaymeCard, 'c', SubscriptionsService.LIVE_CARD_JOIN)
      .andWhere('c.id IS NULL')
      .andWhere('s."expiresAt" <= :dueUntil', { dueUntil })
      .getMany();
  }

  /**
   * Aniq bir kunda tugaydigan avtomatik obunalar — "yangilanadi" degan
   * eslatma uchun.
   *
   * Karta sharti bilan: kartasi o'chirilgan odamga "{amount} so'm
   * yechiladi" deb aytib, keyin "yangilab bo'lmadi" deyish qarama-qarshi
   * bo'lardi.
   *
   * Sana **oralig'i** bo'yicha: `expiresAt` — vaqt bilan, shuning uchun
   * `[kun 00:00, keyingi kun 00:00)`. Skaner kuniga bir marta
   * ishlaganidan eslatma ham bir marta ketadi.
   */
  findRenewalReminders(dayStart: Date, dayEnd: Date, limit: number): Promise<UserSubscription[]> {
    return this.renewalScanQuery(limit)
      .innerJoin(PaymeCard, 'c', SubscriptionsService.LIVE_CARD_JOIN)
      .andWhere('s."expiresAt" >= :dayStart', { dayStart })
      .andWhere('s."expiresAt" < :dayEnd', { dayEnd })
      .getMany();
  }

  /** Obunani id bo'yicha o'qiydi (yangilangan muddatni olish uchun). */
  findSubscriptionById(subId: string): Promise<UserSubscription | null> {
    return this.subRepo.findOne({ where: { id: subId } });
  }

  /**
   * Yangilanish uchun `PENDING` qator tayyorlaydi (mavjud bo'lsa — o'sha).
   *
   * Nega yangi qator: narx, formatlar va muddat har davrda **snapshot**
   * bo'lib saqlanadi, ya'ni tarix buzilmaydi va narx o'zgarishi eski
   * davrga ta'sir qilmaydi.
   *
   * Idempotentlik `UQ_user_subscriptions_live_renewal` cheklovida:
   * skaner qayta urinsa (ish yiqilib, BullMQ takrorlasa) ikkinchi
   * `PENDING` qator yaratilmaydi — aks holda bitta davr uchun ikki
   * marta pul yechilardi.
   */
  async prepareRenewal(
    sub: UserSubscription,
    planId: string = sub.planId,
  ): Promise<UserSubscription> {
    const existing = await this.findRenewalOf(sub.id);
    if (existing) {
      return this.retargetPendingRenewal(existing, planId);
    }

    try {
      return await this.subRepo.save(
        this.subRepo.create({
          userId: sub.userId,
          // Sotuvdan olingan tarif bo'lsa — voris (`resolveRenewalPlan`):
          // yangi davr yangi tarifda, uning narxi va formatlari bilan.
          planId,
          status: SubscriptionStatus.PENDING,
          source: SubscriptionSource.PAYMENT,
          renewedFromId: sub.id,
          // Bayroq va karta yangi davrga o'tadi — zanjir uzilmasin.
          autoRenew: true,
          renewCardId: sub.renewCardId,
        }),
      );
    } catch (error) {
      const again = await this.findRenewalOf(sub.id);
      if (again) {
        return again;
      }
      throw error;
    }
  }

  /**
   * Avvalgi urinishda qolgan `PENDING` yangilash qatorini joriy
   * yangilash tarifiga ko'chiradi.
   *
   * Yangilash bir necha kun qayta uriniladi. Birinchi urinish yiqilib,
   * orada admin tarifni sotuvdan olib voris belgilasa, eski qator eski
   * tarifda qolardi — pul eski narxda yechilardi, holbuki eslatma
   * vorisning nomi va narxini aytgan. Faqat `PENDING` (pul hali
   * olinmagan) ko'chiriladi; `ACTIVE` qatorga tegilmaydi.
   */
  private async retargetPendingRenewal(
    renewal: UserSubscription,
    planId: string,
  ): Promise<UserSubscription> {
    if (renewal.status !== SubscriptionStatus.PENDING || renewal.planId === planId) {
      return renewal;
    }
    await this.subRepo.update({ id: renewal.id, status: SubscriptionStatus.PENDING }, { planId });
    this.logger.log(
      `Yangilash qatori ${renewal.id} voris tarifga ko'chirildi: ${renewal.planId} → ${planId}`,
    );
    return Object.assign(renewal, { planId });
  }

  /**
   * Shu obunaning yangilanish qatori — **holatidan qat'i nazar**
   * (`PENDING` ham, `ACTIVE` ham).
   *
   * Faqat `PENDING` ni qidirish xato edi: yangilanish faollashgandan
   * keyin qator `ACTIVE` bo'lib qoladi va qidiruv uni **topmaydi** —
   * skaner esa yangi qator yasab, ikkinchi marta pul yechardi.
   * `CANCELLED` (pul qaytarilgan) esa hisobga olinmaydi.
   */
  private findRenewalOf(subId: string): Promise<UserSubscription | null> {
    return this.subRepo.findOne({
      where: {
        renewedFromId: subId,
        status: Not(SubscriptionStatus.CANCELLED),
      },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Bayroqni qatordan oladi (karta va hisoblagich bilan birga).
   *
   * Muvaffaqiyatli yangilanishda buni **`activateByProvider` o'zi**
   * qiladi — faollashtirish bilan bir tranzaksiyada. Bu metod qolgan
   * holatlar uchun: karta o'chirilgan, yangilanish boshqa yo'ldan
   * faollashgani aniqlangan, admin rubilnigi.
   */
  async detachAutoRenew(subId: string): Promise<void> {
    await this.subRepo.update(
      { id: subId },
      { autoRenew: false, renewAttempts: 0, renewCardId: null },
    );
  }

  /**
   * Avtomatik yangilash kartasi (mobil so'rovi 2026-11-06 §2.1).
   *
   * Bayroq o'chiq bo'lsa so'rov ham yuborilmaydi. O'chirilgan karta
   * `null` qaytadi (soft-delete TypeORM tomonidan chiqarib tashlanadi) —
   * ilova "yechiladi" deb yolg'on yozmasligi uchun shu to'g'ri.
   */
  private async loadRenewCard(
    sub: UserSubscription,
    manager?: EntityManager,
  ): Promise<PaymeCard | null> {
    if (!sub.autoRenew || !sub.renewCardId) {
      return null;
    }
    const repo = (manager ?? this.dataSource.manager).getRepository(PaymeCard);
    return repo.findOne({ where: { id: sub.renewCardId } });
  }

  /** Ro'yxat uchun — bitta so'rovda (N+1 bo'lmasin). */
  private async loadRenewCards(subs: UserSubscription[]): Promise<Map<string, PaymeCard>> {
    const ids = [
      ...new Set(
        subs
          .filter((sub) => sub.autoRenew && sub.renewCardId)
          .map((sub) => sub.renewCardId as string),
      ),
    ];
    if (!ids.length) {
      return new Map();
    }
    const cards = await this.dataSource.manager
      .getRepository(PaymeCard)
      .find({ where: { id: In(ids) } });
    return new Map(cards.map((card) => [card.id, card]));
  }

  /**
   * Avtomatik yangilash kartasini boshqasiga ko'chiradi.
   *
   * Foydalanuvchi **asosiy kartani almashtirsa** chaqiriladi (qaror,
   * 2026-11-06): "asosiy" va "uzaytirish kartasi" ajralib ketsa, ilova
   * qaysi kartadan yechilishini aytib bera olmasdi va foydalanuvchi
   * o'chirib yuborgan kartaga ishonib qolardi.
   *
   * Karta **o'chirilganda** bu metod ishlatilmaydi — unda bayroqning
   * o'zi o'chadi (`disableAutoRenewForCard`): o'chirish "bu kartadan
   * yechmang" degan ongli signal, boshqa kartaga jimgina o'tish esa
   * rozilikni buzardi.
   *
   * `manager` beriladi, chunki chaqiruvchi (karta servisi) buni karta
   * o'zgarishi bilan **bitta tranzaksiyada** bajaradi: aks holda
   * yarim yo'lda yiqilsa `renewCardId` yo'q kartaga ishora qilib
   * qolardi.
   *
   * **Faqat mavjud va jonli tanlov ko'chiriladi.** Shart `renewCardId`
   * ning hozir **jonli** kartaga ishora qilishini talab qiladi, aks
   * holda metod tanlovni ko'chirmasdan, tanlov **bo'lmagan** qatorga
   * yangi karta biriktirardi — ya'ni bayroqni qayta qurollantirardi.
   * Bunday qator bor: kartasi o'chirilgan eski obunalar (bu qaror
   * kiritilishidan oldin bayroq darhol o'chmasdi) va karta qatori
   * butunlay o'chirilgan holat (`renewCardId` FK `ON DELETE SET NULL`
   * bilan `null` bo'ladi). Foydalanuvchi keyin yangi karta qo'shib
   * uni asosiy qilsa, skaner **pul yechib ketardi** — holbuki
   * o'chirish aynan "bu kartadan yechmang" degani edi.
   *
   * O'chirilgan obuna qatorlari ham chetlab o'tiladi: bayroqni
   * **yoqadigan** yo'l iloji boricha tor bo'lishi kerak.
   */
  /**
   * To'lov o'tgach avtomatik yangilashni yoqadi
   * (`POST /payments/payme/pay { autoRenew: true }`, mobil taklifi
   * 2026-11-07 §2a). Yoqilgan bo'lsa `true` qaytaradi.
   *
   * **Nega `setAutoRenew` to'g'ridan-to'g'ri chaqirilmaydi.** Bu
   * yo'lni foydalanuvchi emas, **to'lov oqimi** boshlaydi va orada
   * vaqt o'tishi mumkin: chekni fon ishi yakunlasa, niyat
   * bildirilganidan keyin daqiqalar yoki soatlar o'tgan bo'ladi.
   * Shuning uchun ikki qo'shimcha shart qo'yiladi — ikkisi ham
   * rozilik haqida.
   *
   * **1. Karta hozir ham jonli bo'lishi shart.** Kartalar
   * `softRemove` bilan o'chiriladi, ya'ni `payme_receipts.cardId`
   * dagi FK `ON DELETE SET NULL` **hech qachon ishlamaydi** va chek
   * o'chirilgan kartaga ishora qilib turaveradi. Tekshiruvsiz,
   * to'lovdan keyin kartasini o'chirgan foydalanuvchiga ilova
   * "o'chirilgan kartadan yechiladi" deb ko'rsatardi — aynan
   * 2026-11-06 §3.2 qarori bartaraf etgan yolg'on holat.
   * `isRecurrent` ham talab qilinadi: `auto-renew.controller.ts`
   * dagi qo'l bilan yoqish yo'li ham shuni talab qiladi.
   *
   * **2. Foydalanuvchi allaqachon tanlagan bo'lsa tegilmaydi.**
   * `setAutoRenew` avval foydalanuvchining **barcha** bayroqli
   * qatorlarini tozalaydi, keyin bittasini qo'yadi. To'lov
   * kutilayotganda odam sozlamalarga kirib boshqa kartani tanlasa,
   * fon ishi keyinroq kelib uning tanlovini o'chirib, pulni
   * **boshqa** kartadan yechadigan qilib qo'yardi. Oxirgi ongli
   * tanlov ustun turadi; bu yo'l faqat **o'chiq** bayroqni yoqadi.
   * Shu bilan birga operatsiya haqiqatan idempotent bo'ladi —
   * ishning qayta urinishi hech narsani o'zgartirmaydi.
   */
  async enableAutoRenewAfterPayment(userId: string, cardId: string): Promise<boolean> {
    // `findOne` o'chirilgan kartani ko'rmaydi (TypeORM soft-delete).
    // `.manager.getRepository` — `moveAutoRenewCard` dagi bilan bir
    // xil shakl, shu fayldagi konvensiya.
    const card = await this.dataSource.manager
      .getRepository(PaymeCard)
      .findOne({ where: { id: cardId, userId } });
    if (!card || !card.isRecurrent) {
      return false;
    }
    const chosen = await this.subRepo.findOne({
      where: { userId, autoRenew: true },
      select: { id: true },
    });
    if (chosen) {
      return false;
    }
    await this.setAutoRenew(userId, true, cardId);
    return true;
  }

  async moveAutoRenewCard(userId: string, cardId: string, manager?: EntityManager): Promise<void> {
    const em = manager ?? this.dataSource.manager;
    // Soft-delete qilingan kartalar TypeORM tomonidan chiqarib
    // tashlanadi, ya'ni `live` — faqat ishlatish mumkin bo'lganlar.
    const live = await em.getRepository(PaymeCard).find({
      where: { userId },
      select: { id: true },
    });
    if (!live.length) {
      return;
    }

    await em.getRepository(UserSubscription).update(
      {
        userId,
        autoRenew: true,
        renewCardId: In(live.map((card) => card.id)),
        deletedAt: IsNull(),
      },
      { renewCardId: cardId },
    );
  }

  /**
   * Karta o'chirilganda avtomatik yangilashni **darhol** o'chiradi.
   *
   * Faqat aynan shu karta tanlangan qatorlar tegadi. Ilgari bayroq
   * obuna tugash kunigacha `true` bo'lib turar va skaner o'shanda
   * `findAutoRenewWithoutCard` bilan ushlardi — oradagi kunlarda
   * ilova "avtomatik uzaytirish yoqilgan" deb ko'rsatar, holbuki
   * yechib olinadigan karta yo'q edi (mobil hisoboti 2026-11-06 §3.2).
   *
   * `renewAttempts` ham nolga qaytadi: foydalanuvchi keyin boshqa
   * karta bilan qayta yoqsa, eski urinishlar uni darhol chegaraga
   * olib bormasligi kerak.
   *
   * `moveAutoRenewCard` dan farqli, bu yerda shart **ataylab keng**
   * (o'chirilgan obuna qatorlari ham tegadi): bayroqni **o'chiradigan**
   * yo'lning kengligi xavfsiz tomonga xato qiladi, yoqadigan yo'lning
   * kengligi esa pul yechilishiga olib keladi.
   */
  async disableAutoRenewForCard(
    userId: string,
    cardId: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repo = (manager ?? this.dataSource.manager).getRepository(UserSubscription);
    await repo.update(
      { userId, autoRenew: true, renewCardId: cardId },
      { autoRenew: false, renewCardId: null, renewAttempts: 0 },
    );
  }

  /**
   * Muvaffaqiyatsiz urinishni yozadi. Chegaraga yetganda `autoRenew`
   * o'chiriladi — kundan kunga cheksiz urinib, kartani bloklab
   * qo'ymaslik uchun.
   */
  async recordRenewalFailure(
    subId: string,
    maxAttempts: number,
  ): Promise<{ attempts: number; disabled: boolean }> {
    return this.dataSource.transaction(async (manager) => {
      const sub = await manager.findOne(UserSubscription, {
        where: { id: subId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!sub) {
        throw new NotFoundException('subscription.not_found');
      }
      sub.renewAttempts += 1;
      const disabled = sub.renewAttempts >= maxAttempts;
      if (disabled) {
        sub.autoRenew = false;
      }
      await manager.save(sub);
      return { attempts: sub.renewAttempts, disabled };
    });
  }

  /**
   * To'lov provayderi (Payme) obunani bekor qiladi (qaytarish — Payme
   * CancelTransaction, -2). ACTIVE bo'lsa CANCELLED'ga o'tkaziladi va muddat
   * darhol tugatiladi (kirish olib tashlanadi). Idempotent.
   *
   * **Diqqat — buni "faqat faollashgan buyurtmani bekor qilsin" deb
   * o'zgartirmang.** `PerformTransaction` endi tranzaksiyani `COMPLETED` deb
   * yozib commit qilgandan **keyin** faollashtiradi, shuning uchun bekor
   * qilish faollashtirish bilan poygaga tushishi mumkin. Poyganing xavfsizligi
   * aynan shu metodning `PENDING` buyurtmani ham terminal holatga o'tkazishiga
   * tayanadi: aks holda bekor qilish o'tib ketib, keyin faollashtirish
   * yakunlanar va foydalanuvchi puli qaytarilganidan keyin ham kirishni
   * saqlab qolardi.
   */
  async deactivateByProvider(subId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const sub = await manager.findOne(UserSubscription, {
        where: { id: subId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!sub || sub.status === SubscriptionStatus.CANCELLED) {
        return;
      }
      sub.status = SubscriptionStatus.CANCELLED;
      sub.expiresAt = new Date();
      sub.autoRenew = false;
      await manager.save(sub);

      // Pul qaytdi — promokod foydalanishi ham qaytarilgan deb
      // belgilanadi: hisobotda "shu koddan N ta sotuv" soni
      // qaytarilgan to'lovni sanamasin. Qator `PENDING` holatida
      // bo'lishi ham mumkin (bekor qilish faollashtirish bilan
      // poygaga tushsa) — `markRefunded` ikkalasini ham oladi.
      await this.promos.markRefunded(sub.id, manager);
    });
  }

  /**
   * Obunani bekor qiladi — avto-yangilanmaydi, muddat oxirigacha amal
   * qiladi.
   *
   * `setAutoRenew(false)` ning o'zi: ikki endpoint bir xil ishni
   * qilishi kerak. Ilgari bu yerda alohida mantiq bor edi va u
   * bayroqni faqat **bitta** qatordan olardi, muddati o'tganiga esa
   * umuman yetib bormasdi.
   */
  cancel(userId: string): Promise<SubscriptionDto> {
    return this.setAutoRenew(userId, false, null);
  }

  /**
   * Tarifni id bo'yicha o'qiydi, topilmasa `null` (`findById` 404 tashlaydi).
   * Obuna javobida tarif topilmasligi xato emas: `planId: null` qaytadi.
   *
   * `withDeleted` — admin tarifni katalogdan olib tashlasa ham, uni sotib
   * olgan obunachi kartada tarif nomini ko'rishda davom etsin. Aks holda
   * pulini to'lagan faol obuna `plan: null` bo'lib qolardi.
   */
  private findPlanOrNull(planId: string): Promise<SubscriptionPlan | null> {
    return this.repository.findOne({ where: { id: planId }, withDeleted: true });
  }

  /**
   * Berilgan obunalar uchun tariflarni **bitta so'rovda** o'qiydi (N+1 yo'q).
   * Topilmagan tariflar map'da bo'lmaydi — chaqiruvchi `null` deb oladi.
   */
  private async loadPlans(subs: UserSubscription[]): Promise<Map<string, SubscriptionPlan>> {
    const ids = [...new Set(subs.map((s) => s.planId).filter(Boolean))];
    if (ids.length === 0) {
      return new Map();
    }
    // `withDeleted` — `findPlanOrNull` bilan bir xil sabab.
    const plans = await this.repository.find({ where: { id: In(ids) }, withDeleted: true });
    return new Map(plans.map((plan) => [plan.id, plan]));
  }

  /** Foydalanuvchining barcha obunalari. */
  async listMine(userId: string): Promise<SubscriptionDto[]> {
    const subs = await this.subRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });

    const testPhones = this.config.get<string[]>('auth.testPhones') ?? [];
    if (testPhones.length > 0) {
      const user = await this.dataSource
        .getRepository(User)
        .findOne({ where: { id: userId }, select: ['phone'] });
      if (user?.phone && testPhones.includes(user.phone)) {
        // Obunasi yo'q bo'lsa yoki faol emas bo'lsa, dummy faol obuna qo'shamiz
        const hasActive = subs.some(
          (s) => s.status === SubscriptionStatus.ACTIVE && s.expiresAt && s.expiresAt > new Date(),
        );
        if (!hasActive) {
          const expiresAt = new Date();
          expiresAt.setFullYear(expiresAt.getFullYear() + 1);

          const mockSub = new UserSubscription();
          mockSub.id = '00000000-0000-0000-0000-000000000000';
          mockSub.userId = userId;
          mockSub.planId = '00000000-0000-0000-0000-000000000000';
          mockSub.status = SubscriptionStatus.ACTIVE;
          mockSub.amount = 0;
          // To'lov emas — ilova xaridlar tarixida buni chek sifatida ko'rsatmasin.
          mockSub.source = SubscriptionSource.TRIAL;
          mockSub.formats = [BookFormat.AUDIO, BookFormat.EBOOK];
          mockSub.expiresAt = expiresAt;
          mockSub.createdAt = new Date();
          mockSub.updatedAt = new Date();

          subs.unshift(mockSub);
        }
      }
    }

    const plans = await this.loadPlans(subs);
    const cards = await this.loadRenewCards(subs);
    return subs.map((s) =>
      SubscriptionDto.from(
        s,
        plans.get(s.planId) ?? null,
        s.renewCardId ? (cards.get(s.renewCardId) ?? null) : null,
      ),
    );
  }
}

/** Musbat butun son yoki standart qiymat (sozlamadagi xatoga ishonmaymiz). */
function positiveInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback;
}
