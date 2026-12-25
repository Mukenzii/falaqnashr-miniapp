import { paidGiftsQuery } from '@modules/gifts/gift-revenue';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BaseService } from '@common/services/base.service';
import { PaginatedResult } from '@common/dto';
import { Role } from '@common/enums';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { Purchase } from '@modules/purchase/purchase.entity';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { SubscriptionSource } from '@modules/subscriptions/subscription-source.enum';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { User } from '@modules/users/entities/user.entity';
import {
  AdminTrafficSourceFilterDto,
  CreateTrafficSourceDto,
  TrafficSourceCounters,
  TrafficSourceDto,
  UpdateTrafficSourceDto,
} from './dto/traffic-source.dto';
import { TrafficSource } from './traffic-source.entity';
import { isReservedSourceCode } from './traffic-source.rules';

/** Audit jurnalidagi obyekt turi. */
const AUDIT_ENTITY = 'TRAFFIC_SOURCE';

/**
 * Tushumga kiradigan obuna holatlari — `admin.service.ts` bilan
 * **bir xil** bo'lishi shart: ikki hisobot bitta pulni boshqacha
 * sanasa, adminka o'ziga qarama-qarshi bo'lardi.
 */
const PAID_SUB_STATUSES = [SubscriptionStatus.ACTIVE, SubscriptionStatus.EXPIRED];

const ZERO_COUNTERS: TrafficSourceCounters = {
  usersCount: 0,
  payingUsersCount: 0,
  revenueSom: 0,
};

/**
 * Trafik manbalari (`commerce-notifications-support.md` §11).
 *
 * Ko'rsatkichlar **saqlanmaydi**, har so'rovda hisoblanadi: qiymat
 * foydalanuvchi, xarid va obuna jadvallaridan kelib chiqadi va
 * ularning har biri mustaqil o'zgaradi (to'lov qaytarildi, akkaunt
 * o'chirildi) — saqlangan hisoblagich darhol haqiqatdan ajralardi.
 * Promokod hisoblagichlari ham shu sababdan hisoblanadigan
 * (`promo-codes.service.ts`).
 */
@Injectable()
export class TrafficSourcesService extends BaseService<TrafficSource> {
  private readonly logger = new Logger(TrafficSourcesService.name);

  /** Havola asosi: `/ochish` sahifasi (QR-DEEPLINK-SPEC.md). */
  private readonly linkBase: string;

  constructor(
    @InjectRepository(TrafficSource)
    private readonly sources: Repository<TrafficSource>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Purchase)
    private readonly purchases: Repository<Purchase>,
    @InjectRepository(UserSubscription)
    private readonly subscriptions: Repository<UserSubscription>,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    super(sources, 'traffic_source');
    const siteUrl = config.get<string>('app.siteUrl') ?? 'https://falaqnashr.uz';
    this.linkBase = `${siteUrl.replace(/\/+$/, '')}/ochish`;
  }

  /**
   * Ulashish uchun havola.
   *
   * `manba` — ilova o'qiydigan maydon, `utm_source` esa Meta va
   * Google Analytics uchun: ikkisi birga berilganda marketing
   * vositalarini ham, ilovani ham o'zgartirish kerak emas.
   */
  buildLink(code: string): string {
    const q = encodeURIComponent(code);
    return `${this.linkBase}?manba=${q}&utm_source=${q}`;
  }

  async list(filter: AdminTrafficSourceFilterDto): Promise<PaginatedResult<TrafficSourceDto>> {
    const qb = this.sources.createQueryBuilder('s');

    if (filter.search) {
      const q = `%${filter.search.trim().toLowerCase()}%`;
      qb.andWhere(
        "(LOWER(s.code) LIKE :q OR LOWER(s.name) LIKE :q OR LOWER(COALESCE(s.note, '')) LIKE :q)",
        { q },
      );
    }
    if (filter.isActive !== undefined) {
      qb.andWhere('s.isActive = :isActive', { isActive: filter.isActive });
    }

    const [items, total] = await qb
      .orderBy('s.createdAt', 'DESC')
      .skip(filter.skip)
      .take(filter.limit)
      .getManyAndCount();

    const counters = await this.countersFor(items.map((s) => s.code));

    return new PaginatedResult(
      items.map((s) =>
        TrafficSourceDto.from(s, this.buildLink(s.code), counters[s.code] ?? ZERO_COUNTERS),
      ),
      total,
      filter.page,
      filter.limit,
    );
  }

  async getOne(id: string): Promise<TrafficSourceDto> {
    const source = await this.findById(id);
    const counters = await this.countersFor([source.code]);
    return TrafficSourceDto.from(
      source,
      this.buildLink(source.code),
      counters[source.code] ?? ZERO_COUNTERS,
    );
  }

  /**
   * Kod bo'yicha faol kampaniya — ilova deep link'ni ochganda
   * (`GET /traffic-sources/:code`). O'chirilgan yoki yo'q kampaniya
   * uchun `null`: ilova shunchaki promokodni taklif qilmaydi, lekin
   * manba baribir yoziladi.
   */
  async activeByCode(code: string): Promise<TrafficSource | null> {
    return this.sources.findOne({ where: { code, isActive: true } });
  }

  async createSource(dto: CreateTrafficSourceDto, adminId: string): Promise<TrafficSourceDto> {
    await this.assertCodeFree(dto.code);

    const created = await this.sources.save(
      this.sources.create({
        code: dto.code,
        name: dto.name,
        promoCodeId: dto.promoCodeId ?? null,
        note: dto.note ?? null,
        isActive: dto.isActive ?? true,
      }),
    );

    await this.writeAudit(adminId, 'CREATE', created, null, {
      code: created.code,
      name: created.name,
      promoCodeId: created.promoCodeId,
      isActive: created.isActive,
    });
    this.logger.log(`Trafik manbasi yaratildi: ${created.code}`);

    return TrafficSourceDto.from(created, this.buildLink(created.code), ZERO_COUNTERS);
  }

  async updateSource(
    id: string,
    dto: UpdateTrafficSourceDto,
    adminId: string,
  ): Promise<TrafficSourceDto> {
    const source = await this.findById(id);
    const before = { code: source.code, name: source.name, isActive: source.isActive };

    // `null` majburiy ustunlarda "o'zgarish yo'q" deb olinadi:
    // `PartialType` `@IsOptional` qo'yadi va u `null` ni ham
    // o'tkazadi — aks holda baza NOT NULL xatosi bilan 500 qaytarardi.
    if (dto.code != null && dto.code !== source.code) {
      // Kodni o'zgartirish **tarixni uzadi**: eski havola allaqachon
      // ulashilgan va undan kelgan foydalanuvchilarda eski kod
      // yozilgan. Shuning uchun faqat hali hech kim kelmagan
      // kampaniyada ruxsat beriladi.
      const { usersCount } = (await this.countersFor([source.code]))[source.code] ?? ZERO_COUNTERS;
      if (usersCount > 0) {
        throw new BadRequestException('traffic.code_in_use');
      }
      await this.assertCodeFree(dto.code);
      source.code = dto.code;
    }
    if (dto.name != null) source.name = dto.name;
    if (dto.promoCodeId !== undefined) source.promoCodeId = dto.promoCodeId ?? null;
    if (dto.note !== undefined) source.note = dto.note ?? null;
    if (dto.isActive != null) source.isActive = dto.isActive;

    const saved = await this.sources.save(source);

    await this.writeAudit(adminId, 'UPDATE', saved, before, {
      code: saved.code,
      name: saved.name,
      isActive: saved.isActive,
    });

    const counters = await this.countersFor([saved.code]);
    return TrafficSourceDto.from(
      saved,
      this.buildLink(saved.code),
      counters[saved.code] ?? ZERO_COUNTERS,
    );
  }

  async removeSource(id: string, adminId: string): Promise<void> {
    const source = await this.findById(id);
    await this.sources.softRemove(source);

    await this.writeAudit(
      adminId,
      'DELETE',
      source,
      { code: source.code, name: source.name },
      null,
    );
  }

  private async assertCodeFree(code: string): Promise<void> {
    if (isReservedSourceCode(code)) {
      throw new BadRequestException('traffic.invalid_code');
    }

    // `withDeleted` — **o'chirilgan** kampaniyaning kodi ham band.
    // Foydalanuvchida faqat kod yozilgan (FK yo'q), ya'ni eski kodni
    // qayta ishlatgan yangi kampaniya darhol eskisining
    // foydalanuvchilari va tushumini o'ziniki qilib ko'rsatardi.
    const existing = await this.sources.findOne({ where: { code }, withDeleted: true });
    if (existing) {
      throw new BadRequestException('traffic.code_taken');
    }
  }

  /**
   * Kodlar bo'yicha ko'rsatkichlar — har ko'rsatkich uchun **bitta**
   * so'rov, kampaniyalar soniga bog'liq emas (N+1 yo'q).
   *
   * `withDeleted()` hamma joyda: `admin.service.ts` tushumni shunday
   * hisoblaydi va ikki hisobot bitta pulni boshqacha sanamasligi
   * kerak. Akkauntini o'chirgan odam ham shu kampaniyadan kelgan va
   * to'lagan — bu tarix.
   */
  private async countersFor(codes: string[]): Promise<Record<string, TrafficSourceCounters>> {
    if (codes.length === 0) return {};

    const result: Record<string, TrafficSourceCounters> = {};
    for (const code of codes) {
      result[code] = { ...ZERO_COUNTERS };
    }

    // Ro'yxatdan o'tganlar. Faqat oddiy USER — adminka hisobotlarida
    // hamma yerda shu qoida.
    const userRows = await this.users
      .createQueryBuilder('u')
      .withDeleted()
      .select('u.sourceCode', 'code')
      .addSelect('COUNT(*)', 'count')
      .where('u.sourceCode IN (:...codes)', { codes })
      .andWhere('u.role = :role', { role: Role.USER })
      .groupBy('u.sourceCode')
      .getRawMany<{ code: string; count: string }>();

    for (const row of userRows) {
      if (result[row.code]) result[row.code].usersCount = Number(row.count);
    }

    const purchaseRevenue = await this.purchases
      .createQueryBuilder('p')
      .withDeleted()
      .innerJoin(User, 'u', 'u.id = p.userId')
      .select('u.sourceCode', 'code')
      .addSelect('COALESCE(SUM(p.amount), 0)', 'revenue')
      .where('u.sourceCode IN (:...codes)', { codes })
      .andWhere('p.status = :paid', { paid: PurchaseStatus.PAID })
      .groupBy('u.sourceCode')
      .getRawMany<{ code: string; revenue: string }>();

    // Obunalar: sovg'a va sovrin chiqariladi (`source = PAYMENT`),
    // qaytarilgani ham (`CANCELLED`) — `admin.service.ts` qoidasi.
    const subRevenue = await this.paidSubscriptions(codes)
      .select('u.sourceCode', 'code')
      .addSelect('COALESCE(SUM(s.amount), 0)', 'revenue')
      .groupBy('u.sourceCode')
      .getRawMany<{ code: string; revenue: string }>();

    // Sovg'a obunasi (B13) — xaridorning manbasiga.
    const giftRevenue = await this.paidGifts(codes)
      .select('u.sourceCode', 'code')
      .addSelect('COALESCE(SUM(g.amount), 0)', 'revenue')
      .groupBy('u.sourceCode')
      .getRawMany<{ code: string; revenue: string }>();

    for (const row of [...purchaseRevenue, ...subRevenue, ...giftRevenue]) {
      const target = result[row.code];
      if (target) target.revenueSom += parseInt(row.revenue ?? '0', 10);
    }

    // To'lov qilganlar — **odamlar**, to'lovlar emas. Kitob ham, obuna
    // ham olgan odam bir marta sanalishi kerak, shuning uchun ikki
    // manbadan (kod, foydalanuvchi) juftlari olinib, to'plamda
    // birlashtiriladi. Juftlar soni to'lovchi odamlar soni bilan
    // chegaralangan — xotiraga og'ir emas.
    const purchasePayers = await this.purchases
      .createQueryBuilder('p')
      .withDeleted()
      .innerJoin(User, 'u', 'u.id = p.userId')
      .select('u.sourceCode', 'code')
      .addSelect('p.userId', 'userId')
      .distinct(true)
      .where('u.sourceCode IN (:...codes)', { codes })
      .andWhere('p.status = :paid', { paid: PurchaseStatus.PAID })
      .getRawMany<{ code: string; userId: string }>();

    const subPayers = await this.paidSubscriptions(codes)
      .select('u.sourceCode', 'code')
      .addSelect('s.userId', 'userId')
      .distinct(true)
      .getRawMany<{ code: string; userId: string }>();

    const giftPayers = await this.paidGifts(codes)
      .select('u.sourceCode', 'code')
      .addSelect('g.buyerId', 'userId')
      .distinct(true)
      .getRawMany<{ code: string; userId: string }>();

    const payers = new Map<string, Set<string>>();
    for (const row of [...purchasePayers, ...subPayers, ...giftPayers]) {
      const set = payers.get(row.code) ?? new Set<string>();
      set.add(row.userId);
      payers.set(row.code, set);
    }
    for (const [code, set] of payers) {
      if (result[code]) result[code].payingUsersCount = set.size;
    }

    return result;
  }

  /** Tushumga kiradigan obunalar — shu manbalardan kelganlarniki. */
  private paidSubscriptions(codes: string[]) {
    return this.subscriptions
      .createQueryBuilder('s')
      .withDeleted()
      .innerJoin(User, 'u', 'u.id = s.userId')
      .where('u.sourceCode IN (:...codes)', { codes })
      .andWhere('s.status IN (:...statuses)', { statuses: PAID_SUB_STATUSES })
      .andWhere('s.source = :paidSource', { paidSource: SubscriptionSource.PAYMENT });
  }

  /** To'langan sovg'alar, xaridorning manbasi bo'yicha (B13). */
  private paidGifts(codes: string[]) {
    return paidGiftsQuery(this.subscriptions.manager)
      .innerJoin(User, 'u', 'u.id = g.buyerId')
      .andWhere('u.sourceCode IN (:...codes)', { codes });
  }

  private async writeAudit(
    adminId: string,
    action: AuditRecord['action'],
    source: TrafficSource,
    before: unknown,
    after: unknown,
  ): Promise<void> {
    await this.audit.record({
      actorId: adminId,
      action,
      entityType: AUDIT_ENTITY,
      entityId: source.id,
      entityLabel: source.code,
      before,
      after,
    });
  }

  /** Ro'yxatdagi kodlar uchun nomlar — `code → name` (hisobotlarda). */
  async namesByCode(codes: string[]): Promise<Record<string, string>> {
    if (codes.length === 0) return {};
    const rows = await this.sources.find({ where: { code: In(codes) } });
    return Object.fromEntries(rows.map((s) => [s.code, s.name]));
  }
}
