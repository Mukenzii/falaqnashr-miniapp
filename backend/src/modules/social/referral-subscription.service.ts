import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { SubscriptionSource } from '@modules/subscriptions/subscription-source.enum';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { NotificationType } from '@modules/notifications/notification-type.enum';
import { User } from '@modules/users/entities/user.entity';
import { Invite } from './invite.entity';
import { InviteFlag, InviteStatus } from './invite.enum';
import { ReferralSubscriptionReward } from './referral-subscription-reward.entity';
import { SubscriptionReferralRules } from './referral-settings';
import { SocialSettingsService } from './social-settings.service';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Bir yurishda ko'riladigan taklif qiluvchilar. */
const BATCH_SIZE = 100;
/**
 * Taklif qiluvchiga mukofot **bir marta** beriladi (biznes qarori,
 * 2026-12-14): 5 ta pulli do'st — 90 kun, undan keyingilari uchun yo'q.
 */
const MAX_REWARDS_PER_INVITER = 1;

/** Ilovadagi "2/5 do'st obuna oldi" hisoblagichi (`POST /me/invites`). */
export interface SubscriptionReferralProgress {
  enabled: boolean;
  /** Taklif bilan kelib, keyin pulli obuna olgan do'stlar (jami). */
  paidFriends: number;
  friendsPerReward: number;
  /** Mukofotgacha yig'ilgan do'stlar (0..friendsPerReward). */
  progress: number;
  rewardsEarned: number;
  /** Mukofot olib bo'lingan — dastur bu foydalanuvchi uchun yakunlangan. */
  completed: boolean;
  inviterRewardDays: number;
  inviteeTrialDays: number;
}

/** Do'stga berilgan sinov (`POST /me/invites/redeem` javobida). */
export interface InviteeTrial {
  days: number;
  expiresAt: Date;
}

/**
 * Pulli do'st sharti — **bitta joyda** (hisoblagich ham, skaner ham).
 *
 * - taklif rad etilmagan va "bir qurilma" belgisi yo'q;
 * - do'stning `PAYMENT` obunasi bor (`ACTIVE`/`EXPIRED`; qaytarilgani —
 *   `CANCELLED` — sanalmaydi);
 * - obuna taklifdan **keyin** olingan va taklifdan **oldin** pulli
 *   obunasi bo'lmagan: eski obunachi birovning kodini kiritib uni
 *   "ko'tara" olmasin (avtomatik yangilash har davrda yangi `PAYMENT`
 *   qatori yaratadi — faqat "keyin" sharti uni o'tkazib yuborardi).
 *
 * Ustunlar: `invites` snake_case, `user_subscriptions` camelCase.
 */
const PAID_FRIEND_WHERE = `
  i.status <> '${InviteStatus.REJECTED}'
  AND NOT (i.flags @> '["${InviteFlag.SAME_DEVICE}"]'::jsonb)
  AND EXISTS (
    SELECT 1 FROM user_subscriptions s
     WHERE s."userId" = i.invitee_id
       AND s.source = '${SubscriptionSource.PAYMENT}'
       AND s.status IN ('${SubscriptionStatus.ACTIVE}', '${SubscriptionStatus.EXPIRED}')
       AND s.deleted_at IS NULL
       AND s.created_at >= i.created_at
  )
  AND NOT EXISTS (
    SELECT 1 FROM user_subscriptions old
     WHERE old."userId" = i.invitee_id
       AND old.source = '${SubscriptionSource.PAYMENT}'
       AND old.status <> '${SubscriptionStatus.PENDING}'
       AND old.created_at < i.created_at
  )`;

/**
 * Obunaga bog'langan referal dasturi (B11, taqdimot 3.5): do'stga
 * sinov, taklif qilganga "har N pulli do'st → M kun". Yong'oq
 * mukofoti (`InviteRewardService`) bunga tegmaydi — ikkalasi birga.
 */
@Injectable()
export class ReferralSubscriptionService {
  private readonly logger = new Logger(ReferralSubscriptionService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly settings: SocialSettingsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Do'st: sinov ───────────────────────────────────────────────

  /**
   * Taklif qabul qilingan tranzaksiya ichida: shartlar bajarilsa
   * do'stga sinov obunasi. Bajarilmasa `null` (xato emas — taklif
   * baribir qabul qilinadi).
   *
   * Suiiste'molga qarshi: faqat **yangi** hisob (kod ochilgandan
   * keyin N kun ichida), hech qachon obunasi bo'lmagan, taklif
   * qiluvchi bilan bir qurilmada emas va shu qurilmadagi boshqa
   * hisob sinov olmagan.
   */
  async grantInviteeTrial(
    em: EntityManager,
    inviteId: string,
    inviteeId: string,
    flags: readonly InviteFlag[],
  ): Promise<InviteeTrial | null> {
    const program = (await this.settings.getReferral()).subscriptionProgram;
    // `BURST_SIGNUPS` — bir kodga qisqa vaqtda ko'p hisob: soxta
    // hisoblar ehtimoli yuqori, sinov berilmaydi (yong'oq kabi
    // operator ko'rib chiqadi).
    if (
      !program.enabled ||
      flags.includes(InviteFlag.SAME_DEVICE) ||
      flags.includes(InviteFlag.BURST_SIGNUPS)
    ) {
      return null;
    }
    const invitee = await em.findOne(User, {
      where: { id: inviteeId },
      select: { id: true, createdAt: true },
    });
    const maxAgeMs = program.inviteeMaxAccountAgeDays * DAY_MS;
    if (!invitee || Date.now() - invitee.createdAt.getTime() > maxAgeMs) {
      return null;
    }
    if (await this.hadAnySubscription(em, inviteeId)) {
      return null;
    }
    if (await this.deviceHadTrial(em, inviteeId)) {
      return null;
    }

    // Faol tarif yo'q bo'lsa — sinovsiz, lekin taklif baribir qabul
    // qilinadi. Tekshiruv SQL xatosidan **oldin** (tranzaksiya buzilmaydi).
    if (!(await this.subscriptions.hasActivePlan(em))) {
      this.logger.warn(`Referal sinovi berilmadi: faol tarif yo'q (${inviteeId})`);
      return null;
    }
    const sub = await this.subscriptions.grantReferralDays(
      inviteeId,
      program.inviteeTrialDays,
      SubscriptionSource.TRIAL,
      'referral_trial',
      em,
    );
    await em.update(Invite, { id: inviteId }, { trialSubscriptionId: sub.id });
    return { days: program.inviteeTrialDays, expiresAt: sub.expiresAt! };
  }

  /**
   * Avval berilgan sinov — `POST /invites/redeem` takrorlanganda (javob
   * yo'qolgan bo'lsa ham ilova sinov ekranini ko'rsatsin).
   */
  async existingTrial(trialSubscriptionId: string | null): Promise<InviteeTrial | null> {
    if (!trialSubscriptionId) return null;
    const [row] = await this.dataSource.query(
      `SELECT "startsAt", "expiresAt" FROM user_subscriptions WHERE id = $1`,
      [trialSubscriptionId],
    );
    if (!row?.startsAt || !row?.expiresAt) return null;
    const expiresAt = new Date(row.expiresAt);
    const days = Math.round((expiresAt.getTime() - new Date(row.startsAt).getTime()) / DAY_MS);
    return { days, expiresAt };
  }

  // ── Taklif qilgan: hisoblagich ─────────────────────────────────

  async progress(inviterId: string): Promise<SubscriptionReferralProgress> {
    const program = (await this.settings.getReferral()).subscriptionProgram;
    const [paidFriends, rewardsEarned] = await Promise.all([
      this.countPaidFriends(this.dataSource.manager, inviterId),
      this.dataSource.manager.count(ReferralSubscriptionReward, { where: { inviterId } }),
    ]);
    const completed = rewardsEarned >= MAX_REWARDS_PER_INVITER;
    return {
      enabled: program.enabled,
      paidFriends,
      friendsPerReward: program.friendsPerReward,
      // Skaner bilan bir xil hisob: berilgan bosqichlardan keyingi
      // do'stlar. `%` emas — qaytarilgan to'lov yoki kutilayotgan
      // mukofotda u skanerdan farq qilardi.
      progress: completed
        ? program.friendsPerReward
        : Math.min(
            Math.max(0, paidFriends - rewardsEarned * program.friendsPerReward),
            program.friendsPerReward,
          ),
      rewardsEarned,
      completed,
      inviterRewardDays: program.inviterRewardDays,
      inviteeTrialDays: program.inviteeTrialDays,
    };
  }

  // ── Taklif qilgan: mukofot (skaner, 5 daqiqada) ────────────────

  /**
   * Yangi bosqichga yetgan taklif qiluvchilarga mukofot beradi.
   * Dastur o'chiq bo'lsa hech narsa qilmaydi (yoqilganda avval
   * yig'ilgan do'stlar ham hisobga olinadi — ular haqiqatan pul
   * to'lagan).
   */
  async processDue(): Promise<number> {
    const program = (await this.settings.getReferral()).subscriptionProgram;
    if (!program.enabled) return 0;

    const due: { inviterId: string }[] = await this.dataSource.query(
      `SELECT i.inviter_id AS "inviterId"
         FROM invites i
        CROSS JOIN LATERAL (
          SELECT COUNT(*)::int AS done FROM referral_subscription_rewards r
           WHERE r.inviter_id = i.inviter_id
        ) rewards
        WHERE rewards.done < $2 AND ${PAID_FRIEND_WHERE}
        GROUP BY i.inviter_id, rewards.done
       HAVING COUNT(DISTINCT i.invitee_id) >= $1 * (1 + rewards.done)
        LIMIT ${BATCH_SIZE}`,
      [program.friendsPerReward, MAX_REWARDS_PER_INVITER],
    );

    let granted = 0;
    for (const { inviterId } of due) {
      try {
        granted += await this.rewardInviter(inviterId, program);
      } catch (error) {
        // Bittasining xatosi qolganlarini to'xtatmasin — keyingi
        // yurishda yana ko'riladi (mukofot qatori yozilmagan).
        this.logger.error(`Referal obuna mukofoti berilmadi (${inviterId})`, error as Error);
      }
    }
    return granted;
  }

  private async rewardInviter(
    inviterId: string,
    program: SubscriptionReferralRules,
  ): Promise<number> {
    const granted = await this.dataSource.transaction(async (em) => {
      // Taklif qiluvchi bo'yicha qulf: ikki skaner yurishi (yoki ikki
      // instans) bir bosqichni ikki marta bermasin. Noyob indeks —
      // ikkinchi himoya.
      await em.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 11))', [inviterId]);
      const paidFriends = await this.countPaidFriends(em, inviterId);
      const done = await em.count(ReferralSubscriptionReward, { where: { inviterId } });
      const reached = Math.min(
        Math.floor(paidFriends / program.friendsPerReward),
        MAX_REWARDS_PER_INVITER,
      );

      let count = 0;
      for (let milestone = done + 1; milestone <= reached; milestone++) {
        const sub = await this.subscriptions.grantReferralDays(
          inviterId,
          program.inviterRewardDays,
          SubscriptionSource.REWARD,
          'referral_reward',
          em,
        );
        await em.insert(ReferralSubscriptionReward, {
          inviterId,
          milestone,
          paidFriends,
          days: program.inviterRewardDays,
          subscriptionId: sub.id,
        });
        count++;
      }
      return count;
    });

    if (granted > 0) {
      this.logger.log(`Referal obuna mukofoti: ${inviterId} — ${granted} ta bosqich`);
      await this.notifyInviter(inviterId, program, granted);
    }
    return granted;
  }

  private async countPaidFriends(em: EntityManager, inviterId: string): Promise<number> {
    const [row] = await em.query(
      `SELECT COUNT(DISTINCT i.invitee_id)::int AS paid
         FROM invites i
        WHERE i.inviter_id = $1 AND ${PAID_FRIEND_WHERE}`,
      [inviterId],
    );
    return row?.paid ?? 0;
  }

  /** `PENDING` (to'lanmagan urinish) hisobga olinmaydi. */
  private async hadAnySubscription(em: EntityManager, userId: string): Promise<boolean> {
    const rows: unknown[] = await em.query(
      `SELECT 1 FROM user_subscriptions
        WHERE "userId" = $1 AND status <> $2
        LIMIT 1`,
      [userId, SubscriptionStatus.PENDING],
    );
    return rows.length > 0;
  }

  /** Shu qurilmadagi boshqa hisob allaqachon referal sinovini olganmi. */
  private async deviceHadTrial(em: EntityManager, userId: string): Promise<boolean> {
    const rows: unknown[] = await em.query(
      `SELECT 1
         FROM devices mine
         JOIN devices other ON other."deviceId" = mine."deviceId" AND other."userId" <> mine."userId"
         JOIN invites i ON i.invitee_id = other."userId" AND i.trial_subscription_id IS NOT NULL
        WHERE mine."userId" = $1
        LIMIT 1`,
      [userId],
    );
    return rows.length > 0;
  }

  /** Xatosi mukofotni buzmasin — faqat loglanadi. */
  private async notifyInviter(
    inviterId: string,
    program: SubscriptionReferralRules,
    granted: number,
  ): Promise<void> {
    try {
      const days = program.inviterRewardDays * granted;
      await this.notifications.sendToUser(
        inviterId,
        NotificationType.ACHIEVEMENT,
        REWARD_TITLE,
        rewardBody(program.friendsPerReward, days),
      );
    } catch (error) {
      this.logger.error(`Referal mukofoti bildirishnomasi ketmadi (${inviterId})`, error as Error);
    }
  }
}

const REWARD_TITLE: LocalizedText = {
  uz: "Do'stlaringiz tufayli — bepul obuna! 🎉",
  'uz-Cyrl': 'Дўстларингиз туфайли — бепул обуна! 🎉',
  ru: 'Бесплатная подписка благодаря друзьям! 🎉',
  en: 'A free subscription thanks to your friends! 🎉',
};

function rewardBody(friends: number, days: number): LocalizedText {
  return {
    uz: `${friends} ta do'stingiz obuna oldi — sizga ${days} kunlik obuna qo'shildi.`,
    'uz-Cyrl': `${friends} та дўстингиз обуна олди — сизга ${days} кунлик обуна қўшилди.`,
    ru: `${friends} ваших друзей оформили подписку — вам добавлено ${days} дней подписки.`,
    en: `${friends} of your friends subscribed — ${days} days of subscription added for you.`,
  };
}
