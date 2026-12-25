import { Module, OnModuleInit, forwardRef } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { AccessModule } from '@modules/access/access.module';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { User } from '@modules/users/entities/user.entity';
import { AuditModule } from '@modules/audit/audit.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { Friendship } from '@modules/social/friendship.entity';
import { SocialModule } from '@modules/social/social.module';
import { AcornLedger } from './acorn-ledger.entity';
import { Celebration } from './celebration.entity';
import { ActivityHistoryService } from './activity-history.service';
import {
  AdminAntiCheatController,
  AdminGamificationController,
} from './admin-gamification.controller';
import { AdminAntiCheatUsersController } from './admin-anti-cheat.controller';
import { AdminGamificationService } from './admin-gamification.service';
import { BadgeProgressService } from './badge-progress.service';
import { BadgeRarityService } from './badge-rarity.service';
import { BadgesService } from './badges.service';
import { RewardGrantService } from './reward-grant.service';
import { RewardsService } from './rewards.service';
import { YearlyChallengeService } from './yearly-challenge.service';
import { ActivityStatsService } from './activity-stats.service';
import { CelebrationsService } from './celebrations.service';
import { BookProgressService } from './book-progress.service';
import { ChapterProgressService } from './chapter-progress.service';
import { DailyActivityService } from './daily-activity.service';
import { RulesEngineService } from './rules-engine.service';
import { AcornLedgerService } from './acorn-ledger.service';
import { ActivityController } from './activity.controller';
import { ActivityInterval } from './activity-interval.entity';
import { ActivitySession } from './activity-session.entity';
import { ActivitySessionService } from './activity-session.service';
import { SessionSignalsService } from './session-signals.service';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { LevelService } from './level.service';
import { GamificationViewService } from './gamification-view.service';
import { StreakReadService } from './streak-read.service';
import { MeGamificationController } from './me-gamification.controller';
import { DailyActivity } from './daily-activity.entity';
import {
  BADGE_RARITY_JOB,
  CELEBRATION_NOTIFY_JOB,
  GAMIFICATION_QUEUE,
  GOAL_REMINDER_JOB,
  IDLE_SESSION_JOB,
} from './gamification.constants';
import { GamificationProcessor } from './gamification.processor';
import { CelebrationNotifierService } from './celebration-notifier.service';
import { SubscriptionAcornsService } from './subscription-acorns.service';
import { GoalReminderService } from './goal-reminder.service';
import { BadgeRarity } from './badge-rarity.entity';
import { UserGift } from './user-gift.entity';
import { UserReward } from './user-reward.entity';
import { UserBadge } from './user-badge.entity';
import { UserGamification } from './user-gamification.entity';

/**
 * Gamifikatsiya yadrosi (BACKEND_API.md §3.2–§3.12, §4).
 *
 * Hozir: yong'oq ledgeri va o'qish sessiyalari (vaqt o'lchash +
 * anti-cheat). Qoidalar dvigateli, seriya, nishonlar va sovg'alar
 * keyingi bandlarda qo'shiladi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AcornLedger,
      UserGamification,
      ActivitySession,
      ActivityInterval,
      DailyActivity,
      Celebration,
      UserBadge,
      BadgeRarity,
      UserReward,
      UserGift,
      Book,
      BookEdition,
      ReadingProgress,
      User,
      // Do'stlar soni — admin kartasidagi `totals.friendsCount`
      // (`moderation.md` §2.1). Entity import, modul emas: `SocialModule`
      // allaqachon `GamificationModule` ga bog'langan.
      Friendship,
    ]),
    BullModule.registerQueue({ name: GAMIFICATION_QUEUE }),
    // Sessiya faqat ruxsatli kitob uchun ochiladi (§4.4, Q16).
    AccessModule,
    // `antiCheat` sozlamasi (faqat server) shu yerdan o'qiladi.
    SettingsModule,
    // Qo'lda tuzatish va sessiyani bekor qilish jurnalga yoziladi.
    AuditModule,
    // `notifyUser: true` da foydalanuvchiga xabar beriladi.
    NotificationsModule,
    // Sovg'a obunasi (`SUBSCRIPTION_TRIAL`/`GRANT`) shu yerdan beriladi.
    SubscriptionsModule,
    // Admin kartasidagi `leaderboardRanks` (`moderation.md` §2.1) reyting
    // tartibini ilovadagi yo'l bilan hisoblaydi. `SocialModule` o'z
    // navbatida shu modulga bog'langan, shuning uchun `forwardRef`.
    forwardRef(() => SocialModule),
  ],
  controllers: [
    ActivityController,
    MeGamificationController,
    AdminGamificationController,
    AdminAntiCheatController,
    AdminAntiCheatUsersController,
  ],
  providers: [
    SessionSignalsService,
    AcornLedgerService,
    ActivitySessionService,
    GamificationSettingsService,
    GamificationStateService,
    GamificationViewService,
    LevelService,
    BadgesService,
    BadgeProgressService,
    BadgeRarityService,
    AdminGamificationService,
    RewardsService,
    RewardGrantService,
    GoalReminderService,
    CelebrationNotifierService,
    SubscriptionAcornsService,
    YearlyChallengeService,
    ActivityHistoryService,
    ActivityStatsService,
    StreakReadService,
    DailyActivityService,
    CelebrationsService,
    ChapterProgressService,
    BookProgressService,
    RulesEngineService,
    GamificationProcessor,
  ],
  exports: [
    AcornLedgerService,
    ActivitySessionService,
    GamificationStateService,
    CelebrationsService,
    // Ijtimoiy modul `earnRules[INVITE]` va daraja narvonini o'qiydi.
    GamificationSettingsService,
    // Reyting sovrini katalogdagi sovg'ani bera oladi (`REWARD_REF`).
    RewardGrantService,
    // Iqtibos saqlanganda `Iqtibosshunos` darhol ochilishi mumkin
    // (§3.26 javobidagi `celebrations[]`).
    BadgesService,
  ],
})
export class GamificationModule implements OnModuleInit {
  constructor(
    @InjectQueue(GAMIFICATION_QUEUE)
    private readonly queue: Queue,
  ) {}

  /** Davriy ishlarni ro'yxatga oladi (idempotent). */
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      IDLE_SESSION_JOB,
      { pattern: '* * * * *' }, // har daqiqada
      { name: IDLE_SESSION_JOB },
    );
    // Har daqiqada: eslatma vaqti foydalanuvchiga xos (`HH:mm`).
    // `tz` **kerak emas** — skaner Toshkent devor soatini o'zi
    // hisoblaydi (`toTashkentHhMm`), ya'ni ish qaysi zonada ishga
    // tushgani ahamiyatsiz.
    await this.queue.upsertJobScheduler(
      GOAL_REMINDER_JOB,
      { pattern: '* * * * *' },
      { name: GOAL_REMINDER_JOB },
    );
    // Yutuq bildirishnomalari outbox'i (#9, D9-6). `tz` kerak emas:
    // skaner vaqtga emas, `notified_at IS NULL` ga qaraydi.
    await this.queue.upsertJobScheduler(
      CELEBRATION_NOTIFY_JOB,
      { pattern: '* * * * *' },
      { name: CELEBRATION_NOTIFY_JOB },
    );
    // Kun chegarasidan (03:00) keyin: kecha ochilgan nishonlar
    // ham hisobga tushsin.
    await this.queue.upsertJobScheduler(
      BADGE_RARITY_JOB,
      // Zona aniq ko'rsatiladi: aks holda BullMQ server zonasida
      // hisoblar va UTC'dagi prodda 08:20 (Toshkent) da ishlardi.
      { pattern: '20 3 * * *', tz: 'Asia/Tashkent' },
      { name: BADGE_RARITY_JOB },
    );
  }
}
