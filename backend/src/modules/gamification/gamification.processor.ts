import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ActivitySessionService } from './activity-session.service';
import { BadgeRarityService } from './badge-rarity.service';
import {
  BADGE_RARITY_JOB,
  CELEBRATION_NOTIFY_JOB,
  GAMIFICATION_QUEUE,
  GOAL_REMINDER_JOB,
  IDLE_SESSION_JOB,
  SUBSCRIPTION_ACORNS_JOB,
  SubscriptionAcornsJobData,
} from './gamification.constants';
import { SubscriptionAcornsService } from './subscription-acorns.service';
import { CelebrationNotifierService } from './celebration-notifier.service';
import { GoalReminderService } from './goal-reminder.service';

/**
 * Gamifikatsiyaning fon ishlari: idle sessiya skaneri, nishon
 * kamyobligi, kunlik maqsad eslatmasi, yutuq bildirishnomalari va
 * obuna xaridi uchun yong'oq.
 */
@Processor(GAMIFICATION_QUEUE)
export class GamificationProcessor extends WorkerHost {
  private readonly logger = new Logger(GamificationProcessor.name);

  constructor(
    private readonly sessions: ActivitySessionService,
    private readonly rarity: BadgeRarityService,
    private readonly goalReminders: GoalReminderService,
    private readonly celebrationNotifier: CelebrationNotifierService,
    private readonly subscriptionAcorns: SubscriptionAcornsService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case IDLE_SESSION_JOB:
        await this.sessions.closeIdleSessions();
        return;
      case BADGE_RARITY_JOB:
        await this.rarity.recompute();
        return;
      case GOAL_REMINDER_JOB:
        await this.goalReminders.scan();
        return;
      case CELEBRATION_NOTIFY_JOB:
        await this.celebrationNotifier.scan();
        return;
      case SUBSCRIPTION_ACORNS_JOB: {
        const data = job.data as SubscriptionAcornsJobData;
        await this.subscriptionAcorns.award(data.userId, data.subscriptionId);
        return;
      }
      default:
        this.logger.warn(`Noma'lum ish: ${job.name}`);
    }
  }
}
