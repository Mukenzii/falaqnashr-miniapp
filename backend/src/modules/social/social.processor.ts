import { ReferralSubscriptionService } from './referral-subscription.service';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { InviteRewardService } from './invite-reward.service';
import { FulfillmentService } from './fulfillment.service';
import { FriendsChampionService } from './friends-champion.service';
import { LeaderboardCloseService } from './leaderboard-close.service';
import { WrappedService } from './wrapped.service';
import {
  FULFILLMENT_SCAN_JOB,
  INVITE_REWARD_JOB,
  LEADERBOARD_CLOSE_JOB,
  SOCIAL_QUEUE,
  WRAPPED_PRECOMPUTE_JOB,
} from './social.constants';

/** Fon ishlari: taklif mukofoti, davr yopish, yetkazib berish navbati. */
@Processor(SOCIAL_QUEUE)
export class SocialProcessor extends WorkerHost {
  private readonly logger = new Logger(SocialProcessor.name);

  constructor(
    private readonly rewards: InviteRewardService,
    private readonly close: LeaderboardCloseService,
    private readonly friendsChampions: FriendsChampionService,
    private readonly fulfillments: FulfillmentService,
    private readonly wrapped: WrappedService,
    private readonly referralSubscriptions: ReferralSubscriptionService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case INVITE_REWARD_JOB:
        return this.processInvites();
      case LEADERBOARD_CLOSE_JOB:
        return this.processPeriods();
      case FULFILLMENT_SCAN_JOB:
        await this.fulfillments.scanPending();
        return;
      case WRAPPED_PRECOMPUTE_JOB:
        await this.wrapped.precompute();
        return;
      default:
        this.logger.warn(`Noma'lum ish: ${job.name}`);
    }
  }

  /**
   * Davr yopish + do'stlar chempionlari.
   *
   * Global davrlar snapshot bilan yopiladi, do'stlar chempionlari
   * esa alohida hisoblanadi (umumiy jadval yo'q). Ikkisi
   * bir-biriga bog'liq emas, shuning uchun biri yiqilsa ikkinchisi
   * baribir ishlaydi — aks holda bitta xato ikkala sovrinni ham
   * to'xtatib qo'yardi.
   */
  private async processPeriods(): Promise<void> {
    const steps: [string, () => Promise<unknown>][] = [
      ['Davr yopish', () => this.close.closeDue()],
      ["Do'stlar chempionlari", () => this.friendsChampions.awardDue()],
    ];

    let failed: unknown = null;
    for (const [name, run] of steps) {
      try {
        await run();
      } catch (error) {
        this.logger.error(`${name} yiqildi`, error instanceof Error ? error.stack : String(error));
        failed ??= error;
      }
    }
    // Ish BullMQ uchun muvaffaqiyatsiz bo'lishi kerak: aks holda
    // jurnalda xato turar, navbatda esa "hammasi yaxshi" ko'rinardi.
    if (failed) throw failed;
  }

  /**
   * Yong'oq mukofoti va obunaga bog'langan dastur (B11) — bir-biriga
   * bog'liq emas: biri yiqilsa ikkinchisi baribir ishlaydi, birinchi
   * xato esa oxirida qayta tashlanadi (BullMQ ishni "muvaffaqiyatli"
   * deb belgilamasin).
   */
  private async processInvites(): Promise<void> {
    const steps: [string, () => Promise<void>][] = [
      [
        'Taklif yong‘oqlari',
        async () => {
          const result = await this.rewards.processPending();
          if (result.qualified > 0 || result.rewarded > 0) {
            this.logger.log(
              `Takliflar: ${result.qualified} ta shartni bajardi, ${result.rewarded} tasiga mukofot berildi.`,
            );
          }
        },
      ],
      [
        'Referal obuna mukofotlari',
        async () => {
          await this.referralSubscriptions.processDue();
        },
      ],
    ];
    let firstError: unknown = null;
    for (const [name, run] of steps) {
      try {
        await run();
      } catch (error) {
        this.logger.error(`${name} skaneri yiqildi`, error as Error);
        firstError ??= error;
      }
    }
    if (firstError) throw firstError;
  }
}
