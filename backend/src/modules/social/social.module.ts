import { NotificationsModule } from '@modules/notifications/notifications.module';
import { ReferralSubscriptionService } from './referral-subscription.service';
import { ReferralSubscriptionReward } from './referral-subscription-reward.entity';
import { Module, OnModuleInit, forwardRef } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { AuditModule } from '@modules/audit/audit.module';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { GamificationModule } from '@modules/gamification/gamification.module';
import { NOTIFICATIONS_QUEUE } from '@modules/notifications/notifications.constants';
import { SettingsModule } from '@modules/settings/settings.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { User } from '@modules/users/entities/user.entity';
import { AdminInvitesController } from './admin-invites.controller';
import {
  AdminLeaderboardController,
  AdminLeaderboardReviewController,
} from './admin-leaderboard.controller';
import { AdminLeaderboardService } from './admin-leaderboard.service';
import { AdminFulfillmentController } from './admin-fulfillment.controller';
import { Fulfillment } from './fulfillment.entity';
import { FulfillmentService } from './fulfillment.service';
import { WrappedReport } from './wrapped-report.entity';
import { WrappedRun } from './wrapped-run.entity';
import { AdminWrappedService } from './admin-wrapped.service';
import { WrappedProcessor } from './wrapped.processor';
import { AdminWrappedController } from './admin-wrapped.controller';
import { WrappedService } from './wrapped.service';
import { AdminInvitesService } from './admin-invites.service';
import { Friendship } from './friendship.entity';
import { FriendsService } from './friends.service';
import { Invite } from './invite.entity';
import { LeaderboardPeriodRow } from './leaderboard-period.entity';
import { LeaderboardSnapshot } from './leaderboard-snapshot.entity';
import { LeaderboardWinner } from './leaderboard-winner.entity';
import { InviteCode } from './invite-code.entity';
import { InviteRewardService } from './invite-reward.service';
import { InvitesService } from './invites.service';
import { LeaderboardAward } from './leaderboard-award.entity';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { FriendsChampionService } from './friends-champion.service';
import { LeaderboardCloseService } from './leaderboard-close.service';
import { LeaderboardController } from './leaderboard.controller';
import { LeaderboardService } from './leaderboard.service';
import { MeSocialController } from './me-social.controller';
import { PrizesService } from './prizes.service';
import { SocialSettingsService } from './social-settings.service';
import { SocialProcessor } from './social.processor';
import {
  FULFILLMENT_SCAN_JOB,
  FULFILLMENT_SCAN_PATTERN,
  INVITE_REWARD_JOB,
  INVITE_REWARD_PATTERN,
  LEADERBOARD_CLOSE_JOB,
  LEADERBOARD_CLOSE_PATTERN,
  SOCIAL_QUEUE,
  WRAPPED_QUEUE,
  WRAPPED_PRECOMPUTE_JOB,
  WRAPPED_PRECOMPUTE_PATTERN,
} from './social.constants';

/**
 * Ijtimoiy qism (BACKEND_API.md §3.13–§3.15).
 *
 * Hozir: do'stlar, takliflar va reytinglar. Sovrinlar va yil
 * yakuni keyingi bandlarda shu modulga qo'shiladi.
 *
 * Bog'liqlik **ikki tomonlama** (2026-11-17 dan): ijtimoiy modul
 * gamifikatsiyadan yong'oq ledgeri va bayram hodisalarini oladi,
 * gamifikatsiya esa admin kartasidagi `leaderboardRanks` uchun
 * `LeaderboardService` ni oladi (`moderation.md` §2.1). Shuning
 * uchun ikkala tomonda `forwardRef`. Reyting tartibini kartada
 * qayta yozish ikkinchi haqiqat manbai bo'lardi — chetlatish,
 * `HIDDEN` va `minMinutesToAppear` qoidalari ikki joyda ajralib
 * ketardi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ReferralSubscriptionReward,
      Invite,
      InviteCode,
      Friendship,
      User,
      AcornLedger,
      LeaderboardPeriodRow,
      LeaderboardSnapshot,
      LeaderboardWinner,
      LeaderboardAward,
      Fulfillment,
      WrappedReport,
      WrappedRun,
    ]),
    BullModule.registerQueue({ name: SOCIAL_QUEUE }),
    // Uzoq qayta hisoblash umumiy navbatni to'smasin.
    BullModule.registerQueue({ name: WRAPPED_QUEUE }),
    // Ikki tomonlama bog'liqlik: `GamificationModule` admin kartasi uchun
    // `LeaderboardService` ni oladi (`moderation.md` §2.1).
    forwardRef(() => GamificationModule),
    // Sovrin obunasi (`SUBSCRIPTION_GRANT`) shu yerdan beriladi.
    SubscriptionsModule,
    // `referral` kaliti shu yerdan o'qiladi.
    SettingsModule,
    // Taklifni rad etish jurnalga yoziladi (§13).
    AuditModule,
    // Taklif qabul qilinganda taklif qiluvchiga xabar (#29.1) —
    // yuborish **bu modulda emas**: `TEMPLATE_SEND_JOB` navbatga
    // qo'yiladi va uni `NotificationsProcessor` bajaradi, ya'ni
    // FCM chaqiruvi `POST /invites/redeem` javobini kutib
    // turmaydi.
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    // Referal obuna mukofoti (B11) bildirishnomasi — skanerda, ya'ni
    // so'rovni kuttirmaydi. Aylanma import yo'q: `NotificationsModule`
    // ijtimoiy modulga bog'lanmaydi.
    NotificationsModule,
  ],
  controllers: [
    MeSocialController,
    LeaderboardController,
    AdminInvitesController,
    AdminLeaderboardController,
    AdminLeaderboardReviewController,
    AdminFulfillmentController,
    AdminWrappedController,
  ],
  providers: [
    InvitesService,
    FriendsService,
    LeaderboardService,
    LeaderboardCloseService,
    FriendsChampionService,
    PrizesService,
    AdminLeaderboardService,
    LeaderboardAwardService,
    FulfillmentService,
    WrappedService,
    AdminWrappedService,
    WrappedProcessor,
    InviteRewardService,
    AdminInvitesService,
    SocialSettingsService,
    SocialProcessor,
    ReferralSubscriptionService,
  ],
  // `LeaderboardService` — admin kartasidagi `leaderboardRanks` uchun
  // (`GamificationModule`, `moderation.md` §2.1). Ikki modul bir-biriga
  // murojaat qiladi, shuning uchun u tomonda `forwardRef`.
  exports: [FriendsService, LeaderboardService],
})
export class SocialModule implements OnModuleInit {
  constructor(
    @InjectQueue(SOCIAL_QUEUE)
    private readonly queue: Queue,
  ) {}

  /** Davriy ishni ro'yxatga oladi (idempotent). */
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      INVITE_REWARD_JOB,
      { pattern: INVITE_REWARD_PATTERN },
      { name: INVITE_REWARD_JOB },
    );
    // Zona aniq ko'rsatiladi: aks holda BullMQ server zonasida
    // hisoblar va UTC'dagi prodda 08:05 (Toshkent) da ishlardi.
    await this.queue.upsertJobScheduler(
      LEADERBOARD_CLOSE_JOB,
      { pattern: LEADERBOARD_CLOSE_PATTERN, tz: 'Asia/Tashkent' },
      { name: LEADERBOARD_CLOSE_JOB },
    );
    await this.queue.upsertJobScheduler(
      FULFILLMENT_SCAN_JOB,
      { pattern: FULFILLMENT_SCAN_PATTERN },
      { name: FULFILLMENT_SCAN_JOB },
    );
    await this.queue.upsertJobScheduler(
      WRAPPED_PRECOMPUTE_JOB,
      { pattern: WRAPPED_PRECOMPUTE_PATTERN, tz: 'Asia/Tashkent' },
      { name: WRAPPED_PRECOMPUTE_JOB },
    );
  }
}
