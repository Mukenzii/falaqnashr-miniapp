import { paidGiftsQuery } from '@modules/gifts/gift-revenue';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, ObjectLiteral, Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { Role } from '@common/enums';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { LocalizedText } from '@common/localization';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { SubscriptionSource } from '@modules/subscriptions/subscription-source.enum';
import { Review } from '@modules/reviews/review.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { COMPLETION_PERCENT } from '@modules/library/library.service';
import { Device } from '@modules/devices/device.entity';
import { DevicePlatform } from '@modules/devices/device-platform.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { StatsInterval, StatsMetric, TimeseriesQueryDto } from './dto/stats-query.dto';
import { AdminUsersFilterDto } from './dto/admin-users-filter.dto';
import {
  AdminSalesFilterDto,
  SalesFilterSource,
  SalesFilterType,
} from './dto/admin-sales-filter.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Tushumga kiradigan obuna holatlari.
 *
 * `PENDING` yo'q: u boshlanib tugamagan to'lov (prodda 3000 dan ortiq
 * shunday qator bor). `EXPIRED` bor: pul o'tgan, muddati keyin tugagan.
 *
 * `CANCELLED` ham **yo'q**, chunki bu holatni butun kodda faqat bitta joy
 * yozadi — `SubscriptionsService.deactivateByProvider`, ya'ni Payme
 * to'lovni **qaytargan** (`PaymeOrderService.revoke`) payt. Foydalanuvchi
 * o'zi "bekor qilsa" (`cancel`) status o'zgarmaydi, faqat `autoRenew`
 * o'chadi. Ilgari `CANCELLED` tushumda qolardi, ya'ni qaytarilgan pul
 * daromad bo'lib turardi (prodda 88 998 so'm). Kitob xaridida bu yo'l
 * `PurchaseStatus.FAILED` qo'yadi va tushumdan chiqadi — ikki domen bir
 * xil hodisani teskari hisoblamasligi kerak.
 */
const PAID_SUB_STATUSES = [SubscriptionStatus.ACTIVE, SubscriptionStatus.EXPIRED];

/**
 * `?source=none` — manbasi yozilmagan foydalanuvchilar. Bu qiymat
 * kampaniya kodi sifatida band (`RESERVED_SOURCE_CODES`).
 */
const NO_SOURCE = 'none';

/**
 * "Sotuvlar" ro'yxatida ko'rinadigan holatlar — qaytarilgani ham bor.
 *
 * Tushumdan farqi ataylab: admin qaytarilgan obunani tarixda ko'rishi
 * kerak (qatorda holat `CANCELLED` deb turadi), lekin u pul hisobiga
 * qo'shilmaydi.
 */
const LISTED_SUB_STATUSES = [...PAID_SUB_STATUSES, SubscriptionStatus.CANCELLED];

/** Umumiy ko'rsatkichlar (admin dashboard overview). */
export interface AdminStats {
  users: { total: number; active: number; newToday: number; newThisMonth: number };
  sales: {
    paidCount: number;
    revenue: number;
    revenueToday: number;
    revenueThisWeek: number;
    revenueThisMonth: number;
  };
  subscriptions: {
    active: number;
    revenue: number;
    revenueToday: number;
    revenueThisWeek: number;
    revenueThisMonth: number;
    expiringSoon: number;
  };
  books: { total: number; published: number };
  content: { ready: number; processing: number; failed: number };
  engagement: { activeReaders: number; completedReads: number };
}

/** Time-series nuqtasi (trend grafiklari). */
export interface TimeseriesPoint {
  date: string;
  count: number;
  amount?: number;
}

/** Kategoriyali taqsimotlar. */
export interface AdminBreakdown {
  booksByStatus: Record<string, number>;
  booksByAccessType: Record<string, number>;
  editionsByFormat: Record<string, number>;
  devicesByPlatform: Record<string, number>;
  ratingDistribution: Record<string, number>;
  subscriptionsByPlan: { planId: string; name: LocalizedText; activeCount: number }[];
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(BookEdition)
    private readonly editionRepo: Repository<BookEdition>,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
    @InjectRepository(UserSubscription)
    private readonly subRepo: Repository<UserSubscription>,
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    @InjectRepository(ReadingProgress)
    private readonly progressRepo: Repository<ReadingProgress>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  /**
   * Foydalanuvchiga **to'lovsiz** obuna biriktiradi (admin grant). Faqat oddiy
   * USER'ga; tarif faol bo'lishi va userда faol obuna bo'lmasligi tekshiriladi
   * (logika SubscriptionsService'da). Darhol ACTIVE bo'ladi.
   */
  async grantSubscription(userId: string, planId: string): Promise<any> {
    return this.subscriptions.grantSubscription(userId, planId);
  }

  /** Foydalanuvchining faol obunasini admin tomonidan darhol bekor qilish (revoke). */
  async cancelSubscription(userId: string): Promise<void> {
    const sub = await this.subscriptions.getActive(userId);
    if (!sub) {
      throw new NotFoundException('Foydalanuvchida faol obuna topilmadi');
    }
    await this.subscriptions.deactivateByProvider(sub.id);
  }

  /** Foydalanuvchining barcha obunalari tarixini (ACTIVE, EXPIRED, CANCELLED) qaytarish. */
  async getUserSubscriptions(userId: string): Promise<any> {
    return this.subscriptions.listMine(userId);
  }

  /** Kengaytirilgan overview — barcha asosiy sonlar (parallel aggregate). */
  async stats(): Promise<AdminStats> {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
    const monthAgo = new Date(now.getTime() - 30 * DAY_MS);
    const in7Days = new Date(now.getTime() + 7 * DAY_MS);

    const [
      usersTotal,
      usersActive,
      usersNewToday,
      usersNewMonth,
      salesAgg,
      revenueToday,
      revenueWeek,
      revenueMonth,
      subRevToday,
      subRevWeek,
      subRevMonth,
      subsActive,
      subsRevenue,
      subsExpiringSoon,
      booksTotal,
      booksPublished,
      contentReady,
      contentProcessing,
      contentFailed,
      activeReaders,
      completedReads,
    ] = await Promise.all([
      // Foydalanuvchi statistikasi faqat oddiy USER'lar bo'yicha (adminlar emas).
      this.userRepo.count({ where: { role: Role.USER } }),
      this.userRepo.count({ where: { role: Role.USER, isActive: true } }),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.role = :role', { role: Role.USER })
        .andWhere('u.createdAt >= :since', { since: todayStart })
        .getCount(),
      this.userRepo
        .createQueryBuilder('u')
        .where('u.role = :role', { role: Role.USER })
        .andWhere('u.createdAt >= :since', { since: monthAgo })
        .getCount(),
      this.purchaseRepo
        .createQueryBuilder('p')
        .withDeleted()
        .select('COUNT(*)', 'count')
        .addSelect('COALESCE(SUM(p.amount), 0)', 'revenue')
        .where('p.status = :status', { status: PurchaseStatus.PAID })
        .getRawOne<{ count: string; revenue: string }>(),
      this.paidRevenue(todayStart),
      this.paidRevenue(weekAgo),
      this.paidRevenue(monthAgo),
      this.subRevenue(todayStart),
      this.subRevenue(weekAgo),
      this.subRevenue(monthAgo),
      this.subRepo
        .createQueryBuilder('s')
        .innerJoin('s.user', 'u')
        .where('s.status = :status', { status: SubscriptionStatus.ACTIVE })
        .andWhere('s.expiresAt > :now', { now })
        .getCount(),
      // Butun davr uchun — aynan `subRevenue` formulasi (`since` bermasdan):
      // ikki joyda alohida yozilganda biri tuzatilib, ikkinchisi eskirardi.
      this.subRevenue(),
      this.subRepo
        .createQueryBuilder('s')
        .innerJoin('s.user', 'u')
        .where('s.status = :status', { status: SubscriptionStatus.ACTIVE })
        .andWhere('s.expiresAt BETWEEN :now AND :soon', { now, soon: in7Days })
        .getCount(),
      this.bookRepo.count(),
      this.bookRepo.count({ where: { status: BookStatus.PUBLISHED } }),
      this.assetRepo
        .createQueryBuilder('a')
        .innerJoin('a.edition', 'e')
        .innerJoin('e.book', 'b')
        .where('a.status = :status', { status: AssetStatus.READY })
        .getCount(),
      this.assetRepo
        .createQueryBuilder('a')
        .innerJoin('a.edition', 'e')
        .innerJoin('e.book', 'b')
        .where('a.status = :status', { status: AssetStatus.PROCESSING })
        .getCount(),
      this.assetRepo
        .createQueryBuilder('a')
        .innerJoin('a.edition', 'e')
        .innerJoin('e.book', 'b')
        .where('a.status = :status', { status: AssetStatus.FAILED })
        .getCount(),
      this.progressRepo
        .createQueryBuilder('rp')
        .select('COUNT(DISTINCT rp.userId)', 'c')
        .where('rp.percent > 0 AND rp.percent < 100')
        .getRawOne<{ c: string }>(),
      this.progressRepo
        .createQueryBuilder('rp')
        .where('rp.percent >= :p', { p: COMPLETION_PERCENT })
        .getCount(),
    ]);

    return {
      users: {
        total: usersTotal,
        active: usersActive,
        newToday: usersNewToday,
        newThisMonth: usersNewMonth,
      },
      sales: {
        paidCount: parseInt(salesAgg?.count ?? '0', 10),
        revenue: parseInt(salesAgg?.revenue ?? '0', 10),
        revenueToday,
        revenueThisWeek: revenueWeek,
        revenueThisMonth: revenueMonth,
      },
      subscriptions: {
        active: subsActive,
        revenue: subsRevenue,
        revenueToday: subRevToday,
        revenueThisWeek: subRevWeek,
        revenueThisMonth: subRevMonth,
        expiringSoon: subsExpiringSoon,
      },
      books: { total: booksTotal, published: booksPublished },
      content: {
        ready: contentReady,
        processing: contentProcessing,
        failed: contentFailed,
      },
      engagement: {
        activeReaders: parseInt(activeReaders?.c ?? '0', 10),
        completedReads,
      },
    };
  }

  /** Trend grafiklari: daromad / yangi foydalanuvchilar / obunalar (vaqt bo'yicha). */
  async timeseries(query: TimeseriesQueryDto): Promise<TimeseriesPoint[]> {
    const trunc = query.interval === StatsInterval.MONTH ? 'month' : 'day';
    const now = new Date();
    const to = query.to ? new Date(query.to) : now;
    const from = query.from
      ? new Date(query.from)
      : trunc === 'month'
        ? new Date(now.getFullYear(), now.getMonth() - 11, 1)
        : new Date(now.getTime() - 30 * DAY_MS);

    if (query.metric === StatsMetric.SIGNUPS) {
      const rows = await this.userRepo
        .createQueryBuilder('u')
        .select('date_trunc(:trunc, u.createdAt)', 'date')
        .addSelect('COUNT(*)', 'count')
        .where('u.createdAt BETWEEN :from AND :to', { from, to })
        .groupBy('date_trunc(:trunc, u.createdAt)')
        .orderBy('date_trunc(:trunc, u.createdAt)', 'ASC')
        .setParameter('trunc', trunc)
        .getRawMany<{ date: Date; count: string }>();
      return rows.map((r) => ({ date: this.isoDate(r.date), count: Number(r.count) }));
    }

    if (query.metric === StatsMetric.SUBSCRIPTIONS) {
      // `count` — **hamma** obuna (sovg'alar ham: nechta obuna boshlandi),
      // `amount` — faqat **to'langan** qatorlar summasi. Ilgari summa
      // `SUM(plan.price)` edi va source'ni ko'rmasdi: admin qo'lda bergan
      // obunalar ham grafikdagi tushumga qo'shilib ketardi (prodda
      // 22 669 535 ko'rsatilardi, haqiqiy to'lov 19 349 576 bo'lgani holda).
      //
      // Narx ham endi qatordagi snapshot (`s.amount`), joriy tarif narxi
      // (`plan.price`) emas: admin tarif narxini o'zgartirsa, o'tgan
      // oylarning tushumi qayta yozilib ketmasligi kerak.
      //
      // Sana `createdAt` — obuna **rasmiylashtirilgan** payt, `startsAt`
      // emas. Sababi: faol obuna ustiga yangisi olinsa `startsAt` eskisining
      // tugash sanasiga suriladi (`activateByProvider`), ya'ni noyabrda
      // to'langan pul dekabr kataklariga tushardi — hatto grafikdan butunlay
      // yo'qolardi (default `to = now`). Dashboard'dagi `revenueToday/Week/
      // Month` ham `createdAt` bo'yicha (`subRevenue`), shuning uchun endi
      // ikki raqam bir o'lchovda — panel ularni solishtirsa farq chiqmaydi.
      // `withDeleted` ham shu sabab: `subRevenue` da bor.
      const rows = await this.subRepo
        .createQueryBuilder('s')
        .withDeleted()
        .select('date_trunc(:trunc, s.createdAt)', 'date')
        .addSelect('COUNT(*)', 'count')
        .addSelect(
          'COALESCE(SUM(CASE WHEN s.source = :paidSource AND s.status IN (:...paidStatuses) THEN s.amount ELSE 0 END), 0)',
          'amount',
        )
        .setParameter('paidSource', SubscriptionSource.PAYMENT)
        .setParameter('paidStatuses', PAID_SUB_STATUSES)
        // Boshlanmagan (`startsAt IS NULL`) va `PENDING` qatorlar — tugamagan
        // to'lov urinishlari, hisobga kirmaydi.
        .where('s.startsAt IS NOT NULL')
        .andWhere('s.status != :pending', { pending: SubscriptionStatus.PENDING })
        .andWhere('s.createdAt BETWEEN :from AND :to', { from, to })
        .groupBy('date_trunc(:trunc, s.createdAt)')
        .orderBy('date_trunc(:trunc, s.createdAt)', 'ASC')
        .setParameter('trunc', trunc)
        .getRawMany<{ date: Date; count: string; amount: string }>();

      // Sovg'a xaridlari (B13) — tushumga, to'langan kuni bo'yicha.
      // `count` o'zgarmaydi: oluvchining obunasi qabul qilinganda
      // yuqoridagi so'rovda allaqachon sanaladi.
      const giftRows = await paidGiftsQuery(this.subRepo.manager)
        .select('date_trunc(:trunc, g.paidAt)', 'date')
        .addSelect('COALESCE(SUM(g.amount), 0)', 'amount')
        .andWhere('g.paidAt BETWEEN :from AND :to', { from, to })
        .groupBy('date_trunc(:trunc, g.paidAt)')
        .setParameter('trunc', trunc)
        .getRawMany<{ date: Date; amount: string }>();

      const points = new Map<string, TimeseriesPoint>();
      for (const r of rows) {
        const date = this.isoDate(r.date);
        points.set(date, { date, count: Number(r.count), amount: Number(r.amount) });
      }
      for (const r of giftRows) {
        const date = this.isoDate(r.date);
        const point = points.get(date) ?? { date, count: 0, amount: 0 };
        point.amount = (point.amount ?? 0) + Number(r.amount);
        points.set(date, point);
      }
      return [...points.values()].sort((a, b) => a.date.localeCompare(b.date));
    }

    // revenue (default) — PAID xaridlar paidAt bo'yicha.
    const rows = await this.purchaseRepo
      .createQueryBuilder('p')
      .select('date_trunc(:trunc, p.paidAt)', 'date')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(p.amount), 0)', 'amount')
      .where('p.status = :status', { status: PurchaseStatus.PAID })
      .andWhere('p.paidAt BETWEEN :from AND :to', { from, to })
      .groupBy('date_trunc(:trunc, p.paidAt)')
      .orderBy('date_trunc(:trunc, p.paidAt)', 'ASC')
      .setParameter('trunc', trunc)
      .getRawMany<{ date: Date; count: string; amount: string }>();
    return rows.map((r) => ({
      date: this.isoDate(r.date),
      count: Number(r.count),
      amount: Number(r.amount),
    }));
  }

  /** Kategoriyali taqsimotlar (katalog/kontent/qurilma/reyting/obuna). */
  async breakdown(): Promise<AdminBreakdown> {
    const [byStatus, byAccessType, byFormat, byPlatform, byRating, byPlan] = await Promise.all([
      this.groupCount(this.bookRepo, 'status'),
      this.groupCount(this.bookRepo, 'accessType'),
      this.groupCount(this.editionRepo, 'format'),
      this.groupCount(this.deviceRepo, 'platform'),
      this.groupCount(this.reviewRepo, 'rating'),
      this.subRepo
        .createQueryBuilder('s')
        .innerJoin('s.plan', 'plan')
        .select('plan.id', 'planId')
        .addSelect('plan.name', 'name')
        .addSelect('COUNT(*)', 'activeCount')
        .where('s.status = :status', { status: SubscriptionStatus.ACTIVE })
        .andWhere('s.expiresAt > :now', { now: new Date() })
        .groupBy('plan.id')
        .addGroupBy('plan.name')
        .getRawMany<{ planId: string; name: LocalizedText; activeCount: string }>(),
    ]);

    return {
      booksByStatus: this.fillKeys(byStatus, Object.values(BookStatus)),
      booksByAccessType: this.fillKeys(byAccessType, Object.values(BookAccessType)),
      editionsByFormat: this.fillKeys(byFormat, Object.values(BookFormat)),
      devicesByPlatform: this.fillKeys(byPlatform, Object.values(DevicePlatform)),
      ratingDistribution: this.fillKeys(byRating, ['1', '2', '3', '4', '5']),
      subscriptionsByPlan: byPlan.map((p) => ({
        planId: p.planId,
        name: p.name,
        activeCount: Number(p.activeCount),
      })),
    };
  }

  /** Foydalanuvchilar ro'yxati (faqat oddiy USER — adminlar /admin/accounts'da). */
  async listUsers(filter: AdminUsersFilterDto): Promise<PaginatedResult<any>> {
    const qb = this.userRepo
      .createQueryBuilder('user')
      // Faqat mobil ilova foydalanuvchilari; ADMIN/SUPER_ADMIN bu ro'yxatga tushmaydi.
      .where('user.role = :role', { role: Role.USER });
    if (filter.search) {
      const q = `%${filter.search.trim()}%`;
      qb.andWhere(
        new Brackets((w) => {
          w.where('user.phone ILIKE :q', { q })
            .orWhere('user.fullName ILIKE :q', { q })
            .orWhere('user.email ILIKE :q', { q });
        }),
      );
    }

    if (filter.authProvider) {
      qb.andWhere('user.authProvider = :authProvider', { authProvider: filter.authProvider });
    }

    if (filter.source) {
      if (filter.source === NO_SOURCE) {
        qb.andWhere('user.sourceCode IS NULL');
      } else {
        qb.andWhere('user.sourceCode = :source', { source: filter.source.trim().toLowerCase() });
      }
    }

    if (filter.dateFrom) {
      qb.andWhere('user.createdAt >= :dateFrom', { dateFrom: filter.dateFrom });
    }

    if (filter.dateTo) {
      qb.andWhere('user.createdAt <= :dateTo', { dateTo: filter.dateTo });
    }

    // Obunasi bo'yicha filter
    if (filter.hasSubscription !== undefined) {
      if (filter.hasSubscription) {
        qb.andWhere((qb) => {
          const subQuery = qb
            .subQuery()
            .select('1')
            .from(UserSubscription, 'sub')
            .where('sub.userId = user.id')
            .andWhere('sub.status = :subStatus')
            .andWhere('sub.expiresAt > :now')
            .getQuery();
          return `EXISTS ${subQuery}`;
        });
      } else {
        qb.andWhere((qb) => {
          const subQuery = qb
            .subQuery()
            .select('1')
            .from(UserSubscription, 'sub')
            .where('sub.userId = user.id')
            .andWhere('sub.status = :subStatus')
            .andWhere('sub.expiresAt > :now')
            .getQuery();
          return `NOT EXISTS ${subQuery}`;
        });
      }
      qb.setParameter('subStatus', SubscriptionStatus.ACTIVE);
      qb.setParameter('now', new Date());
    }

    const sortField = filter.sortBy ? `user.${filter.sortBy}` : 'user.createdAt';
    const sortOrder = filter.sortOrder || 'DESC';
    qb.orderBy(sortField, sortOrder).skip(filter.skip).take(filter.limit);

    const [users, total] = await qb.getManyAndCount();

    const activeSubsMap: Record<string, boolean> = {};
    if (users.length > 0) {
      const userIds = users.map((u) => u.id);
      const activeSubs = await this.subRepo
        .createQueryBuilder('s')
        .select('s.userId', 'userId')
        .where('s.userId IN (:...userIds)', { userIds })
        .andWhere('s.status = :status', { status: SubscriptionStatus.ACTIVE })
        .andWhere('s.expiresAt > :now', { now: new Date() })
        .getRawMany<{ userId: string }>();

      for (const sub of activeSubs) {
        activeSubsMap[sub.userId] = true;
      }
    }

    const mappedUsers = users.map((user) => ({
      ...user,
      hasActiveSubscription: !!activeSubsMap[user.id],
    }));

    return new PaginatedResult(mappedUsers, total, filter.page, filter.limit);
  }

  /** Sotuvlar ro'yxati (sahifalangan, kitob/foydalanuvchi bilan). */
  async listSales(filter: AdminSalesFilterDto): Promise<PaginatedResult<any>> {
    if (filter.type === SalesFilterType.SUBSCRIPTION) {
      // Sovg'a obunasi **sotuv emas**: admin qo'lda bergan obuna ham
      // `status = ACTIVE` bo'ladi va bu ro'yxatda `PAID` deb, tarif narxi
      // bilan ko'rinardi — panelda tushumlar ro'yxatiga qo'shilib ketardi.
      // Default endi faqat `PAYMENT`; sovg'alarni ko'rish uchun
      // `?source=gift`, hammasini ko'rish uchun `?source=all`.
      const source = filter.source ?? SalesFilterSource.PAYMENT;
      const [subs, total] = await this.subRepo.findAndCount({
        where: {
          status: In(LISTED_SUB_STATUSES),
          ...(source === SalesFilterSource.ALL
            ? {}
            : {
                source:
                  source === SalesFilterSource.PAYMENT
                    ? SubscriptionSource.PAYMENT
                    : Not(SubscriptionSource.PAYMENT),
              }),
        },
        relations: { plan: true, user: true },
        withDeleted: true, // Soft-deleted plan/user larni ham olib keladi
        order: { startsAt: 'DESC' },
        skip: filter.skip,
        take: filter.limit,
      });

      const mapped = subs.map((sub) => {
        const rowSource = sub.source ?? SubscriptionSource.PAYMENT;
        const paid = rowSource === SubscriptionSource.PAYMENT;
        return {
          id: sub.id,
          book: {
            id: sub.plan?.id || sub.planId,
            title: `Obuna: ${sub.plan?.name || "Noma'lum tarif"}`,
          },
          user: sub.user || { id: sub.userId, fullName: "O'chirilgan foydalanuvchi" },
          // Sovg'ada `amount` **nol**: `?source=gift|all` so'ralganda panel
          // ustun yig'indisini hisoblasa, tushum yana oshib ketardi — aynan
          // shu xato bitta query parametri narxida qaytib kelardi.
          // Sovg'aning qiymati (berilgan paytdagi tarif narxi) `giftValue`
          // da qoladi: "qancha sovg'a qildik" hisobiga kerak.
          amount: paid ? sub.amount : 0,
          giftValue: paid ? null : sub.amount,
          // Panel sovg'ani to'lovdan ajratib ko'rsatishi uchun.
          source: rowSource,
          // `PAID` yorlig'i faqat pul tushgan qatorga qo'yiladi; sovg'ada
          // haqiqiy holat qaytadi (ACTIVE / EXPIRED / CANCELLED).
          status: paid && sub.status === SubscriptionStatus.ACTIVE ? 'PAID' : sub.status,
          paidAt: sub.startsAt || sub.createdAt,
          createdAt: sub.createdAt,
          isSubscription: true,
        };
      });
      return new PaginatedResult(mapped, total, filter.page, filter.limit);
    }

    const [sales, total] = await this.purchaseRepo.findAndCount({
      where: { status: PurchaseStatus.PAID },
      relations: { book: true, user: true },
      order: { paidAt: 'DESC' },
      skip: filter.skip,
      take: filter.limit,
    });
    return new PaginatedResult(sales, total, filter.page, filter.limit);
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  /** PAID xaridlar summasi (ixtiyoriy `since` chegarasi bilan). */
  private async paidRevenue(since?: Date): Promise<number> {
    const qb = this.purchaseRepo
      .createQueryBuilder('p')
      .withDeleted()
      .select('COALESCE(SUM(p.amount), 0)', 'revenue')
      .where('p.status = :status', { status: PurchaseStatus.PAID });
    if (since) {
      qb.andWhere('p.paidAt >= :since', { since });
    }
    const row = await qb.getRawOne<{ revenue: string }>();
    return parseInt(row?.revenue ?? '0', 10);
  }

  /**
   * Obunalardan **tushgan pul** (ixtiyoriy `since` chegarasi bilan).
   *
   * Faqat `source = PAYMENT` qatorlar: admin qo'lda bergan obuna (`REWARD`),
   * gamifikatsiya sovg'asi, reyting sovrini (`PRIZE`) va sinov muddati
   * (`TRIAL`) — bular pul keltirmaydi, demak tushumga qo'shilmaydi.
   *
   * Ilgari shart `txnId != 'admin_grant'` edi va **ikki tomondan** xato
   * berardi: (1) `admin_grant` dan boshqa to'lovsiz yo'llar (gamifikatsiya
   * sovg'asi `txnId = 'reward'`) filtrdan o'tib ketardi; (2) SQL'da
   * `NULL != 'admin_grant'` natijasi `NULL`, ya'ni `txnId` yozilmagan
   * **haqiqiy to'lov** qatori jimgina tushumdan chiqib qolardi (prodda
   * shunday bitta qator bor edi — 15 000 so'm).
   */
  private async subRevenue(since?: Date): Promise<number> {
    const qb = this.subRepo
      .createQueryBuilder('s')
      .withDeleted()
      .select('COALESCE(SUM(s.amount), 0)', 'revenue')
      .where('s.status IN (:...statuses)', { statuses: PAID_SUB_STATUSES })
      .andWhere('s.source = :paidSource', { paidSource: SubscriptionSource.PAYMENT });
    if (since) {
      qb.andWhere('s.createdAt >= :since', { since });
    }
    // Sovg'a obunasi (B13): pul xaridda, oluvchi qatorida `amount: 0`.
    const gifts = paidGiftsQuery(this.subRepo.manager).select(
      'COALESCE(SUM(g.amount), 0)',
      'revenue',
    );
    if (since) {
      gifts.andWhere('g.paidAt >= :since', { since });
    }
    const [row, giftRow] = await Promise.all([
      qb.getRawOne<{ revenue: string }>(),
      gifts.getRawOne<{ revenue: string }>(),
    ]);
    return parseInt(row?.revenue ?? '0', 10) + parseInt(giftRow?.revenue ?? '0', 10);
  }

  /** Ustun bo'yicha COUNT(*) guruhlash → `{ qiymat: son }` (null → "unknown"). */
  private async groupCount<T extends ObjectLiteral>(
    repo: Repository<T>,
    column: string,
  ): Promise<Record<string, number>> {
    const rows = await repo
      .createQueryBuilder('e')
      .select(`e.${column}`, 'k')
      .addSelect('COUNT(*)', 'c')
      .groupBy(`e.${column}`)
      .getRawMany<{ k: string | null; c: string }>();
    const out: Record<string, number> = {};
    for (const r of rows) {
      out[r.k ?? 'unknown'] = Number(r.c);
    }
    return out;
  }

  /** Berilgan kalitlarni 0 bilan to'ldiradi (grafikда bo'sh kategoriya ko'rinishi uchun). */
  private fillKeys(map: Record<string, number>, keys: string[]): Record<string, number> {
    const out: Record<string, number> = {};
    for (const key of keys) {
      out[key] = map[key] ?? 0;
    }
    if (map.unknown) {
      out.unknown = map.unknown;
    }
    return out;
  }

  /** date_trunc natijasini YYYY-MM-DD ISO sanaga keltiradi. */
  private isoDate(value: Date | string): string {
    return new Date(value).toISOString().slice(0, 10);
  }
}
