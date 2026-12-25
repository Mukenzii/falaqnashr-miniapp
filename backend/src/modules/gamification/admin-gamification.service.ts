import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { AuditRecord, AuditService } from '@modules/audit/audit.service';
import { NotificationType } from '@modules/notifications/notification-type.enum';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { actorView, userLabel } from '@modules/users/admin-actor';
import { REASON_CODES, flagViews } from './anti-cheat-flags';
import { User } from '@modules/users/entities/user.entity';
import { AcornCode } from './acorn-code.enum';
import { AcornLedger } from './acorn-ledger.entity';
import { AcornLedgerService } from './acorn-ledger.service';
import { ActivityHistoryService } from './activity-history.service';
import { ActivitySession } from './activity-session.entity';
import { BadgeProgressService, measureKey } from './badge-progress.service';
import { BadgesService } from './badges.service';
import { PaginatedResult } from '@common/dto';
import { localize } from '@common/localization';
import { DayKey, dayKeyStart, nextDayKey, previousDayKey, toDayKey } from './day-key';
import {
  AdjustAcornsDto,
  AdminLedgerFilterDto,
  AdminSessionDto,
  AdminSessionFilterDto,
  AntiCheatSummaryDto,
  AntiCheatUserDto,
  AntiCheatUsersFilterDto,
  GrantFreezesDto,
  RevokeSessionDto,
  SetBadgeDto,
  SetStreakDto,
  LeaderboardBanDto,
  SetWatchDto,
} from './dto/admin-gamification.dto';
import { Friendship } from '@modules/social/friendship.entity';
import { LeaderboardService } from '@modules/social/leaderboard.service';
import { RewardStatus, UserReward, effectiveRewardStatus } from './user-reward.entity';
import { SessionReviewStatus } from './session-review.enum';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { resolveLevel } from './level-rules';
import { UserBadge } from './user-badge.entity';
import { UserGamification } from './user-gamification.entity';

/**
 * Operator uchun gamifikatsiya kartasi va qo'lda tuzatish
 * (moderation.md §2).
 *
 * Qo'lda tuzatish **manfiy** bo'lishi mumkin, ya'ni bu yagona
 * joy bo'lib, u yerda admin foydalanuvchining balansiga
 * to'g'ridan-to'g'ri ta'sir qiladi. Shuning uchun: sabab
 * majburiy, `requestId` takroriy bosishdan himoya qiladi,
 * balans manfiyga tushmaydi va har amal audit jurnaliga
 * yoziladi.
 */
@Injectable()
export class AdminGamificationService {
  private readonly logger = new Logger(AdminGamificationService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly state: GamificationStateService,
    private readonly history: ActivityHistoryService,
    private readonly progress: BadgeProgressService,
    private readonly badges: BadgesService,
    private readonly ledgerService: AcornLedgerService,
    @InjectRepository(AcornLedger)
    private readonly ledger: Repository<AcornLedger>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(UserBadge)
    private readonly userBadges: Repository<UserBadge>,
    @InjectRepository(ActivitySession)
    private readonly sessions: Repository<ActivitySession>,
    @InjectRepository(UserReward)
    private readonly rewards: Repository<UserReward>,
    @InjectRepository(Friendship)
    private readonly friendships: Repository<Friendship>,
    // Reyting o'rni ilovadagi yo'l bilan hisoblanadi; modullar
    // o'zaro bog'liq, shuning uchun `forwardRef`.
    @Inject(forwardRef(() => LeaderboardService))
    private readonly leaderboard: LeaderboardService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  /** Foydalanuvchi kartasi (§2.1). */
  async card(userId: string): Promise<Record<string, unknown>> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('admin.user_not_found');
    }

    const today = toDayKey(new Date());
    // Profil hali yaratilmagan bo'lsa `ensure` uni yaratadi —
    // karta ochilishi foydalanuvchi holatini o'zgartirmasligi
    // kerak edi, lekin qator yaratish zararsiz va kartani
    // bir xil shaklda qaytaradi.
    const [state, rules] = await Promise.all([this.state.ensure(userId), this.settings.getAll()]);

    const [
      lifetime,
      booksFinished,
      owned,
      leaderboardTotal,
      earnedToday,
      friendsCount,
      rewardsReady,
      antiCheat,
      leaderboardRanks,
    ] = await Promise.all([
      this.history.lifetime(userId),
      this.history.booksFinished(userId),
      this.userBadges.find({ where: { userId } }),
      this.sumLedger(userId, { leaderboardOnly: true }),
      this.sumLedger(userId, { dayKey: today, positiveOnly: true }),
      this.countFriends(userId),
      this.countRewardsReady(userId),
      this.antiCheatCounts(userId),
      this.leaderboardRanks(userId),
    ]);

    const ownedByCode = new Map(owned.map((badge) => [badge.code, badge]));
    const measured = await this.progress.measure(userId, rules.badges, state);
    const badgeCounts = await this.badges.counts(userId);

    return {
      userId,
      user: {
        id: user.id,
        fullName: user.fullName ?? null,
        phone: user.phone ?? null,
        email: user.email ?? null,
      },
      acorns: { total: state.acornsTotal, leaderboardTotal, earnedToday },
      level: resolveLevel(state.acornsTotal, rules.levels, state.levelCode),
      streak: {
        current: state.streakCurrent,
        best: state.streakBest,
        freezesAvailable: state.freezesAvailable,
        freezesMax: rules.streak.freezeMaxStored,
        lastDayKey: state.streakLastDayKey,
      },
      // `minutes` — **amaldagi** maqsad (ilova ko'rayotgani).
      // Uni `state.goalMinutes` bilan almashtirib bo'lmaydi:
      // kuni kelgan o'zgarish hali heartbeat'da yozilmagan
      // bo'lsa, karta eski qiymatni ko'rsatar va `pending`
      // belgisi ham bo'lmasdi. Operator uchun "tanlanganmi
      // yoki standartmi" degan farq alohida maydonda.
      goal: {
        ...this.state.goalView(state, rules.goal, today),
        chosenMinutes: state.goalMinutes,
      },
      totals: {
        booksFinished,
        activeMinutes: Math.floor(lifetime.activeSeconds / 60),
        badgesUnlocked: badgeCounts.unlocked,
        badgesTotal: badgeCounts.total,
        friendsCount,
        rewardsReady,
      },
      // **Barcha** faol ta'riflar, yopiqlari ham — panel shu
      // ro'yxatdan nishon beradi/oladi.
      badges: rules.badges
        .filter((badge) => badge.isActive)
        .map((badge) => ({
          code: badge.code,
          name: badge.name,
          iconUrl: badge.iconUrl,
          target: badge.target,
          progressCurrent: measured.get(measureKey(badge)) ?? null,
          unlockedAt: ownedByCode.get(badge.code)?.unlockedAt ?? null,
          // `RULE` — qoida bo'yicha, `ADMIN` — operator qo'lda bergan
          // (unda yong'oq avtomatik berilmaydi, §2.7), `PRIZE` —
          // reyting sovrini. Yopiq nishonda `null`.
          source: ownedByCode.get(badge.code)?.source ?? null,
          // Yashirin nishon `totals.badgesTotal` ga ochilmaguncha
          // kirmaydi — panel "16 dan 6 tasi" sanog'idagi farqni shu
          // maydon bilan tushuntiradi.
          isHidden: badge.isHidden,
        })),
      leaderboardRanks,
      leaderboardBan: await this.banView(state),
      watch: await this.watchView(state),
      antiCheat,
      startedAt: lifetime.firstDayKey,
    };
  }

  /**
   * Do'stlar soni (`totals.friendsCount`).
   *
   * Filtr ilovadagi `GET /me/friends` bilan **aynan bir xil**
   * (`FriendsService.list`): o'chirilgan akkaunt ro'yxatda
   * ko'rinmaydi, shuning uchun hisobda ham ko'rinmasligi kerak.
   * `friendships` da o'z `deleted_at` i yo'q va FK faqat qattiq
   * o'chirishda ishlaydi, ya'ni `count` yolg'iz o'zi yumshoq
   * o'chirilgan do'stni ham sanab, karta ilovadan farq qilardi.
   */
  private async countFriends(userId: string): Promise<number> {
    const [row]: { total: string }[] = await this.friendships.query(
      `SELECT count(*)::bigint AS total
         FROM friendships f
         JOIN users u ON u.id = f.friend_id AND u.deleted_at IS NULL
        WHERE f.user_id = $1::uuid`,
      [userId],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * Joriy davrlardagi reyting o'rni (`leaderboardRanks`).
   *
   * Xato **yutiladi**: hisob butun populyatsiya bo'yicha yig'ma
   * so'rov qiladi va u yiqilsa (masalan `statement_timeout`)
   * operator butun kartani — ledger, kuzatuv, chetlatish holatini
   * ham — ko'ra olmasdi. Ilgari karta reytinglarga umuman
   * bog'liq emas edi, ya'ni bu yangi nosozlik yo'li bo'lardi.
   * Nosozlik loglanadi, maydon esa bo'sh qaytadi.
   */
  private async leaderboardRanks(userId: string): Promise<unknown[]> {
    try {
      return await this.leaderboard.currentRanks(userId);
    } catch (error) {
      this.logger.error(`Reyting o'rni hisoblanmadi (user=${userId}): ${(error as Error).message}`);
      return [];
    }
  }

  /**
   * Faollashtirishni kutayotgan sovg'alar soni (`totals.rewardsReady`).
   *
   * Muddat tekshiruvi `effectiveRewardStatus` ga topshirilgan: `READY`
   * qatorning `activateBefore` i o'tib ketgan bo'lsa u amalda
   * `EXPIRED`. SQL'da takrorlansa karta "1 ta sovg'a kutyapti" deb
   * ko'rsatar, ilovada esa hech narsa bo'lmasdi.
   */
  private async countRewardsReady(userId: string): Promise<number> {
    const ready = await this.rewards.find({
      where: { userId, status: RewardStatus.READY },
      select: { id: true, status: true, activateBefore: true },
    });
    return ready.filter((item) => effectiveRewardStatus(item) === RewardStatus.READY).length;
  }

  /**
   * Operator navbatidagi va tasdiqlangan sessiyalar soni (§2.1).
   *
   * `array_length(flags, 1) > 0` sharti anti-cheat ro'yxatidagi
   * (`antiCheatUsers`, §3.5) hisob bilan **bir xil**: `revoke`
   * bayroqsiz sessiyani ham `CONFIRMED` qila oladi va filtr
   * bo'lmasa karta "1 ta tasdiqlangan ish" deb ko'rsatar, §3
   * ro'yxati esa nolni — ikki ekran o'zaro qarama-qarshi bo'lardi.
   */
  private async antiCheatCounts(
    userId: string,
  ): Promise<{ openCases: number; confirmedCases: number }> {
    const [row]: { open_cases: number; confirmed_cases: number }[] = await this.sessions.query(
      `SELECT COUNT(*) FILTER (WHERE review_status = 'OPEN')::int AS open_cases,
              COUNT(*) FILTER (WHERE review_status = 'CONFIRMED')::int AS confirmed_cases
         FROM activity_sessions
        WHERE user_id = $1::uuid
          AND array_length(flags, 1) > 0`,
      [userId],
    );
    return {
      openCases: row?.open_cases ?? 0,
      confirmedCases: row?.confirmed_cases ?? 0,
    };
  }

  /** Ledger (§2.2) — eng yangisi birinchi. */
  async ledgerPage(userId: string, filter: AdminLedgerFilterDto) {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;

    const qb = this.ledger
      .createQueryBuilder('l')
      .where('l.user_id = :userId', { userId })
      .orderBy('l.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (filter.ruleCode) {
      qb.andWhere('l.code = :code', { code: filter.ruleCode });
    }

    const [rows, total] = await qb.getManyAndCount();
    const adminIds = [
      ...new Set(
        rows
          .map((row) => (row.meta?.adminId as string | undefined) ?? null)
          .filter((id): id is string => id !== null),
      ),
    ];
    const admins = adminIds.length
      ? // O'chirilgan admin ham ko'rinsin: aks holda yozuv
        // `admin: null` bo'lib, tizim yozuvidan farq qilmasdi —
        // ayni javobgarlik muhim bo'lgan holatda.
        await this.users.find({ where: adminIds.map((id) => ({ id })), withDeleted: true })
      : [];
    const adminById = new Map(admins.map((admin) => [admin.id, admin]));

    return {
      items: rows.map((row) => {
        const adminId = (row.meta?.adminId as string | undefined) ?? null;
        const admin = adminId ? adminById.get(adminId) : undefined;
        return {
          id: row.id,
          ruleCode: row.code,
          amount: row.amount,
          dayKey: row.dayKey,
          countsForLeaderboard: row.countsForLeaderboard,
          reversesId: row.reversesId,
          admin: actorView(admin),
          reason: (row.meta?.reason as string | undefined) ?? null,
          createdAt: row.createdAt,
        };
      }),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * Qo'lda tuzatish (§2.3).
   *
   * `ADMIN_ADJUSTMENT` reyting ochkosiga **hech qachon**
   * kirmaydi (Q4), shuning uchun `countsForLeaderboard`
   * so'rovdan olinmaydi.
   */
  async adjust(
    userId: string,
    adminId: string,
    dto: AdjustAcornsDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<{ entry: Record<string, unknown>; acornsTotal: number }> {
    const target = await this.assertTarget(userId, adminId);

    // Kalit **foydalanuvchi bo'yicha** nomlanadi: `requestId`
    // mijozdan keladi va global unikal indeks tufayli bir
    // foydalanuvchida ishlatilgan qiymat boshqasida jimgina
    // "bajarildi" deb qaytarar, jarima esa qo'llanmasdi.
    const key = `ADMIN:${userId}:${dto.requestId}`;

    const result = await this.dataSource.transaction(async (em) => {
      // Qulf: balans tekshiruvi va yozuv orasida boshqa
      // heartbeat yong'oq qo'shib, natija manfiyga tushib
      // ketmasin.
      const state = await this.state.lock(em, userId);

      // Takroriy so'rov **balans tekshiruvidan oldin**
      // qaytariladi: tuzatish allaqachon qo'llangan, ya'ni
      // shartni qayta o'lchash "−50 ni yana ayirsak manfiy
      // bo'ladi" deb xato berardi. Shartnoma takrorni `200`
      // va birinchi natija bilan talab qiladi.
      const existing = await em.findOne(AcornLedger, { where: { idempotencyKey: key, userId } });
      if (existing) {
        this.logger.log(`Takroriy tuzatish so'rovi: ${dto.requestId}`);
        return { entry: this.toLedgerView(existing, adminId), acornsTotal: state.acornsTotal };
      }

      if (state.acornsTotal + dto.amount < 0) {
        throw new BadRequestException('gamification.balance_cannot_be_negative');
      }

      await this.ledgerService.award(
        {
          userId,
          code: AcornCode.ADMIN_ADJUSTMENT,
          amount: dto.amount,
          idempotencyKey: key,
          countsForLeaderboard: false,
          meta: { adminId, reason: dto.reason, notifyUser: dto.notifyUser === true },
        },
        em,
      );

      const entry = await em.findOneOrFail(AcornLedger, { where: { idempotencyKey: key } });

      // Daraja **qayta hisoblanmaydi**: §3.6 bo'yicha u
      // adminning tuzatishidan pasaymaydi (pasayish faqat
      // anti-cheat jazosida). Aks holda 1 005 yong'oqli odamdan
      // 10 tasini qaytarish uni darajadan ham, u ochgan
      // avatar va qutidan ham mahrum qilardi.
      const fresh = await this.state.lock(em, userId);

      return {
        entry: this.toLedgerView(entry, adminId),
        acornsTotal: fresh.acornsTotal,
        auditBefore: state.acornsTotal,
      };
    });

    // Audit **tranzaksiyadan keyin**: ichida yozilsa, u alohida
    // ulanish olib, tashqi tranzaksiya `user_gamification`
    // qatorini qulflab turgan holatda ikkinchi ulanish talab
    // qilardi. Bundan tashqari jurnal mustaqil commit bo'lib,
    // tuzatish orqaga qaytsa ham "bajarildi" deb turardi.
    await this.audit.record({
      actorId: adminId,
      action: AuditAction.ACORNS_ADJUST,
      entityType: AuditEntityType.USER,
      entityId: userId,
      entityLabel: userLabel(target),
      before: { acornsTotal: result.auditBefore },
      after: {
        acornsTotal: result.acornsTotal,
        amount: dto.amount,
        notifyUser: dto.notifyUser === true,
      },
      reason: dto.reason,
      ...context,
    });

    if (dto.notifyUser === true) {
      // Tranzaksiyadan keyin va **yutilgan xato bilan**:
      // bildirishnoma yuborilmagani tuzatishni bekor
      // qilmasligi kerak, u allaqachon qo'llangan.
      await this.notifyAdjustment(userId, dto.amount, dto.reason);
    }

    return { entry: result.entry, acornsTotal: result.acornsTotal };
  }

  /**
   * Operator amali haqida foydalanuvchiga xabar.
   *
   * Xato **yutiladi**: bildirishnoma yuborilmagani amalni
   * bekor qilmasligi kerak, u allaqachon qo'llangan.
   */
  private async notify(userId: string, title: { uz: string }, body: { uz: string }): Promise<void> {
    try {
      await this.notifications.sendToUser(userId, NotificationType.SYSTEM, title, body);
    } catch (error) {
      this.logger.error(`Operator xabari yuborilmadi: ${userId}`, error as Error);
    }
  }

  /**
   * Balans o'zgargani haqida foydalanuvchiga xabar.
   *
   * Sabab matni **yuborilmaydi**: u operatorning ichki izohi
   * (masalan "avtoklikker tasdiqlandi") va foydalanuvchiga
   * ko'rsatilishi mo'ljallanmagan.
   */
  private async notifyAdjustment(userId: string, amount: number, reason: string): Promise<void> {
    const added = amount > 0;
    try {
      await this.notifications.sendToUser(
        userId,
        NotificationType.SYSTEM,
        added ? { uz: "Yong'oq qo'shildi" } : { uz: "Yong'oq yechildi" },
        added
          ? { uz: `Hisobingizga ${amount} ta yong'oq qo'shildi.` }
          : { uz: `Hisobingizdan ${Math.abs(amount)} ta yong'oq yechildi.` },
      );
    } catch (error) {
      this.logger.error(`Tuzatish haqida xabar yuborilmadi: ${userId} (${reason})`, error as Error);
    }
  }

  /**
   * Sessiyaning yong'og'ini bekor qiladi (moderation.md §3).
   *
   * Anti-cheat jazosining **yagona** yo'li: har ledger yozuvi
   * teskari yozuv bilan qaytariladi (`SESSION_REVERSAL`),
   * daraja qayta hisoblanadi va tugatilgan kitoblar hisobidan
   * ham chiqadi. Idempotent — ikki marta bekor qilinsa yong'oq
   * ikki baravar yechilmaydi (`REV:{id}` kaliti).
   *
   * **Nima qaytarilmaydi:** `daily_activity` (daqiqalar,
   * bajarilgan kun) va `activity_sessions.accepted_seconds`
   * tegilmaydi, ya'ni seriya kuni, `MINUTES_TOTAL` va ochilgan
   * kitoblar hisobi saqlanib qoladi. Ularni ham qaytarish
   * seriya zanjirini qayta hisoblashni talab qiladi — alohida
   * band.
   */
  async revokeSession(
    sessionId: string,
    adminId: string,
    dto: RevokeSessionDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<{ session: AdminSessionDto; acornsRevoked: number }> {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException('gamification.session_not_found');
    }
    // Ikki marta bekor qilish — xato emas, lekin yong'oqni ikki
    // baravar yechmaydi (ledger kaliti bitta). Shunga qaramay
    // operator buni bilishi kerak (§3.4).
    if (session.reviewStatus === SessionReviewStatus.CONFIRMED) {
      throw new BadRequestException('gamification.session_already_confirmed');
    }

    const before = {
      reviewStatus: session.reviewStatus,
      acornsRevoked: session.acornsRevoked,
    };

    // Chetlatish va kuzatuv **oldindan** tekshiriladi: ular
    // tranzaksiyadan keyin bajariladi va o'sha paytda xato
    // tashlasa, yong'oq allaqachon qaytarilgan, javob esa
    // "xato" bo'lardi — operator qayta urinsa
    // `session_already_confirmed` oladi va chetlatish hech
    // qachon qo'llanmasdi.
    const wantsSideEffects =
      dto.watchUser === true ||
      !!(dto.leaderboardBan && (dto.leaderboardBan.global || dto.leaderboardBan.friends));
    if (dto.leaderboardBan?.until) {
      this.assertFuture(dto.leaderboardBan.until);
    }
    // Tekshiruv **faqat** chetlatish/kuzatuv so'ralganda: u
    // o'chirilgan akkauntni topa olmaydi, bekor qilish esa
    // aynan shunday holatda kerak bo'ladi — firibgar akkauntini
    // o'chirib, yong'og'ini reytingda qoldirib keta olmasin.
    if (wantsSideEffects) {
      await this.assertTarget(session.userId, adminId);
    }

    // Qulf bekor qilish davomida ham ushlanadi: parallel
    // ketayotgan qo'lda tuzatish "balans yetarli" deb ko'rib,
    // bekor qilish esa o'sha vaqtda yechib yuborsa, natija
    // manfiyga tushib qolardi.
    const acornsRevoked = await this.dataSource.transaction(async (em) => {
      await this.state.lock(em, session.userId);

      // Holat **qulf ostida qayta o'qiladi**: yuqoridagi
      // tekshiruv tranzaksiyadan tashqarida bo'lgani uchun
      // ikkita parallel so'rov ikkalasi ham undan o'tib
      // ketardi, ikkinchisi esa `acorns_revoked` ni nolga
      // yozib, haqiqatan qancha olinganini yo'qotardi.
      const fresh = await em.findOne(ActivitySession, {
        where: { id: sessionId },
        select: { id: true, reviewStatus: true },
      });
      if (fresh?.reviewStatus === SessionReviewStatus.CONFIRMED) {
        throw new BadRequestException('gamification.session_already_confirmed');
      }

      const { acorns } = await this.ledgerService.reverseSession(sessionId, dto.reason, em);
      await em.update(
        ActivitySession,
        { id: sessionId },
        {
          reviewStatus: SessionReviewStatus.CONFIRMED,
          reviewReason: dto.reason,
          reviewedAt: new Date(),
          reviewedBy: adminId,
          acornsRevoked: acorns,
        },
      );
      return acorns;
    });

    await this.audit.record({
      actorId: adminId,
      action: AuditAction.SESSION_REVOKE,
      entityType: AuditEntityType.ACTIVITY_SESSION,
      entityId: sessionId,
      entityLabel: await this.sessionLabel(session),
      before,
      after: { reviewStatus: SessionReviewStatus.CONFIRMED, acornsRevoked },
      reason: dto.reason,
      ...context,
    });

    // Chetlatish va kuzatuv — o'z audit yozuvlari bilan (§3.4):
    // operator bitta harakat qilgan bo'lsa ham, jurnalda uchta
    // alohida qaror ko'rinadi.
    try {
      await this.applySideEffects(session.userId, adminId, dto, context);
    } catch (error) {
      // Yong'oq allaqachon qaytarilgan va u asosiy ish: bu
      // yerdagi xato tufayli `500` qaytarsak, operator qayta
      // urinib `session_already_confirmed` olardi. Chetlatishni
      // u o'z endpointi orqali qo'llaydi.
      this.logger.error(
        `Bekor qilishdan keyingi chetlatish/kuzatuv bajarilmadi: ${sessionId}`,
        error as Error,
      );
    }

    this.logger.log(`Sessiya bekor qilindi: ${sessionId} (${acornsRevoked} yong'oq)`);
    return { session: await this.sessionView(sessionId), acornsRevoked };
  }

  /** `revoke` bilan birga so'ralgan chetlatish va kuzatuv (§3.4). */
  private async applySideEffects(
    userId: string,
    adminId: string,
    dto: RevokeSessionDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'>,
  ): Promise<void> {
    if (dto.leaderboardBan && (dto.leaderboardBan.global || dto.leaderboardBan.friends)) {
      await this.setLeaderboardBan(
        userId,
        adminId,
        {
          global: dto.leaderboardBan.global ?? false,
          friends: dto.leaderboardBan.friends ?? false,
          until: dto.leaderboardBan.until ?? null,
          reason: dto.reason,
        } as never,
        context,
      );
    }
    if (dto.watchUser) {
      await this.setWatch(userId, adminId, { watched: true, reason: dto.reason } as never, context);
    }
  }

  /**
   * Bayroqli sessiyalar ro'yxati (§3.1).
   *
   * Tartib `startedAt DESC`. Qidiruv ism yoki telefon bo'yicha,
   * telefon **bo'shliqlarsiz** solishtiriladi: operator uni
   * ko'chirib qo'yganda format har xil bo'ladi.
   */
  async listSessions(filter: AdminSessionFilterDto): Promise<PaginatedResult<AdminSessionDto>> {
    const where: string[] = ['TRUE'];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown): void => {
      params.push(value);
      where.push(sql.replace('$$', `$${params.length}`));
    };

    if (filter.userId) add('s.user_id = $$::uuid', filter.userId);
    if (filter.flagged) where.push('array_length(s.flags, 1) > 0');
    if (filter.reviewStatus) add('s.review_status = $$', filter.reviewStatus);
    if (filter.flag) add('$$ = ANY(s.flags)', filter.flag);
    if (filter.format) add('s.format = $$', filter.format);
    // Kun chegarasi **loyihadagi qoida bo'yicha** (Toshkent,
    // 03:00 siljish): `::date` bazaning vaqt mintaqasida
    // hisoblanar va UTC serverda 03:00–05:00 oralig'idagi
    // sessiyalar bir kun oldinga tushib ketardi — operator
    // ko'rgan sana shu panelning boshqa raqamlari bilan mos
    // kelmasdi.
    if (filter.dateFrom) add('s.started_at >= $$::timestamptz', dayKeyStart(filter.dateFrom));
    // Kun oxirigacha: `<= '2026-10-31'` o'sha kunning o'zini
    // tashlab ketardi (vaqti 00:00 dan katta).
    if (filter.dateTo) {
      add('s.started_at < $$::timestamptz', dayKeyStart(nextDayKey(filter.dateTo as DayKey)));
    }
    if (filter.search) {
      add(
        `(u."fullName" ILIKE '%' || $$ || '%'
          OR replace(u.phone, ' ', '') ILIKE '%' || replace($$, ' ', '') || '%')`,
        filter.search,
      );
      // Bitta qiymat ikki marta ishlatiladi — ikkinchi $$ uchun
      // parametr takrorlanadi.
      params.push(filter.search);
      where[where.length - 1] = where[where.length - 1].replace('$$', `$${params.length}`);
    }

    const condition = where.join(' AND ');
    const [{ total }] = await this.sessions.query(
      `SELECT COUNT(*)::int AS total
         FROM activity_sessions s JOIN users u ON u.id = s.user_id
        WHERE ${condition}`,
      params,
    );

    // `LIMIT`/`OFFSET` ham **parametr**: ularni matnga qo'shsak,
    // juda katta `page` (masalan `1e21`) eksponent shaklda
    // yozilib, Postgres sintaksis xatosi bilan `500` berardi.
    const rows = await this.sessions.query(
      `${SESSION_SELECT}
        WHERE ${condition}
        -- id tengliklarda hal qiladi: bir xil started_at li
        -- qatorlar (oflayn to'plam) sahifalar orasida takrorlanib
        -- yoki tushib qolardi.
        ORDER BY s.started_at DESC, s.id DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filter.limit, filter.skip],
    );

    return new PaginatedResult(rows.map(toSessionView), total, filter.page, filter.limit);
  }

  /**
   * Bitta sessiya (§3.2).
   *
   * **Shartnomadan chetlanish:** `heartbeats` har doim bo'sh.
   * Loyihada har heartbeat'ni saqlaydigan jadval yo'q —
   * `activity_intervals` boshqa narsa (bob qamrovi), undagi
   * qatorlar `rawSeconds`/`acceptedSeconds`/`pageTurns` ni
   * saqlamaydi. Ularni yozish issiq yo'lga har 60 soniyada
   * qator qo'shish degani va bu alohida qaror: hujjatning o'zi
   * ham bunday sessiyada bo'sh massiv kutadi ("ma'lumot
   * saqlanmagan"), shuning uchun panel buzilmaydi.
   */
  async sessionDetail(sessionId: string): Promise<AdminSessionDto> {
    return { ...(await this.sessionView(sessionId)), heartbeats: [] };
  }

  private async sessionView(sessionId: string): Promise<AdminSessionDto> {
    const [row] = await this.sessions.query(`${SESSION_SELECT} WHERE s.id = $1::uuid`, [sessionId]);
    if (!row) {
      throw new NotFoundException('gamification.session_not_found');
    }
    return toSessionView(row);
  }

  /**
   * "Normal deb belgilash" (§3.3).
   *
   * Yong'oqlarga tegilmaydi — bu shunchaki operator qarori:
   * bayroq chiqqan, lekin sessiya haqiqiy. Faqat `OPEN` dan
   * o'tadi: hal qilingan ishni qayta "normal" qilish qaror
   * tarixini yashirib qo'yardi.
   */
  async dismissSession(
    sessionId: string,
    adminId: string,
    reason: string,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<AdminSessionDto> {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (!session) {
      throw new NotFoundException('gamification.session_not_found');
    }
    if (session.reviewStatus !== SessionReviewStatus.OPEN) {
      throw new BadRequestException('gamification.session_not_open');
    }
    // Boshqa moderatsiya amallari kabi: admin o'z ishini o'zi
    // yopa olmasin.
    await this.assertTarget(session.userId, adminId);

    // Yangilash **shartli**: tekshiruv va yozuv orasida boshqa
    // operator sessiyani bekor qilib ulgursa, "normal" yozuvi
    // uning qarorini bosib ketar va yong'oq ledgerdan ketgan
    // holda ish "normal" bo'lib ko'rinardi.
    const updated = await this.sessions.update(
      { id: sessionId, reviewStatus: SessionReviewStatus.OPEN },
      {
        reviewStatus: SessionReviewStatus.DISMISSED,
        reviewReason: reason,
        reviewedAt: new Date(),
        reviewedBy: adminId,
      },
    );
    if (!updated.affected) {
      throw new BadRequestException('gamification.session_not_open');
    }
    await this.audit.record({
      actorId: adminId,
      action: AuditAction.SESSION_DISMISS,
      entityType: AuditEntityType.ACTIVITY_SESSION,
      entityId: sessionId,
      entityLabel: await this.sessionLabel(session),
      before: { reviewStatus: session.reviewStatus },
      after: { reviewStatus: SessionReviewStatus.DISMISSED },
      reason,
      ...context,
    });
    return this.sessionView(sessionId);
  }

  /**
   * Anti-cheat ro'yxati: bayroqli sessiyasi borlar **∪**
   * kuzatuvdagilar (§3.5).
   *
   * Nega birlashma: kuzatuvga olingan odamning hozir ochiq ishi
   * bo'lmasligi mumkin, lekin operator uni ro'yxatda ko'rib
   * turishi kerak — kuzatuvning butun maqsadi shu.
   *
   * Tartib `openCases DESC, lastFlaggedAt DESC`: ko'proq ochiq
   * ishi borlar yuqorida, teng bo'lsa — yangiroq signal.
   */
  async antiCheatUsers(
    filter: AntiCheatUsersFilterDto,
  ): Promise<PaginatedResult<AntiCheatUserDto>> {
    const params: unknown[] = [];
    const having: string[] = [];
    if (filter.hasOpen) having.push('COALESCE(c.open_cases, 0) > 0');
    if (filter.watched) having.push('g.watched_at IS NOT NULL');
    if (filter.search) {
      params.push(filter.search, filter.search);
      having.push(
        `(u."fullName" ILIKE '%' || $${params.length - 1} || '%'
          OR replace(u.phone, ' ', '') ILIKE '%' || replace($${params.length}, ' ', '') || '%')`,
      );
    }
    const condition = having.length ? having.join(' AND ') : 'TRUE';

    // Sessiya hisoblari bir marta, foydalanuvchi bo'yicha
    // yig'iladi: har qator uchun alohida so'rov N+1 bo'lardi.
    const cte = `
      WITH cases AS (
        SELECT user_id,
               COUNT(*) FILTER (WHERE review_status = 'OPEN')::int AS open_cases,
               COUNT(*) FILTER (WHERE review_status = 'CONFIRMED')::int AS confirmed_cases,
               COUNT(*) FILTER (WHERE review_status = 'DISMISSED')::int AS dismissed_cases,
               MAX(started_at) AS last_flagged_at
          FROM activity_sessions
         WHERE array_length(flags, 1) > 0
         GROUP BY user_id
      )`;

    const fromWhere = `
      FROM users u
      LEFT JOIN cases c ON c.user_id = u.id
      LEFT JOIN user_gamification g ON g.user_id = u.id
      WHERE u.deleted_at IS NULL
        -- Birlashma shu yerda: bayroqli sessiyasi bor **yoki**
        -- kuzatuvdagi foydalanuvchilar.
        AND (c.user_id IS NOT NULL OR g.watched_at IS NOT NULL)
        AND ${condition}`;

    const [{ total }] = await this.sessions.query(
      `${cte} SELECT COUNT(*)::int AS total ${fromWhere}`,
      params,
    );

    const rows = await this.sessions.query(
      `${cte}
       SELECT u.id, u."fullName" AS full_name, u.phone, u.email,
              COALESCE(c.open_cases, 0) AS open_cases,
              COALESCE(c.confirmed_cases, 0) AS confirmed_cases,
              COALESCE(c.dismissed_cases, 0) AS dismissed_cases,
              c.last_flagged_at,
              COALESCE(g.acorns_total, 0) AS acorns_total,
              (g.watched_at IS NOT NULL) AS watched,
              -- Muddati o'tgan chetlatish **kuchda emas**: reyting
              -- ham, foydalanuvchi kartasi ham shunday hisoblaydi.
              -- Faqat bayroqqa qarasak, operator allaqachon
              -- tugagan chetlatishni "bor" deb ko'rib, hech kimni
              -- chetlatmay qo'yardi.
              COALESCE(
                (g.leaderboard_ban_global OR g.leaderboard_ban_friends)
                  AND (g.leaderboard_ban_until IS NULL
                       OR g.leaderboard_ban_until >= CURRENT_DATE),
                false
              ) AS banned
       ${fromWhere}
        ORDER BY COALESCE(c.open_cases, 0) DESC, c.last_flagged_at DESC NULLS LAST, u.id DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filter.limit, filter.skip],
    );

    const topFlags = await this.topFlagsFor(rows.map((row: { id: string }) => row.id));
    const items: AntiCheatUserDto[] = rows.map((row: Record<string, any>) => ({
      user: {
        id: row.id,
        fullName: row.full_name ?? null,
        phone: row.phone ?? null,
        email: row.email ?? null,
      },
      openCases: row.open_cases,
      confirmedCases: row.confirmed_cases,
      dismissedCases: row.dismissed_cases,
      lastFlaggedAt: row.last_flagged_at ?? null,
      topFlags: flagViews(topFlags.get(row.id)),
      acornsTotal: row.acorns_total,
      watched: row.watched,
      leaderboardBanned: row.banned,
    }));

    return new PaginatedResult(items, total, filter.page, filter.limit);
  }

  /** Har foydalanuvchining eng ko'p uchragan uchta bayrog'i. */
  private async topFlagsFor(userIds: string[]): Promise<Map<string, string[]>> {
    if (!userIds.length) return new Map();

    const rows: { user_id: string; flag: string }[] = await this.sessions.query(
      `SELECT user_id, flag
         FROM (
           SELECT s.user_id, f AS flag, COUNT(*) AS n,
                  ROW_NUMBER() OVER (PARTITION BY s.user_id ORDER BY COUNT(*) DESC, f ASC) AS rn
             FROM activity_sessions s, unnest(s.flags) AS f
            WHERE s.user_id = ANY($1::uuid[])
            GROUP BY s.user_id, f
         ) ranked
        WHERE rn <= 3
        ORDER BY user_id, rn`,
      [userIds],
    );

    const map = new Map<string, string[]>();
    for (const row of rows) {
      const list = map.get(row.user_id);
      if (list) list.push(row.flag);
      else map.set(row.user_id, [row.flag]);
    }
    return map;
  }

  /** Anti-cheat sahifasining yuqori qatori (§3.6). */
  async antiCheatSummary(): Promise<AntiCheatSummaryDto> {
    const [row] = await this.sessions.query(
      `SELECT
         (SELECT COUNT(*)::int FROM activity_sessions WHERE review_status = 'OPEN')
           AS open_cases,
         -- updated_at bo'yicha, started_at emas: oflayn
         -- to'plam eski sanali sessiyaga bayroq qo'yadi va
         -- boshlanish vaqtiga qarasak, bugun ochilgan ish
         -- "oxirgi sutka" plitkasida umuman ko'rinmasdi.
         --
         -- Faqat **signal** sanaladi (§3.7): plitka operatorga
         -- "bugun nechta shubhali narsa bo'ldi" deb aytadi, hisob
         -- sabablari esa (kitob fonda qolgan va h.k.) har kuni
         -- yuzlab bo'ladi va raqamni ma'nosiz qilardi — prodda
         -- 810 sessiyada 238 ta BACKGROUND bor.
         (SELECT COUNT(*)::int FROM activity_sessions
           WHERE NOT (flags <@ $1::text[]) AND updated_at >= now() - interval '24 hours')
           AS flagged_last24h,
         (SELECT COUNT(*)::int FROM activity_sessions
           WHERE review_status = 'CONFIRMED' AND reviewed_at >= now() - interval '30 days')
           AS confirmed_last30d,
         (SELECT COALESCE(SUM(acorns_revoked), 0)::int FROM activity_sessions
           WHERE reviewed_at >= now() - interval '30 days')
           AS acorns_revoked_last30d,
         (SELECT COUNT(*)::int FROM user_gamification WHERE watched_at IS NOT NULL)
           AS watched_users`,
      [[...REASON_CODES]],
    );

    return {
      openCases: row.open_cases,
      flaggedLast24h: row.flagged_last24h,
      confirmedLast30d: row.confirmed_last30d,
      acornsRevokedLast30d: row.acorns_revoked_last30d,
      watchedUsers: row.watched_users,
    };
  }

  /** Chetlatish muddati o'tmishda bo'lmasin. */
  private assertFuture(until: string | null): void {
    if (until !== null && until < toDayKey(new Date())) {
      throw new BadRequestException('gamification.ban_until_in_past');
    }
  }

  /** Audit yorlig'i: "Ism · Kitob" (§3.3). */
  private async sessionLabel(session: ActivitySession): Promise<string> {
    const [row] = await this.sessions.query(
      `SELECT u."fullName" AS name, b.title AS title
         FROM activity_sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN books b ON b.id = s.book_id
        WHERE s.id = $1::uuid`,
      [session.id],
    );
    const book = row?.title ? localize(row.title, 'uz') : '';
    return [row?.name, book].filter(Boolean).join(' · ') || session.id;
  }

  /**
   * Seriyani qo'lda o'rnatadi (§2.5).
   *
   * `streakLastDayKey` **kechagi** kunga qo'yiladi: bugunga
   * qo'yilsa dvigatel bugungi kunni allaqachon hisoblangan deb
   * ko'rib, foydalanuvchi bugun o'qisa ham seriya o'smasdi;
   * eski kunga qo'yilsa esa oradagi kunlar "o'tkazilgan" deb
   * hisoblanib, tiklangan seriya darhol uzilardi.
   */
  async setStreak(
    userId: string,
    adminId: string,
    dto: SetStreakDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<Record<string, unknown>> {
    const target = await this.assertTarget(userId, adminId);
    const rules = await this.settings.getStreak();

    const { before, after } = await this.dataSource.transaction(async (em) => {
      const state = await this.state.lock(em, userId);
      const snapshot = { current: state.streakCurrent, best: state.streakBest };
      const best = Math.max(state.streakBest, dto.current);
      const yesterday = previousDayKey(toDayKey(new Date()));

      // Kursor **orqaga surilmaydi**. Foydalanuvchi bugun
      // maqsadni allaqachon bajargan bo'lsa, `closedThrough`
      // bugunga qo'yilgan; uni kechaga tortsak dvigatel
      // bugungi kunni ikkinchi marta hisoblar — seriya yana
      // +1 bo'lar va dushanba bo'lsa haftalik muzlatgich
      // ikkinchi marta berilardi.
      const closedThrough = this.laterDayKeyOf(state.streakClosedThrough, yesterday);
      // Seriya noldan tiklanayotgan bo'lsa ham kursor
      // saqlanadi: `null` qilinsa `settleDays` doim erta
      // qaytib, oradagi kunlar umuman yopilmasdi.
      const lastDayKey =
        dto.current > 0 ? this.laterDayKeyOf(state.streakLastDayKey, yesterday) : null;

      await em.update(
        UserGamification,
        { userId },
        {
          streakCurrent: dto.current,
          streakBest: best,
          streakLastDayKey: lastDayKey,
          streakClosedThrough: closedThrough,
        },
      );
      return { before: snapshot, after: { current: dto.current, best, lastDayKey } };
    });

    await this.audit.record({
      actorId: adminId,
      action: AuditAction.STREAK_SET,
      entityType: AuditEntityType.USER,
      entityId: userId,
      entityLabel: userLabel(target),
      before,
      after,
      reason: dto.reason,
      ...context,
    });

    if (dto.notifyUser === true) {
      await this.notify(
        userId,
        { uz: 'Seriyangiz tiklandi' },
        {
          uz: `Seriyangiz ${dto.current} kunga tiklandi.`,
        },
      );
    }
    return this.streakView(userId, rules.freezeMaxStored);
  }

  /**
   * Muzlatgich beradi (§2.6).
   *
   * Chegara **barcha manbalarga** tegishli (Q8), shuning uchun
   * sovg'adan kelgani kabi bu ham `freezeMaxStored` dan
   * oshmaydi — lekin bu yerda jimgina qisqartirilmaydi, aks
   * holda operator "berdim" deb o'ylar, foydalanuvchida esa
   * hech narsa o'zgarmasdi.
   */
  async grantFreezes(
    userId: string,
    adminId: string,
    dto: GrantFreezesDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<Record<string, unknown>> {
    const target = await this.assertTarget(userId, adminId);
    const rules = await this.settings.getStreak();

    const before = await this.dataSource.transaction(async (em) => {
      const state = await this.state.lock(em, userId);
      if (state.freezesAvailable + dto.count > rules.freezeMaxStored) {
        throw new BadRequestException('gamification.freeze_limit_exceeded');
      }
      await em.update(
        UserGamification,
        { userId },
        { freezesAvailable: state.freezesAvailable + dto.count },
      );
      return state.freezesAvailable;
    });

    await this.audit.record({
      actorId: adminId,
      action: AuditAction.FREEZE_GRANT,
      entityType: AuditEntityType.USER,
      entityId: userId,
      entityLabel: userLabel(target),
      before: { freezesAvailable: before },
      after: { freezesAvailable: before + dto.count },
      reason: dto.reason,
      ...context,
    });

    if (dto.notifyUser === true) {
      await this.notify(
        userId,
        { uz: 'Muzlatgich berildi' },
        {
          uz: `Sizga ${dto.count} ta seriya muzlatgichi berildi.`,
        },
      );
    }
    return this.streakView(userId, rules.freezeMaxStored);
  }

  /**
   * Nishonni qo'lda beradi yoki olib qo'yadi (§2.7).
   *
   * `rewardAcorns` **avtomatik berilmaydi**: kerak bo'lsa admin
   * uni §2.3 orqali alohida qo'shadi. Olib qo'yilganda ham
   * avval berilgan yong'oq qaytarilmaydi — ledger faqat
   * qo'shiladi.
   *
   * **Diqqat:** qo'lda berilgan nishon keyinchalik qoida
   * bo'yicha ochilishini to'sib qo'yadi (`user_badges` kaliti
   * `(user, kod)`), ya'ni foydalanuvchi shartni halol
   * bajarganda mukofot bermaydi. Shuning uchun operator
   * yong'oqni o'sha paytda qo'shishi kerak — shartnoma ham
   * shuni aytadi (§2.7).
   */
  async setBadge(
    userId: string,
    adminId: string,
    code: string,
    dto: SetBadgeDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<Record<string, unknown>> {
    const user = await this.assertTarget(userId, adminId);
    const badges = await this.settings.getBadges();
    const definition = badges.find((badge) => badge.code === code);
    if (!definition) {
      throw new NotFoundException('gamification.badge_not_found');
    }

    const existing = await this.userBadges.findOne({ where: { userId, code } });
    if (dto.unlocked) {
      // Idempotent: allaqachon berilgan bo'lsa vaqti
      // o'zgartirilmaydi — tarix saqlanadi.
      // `ON CONFLICT` — oraliqda parallel heartbeat o'sha
      // nishonni ochsa, `insert` birlamchi kalitni buzib 500
      // qaytarardi; amal esa idempotent bo'lishi kerak (§2.7).
      await this.userBadges.query(
        `INSERT INTO user_badges (user_id, code, source, reward_acorns)
         VALUES ($1::uuid, $2::varchar, 'ADMIN', 0)
         ON CONFLICT (user_id, code) DO NOTHING`,
        [userId, code],
      );
    } else if (existing) {
      // Qator **o'chirilmaydi**, `unlockedAt` nolga tushadi
      // (§2.7). O'chirilsa qoida bo'yicha qayta ochilar va
      // ledger kaliti allaqachon band bo'lgani uchun
      // `rewardAcorns` nolga yozilib, foydalanuvchi aslida
      // olgan yong'oq kartada "+0" bo'lib ko'rinardi.
      await this.userBadges.update({ userId, code }, { unlockedAt: null });
    }

    await this.audit.record({
      actorId: adminId,
      action: dto.unlocked ? AuditAction.BADGE_GRANT : AuditAction.BADGE_REVOKE,
      entityType: AuditEntityType.USER,
      entityId: userId,
      // `audit_logs.entity_label` — `varchar(200)`; oshib
      // ketsa insert yiqilar va xato yutilgani uchun amal
      // jurnalga **umuman** tushmasdi.
      entityLabel: `${userLabel(user)} · ${definition.name.uz}`.slice(0, 200),
      before: { unlocked: existing !== null },
      after: { unlocked: dto.unlocked },
      reason: dto.reason,
      ...context,
    });

    if (dto.notifyUser === true && dto.unlocked) {
      await this.notify(
        userId,
        { uz: 'Yangi nishon' },
        { uz: `«${definition.name.uz}» nishoni ochildi.` },
      );
    }

    const fresh = await this.userBadges.findOne({ where: { userId, code } });
    return {
      code,
      unlockedAt: fresh?.unlockedAt ?? null,
      source: fresh?.source ?? null,
    };
  }

  /**
   * Reytingdan chetlatish (moderation.md §2.4).
   *
   * Yong'oq va ochko **saqlanadi**: chetlatish ro'yxatda
   * ko'rinishni to'xtatadi, jazo sifatida balansni yechmaydi —
   * buning uchun alohida amal (`SESSION_REVERSAL`) bor.
   *
   * `until` o'tmishdagi sana bo'lsa rad etiladi: shu zahoti
   * tugaydigan cheklov operatorga "qo'ydim" deb ko'rinar,
   * amalda esa hech narsa qilmasdi.
   */
  async setLeaderboardBan(
    userId: string,
    adminId: string,
    dto: LeaderboardBanDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<Record<string, unknown> | null> {
    const target = await this.assertTarget(userId, adminId);
    const state = await this.state.ensure(userId);

    const until = dto.until ?? null;
    this.assertFuture(until);

    const active = dto.global || dto.friends;
    const before = {
      global: state.leaderboardBanGlobal,
      friends: state.leaderboardBanFriends,
      until: state.leaderboardBanUntil,
    };

    await this.dataSource.getRepository(UserGamification).update(
      { userId },
      active
        ? {
            leaderboardBanGlobal: dto.global,
            leaderboardBanFriends: dto.friends,
            leaderboardBanUntil: until,
            leaderboardBanReason: dto.reason,
            leaderboardBannedAt: new Date(),
            leaderboardBannedBy: adminId,
          }
        : {
            leaderboardBanGlobal: false,
            leaderboardBanFriends: false,
            leaderboardBanUntil: null,
            leaderboardBanReason: null,
            leaderboardBannedAt: null,
            leaderboardBannedBy: null,
          },
    );

    await this.audit.record({
      actorId: adminId,
      action: active ? AuditAction.LEADERBOARD_BAN : AuditAction.LEADERBOARD_UNBAN,
      entityType: AuditEntityType.USER,
      entityId: userId,
      entityLabel: userLabel(target),
      before,
      after: { global: dto.global, friends: dto.friends, until },
      reason: dto.reason,
      ...context,
    });

    return active ? this.banView(await this.state.ensure(userId)) : null;
  }

  /**
   * Anti-cheat kuzatuvi (§2.8).
   *
   * Foydalanuvchiga **ko'rinmaydi** va hech narsani
   * cheklamaydi — bu faqat operator ro'yxati uchun belgi.
   */
  async setWatch(
    userId: string,
    adminId: string,
    dto: SetWatchDto,
    context: Pick<AuditRecord, 'ip' | 'userAgent'> = {},
  ): Promise<Record<string, unknown> | null> {
    const target = await this.assertTarget(userId, adminId);
    const state = await this.state.ensure(userId);
    const before = state.watchedAt !== null;

    await this.dataSource
      .getRepository(UserGamification)
      .update(
        { userId },
        dto.watched
          ? { watchReason: dto.reason, watchedAt: new Date(), watchedBy: adminId }
          : { watchReason: null, watchedAt: null, watchedBy: null },
      );

    await this.audit.record({
      actorId: adminId,
      action: dto.watched ? AuditAction.USER_WATCH : AuditAction.USER_UNWATCH,
      entityType: AuditEntityType.USER,
      entityId: userId,
      entityLabel: userLabel(target),
      before: { watched: before },
      after: { watched: dto.watched },
      reason: dto.reason,
      ...context,
    });

    if (!dto.watched) {
      return null;
    }
    const admin = await this.users.findOne({ where: { id: adminId }, withDeleted: true });
    const fresh = await this.state.ensure(userId);
    return {
      reason: fresh.watchReason,
      since: fresh.watchedAt,
      by: actorView(admin) ?? { id: adminId, fullName: null },
    };
  }

  /** Ikkisidan kechrog'i; `null` hisobga olinmaydi. */
  private laterDayKeyOf(a: string | null, b: string): string {
    return a !== null && a > b ? a : b;
  }

  /** Kartadagi kuzatuv bloki; kuzatuvda bo'lmasa `null`. */
  /**
   * §2.4 javobi; cheklov yo'q yoki **muddati o'tgan** bo'lsa `null`.
   *
   * Muddat tugagach cheklov avtomatik yechiladi (§2.4), ya'ni
   * kartada ham ko'rinmasligi kerak — aks holda operator
   * amalda ishlamayotgan cheklovni ko'rib turardi.
   */
  private async banView(state: UserGamification): Promise<Record<string, unknown> | null> {
    if (state.leaderboardBannedAt === null) return null;
    if (state.leaderboardBanUntil !== null && state.leaderboardBanUntil < toDayKey(new Date())) {
      return null;
    }

    const admin = state.leaderboardBannedBy
      ? await this.users.findOne({ where: { id: state.leaderboardBannedBy }, withDeleted: true })
      : null;
    return {
      global: state.leaderboardBanGlobal,
      friends: state.leaderboardBanFriends,
      until: state.leaderboardBanUntil,
      reason: state.leaderboardBanReason,
      bannedAt: state.leaderboardBannedAt,
      bannedBy: actorView(admin),
    };
  }

  private async watchView(state: UserGamification): Promise<Record<string, unknown> | null> {
    if (state.watchedAt === null) {
      return null;
    }
    const admin = state.watchedBy
      ? await this.users.findOne({ where: { id: state.watchedBy }, withDeleted: true })
      : null;
    return {
      reason: state.watchReason,
      since: state.watchedAt,
      by: actorView(admin),
    };
  }

  /**
   * Foydalanuvchi mavjudligini tekshiradi va admin **o'ziga**
   * amal qilmayotganiga ishonch hosil qiladi.
   *
   * Bitta joyda: himoyani har endpointda qo'lda takrorlash
   * ularning ajralib ketishiga olib keldi — `adjust` da bor
   * edi, seriya va nishonda esa yo'q, holbuki ularning
   * iqtisodiy og'irligi bir xil (`streakBest` ni ko'tarish
   * `STREAK_7/30/100` nishonlarini va ularning yong'og'ini,
   * `streakCurrent` esa barcha seriya qutilarini ochadi).
   */
  private async assertTarget(userId: string, adminId: string): Promise<User> {
    if (adminId === userId) {
      throw new ForbiddenException('gamification.cannot_adjust_self');
    }
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('admin.user_not_found');
    }
    return user;
  }

  /** §2.5/§2.6 javobi. */
  private async streakView(userId: string, freezesMax: number): Promise<Record<string, unknown>> {
    const state = await this.state.ensure(userId);
    return {
      current: state.streakCurrent,
      best: state.streakBest,
      freezesAvailable: state.freezesAvailable,
      freezesMax,
      lastDayKey: state.streakLastDayKey,
    };
  }

  /** Ledger yozuvining admin ko'rinishi. */
  private toLedgerView(entry: AcornLedger, adminId: string): Record<string, unknown> {
    return {
      id: entry.id,
      ruleCode: entry.code,
      amount: entry.amount,
      dayKey: entry.dayKey,
      countsForLeaderboard: entry.countsForLeaderboard,
      reversesId: entry.reversesId,
      admin: { id: (entry.meta?.adminId as string | undefined) ?? adminId, fullName: null },
      reason: (entry.meta?.reason as string | undefined) ?? null,
      createdAt: entry.createdAt,
    };
  }

  /** Ledger yig'indisi — kartadagi qo'shimcha raqamlar uchun. */
  private async sumLedger(
    userId: string,
    options: { leaderboardOnly?: boolean; dayKey?: string; positiveOnly?: boolean },
  ): Promise<number> {
    const [row] = await this.ledger.query(
      `SELECT COALESCE(SUM(amount), 0)::int AS total
         FROM acorn_ledger
        WHERE user_id = $1::uuid
          AND ($2::boolean = false OR counts_for_leaderboard = true)
          AND ($3::varchar IS NULL OR day_key = $3::date)
          AND ($4::boolean = false OR amount > 0)`,
      [
        userId,
        options.leaderboardOnly === true,
        options.dayKey ?? null,
        options.positiveOnly === true,
      ],
    );
    return Number(row?.total ?? 0);
  }
}

/**
 * Anti-cheat ro'yxatining umumiy `SELECT` i (§3.1).
 *
 * Bitta joyda: ro'yxat, tafsilot va qarorlardan keyingi javob
 * **bir xil obyektni** qaytarishi kerak, aks holda panel
 * qarordan keyin boshqacha shakl olardi.
 */
const SESSION_SELECT = `
  SELECT s.id, s.format, s.device_id, s.started_at, s.ended_at,
         s.raw_seconds, s.accepted_seconds, s.pages_valid, s.acorns_earned,
         s.flags, s.review_status, s.review_reason, s.reviewed_at,
         s.acorns_revoked,
         u.id AS user_id, u."fullName" AS user_name, u.phone AS user_phone,
         u.email AS user_email,
         b.id AS book_id, b.title AS book_title,
         -- Qaror qabul qilgan operator shu so'rovda: alohida
         -- findOne qilinsa, 20 qatorli sahifa 20 ta qo'shimcha
         -- so'rov berardi. LEFT JOIN o'chirilgan adminni ham
         -- oladi (deleted_at bo'yicha filtr yo'q) -- ishdan
         -- ketgan operatorning qarori egasiz qolmasligi kerak.
         ra.id AS reviewer_id, ra."fullName" AS reviewer_name
    FROM activity_sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN books b ON b.id = s.book_id
    LEFT JOIN users ra ON ra.id = s.reviewed_by`;

/** Xom qatorni panel kutgan shaklga o'giradi. */
function toSessionView(row: Record<string, any>): AdminSessionDto {
  return {
    id: row.id,
    user: {
      id: row.user_id,
      fullName: row.user_name ?? null,
      phone: row.user_phone ?? null,
      email: row.user_email ?? null,
    },
    book: row.book_id ? { id: row.book_id, title: row.book_title } : null,
    format: row.format,
    deviceId: row.device_id ?? null,
    startedAt: row.started_at,
    endedAt: row.ended_at ?? null,
    rawSeconds: row.raw_seconds,
    acceptedSeconds: row.accepted_seconds,
    pagesValid: row.pages_valid,
    acornsEarned: row.acorns_earned,
    // Nomlangan shaklda — g'olib va taklif ro'yxatlari bilan bir xil.
    // Xom kod qaytarilsa panel `label` ni o'zi chizishi kerak bo'lardi
    // va `kind` bo'yicha filtrlay olmasdi (moderation.md §3.7).
    flags: flagViews(row.flags),
    reviewStatus: row.review_status ?? null,
    reviewReason: row.review_reason ?? null,
    reviewedAt: row.reviewed_at ?? null,
    reviewedBy: row.reviewer_id
      ? { id: row.reviewer_id, fullName: row.reviewer_name ?? null }
      : null,
    acornsRevoked: row.acorns_revoked ?? 0,
  };
}
