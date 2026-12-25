import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { BaseService } from '@common/services/base.service';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { LocalizedText } from '@common/localization';
import { Book } from '@modules/catalog/books/book.entity';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { effectivePlanPrice, loadIntroEligibility } from '@modules/subscriptions/plan-pricing';
import { Purchase } from '@modules/purchase/purchase.entity';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { SubscriptionSource } from '@modules/subscriptions/subscription-source.enum';
import { User } from '@modules/users/entities/user.entity';
import { PromoCode } from './promo-code.entity';
import { PromoRedemption } from './promo-redemption.entity';
import {
  PromoAppliesTo,
  PromoRedemptionKind,
  PromoRedemptionStatus,
  PromoSource,
  PromoStatus,
} from './promo-code.enum';
import {
  codeFromBytes,
  discountAmount,
  discountPercent,
  generateInputError,
  promoInputError,
  promoStatus,
} from './promo-code.rules';
import {
  AdminPromoCodeFilterDto,
  CreatePromoCodeDto,
  GeneratePromoCodesDto,
  GeneratedPromoCodesDto,
  PromoCodeDto,
  PromoRedemptionDto,
  PromoValidationDto,
  UpdatePromoCodeDto,
  ValidatePromoCodeDto,
} from './dto/promo-code.dto';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';
import { priceForFormat } from '@modules/catalog/books/book-pricing';

/** Hisoblanadigan ko'rsatkichlar — `promo_redemptions` dan. */
interface PromoCounters {
  readonly redemptionsCount: number;
  readonly totalDiscountAmount: number;
}

const ZERO_COUNTERS: PromoCounters = { redemptionsCount: 0, totalDiscountAmount: 0 };

/** Band qilingan chegirma — to'lov shu summani oladi. */
export interface PromoReservation {
  readonly promoCodeId: string;
  /** Chegirmadan oldingi narx (tarif yoki kitob narxi). */
  readonly orderAmount: number;
  readonly discountAmount: number;
  /** To'lanadigan summa. */
  readonly finalAmount: number;
}

/** `reserve` kirishi — narx **serverda** aniqlanadi, mijozdan kelmaydi. */
export interface ReserveInput {
  readonly code: string;
  readonly kind: PromoRedemptionKind;
  /** Obuna tarifi (`planId`) yoki kitob (`bookId`). */
  readonly targetId: string;
  /** Buyurtma qatori: `user_subscriptions.id` yoki `purchases.id`. */
  readonly orderId: string;
  /** Kitob xaridining formati (B5) — chegirma shu format narxidan. */
  readonly format?: PurchaseFormat;
}

/**
 * Band qilingan (`PENDING`) foydalanish qancha vaqt o'rinni egallaydi.
 *
 * Payme tranzaksiyasining o'z muddati ham 12 soat
 * (`payme-merchant.service.ts`, `TRANSACTION_TIMEOUT_MS`), ya'ni
 * shundan keyin tashlab ketilgan buyurtma amalda to'lanmaydi.
 *
 * **Nega muddat kerak.** Buyurtma yaratib, to'lamay ketish mumkin va
 * bunday qator hech qachon terminal holatga o'tmasligi mumkin (Payme
 * bekor qilish so'rovini yubormasa). Muddatsiz bitta odam aksiyaning
 * butun limitini "yaratib, to'lamay" egallab turardi, `maxPerUser`
 * bo'lsa esa o'zini abadiy bloklab qo'yardi.
 */
const RESERVATION_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * `firstPurchaseOnly` kodining yashirin `maxPerUser` qiymati.
 *
 * **Nega kerak.** "Birinchi xarid" sharti `hasPaidBefore` bilan
 * tekshiriladi, u esa faqat **yakunlangan** to'lovlarni sanaydi.
 * Ya'ni foydalanuvchi to'lashdan **oldin** ketma-ket o'nta buyurtma
 * ochib, har birida chegirmani olib, keyin hammasini to'lay olardi:
 * har bir so'rov paytida u hamon "hech to'lamagan" bo'lib ko'rinardi.
 * Obunada davrlar ustma-ust qo'shilgani uchun bu bir martalik koddan
 * yillab chegirma degani edi (xavfsizlik review, 2026-12-12).
 */
const FIRST_PURCHASE_IMPLICIT_LIMIT = 1;

/** Audit jurnalidagi obyekt turi. */
const AUDIT_ENTITY = 'PROMO_CODE';

/** Jurnalga yoziladigan admin va so'rov konteksti. */
export interface AuditActor {
  readonly id: string;
  readonly context?: Pick<AuditRecord, 'ip' | 'userAgent'>;
}

/** Noyob kod topishga urinishlar soni (§7.3). */
const GENERATE_ATTEMPTS = 10;

/**
 * Promokodlar (`commerce-notifications-support.md` §7).
 *
 * **Qamrov:** adminka CRUD, `POST /promo-codes/validate` va
 * **to'lov oqimi** — `subscribe` hamda `purchases` `promoCode` ni
 * qabul qiladi (2026-12-12). Narx har doim **serverda** aniqlanadi:
 * mijoz summa yubormaydi, aks holda foydalanuvchi bitta narxni
 * ko'rib, Payme'da boshqasini to'lardi.
 *
 * Oqim: `reserve` (buyurtma bilan bitta tranzaksiyada, `PENDING`) →
 * `markPaid` / `markFailed` / `markRefunded`. `PENDING` ham o'rinni
 * egallaydi, lekin `RESERVATION_TTL_MS` dan keyin bo'shaydi.
 */
@Injectable()
export class PromoCodesService extends BaseService<PromoCode> {
  private readonly logger = new Logger(PromoCodesService.name);

  constructor(
    @InjectRepository(PromoCode)
    private readonly promos: Repository<PromoCode>,
    @InjectRepository(PromoRedemption)
    private readonly redemptionRepo: Repository<PromoRedemption>,
    @InjectRepository(SubscriptionPlan)
    private readonly plans: Repository<SubscriptionPlan>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
    @InjectRepository(Purchase)
    private readonly purchases: Repository<Purchase>,
    @InjectRepository(UserSubscription)
    private readonly subscriptions: Repository<UserSubscription>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {
    super(promos, 'promo_code');
  }

  // ─────────────────────────── Adminka ───────────────────────────

  /** `GET /admin/promo-codes` — eng yangisi birinchi (§7.2). */
  async list(filter: AdminPromoCodeFilterDto): Promise<PaginatedResult<PromoCodeDto>> {
    const qb = this.promos.createQueryBuilder('promo');

    if (filter.source) qb.andWhere('promo.source = :source', { source: filter.source });
    if (filter.isActive !== undefined) {
      qb.andWhere('promo.isActive = :isActive', { isActive: filter.isActive });
    }
    if (filter.search) {
      // `code` va `note` bo'yicha (§7.2). Qidiruv katta-kichik
      // harfga qaramaydi: admin kodni kichik harfda yozishi mumkin.
      qb.andWhere('(promo.code ILIKE :q OR promo.note ILIKE :q)', {
        q: this.likeContains(filter.search),
      });
    }

    qb.orderBy('promo.createdAt', 'DESC')
      .addOrderBy('promo.id', 'DESC')
      .skip(filter.skip)
      .take(filter.limit);

    const [items, total] = await qb.getManyAndCount();
    const counters = await this.loadCounters(items.map((item) => item.id));
    const now = new Date();

    return new PaginatedResult(
      items.map((item) => this.toDto(item, counters.get(item.id) ?? ZERO_COUNTERS, now)),
      total,
      filter.page,
      filter.limit,
    );
  }

  /** `GET /admin/promo-codes/:id`. */
  async detail(id: string): Promise<PromoCodeDto> {
    const promo = await this.findById(id);
    const counters = await this.loadCounters([promo.id]);
    return this.toDto(promo, counters.get(promo.id) ?? ZERO_COUNTERS, new Date());
  }

  /** `POST /admin/promo-codes`. */
  async createPromo(dto: CreatePromoCodeDto, actor?: AuditActor): Promise<PromoCodeDto> {
    const entity = this.fromDto(dto);
    this.assertValid(entity);
    await this.assertCodeFree(entity.code, null);

    const saved = await this.promos.save(this.promos.create(entity));
    await this.recordAudit(actor, 'CREATE', saved, null, this.toInput(saved));
    return this.toDto(saved, ZERO_COUNTERS, new Date());
  }

  /**
   * `PATCH /admin/promo-codes/:id`.
   *
   * Foydalanilgan kod qiymatini o'zgartirib bo'lmaydi: eski kodni
   * tarqatilgan odamlar ishlatolmay qolardi, tarixdagi
   * foydalanishlar esa boshqa kodga tegishli bo'lib ko'rinardi.
   * Admin PATCH'da o'sha kodni qaytarib yuborsa — bu xato emas.
   */
  async updatePromo(
    id: string,
    dto: UpdatePromoCodeDto,
    actor?: AuditActor,
  ): Promise<PromoCodeDto> {
    const promo = await this.findById(id);
    const before = this.toInput(promo);
    const counters = (await this.loadCounters([promo.id])).get(promo.id) ?? ZERO_COUNTERS;

    const merged = this.fromDto({ ...this.toInput(promo), ...dto } as CreatePromoCodeDto);
    if (merged.code !== promo.code) {
      if (counters.redemptionsCount > 0) throw new BadRequestException('promo.code_used');
      await this.assertCodeFree(merged.code, promo.id);
    }
    this.assertValid(merged);

    Object.assign(promo, merged);
    const saved = await this.promos.save(promo);
    await this.recordAudit(actor, 'UPDATE', saved, before, this.toInput(saved));
    return this.toDto(saved, counters, new Date());
  }

  /**
   * `POST /admin/promo-codes/generate` (§7.3).
   *
   * Hammasi **bitta tranzaksiyada**: yarmi yozilib qolsa, admin
   * qaysi kodlar tarqatishga yaroqli ekanini bilmasdi.
   */
  async generate(dto: GeneratePromoCodesDto, actor?: AuditActor): Promise<GeneratedPromoCodesDto> {
    const prefix = dto.prefix ?? '';
    const length = dto.length ?? 8;

    const limitError = generateInputError(dto.count, prefix, length);
    if (limitError) throw new BadRequestException(limitError);

    // Namuna: `code` generatsiyada **yuborilmaydi** (DTO'da ham yo'q),
    // lekin qolgan maydonlar yaratishdagi bilan **aynan bir xil**
    // tekshiriladi. Tekshiruv uchun shaklga mos soxta kod quriladi.
    const template = this.fromDto({
      ...dto,
      code: `${prefix}${'A'.repeat(length)}`,
    } as CreatePromoCodeDto);
    this.assertValid(template);

    const codes = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(PromoCode);
      const created: string[] = [];
      const inBatch = new Set<string>();

      // Nomzodlar **partiya bilan** tekshiriladi: har kod uchun
      // alohida `SELECT` 1000 kodda tranzaksiyani 1000 so'rov
      // davomida ochiq tutardi.
      for (let round = 0; created.length < dto.count; round += 1) {
        if (round >= GENERATE_ATTEMPTS) {
          this.logger.warn(`Noyob promokod topilmadi: prefix="${prefix}", length=${length}`);
          throw new ConflictException('promo.generate_failed');
        }

        const needed = dto.count - created.length;
        const candidates = new Set<string>();
        // Nomzodni kerakdan ko'proq yaratamiz: bazada band
        // bo'lganlari tushib qoladi.
        while (candidates.size < needed) {
          const code = `${prefix}${codeFromBytes(randomBytes(length), length)}`;
          if (!inBatch.has(code)) candidates.add(code);
        }

        const taken = await repo.find({
          where: { code: In([...candidates]) },
          select: ['code'],
          withDeleted: true,
        });
        const takenCodes = new Set(taken.map((row) => row.code));

        for (const code of candidates) {
          if (takenCodes.has(code)) continue;
          inBatch.add(code);
          created.push(code);
        }
      }

      // Bitta `INSERT`: `dto.count` 1000 gacha bo'lishi mumkin.
      await repo.insert(created.map((code) => repo.create({ ...template, code })));
      return created;
    });

    // Bitta yozuv: 1000 kodga 1000 qator jurnalni to'ldirib
    // yuborardi. Kodlar ro'yxati `after` ichida qoladi.
    await this.audit.record({
      actorId: actor?.id ?? null,
      action: 'CREATE',
      entityType: AUDIT_ENTITY,
      entityId: 'bulk',
      entityLabel: `${prefix}* × ${codes.length}`,
      after: { ...this.toInput(template), codes },
      ...(actor?.context ?? {}),
    });

    return { count: codes.length, codes };
  }

  /**
   * Soft-delete: tarix saqlanadi, kod endi qabul qilinmaydi (§7.2).
   *
   * `BaseService.remove` ustiga yozilgan — moliyaviy o'zgarish
   * jurnalga tushishi kerak.
   */
  async removePromo(id: string, actor?: AuditActor): Promise<void> {
    const promo = await this.findById(id);
    await this.promos.softRemove(promo);
    await this.recordAudit(actor, 'DELETE', promo, this.toInput(promo), null);
  }

  /** `GET /admin/promo-codes/:id/redemptions` (§7.4). */
  async redemptions(
    id: string,
    pagination: PaginationDto,
  ): Promise<PaginatedResult<PromoRedemptionDto>> {
    await this.findById(id);

    const [items, total] = await this.redemptionRepo.findAndCount({
      where: { promoCodeId: id },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: pagination.skip,
      take: pagination.limit,
    });

    // Partiyali yuklash: har qator uchun alohida so'rov limit
    // 100 bo'lganda 200 ta so'rovga aylanardi.
    const [users, titles] = await Promise.all([
      this.loadUsers(items.map((item) => item.userId)),
      this.loadTargetTitles(items),
    ]);

    const rows = items.map((item) => this.toRedemptionDto(item, users, titles));
    return new PaginatedResult(rows, total, pagination.page, pagination.limit);
  }

  // ─────────────────────── Ommaviy tekshirish ───────────────────────

  /**
   * `POST /promo-codes/validate` (BACKEND_API §3.31).
   *
   * **Yozmaydi:** faqat tekshiradi va chegirmani hisoblab beradi.
   * Band qilish (`promo_redemptions`) to'lov oqimiga ulanganda
   * qo'shiladi — hozir ilova promokod yubormaydi.
   */
  async validate(userId: string, dto: ValidatePromoCodeDto): Promise<PromoValidationDto> {
    const hasPlan = Boolean(dto.planId);
    const hasBook = Boolean(dto.bookId);
    // Ikkisi birga ham, ikkisi yo'q ham bo'lmaydi: chegirma qaysi
    // narxga tegishli ekani aniq bo'lishi kerak.
    if (hasPlan === hasBook) throw new BadRequestException('promo.invalid_target');

    const promo = await this.promos.findOne({ where: { code: dto.code } });
    if (!promo) throw new NotFoundException('promo.not_found');

    await this.assertUsable(promo, userId);

    const price = hasPlan
      ? await this.planPrice(promo, dto.planId as string, userId)
      : await this.bookPrice(promo, dto.bookId as string, undefined, dto.format);

    const discount = discountAmount(price, promo.type, promo.value, promo.minFinalAmount);
    return {
      valid: true,
      discountPercent: discountPercent(price, discount),
      discountAmount: discount,
      finalPrice: price - discount,
      expiresAt: promo.validUntil,
    };
  }

  // ───────────────────── To'lov oqimiga ulanish ─────────────────────

  /**
   * Buyurtmaga chegirmani **band qiladi** (`PENDING` foydalanish).
   *
   * Narx mijozdan kelmaydi: tarif yoki kitobdan o'qiladi, aks holda
   * mijoz o'z narxini yuborib arzon to'lardi.
   *
   * **Qulf promokod qatorida.** Limitlar "o'qib, keyin yozish"
   * bilan tekshiriladi, shuning uchun bir vaqtda kelgan ikki
   * buyurtma `maxRedemptions` dan oshib ketishi mumkin edi. Qulf
   * bitta kod bo'yicha urinishlarni ketma-ket qo'yadi.
   */
  async reserve(
    userId: string,
    input: ReserveInput,
    manager?: EntityManager,
  ): Promise<PromoReservation> {
    // Chaqiruvchining tranzaksiyasi bo'lsa — **o'shaniki**: buyurtma
    // qatori va chegirma bitta commit bilan yoziladi. Aks holda
    // band qilish yiqilganda egasiz `PENDING` buyurtma qolardi.
    const run = (m: EntityManager) => this.reserveIn(m, userId, input);
    return manager ? run(manager) : this.dataSource.transaction(run);
  }

  private async reserveIn(
    manager: EntityManager,
    userId: string,
    input: ReserveInput,
  ): Promise<PromoReservation> {
    const promo = await manager.findOne(PromoCode, {
      where: { code: input.code },
      lock: { mode: 'pessimistic_write' },
    });
    if (!promo) throw new NotFoundException('promo.not_found');

    // Eski, to'lanmagan band qilish **bo'shatiladi**. Ilova har
    // "To'lash" bosilishida **yangi** buyurtma yaratadi, ya'ni usiz
    // checkout'ni yopib qaytgan odam o'z kodini `maxPerUser` bilan
    // o'zi bloklab qo'yardi.
    await this.releaseUserPending(manager, promo.id, userId);

    await this.assertUsable(promo, userId, manager);

    const price =
      input.kind === PromoRedemptionKind.SUBSCRIPTION
        ? await this.planPrice(promo, input.targetId, userId, manager)
        : await this.bookPrice(promo, input.targetId, manager, input.format);

    const discount = discountAmount(price, promo.type, promo.value, promo.minFinalAmount);
    const finalAmount = price - discount;

    // Nol summali chekni Payme rad etadi — ya'ni bunday buyurtmani
    // hech kim to'lay olmaydi, kod esa band bo'lib qolardi. Tekin
    // berish yo'li boshqa: adminkadan obuna sovg'a qilinadi.
    if (finalAmount <= 0) {
      throw new BadRequestException('promo.zero_final_amount');
    }

    await manager.insert(PromoRedemption, {
      promoCodeId: promo.id,
      userId,
      kind: input.kind,
      targetId: input.targetId,
      orderId: input.orderId,
      orderAmount: price,
      discountAmount: discount,
      finalAmount,
      status: PromoRedemptionStatus.PENDING,
    });

    this.logger.log(
      `Promokod band qilindi: ${promo.code} (buyurtma ${input.orderId}, ` +
        `${price} → ${finalAmount} so'm)`,
    );

    return {
      promoCodeId: promo.id,
      orderAmount: price,
      discountAmount: discount,
      finalAmount,
    };
  }

  /**
   * To'lov o'tdi: `PENDING` → `PAID`. Shu paytdan kod hisobotga
   * kiradi (`redemptionsCount`).
   *
   * Idempotent va **holat bo'yicha shartli**: takroriy webhook
   * ikkinchi marta hech narsa o'zgartirmaydi, qaytarilgan
   * (`REFUNDED`) foydalanish esa qayta `PAID` bo'lib qolmaydi.
   */
  async markPaid(
    orderId: string,
    paymentId: string | null,
    manager?: EntityManager,
  ): Promise<void> {
    await this.redemptionsRepo(manager).update(
      {
        orderId,
        // `FAILED` ham ko'tariladi: bo'shatilgan buyurtma keyin
        // baribir to'lanishi mumkin (foydalanuvchi ochiq qolgan Payme
        // sahifasiga qaytdi). Pul o'tgan — demak foydalanish haqiqiy
        // va hisobotga kirishi kerak. `REFUNDED` ataylab tashqarida.
        status: In([PromoRedemptionStatus.PENDING, PromoRedemptionStatus.FAILED]),
      },
      { status: PromoRedemptionStatus.PAID, paymentId },
    );
  }

  /**
   * Shu foydalanuvchining shu koddagi **to'lanmagan** band qilishlarini
   * bo'shatadi (`PENDING` → `FAILED`).
   *
   * Eski buyurtma keyin to'lansa yo'qotish yo'q: `markPaid` `FAILED`
   * qatorni ham `PAID` ga ko'taradi.
   */
  private async releaseUserPending(
    manager: EntityManager,
    promoCodeId: string,
    userId: string,
  ): Promise<void> {
    await manager.update(
      PromoRedemption,
      { promoCodeId, userId, status: PromoRedemptionStatus.PENDING },
      { status: PromoRedemptionStatus.FAILED },
    );
  }

  /** To'lov amalga oshmadi: `PENDING` → `FAILED`, kod yana bo'shaydi. */
  async markFailed(orderId: string, manager?: EntityManager): Promise<void> {
    await this.redemptionsRepo(manager).update(
      { orderId, status: PromoRedemptionStatus.PENDING },
      { status: PromoRedemptionStatus.FAILED },
    );
  }

  /**
   * Pul qaytarildi: `PAID` → `REFUNDED`.
   *
   * `PENDING` ham qamraladi: qaytarish faollashtirish bilan poygaga
   * tushishi mumkin (`purchase.service.ts` izohi), ya'ni chek bekor
   * qilinganda foydalanish hali `PENDING` bo'lishi mumkin.
   */
  async markRefunded(orderId: string, manager?: EntityManager): Promise<void> {
    await this.redemptionsRepo(manager).update(
      {
        orderId,
        status: In([PromoRedemptionStatus.PAID, PromoRedemptionStatus.PENDING]),
      },
      { status: PromoRedemptionStatus.REFUNDED },
    );
  }

  /** Tranzaksiya ichida chaqirilsa — o'sha `manager` ning repo'si. */
  private redemptionsRepo(manager?: EntityManager): Repository<PromoRedemption> {
    return manager ? manager.getRepository(PromoRedemption) : this.redemptionRepo;
  }

  /**
   * Kod shu foydalanuvchi uchun hozir ishlatsa bo'ladigan holatdami.
   *
   * `validate` va `reserve` da **bir xil** bo'lishi shart: aks holda
   * ilovada "kod amal qiladi" deb ko'rsatilib, to'lovda rad etilardi.
   */
  private async assertUsable(
    promo: PromoCode,
    userId: string,
    manager?: EntityManager,
  ): Promise<void> {
    // "Kodni yana ishlatish mumkinmi" degan savol adminka
    // ko'rsatadigan songa emas, **band qilinganiga** bog'liq:
    // to'lovi ketayotgan buyurtma kodni allaqachon olgan. Aks holda
    // N kishi bir vaqtda buyurtma ochib `maxRedemptions` dan oshib
    // ketardi — `maxPerUser` da ham aynan shu qoida.
    const status = promoStatus(
      { ...promo, redemptionsCount: await this.reservedCount(promo.id, manager) },
      new Date(),
    );
    if (status === PromoStatus.DISABLED) throw new BadRequestException('promo.not_active');
    if (status === PromoStatus.EXPIRED) throw new BadRequestException('promo.expired');
    if (status === PromoStatus.EXHAUSTED) throw new BadRequestException('promo.exhausted');
    if (status === PromoStatus.SCHEDULED) throw new BadRequestException('promo.not_started');

    if (promo.ownerUserId && promo.ownerUserId !== userId) {
      throw new BadRequestException('promo.not_owner');
    }

    await this.assertPerUserLimit(promo, userId, manager);
    if (promo.firstPurchaseOnly && (await this.hasPaidBefore(userId, manager))) {
      throw new BadRequestException('promo.first_purchase_only');
    }
  }

  // ──────────────────────────── Ichki ────────────────────────────

  /**
   * `PAID` foydalanishlar soni va chegirmalar yig'indisi.
   *
   * Ustun sifatida saqlanmaydi: parallel ikki to'lov bir xil eski
   * qiymatni o'qib, bittasini yo'qotardi.
   */
  private async loadCounters(ids: string[]): Promise<Map<string, PromoCounters>> {
    const counters = new Map<string, PromoCounters>();
    if (!ids.length) return counters;

    const rows: { promo_code_id: string; count: string; total: string }[] =
      await this.redemptionRepo
        .createQueryBuilder('r')
        .select('r.promo_code_id', 'promo_code_id')
        .addSelect('COUNT(*)', 'count')
        .addSelect('COALESCE(SUM(r.discount_amount), 0)', 'total')
        .where('r.promo_code_id IN (:...ids)', { ids })
        .andWhere('r.status = :status', { status: PromoRedemptionStatus.PAID })
        .groupBy('r.promo_code_id')
        .getRawMany();

    for (const row of rows) {
      counters.set(row.promo_code_id, {
        redemptionsCount: Number(row.count),
        totalDiscountAmount: Number(row.total),
      });
    }
    return counters;
  }

  /**
   * Band qilingan foydalanishlar soni: `PAID` + `PENDING`.
   *
   * Adminka ko'rsatadigan `redemptionsCount` dan **ataylab farq
   * qiladi**: u shartnoma bo'yicha faqat to'langan foydalanishlarni
   * sanaydi (§7.1), bu esa limit uchun — hali to'lanmagan buyurtma
   * ham kodni band qiladi.
   */
  private async reservedCount(promoId: string, manager?: EntityManager): Promise<number> {
    return this.redemptionsRepo(manager).count({
      where: this.reservedWhere({ promoCodeId: promoId }),
    });
  }

  /**
   * "O'rin band" sharti: to'langan qatorlar **doim**, band qilinganlar
   * esa faqat muddati ichida (`RESERVATION_TTL_MS`).
   *
   * Massiv — TypeORM uni `OR` deb o'qiydi.
   */
  private reservedWhere(base: { promoCodeId: string; userId?: string }) {
    const fresh = new Date(Date.now() - RESERVATION_TTL_MS);
    return [
      { ...base, status: PromoRedemptionStatus.PAID },
      { ...base, status: PromoRedemptionStatus.PENDING, createdAt: MoreThanOrEqual(fresh) },
    ];
  }

  /**
   * `maxPerUser` tekshiruvi.
   *
   * `PENDING` ham sanaladi: to'lovi ketayotgan buyurtma kodni
   * **band qiladi**, aks holda foydalanuvchi bir vaqtda ikki
   * buyurtma ochib limitni chetlab o'tardi.
   */
  private async assertPerUserLimit(
    promo: PromoCode,
    userId: string,
    manager?: EntityManager,
  ): Promise<void> {
    // `firstPurchaseOnly` o'zi bitta foydalanishni anglatadi, shuning
    // uchun limit berilmagan bo'lsa ham 1 ga tushadi — pastdagi izohga
    // qarang.
    const limit =
      promo.maxPerUser ?? (promo.firstPurchaseOnly ? FIRST_PURCHASE_IMPLICIT_LIMIT : null);
    if (limit === null) return;

    const used = await this.userReservations(promo.id, userId, manager);
    if (used >= limit) throw new BadRequestException('promo.per_user_limit');
  }

  /** Shu foydalanuvchi shu koddan necha marta band qilgan yoki to'lagan. */
  private async userReservations(
    promoId: string,
    userId: string,
    manager?: EntityManager,
  ): Promise<number> {
    return this.redemptionsRepo(manager).count({
      where: this.reservedWhere({ promoCodeId: promoId, userId }),
    });
  }

  /** Foydalanuvchi ilgari to'lov qilganmi (`firstPurchaseOnly`). */
  private async hasPaidBefore(userId: string, manager?: EntityManager): Promise<boolean> {
    const purchases = manager ? manager.getRepository(Purchase) : this.purchases;
    const subscriptions = manager ? manager.getRepository(UserSubscription) : this.subscriptions;

    const paidPurchases = await purchases.count({
      where: { userId, status: PurchaseStatus.PAID },
    });
    if (paidPurchases > 0) return true;

    // `source` bo'yicha filtr **majburiy**: sovg'a va mukofot
    // obunalari ham `ACTIVE`/`EXPIRED` bo'ladi va `amount` ga tarif
    // narxini yozadi (`subscriptions.service.ts` — admin sovg'asi),
    // ya'ni summa bo'yicha ajratib bo'lmaydi. Filtrsiz sovg'a
    // olgan odam birinchi xarid promokodini yo'qotardi.
    const paidSubscriptions = await subscriptions.count({
      where: {
        userId,
        source: SubscriptionSource.PAYMENT,
        status: In([
          SubscriptionStatus.ACTIVE,
          SubscriptionStatus.EXPIRED,
          SubscriptionStatus.CANCELLED,
        ]),
      },
    });
    return paidSubscriptions > 0;
  }

  /** Tarif narxi + `appliesTo`/`planIds`/`tierCodes` tekshiruvi. */
  private async planPrice(
    promo: PromoCode,
    planId: string,
    userId: string,
    manager?: EntityManager,
  ): Promise<number> {
    if (promo.appliesTo === PromoAppliesTo.BOOK) {
      throw new BadRequestException('promo.not_applicable');
    }

    const plans = manager ? manager.getRepository(SubscriptionPlan) : this.plans;
    const plan = await plans.findOne({ where: { id: planId, isActive: true } });
    if (!plan) throw new NotFoundException('promo.target_not_found');

    // `planIds` va `tierCodes` birga berilsa — **ikkalasiga mos**
    // bo'lishi kerak (§7.1, AND).
    if (promo.planIds.length && !promo.planIds.includes(plan.id)) {
      throw new BadRequestException('promo.not_applicable');
    }
    if (promo.tierCodes.length && (!plan.tier || !promo.tierCodes.includes(plan.tier))) {
      throw new BadRequestException('promo.not_applicable');
    }

    // Asos — foydalanuvchi **hozir** to'laydigan narx: kirish narxi
    // amal qilsa o'sha (159 999), promokod esa uning ustiga qo'shiladi
    // (qaror 2026-12-12). Chegara (`minFinalAmount`) shundan keyin
    // qo'llanadi. Qoida obuna servisi bilan bitta — `plan-pricing.ts`.
    return effectivePlanPrice(
      plan,
      await loadIntroEligibility(manager ?? this.dataSource.manager, userId),
      new Date(),
    );
  }

  /** Kitob narxi (format bo'yicha, B5) + `appliesTo` tekshiruvi. */
  private async bookPrice(
    promo: PromoCode,
    bookId: string,
    manager?: EntityManager,
    format: PurchaseFormat = PurchaseFormat.BOTH,
  ): Promise<number> {
    if (promo.appliesTo === PromoAppliesTo.SUBSCRIPTION) {
      throw new BadRequestException('promo.not_applicable');
    }

    const books = manager ? manager.getRepository(Book) : this.books;
    const book = await books.findOne({ where: { id: bookId }, relations: { editions: true } });
    if (!book) throw new NotFoundException('promo.target_not_found');
    const price = priceForFormat(book, format);
    // Nashrdan olingan yoki obuna/bepul kitobda narx yo'q —
    // chegirma qo'llanadigan summa ham yo'q.
    if (
      book.status !== BookStatus.PUBLISHED ||
      book.accessType !== BookAccessType.PURCHASE ||
      !price
    ) {
      throw new BadRequestException('promo.target_not_purchasable');
    }
    return price;
  }

  /** Kod bo'shligini tekshiradi (soft-delete qilinganlar hisobga olinmaydi). */
  private async assertCodeFree(code: string, exceptId: string | null): Promise<void> {
    const existing = await this.promos.findOne({
      where: exceptId ? { code, id: Not(exceptId) } : { code },
      withDeleted: false,
    });
    if (existing) throw new ConflictException('promo.code_taken');
  }

  /** Moliyaviy o'zgarish — audit jurnaliga (`commerce…` §7, Audit qatori). */
  private async recordAudit(
    actor: AuditActor | undefined,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    promo: PromoCode,
    before: unknown,
    after: unknown,
  ): Promise<void> {
    await this.audit.record({
      actorId: actor?.id ?? null,
      action,
      entityType: AUDIT_ENTITY,
      entityId: promo.id,
      entityLabel: promo.code,
      before,
      after,
      ...(actor?.context ?? {}),
    });
  }

  private assertValid(promo: PromoCode): void {
    const error = promoInputError({
      minFinalAmount: promo.minFinalAmount,
      code: promo.code,
      type: promo.type,
      value: promo.value,
      appliesTo: promo.appliesTo,
      planIds: promo.planIds,
      tierCodes: promo.tierCodes,
      validFrom: promo.validFrom,
      validUntil: promo.validUntil,
      maxRedemptions: promo.maxRedemptions,
      maxPerUser: promo.maxPerUser,
    });
    if (error) throw new BadRequestException(error);
  }

  /** DTO → entity maydonlari (standartlar bilan). */
  private fromDto(dto: CreatePromoCodeDto): PromoCode {
    return {
      code: dto.code,
      type: dto.type,
      value: Math.round(dto.value),
      appliesTo: dto.appliesTo,
      planIds: dto.planIds ?? [],
      tierCodes: dto.tierCodes ?? [],
      validFrom: dto.validFrom ? new Date(dto.validFrom) : null,
      validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
      maxRedemptions: dto.maxRedemptions ?? null,
      maxPerUser: dto.maxPerUser ?? null,
      minFinalAmount: dto.minFinalAmount ?? null,
      firstPurchaseOnly: dto.firstPurchaseOnly ?? false,
      ownerUserId: dto.ownerUserId ?? null,
      source: dto.source ?? PromoSource.MANUAL,
      note: dto.note ?? null,
      isActive: dto.isActive ?? true,
    } as PromoCode;
  }

  /** Entity → DTO kirishi: PATCH'da berilmagan maydonlar saqlanadi. */
  private toInput(promo: PromoCode): CreatePromoCodeDto {
    return {
      code: promo.code,
      type: promo.type,
      value: promo.value,
      appliesTo: promo.appliesTo,
      planIds: promo.planIds,
      tierCodes: promo.tierCodes,
      validFrom: promo.validFrom ? promo.validFrom.toISOString() : null,
      validUntil: promo.validUntil ? promo.validUntil.toISOString() : null,
      maxRedemptions: promo.maxRedemptions,
      maxPerUser: promo.maxPerUser,
      minFinalAmount: promo.minFinalAmount,
      firstPurchaseOnly: promo.firstPurchaseOnly,
      ownerUserId: promo.ownerUserId,
      source: promo.source,
      note: promo.note,
      isActive: promo.isActive,
    };
  }

  private toDto(promo: PromoCode, counters: PromoCounters, now: Date): PromoCodeDto {
    return {
      id: promo.id,
      code: promo.code,
      type: promo.type,
      value: promo.value,
      appliesTo: promo.appliesTo,
      planIds: promo.planIds,
      tierCodes: promo.tierCodes,
      validFrom: promo.validFrom,
      validUntil: promo.validUntil,
      maxRedemptions: promo.maxRedemptions,
      maxPerUser: promo.maxPerUser,
      minFinalAmount: promo.minFinalAmount,
      firstPurchaseOnly: promo.firstPurchaseOnly,
      ownerUserId: promo.ownerUserId,
      source: promo.source,
      note: promo.note,
      isActive: promo.isActive,
      redemptionsCount: counters.redemptionsCount,
      totalDiscountAmount: counters.totalDiscountAmount,
      status: promoStatus({ ...promo, redemptionsCount: counters.redemptionsCount }, now),
      createdAt: promo.createdAt,
      updatedAt: promo.updatedAt,
    };
  }

  /** Foydalanuvchilar — o'chirilganlari ham (tarix yo'qolmasin). */
  private async loadUsers(ids: string[]): Promise<Map<string, User>> {
    const unique = [...new Set(ids)];
    if (!unique.length) return new Map();

    const rows = await this.users.find({
      where: { id: In(unique) },
      select: ['id', 'fullName', 'phone'],
      withDeleted: true,
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  /**
   * Chegirma qo'llangan tarif/kitob nomi (§7.4).
   *
   * `targetId` FK emas: tarif yoki kitob o'chirilsa foydalanish
   * tarixi yo'qolmasligi kerak. Shuning uchun topilmasa `null`.
   */
  private async loadTargetTitles(
    rows: PromoRedemption[],
  ): Promise<Map<string, LocalizedText | string>> {
    const titles = new Map<string, LocalizedText | string>();

    const planIds = unique(rows, PromoRedemptionKind.SUBSCRIPTION);
    const bookIds = unique(rows, PromoRedemptionKind.BOOK);

    const [plans, books] = await Promise.all([
      planIds.length
        ? this.plans.find({ where: { id: In(planIds) }, withDeleted: true })
        : Promise.resolve([]),
      bookIds.length
        ? this.books.find({
            where: { id: In(bookIds) },
            select: ['id', 'title'],
            withDeleted: true,
          })
        : Promise.resolve([]),
    ]);

    for (const plan of plans) titles.set(plan.id, plan.name);
    for (const book of books) titles.set(book.id, book.title);
    return titles;
  }

  private toRedemptionDto(
    row: PromoRedemption,
    users: Map<string, User>,
    titles: Map<string, LocalizedText | string>,
  ): PromoRedemptionDto {
    const user = users.get(row.userId);

    return {
      id: row.id,
      userId: row.userId,
      userName: user?.fullName ?? null,
      userPhone: maskPhone(user?.phone ?? null),
      kind: row.kind,
      targetTitle: row.targetId ? (titles.get(row.targetId) ?? null) : null,
      orderAmount: row.orderAmount,
      discountAmount: row.discountAmount,
      finalAmount: row.finalAmount,
      status: row.status,
      paymentId: row.paymentId,
      redeemedAt: row.createdAt,
    };
  }
}

/** Berilgan turdagi qatorlarning noyob `targetId` lari. */
function unique(rows: PromoRedemption[], kind: PromoRedemptionKind): string[] {
  return [
    ...new Set(
      rows.filter((row) => row.kind === kind && row.targetId).map((row) => row.targetId as string),
    ),
  ];
}

/**
 * Telefonni masklaydi (§7.4): `+998 •• ••• •• 47`.
 *
 * Operator ro'yxatda to'liq raqamni ko'rishi shart emas —
 * foydalanuvchini tanish uchun oxirgi ikki raqam yetarli.
 */
function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '•••';
  return `+${digits.slice(0, 3)} •• ••• •• ${digits.slice(-2)}`;
}
