import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResult } from '@common/dto';
import { LocalizedText } from '@common/localization';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { RewardStatus, UserReward } from '@modules/gamification/user-reward.entity';
import {
  Fulfillment,
  FulfillmentEvent,
  FulfillmentKind,
  FulfillmentSource,
  FulfillmentStatus,
  ShippingInfo,
} from './fulfillment.entity';
import {
  SHIPPING_EDITABLE,
  SHIPPING_REQUIRED,
  canTransition,
  needsReason,
  validateShipping,
} from './fulfillment-status';
import { RegionsService } from '@modules/settings/regions.service';
import {
  FulfillmentFilterDto,
  FulfillmentPatchDto,
  FulfillmentStatusDto,
} from './dto/fulfillment.dto';

const AUDIT = {
  STATUS: 'FULFILLMENT_STATUS',
  UPDATE: 'FULFILLMENT_UPDATE',
  RETRY: 'FULFILLMENT_RETRY',
} as const;

const AUDIT_ENTITY = 'FULFILLMENT';

/** Bir yurishda navbatga qo'shiladigan eng ko'p element. */
const SCAN_BATCH = 200;

/** Skaner topadigan xom qator. */
interface PendingRewardRow {
  id: string;
  user_id: string;
  type: string;
  payload: { title?: unknown; params?: Record<string, unknown> } | null;
  source: string;
  count: number | null;
  scope: string | null;
  period: string | null;
  period_key: string | null;
  rank: number | null;
}

type Context = Pick<AuditRecord, 'ip' | 'userAgent'>;

/** Navbatga yangi element qo'shish uchun kerak bo'ladigan ma'lumot. */
export interface EnqueueInput {
  rewardId: string | null;
  userId: string;
  kind: FulfillmentKind;
  source: FulfillmentSource;
  sourceLabel: string;
  itemTitle: LocalizedText;
  quantity?: number;
  rewardType: string;
  requiresAddress?: boolean;
  status?: FulfillmentStatus;
  failureReason?: string | null;
  note?: string | null;
}

/**
 * Operator navbati (social.md §9).
 *
 * Navbat **FIFO**: eng eski element birinchi. Har holat
 * o'zgarishi `history` ga va audit jurnaliga yoziladi — jismoniy
 * sovg'a yo'lda yo'qolsa, kim qachon nima qilgani tiklanishi
 * kerak.
 */
@Injectable()
export class FulfillmentService {
  private readonly logger = new Logger(FulfillmentService.name);

  constructor(
    @InjectRepository(Fulfillment)
    private readonly fulfillments: Repository<Fulfillment>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly regions: RegionsService,
  ) {}

  /**
   * Navbatga qo'shadi (idempotent).
   *
   * Chaqiruvchining tranzaksiyasida ishlaydi: sovg'a inventarga
   * yozilib, navbatga tushmay qolsa, operator uni hech qachon
   * ko'rmasdi.
   */
  async enqueue(em: EntityManager, input: EnqueueInput): Promise<number> {
    const status = input.status ?? FulfillmentStatus.PENDING_FULFILLMENT;
    const event: FulfillmentEvent = {
      status,
      at: new Date().toISOString(),
      by: null,
      note: input.note ?? null,
    };

    const inserted = await em
      .createQueryBuilder()
      .insert()
      .into(Fulfillment)
      .values({
        rewardId: input.rewardId,
        userId: input.userId,
        kind: input.kind,
        source: input.source,
        sourceLabel: input.sourceLabel.slice(0, 200),
        itemTitle: input.itemTitle,
        quantity: input.quantity ?? 1,
        rewardType: input.rewardType,
        requiresAddress: input.requiresAddress ?? true,
        status,
        failureReason: input.failureReason ?? null,
        history: [event],
      })
      .orIgnore()
      .returning('id')
      .execute();

    // Haqiqatan yozilganlar sanaladi: `orIgnore` takrorni
    // jimgina o'tkazib yuboradi, jurnalda esa "qo'shildi" deb
    // turardi.
    const written = inserted.raw as unknown[];
    return Array.isArray(written) ? written.length : 0;
  }

  /**
   * Inventarga tushgan, lekin navbatda yo'q sovg'alarni oladi.
   *
   * **Skaner, chaqiruv emas.** Jismoniy sovg'a ikki joydan
   * keladi: reyting sovrini (ijtimoiy modul) va sovg'alar yo'li
   * (gamifikatsiya). Ikkinchisidan to'g'ridan-to'g'ri chaqirish
   * gamifikatsiyani ijtimoiy modulga bog'lab qo'yardi —
   * bog'liqlik esa bir tomonlama bo'lishi kerak. Skaner
   * ikkalasini ham qamraydi va unikal indeks tufayli
   * idempotent.
   */
  async scanPending(): Promise<number> {
    const rows: PendingRewardRow[] = await this.fulfillments.query(
      `SELECT r.id, r.user_id, r.type, r.payload, r.source, r.count,
              a.scope, a.period, a.period_key, a.rank
         FROM user_rewards r
         -- Kast CASE ichida: LIKE ni alohida shart qilib qo'yish
         -- yetmaydi, chunki rejalashtiruvchi shartlarni qayta
         -- tartiblab, PRIZE: bo'lmagan kalitni ham uuid ga
         -- o'girishga urinardi va butun skaner
         -- "invalid input syntax for type uuid" bilan yiqilardi.
         -- CASE esa kerak bo'lmagan ifodani hisoblamaydi.
         LEFT JOIN leaderboard_awards a
           ON a.id = CASE
                       WHEN r.idempotency_key ~
                            '^PRIZE:[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}:'
                       THEN split_part(r.idempotency_key, ':', 2)::uuid
                     END
        WHERE r.status = 'PENDING_FULFILLMENT'
          AND r.deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM fulfillments f WHERE f.reward_id = r.id)
        ORDER BY r.created_at
        LIMIT $1`,
      [SCAN_BATCH],
    );
    if (!rows.length) return 0;

    let added = 0;
    for (const row of rows) {
      try {
        added += await this.enqueue(this.fulfillments.manager, {
          rewardId: row.id,
          userId: row.user_id,
          kind: FulfillmentKind.PHYSICAL,
          source: sourceOf(row.source),
          sourceLabel: labelOf(row),
          itemTitle: (row.payload?.title as LocalizedText) ?? { uz: "Sovg'a" },
          quantity: row.count ?? 1,
          rewardType: row.type,
          requiresAddress: row.payload?.params?.requiresAddress !== false,
          note: 'Inventarga tushdi',
        });
      } catch (error) {
        // Bittasi tushmasa qolganlari navbatga kirsin.
        this.logger.error(`Navbatga qo'shilmadi: ${row.id}`, error as Error);
      }
    }

    if (added > 0) {
      this.logger.log(`Yetkazib berish navbatiga ${added} ta element qo'shildi.`);
    }
    return added;
  }

  /** `GET /admin/fulfillments` (§9.3) — FIFO. */
  async paginate(filter: FulfillmentFilterDto): Promise<PaginatedResult<unknown>> {
    const qb = this.fulfillments
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.user', 'u')
      .orderBy('f.createdAt', 'ASC')
      .skip(filter.skip)
      .take(filter.limit);

    if (filter.status?.length) {
      qb.andWhere('f.status IN (:...statuses)', { statuses: filter.status });
    }
    if (filter.source) qb.andWhere('f.source = :source', { source: filter.source });
    if (filter.kind) qb.andWhere('f.kind = :kind', { kind: filter.kind });

    if (filter.search) {
      const search = `%${filter.search.trim()}%`;
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('u.fullName ILIKE :search', { search })
            .orWhere('u.phone ILIKE :search', { search })
            .orWhere(`f.shipping->>'phone' ILIKE :search`, { search })
            .orWhere('f.trackingNumber ILIKE :search', { search })
            // JSONB ga murojaatda **ustun nomi** kerak: TypeORM
            // xom ifodani taxallusga aylantirmaydi va `f.itemTitle`
            // `f.itemtitle` bo'lib ketardi.
            .orWhere(`f.item_title->>'uz' ILIKE :search`, { search });
        }),
      );
    }

    const [rows, total] = await qb.getManyAndCount();
    return new PaginatedResult(rows.map(toDto), total, filter.page, filter.limit);
  }

  /** Tanlanishi mumkin bo'lgan viloyat kodlari (`regions` sozlamasi). */
  private async selectableRegionCodes(): Promise<ReadonlySet<string>> {
    return new Set((await this.regions.selectable()).map((region) => region.code));
  }

  /**
   * `regionName` ni **o'sha paytdagi** nom bilan to'ldiradi
   * (snapshot).
   *
   * Panel va ilova faqat kodni yuboradi. Nom yozuvda saqlanadi,
   * chunki sozlamadagi nom keyin o'zgartirilsa (imlo tuzatish,
   * qayta nomlash) eski manzil o'zgarmasligi kerak — pochta
   * yorlig'i allaqachon chop etilgan bo'lishi mumkin.
   */
  private async withRegionName(
    shipping: ShippingInfo | null | undefined,
  ): Promise<ShippingInfo | null> {
    if (!shipping) return null;

    const region = await this.regions.find(shipping.regionCode);
    return {
      ...shipping,
      regionCode: region?.code ?? shipping.regionCode ?? null,
      // Noma'lum kod validatsiyadan o'tmaydi; `requiresAddress:
      // false` da esa kod umuman bo'lmasligi mumkin.
      regionName: region ? this.regions.snapshotName(region) : (shipping.regionName ?? null),
    };
  }

  /** `POST /admin/fulfillments/:id/status` (§9.4). */
  async setStatus(
    id: string,
    adminId: string,
    dto: FulfillmentStatusDto,
    context: Context = {},
  ): Promise<unknown> {
    // Ro'yxat tranzaksiyadan **tashqarida** o'qiladi: qulf ostida
    // ikkinchi so'rov yuborish loyihada allaqachon tuzoq bo'lgan
    // (ikkinchi ulanish kutib qolardi).
    const regionCodes = await this.selectableRegionCodes();
    const updated = await this.dataSource.transaction(async (em) => {
      const row = await this.lock(em, id);

      if (!canTransition(row.status, dto.status)) {
        // Kalit + tafsilot: panel tarjimani oladi, operator esa
        // qaysi o'tish rad etilganini ko'radi.
        throw new BadRequestException({
          message: 'social.fulfillment_transition_not_allowed',
          transition: `${row.status} → ${dto.status}`,
        });
      }
      if (needsReason(dto.status) && (dto.reason ?? '').trim().length < 5) {
        throw new BadRequestException('social.fulfillment_reason_required');
      }

      // Manzil **faqat** tahrirlanadigan holatlarda o'zgaradi —
      // `patch` bilan bitta qoida. Aks holda `DELIVERED` ga
      // o'tish paytida manzilni almashtirib, hech qanday iz
      // qoldirmaslik mumkin edi.
      if (dto.shipping && !SHIPPING_EDITABLE.includes(row.status)) {
        throw new BadRequestException('social.fulfillment_shipping_locked');
      }

      const shipping = (dto.shipping as ShippingInfo | undefined) ?? row.shipping;

      // Tovar omborni tark etadigan **har** holatda manzil
      // to'liq bo'lishi shart. Navbat yozuvi skaner tomonidan
      // `PENDING_FULFILLMENT` holatida yaratiladi, ya'ni "unga
      // o'tish" hech qachon bo'lmaydi — tekshiruv faqat o'tishga
      // bog'langanda tovar manzilsiz jo'natilib ketardi.
      if (SHIPPING_REQUIRED.includes(dto.status)) {
        const errors = validateShipping(shipping, row.requiresAddress, regionCodes);
        if (errors.length) {
          throw new BadRequestException(errors);
        }
      }

      const before = {
        status: row.status,
        trackingNumber: row.trackingNumber,
        ...(dto.shipping ? { shipping: row.shipping } : {}),
      };
      const event: FulfillmentEvent = {
        status: dto.status,
        at: new Date().toISOString(),
        by: adminId,
        note: dto.note ?? dto.reason ?? null,
      };

      await em.update(
        Fulfillment,
        { id, status: row.status },
        {
          status: dto.status,
          // Snapshot **faqat yangi manzil kelganda** qayta
          // hisoblanadi. Har holat o'zgarishida hisoblansa,
          // "Farg'ona" deb yozilgan manzil keyingi
          // `SHIPPED → DELIVERED` da sozlamadagi joriy nomga
          // almashib, chop etilgan yorliqdan farq qilib ketardi.
          shipping: dto.shipping ? await this.withRegionName(shipping) : (shipping ?? null),
          trackingNumber: dto.trackingNumber ?? row.trackingNumber,
          carrier: dto.carrier ?? row.carrier,
          // Qayta berilgan raqamli sovg'ada eski xato qolmasin.
          failureReason: dto.status === FulfillmentStatus.DELIVERED ? null : row.failureReason,
          history: [...(row.history ?? []), event],
        },
      );

      await this.syncReward(em, row, dto.status);
      return {
        before,
        after: {
          status: dto.status,
          trackingNumber: dto.trackingNumber,
          // Manzil o'zgargan bo'lsa jurnalda ko'rinadi: tovar
          // qayerga ketganining yozuvi yo'qolmasin.
          ...(dto.shipping ? { shipping: dto.shipping } : {}),
        },
      };
    });

    await this.audit.record({
      actorId: adminId,
      action: AUDIT.STATUS,
      entityType: AUDIT_ENTITY,
      entityId: id,
      before: updated.before,
      after: updated.after,
      reason: dto.reason ?? null,
      ...context,
    });

    return this.one(id);
  }

  /** `PATCH /admin/fulfillments/:id` (§9.5) — holat o'zgarmaydi. */
  async patch(
    id: string,
    adminId: string,
    dto: FulfillmentPatchDto,
    context: Context = {},
  ): Promise<unknown> {
    const regionCodes = await this.selectableRegionCodes();

    const { snapshot, changes } = await this.dataSource.transaction(async (em) => {
      const row = await this.lock(em, id);

      // `null` ham **tahrir**: `if (dto.shipping)` bo'lsa
      // `{"shipping": null}` tekshiruvlardan o'tib, yetkazilgan
      // jo'natmaning manzilini o'chirib yuborardi.
      if (dto.shipping !== undefined) {
        if (!SHIPPING_EDITABLE.includes(row.status)) {
          throw new BadRequestException('social.fulfillment_shipping_locked');
        }
        const errors = validateShipping(
          dto.shipping as ShippingInfo | null,
          row.requiresAddress,
          regionCodes,
        );
        if (errors.length) {
          throw new BadRequestException(errors);
        }
      }

      const changes = pickDefined(dto) as Record<string, unknown>;
      if (changes.shipping !== undefined) {
        changes.shipping = await this.withRegionName(changes.shipping as ShippingInfo | null);
      }
      if (!Object.keys(changes).length) {
        // Aks holda TypeORM `UpdateValuesMissingError` bilan
        // yiqilib, operator 400 o'rniga 500 ko'rardi.
        throw new BadRequestException('social.fulfillment_nothing_to_update');
      }

      const snapshot = {
        shipping: row.shipping,
        operatorNote: row.operatorNote,
        trackingNumber: row.trackingNumber,
        carrier: row.carrier,
      };

      await em.update(Fulfillment, { id }, changes);
      return { snapshot, changes };
    });

    await this.audit.record({
      actorId: adminId,
      action: AUDIT.UPDATE,
      entityType: AUDIT_ENTITY,
      entityId: id,
      before: snapshot,
      after: changes,
      ...context,
    });

    return this.one(id);
  }

  /**
   * `POST /admin/fulfillments/:id/retry` (§9.6).
   *
   * Faqat raqamli va xato bilan tugagan element. Hozircha
   * qayta berish yo'li yo'q (obuna va promokod sovrinlari
   * `claim` orqali beriladi), shuning uchun amal **halol**
   * xato qaytaradi: "qayta urinib bo'lmadi" degan yolg'on
   * `DELIVERED` dan ko'ra operator uchun foydaliroq.
   */
  async retry(id: string, adminId: string, context: Context = {}): Promise<unknown> {
    const row = await this.fulfillments.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException('social.fulfillment_not_found');
    }
    if (row.kind !== FulfillmentKind.DIGITAL || row.status !== FulfillmentStatus.FAILED) {
      throw new BadRequestException('social.fulfillment_retry_not_allowed');
    }

    await this.audit.record({
      actorId: adminId,
      action: AUDIT.RETRY,
      entityType: AUDIT_ENTITY,
      entityId: id,
      before: { status: row.status, failureReason: row.failureReason },
      after: { status: row.status },
      ...context,
    });

    throw new BadRequestException('social.fulfillment_retry_unavailable');
  }

  /**
   * Inventar holatini navbat bilan moslaydi.
   *
   * Foydalanuvchi `GET /me/rewards` da holatni ko'radi: sovg'a
   * yetkazilgandan keyin u "kutilmoqda" bo'lib qolmasligi kerak.
   */
  private async syncReward(
    em: EntityManager,
    row: Fulfillment,
    status: FulfillmentStatus,
  ): Promise<void> {
    if (!row.rewardId) return;

    const mapped =
      status === FulfillmentStatus.DELIVERED
        ? RewardStatus.CLAIMED
        : status === FulfillmentStatus.CANCELLED
          ? RewardStatus.EXPIRED
          : null;
    if (!mapped) return;

    await em.update(UserReward, { id: row.rewardId }, { status: mapped });
  }

  private async lock(em: EntityManager, id: string): Promise<Fulfillment> {
    const row = await em.findOne(Fulfillment, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) {
      throw new NotFoundException('social.fulfillment_not_found');
    }
    return row;
  }

  private async one(id: string): Promise<unknown> {
    const row = await this.fulfillments.findOne({ where: { id }, relations: { user: true } });
    return row ? toDto(row) : null;
  }
}

/** `undefined` maydonlar yangilanishga kirmaydi (`null` — kiradi). */
function pickDefined(dto: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined));
}

function toDto(row: Fulfillment) {
  return {
    id: row.id,
    kind: row.kind,
    source: row.source,
    sourceLabel: row.sourceLabel,
    user: {
      id: row.userId,
      fullName: row.user?.fullName ?? null,
      phone: row.user?.phone ?? null,
    },
    item: {
      title: row.itemTitle,
      quantity: row.quantity,
      rewardType: row.rewardType,
      requiresAddress: row.requiresAddress,
    },
    status: row.status,
    shipping: row.shipping,
    trackingNumber: row.trackingNumber,
    carrier: row.carrier,
    operatorNote: row.operatorNote,
    failureReason: row.failureReason,
    claimDeadline: row.claimDeadline,
    history: row.history ?? [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Operator ro'yxatidagi sarlavha.
 *
 * Sovrin uchun davr va o'rin ko'rsatiladi — operator qaysi
 * g'olibga nima jo'natayotganini ro'yxatning o'zidan ko'rishi
 * kerak.
 */
function labelOf(row: PendingRewardRow): string {
  if (row.scope && row.period && row.period_key) {
    const scope = row.scope === 'GLOBAL' ? 'Global' : "Do'stlar";
    const period = { WEEK: 'Hafta', MONTH: 'Oy', YEAR: 'Yil' }[row.period] ?? row.period;
    return `${scope} · ${period} · ${row.period_key} · ${row.rank}-o'rin`;
  }
  return SOURCE_LABELS[sourceOf(row.source)];
}

const SOURCE_LABELS: Readonly<Record<FulfillmentSource, string>> = {
  [FulfillmentSource.PRIZE]: 'Reyting sovrini',
  [FulfillmentSource.ROAD]: "Sovg'alar yo'li",
  [FulfillmentSource.STREAK]: "Seriya sovg'asi",
  [FulfillmentSource.GIFT_BOX]: "Sovg'a qutisi",
  [FulfillmentSource.LEVEL_UP]: "Daraja sovg'asi",
  [FulfillmentSource.ADMIN]: 'Admin bergan',
};

/**
 * Inventar manbasini navbat manbasiga o'giradi.
 *
 * `UserReward.source` oltita qiymatga ega va jismoniy sovg'a
 * ularning deyarli hammasidan kelishi mumkin. Hammasini `ROAD`
 * deb yozish operatorning manba filtrini va qator sarlavhasini
 * yolg'onga aylantirardi.
 */
function sourceOf(raw: string): FulfillmentSource {
  return (Object.values(FulfillmentSource) as string[]).includes(raw)
    ? (raw as FulfillmentSource)
    : FulfillmentSource.ROAD;
}
