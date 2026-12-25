import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { User } from '@modules/users/entities/user.entity';
import { UNNAMED_FRIEND } from '@modules/gamification/celebration-notification';
import {
  NOTIFICATIONS_QUEUE,
  TEMPLATE_SEND_JOB,
  TemplateSendJobData,
} from '@modules/notifications/notifications.constants';
import { Friendship } from './friendship.entity';
import { Invite } from './invite.entity';
import { InviteCode } from './invite-code.entity';
import { FriendshipSource, InviteFlag, InviteStatus } from './invite.enum';
import { generateInviteCode, normalizeInviteCode } from './invite-code';
import { renderTemplate } from './referral-settings';
import { SocialSettingsService } from './social-settings.service';
import {
  InviteeTrial,
  SubscriptionReferralProgress,
  ReferralSubscriptionService,
} from './referral-subscription.service';

/** Noyob kod topish uchun urinishlar soni (to'qnashuv ehtimoli juda kichik). */
const CODE_ATTEMPTS = 5;

/** Signal chegarasi (§12, Tavsiya): 1 soatda shuncha taklif — `BURST_SIGNUPS`. */
const BURST_WINDOW_MS = 60 * 60 * 1000;
const BURST_THRESHOLD = 5;

export interface MyInviteView {
  code: string;
  link: string;
  shareText: LocalizedText;
  rewardAcorns: number;
  /** B11: "2/5 do'st obuna oldi" hisoblagichi va dastur shartlari. */
  subscriptionProgram: SubscriptionReferralProgress;
}

export interface RedeemResult {
  inviter: { fullName: string | null; avatarUrl: string | null };
  friendshipCreated: boolean;
  /** B11: do'stga berilgan sinov obunasi; berilmagan bo'lsa `null`. */
  trial: InviteeTrial | null;
}

export interface MyInviteRow {
  inviteeName: string | null;
  status: InviteStatus;
  rewardAcorns: number | null;
  createdAt: Date;
}

/**
 * Taklif havolasi va uni qabul qilish (BACKEND_API.md §3.13).
 *
 * Mukofot bu yerda berilmaydi: shart (`inviteeMinMinutes`) vaqt
 * o'tib bajariladi, shuning uchun uni `InviteRewardService` davriy
 * ravishda tekshiradi.
 */
@Injectable()
export class InvitesService {
  private readonly logger = new Logger(InvitesService.name);

  constructor(
    @InjectRepository(InviteCode)
    private readonly codes: Repository<InviteCode>,
    @InjectRepository(Invite)
    private readonly invites: Repository<Invite>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly settings: SocialSettingsService,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly queue: Queue,
    private readonly referralSubscriptions: ReferralSubscriptionService,
  ) {}

  /**
   * Foydalanuvchining doimiy kodi va ulashish matni.
   *
   * Kod **o'zgarmaydi**: bir marta ulashilgan havola keyin ham
   * ishlashi kerak.
   */
  async myInvite(userId: string): Promise<MyInviteView> {
    const referral = await this.settings.getReferral();
    const rule = await this.settings.getInviteRule();
    const code = await this.ensureCode(userId);
    const link = referral.inviteLinkBase + code;

    return {
      code,
      link,
      shareText: renderTemplate(referral.shareText, { link, code, amount: rule.amount }),
      rewardAcorns: rule.isActive ? rule.amount : 0,
      subscriptionProgram: await this.referralSubscriptions.progress(userId),
    };
  }

  /** Mening takliflarim (§3.13, Tavsiya). */
  async listMine(userId: string): Promise<MyInviteRow[]> {
    const rows = await this.invites.find({
      where: { inviterId: userId },
      relations: { invitee: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });

    return rows.map((row) => ({
      inviteeName: row.invitee?.fullName ?? null,
      status: row.status,
      rewardAcorns: row.rewardAcorns,
      createdAt: row.createdAt,
    }));
  }

  /**
   * Kodni qabul qiladi: do'stlik yaratiladi, taklif `JOINED` bo'ladi.
   *
   * Mukofot **hozir berilmaydi** — do'st avval `inviteeMinMinutes`
   * valid daqiqani bajarishi kerak.
   */
  async redeem(userId: string, rawCode: string): Promise<RedeemResult> {
    const code = normalizeInviteCode(rawCode);
    if (!code) {
      throw new NotFoundException('social.invite_code_not_found');
    }

    const owner = await this.codes.findOne({ where: { code } });
    if (!owner) {
      throw new NotFoundException('social.invite_code_not_found');
    }
    if (owner.userId === userId) {
      throw new BadRequestException('social.invite_self');
    }

    const existing = await this.invites.findOne({ where: { inviteeId: userId } });
    if (existing) {
      // Aynan shu kod qayta kiritilsa — xato emas, shunchaki
      // o'sha natija (ilova havolani ikki marta ocha oladi).
      if (existing.inviterId !== owner.userId) {
        throw new ConflictException('social.invite_already_used');
      }
      return this.result(
        owner.userId,
        false,
        await this.referralSubscriptions.existingTrial(existing.trialSubscriptionId),
      );
    }

    // Qurilma mosligi **shu yerda** tekshiriladi va natijasi
    // saqlanadi: `devices` qatorini foydalanuvchining o'zi
    // o'chira oladi, ya'ni keyinroq tekshirilsa belgi
    // yo'qolib ketardi va mukofot berilardi.
    const flags: InviteFlag[] = [];
    if (await this.sharesDevice(owner.userId, userId)) {
      flags.push(InviteFlag.SAME_DEVICE);
    }
    if (await this.hasBurst(owner.userId)) {
      flags.push(InviteFlag.BURST_SIGNUPS);
    }

    let trial: InviteeTrial | null = null;
    try {
      await this.dataSource.transaction(async (em) => {
        const inserted = await em.insert(Invite, {
          code,
          inviterId: owner.userId,
          inviteeId: userId,
          status: InviteStatus.JOINED,
          flags,
        });
        await this.linkFriends(em, owner.userId, userId);
        // Taklif bilan bir tranzaksiyada (B11): taklif qatori unikal
        // (`invitee_id`), ya'ni sinov ham bir martadan ortiq berilmaydi.
        trial = await this.referralSubscriptions.grantInviteeTrial(
          em,
          inserted.identifiers[0].id as string,
          userId,
          flags,
        );
      });
    } catch (error) {
      // Parallel ikkita so'rov (ilovada ikki marta bosilgan tugma
      // yoki klient retry'i) ikkalasi ham yuqoridagi tekshiruvdan
      // o'tadi va ikkinchisi unikal indeksga uriladi. Shartnoma
      // takrorni **o'sha natija** bilan va'da qilgan, umumiy 409
      // bilan emas.
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.invites.findOne({ where: { inviteeId: userId } });
      return this.result(
        owner.userId,
        false,
        await this.referralSubscriptions.existingTrial(winner?.trialSubscriptionId ?? null),
      );
    }

    await this.notifyInviter(owner.userId, userId);
    return this.result(owner.userId, true, trial);
  }

  /**
   * "Do'stingiz taklifingizni qabul qildi" (mobil feedback #29.1).
   *
   * Mukofot bildirishnomasidan (`INVITE_QUALIFIED`) **boshqa
   * narsa**: u do'st 10 daqiqa o'qigandan keyin, kunlar o'tib
   * keladi. Taklif qiluvchi esa kod ishlaganini darhol bilishi
   * kerak, aks holda ulashgan havolasi yo'qolgandek ko'rinadi.
   *
   * Tranzaksiyadan **keyin** va faqat qator endi yaratilganda:
   * takror `redeem` (ilovada ikki marta bosilgan tugma) yuqorida
   * qaytib ketadi, ya'ni ikkinchi bildirishnoma bo'lmaydi.
   *
   * Hodisa (`celebrations`) yozilmaydi — bu yutuq emas, oddiy
   * xabar: ilovada na oyna, na toast ko'rinadi (D9-6).
   */
  private async notifyInviter(inviterId: string, inviteeId: string): Promise<void> {
    try {
      const invitee = await this.users.findOne({
        where: { id: inviteeId },
        select: { id: true, fullName: true, avatarUrl: true },
      });
      await this.queue.add(TEMPLATE_SEND_JOB, {
        code: 'INVITE_ACCEPTED',
        userId: inviterId,
        vars: {
          // Ismsiz foydalanuvchida ham matn butun bo'lishi kerak:
          // `render` noma'lum kalitni o'z holicha qoldiradi, ya'ni
          // sarlavha "{friend} taklifingizni qabul qildi" bo'lib
          // chiqardi. `||` — bo'sh satr ham ushlanadi.
          friend: invitee?.fullName || UNNAMED_FRIEND,
          ...(invitee?.avatarUrl ? { imageUrl: invitee.avatarUrl } : {}),
        },
      } satisfies TemplateSendJobData);
    } catch (error) {
      // **Xato yutiladi.** Taklif qatori allaqachon commit
      // qilingan: bu yerdan xato ko'tarilsa klient 500 olar, qayta
      // urinishi esa yuqoridagi `existing` shoxiga tushib
      // `friendshipCreated: false` qaytarardi — ya'ni muvaffaqiyatli
      // amal muvaffaqiyatsiz deb ko'rsatilardi.
      this.logger.error(
        `Taklif bildirishnomasi navbatga qo'yilmadi (${inviterId})`,
        error as Error,
      );
    }
  }

  /** Ikki tomonlama do'stlik (mavjud bo'lsa — tegilmaydi). */
  private async linkFriends(em: EntityManager, a: string, b: string): Promise<void> {
    await em
      .createQueryBuilder()
      .insert()
      .into(Friendship)
      .values([
        { userId: a, friendId: b, source: FriendshipSource.INVITE },
        { userId: b, friendId: a, source: FriendshipSource.INVITE },
      ])
      .orIgnore()
      .execute();
  }

  private async result(
    inviterId: string,
    friendshipCreated: boolean,
    trial: InviteeTrial | null = null,
  ): Promise<RedeemResult> {
    const inviter = await this.users.findOne({
      where: { id: inviterId },
      select: { id: true, fullName: true, avatarUrl: true },
    });
    return {
      inviter: { fullName: inviter?.fullName ?? null, avatarUrl: inviter?.avatarUrl ?? null },
      friendshipCreated,
      trial,
    };
  }

  /**
   * Kodni oladi yoki yaratadi.
   *
   * To'qnashuvda qayta urinadi: kod maydoni noyob, ya'ni
   * ehtimolligi juda kichik bo'lgan hodisa ham 500 ga
   * aylanmasligi kerak.
   */
  private async ensureCode(userId: string): Promise<string> {
    const existing = await this.codes.findOne({ where: { userId } });
    if (existing) return existing.code;

    for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
      const code = generateInviteCode();
      const inserted = await this.codes
        .createQueryBuilder()
        .insert()
        .into(InviteCode)
        .values({ userId, code })
        .orIgnore()
        .returning('code')
        .execute();

      const rows = inserted.raw as unknown[];
      if (Array.isArray(rows) && rows.length > 0) {
        return code;
      }

      // Konflikt ikki sababdan: kod band yoki qator allaqachon
      // yaratilgan (parallel so'rov). Ikkinchisida o'z kodimiz
      // qaytadi.
      const mine = await this.codes.findOne({ where: { userId } });
      if (mine) return mine.code;
      this.logger.warn(`Taklif kodi to'qnashdi (${attempt + 1}-urinish).`);
    }

    throw new ConflictException('social.invite_code_unavailable');
  }

  /**
   * Ikki akkaunt bitta qurilmada ishlatilganmi (§6, `sameDeviceBlocks`).
   *
   * Belgi taklif yaratilganda qo'yiladi va keyin o'zgarmaydi —
   * mukofot qarori shunga tayanadi.
   */
  private async sharesDevice(inviterId: string, inviteeId: string): Promise<boolean> {
    const rows: unknown[] = await this.invites.query(
      `SELECT 1
         FROM devices a
         JOIN devices b ON b."deviceId" = a."deviceId"
        WHERE a."userId" = $1::uuid AND b."userId" = $2::uuid
        LIMIT 1`,
      [inviterId, inviteeId],
    );
    return rows.length > 0;
  }

  /** Oxirgi bir soatda ko'p taklif qabul qilinganmi (§12). */
  private async hasBurst(inviterId: string): Promise<boolean> {
    const since = new Date(Date.now() - BURST_WINDOW_MS);
    const count = await this.invites
      .createQueryBuilder('invite')
      .where('invite.inviterId = :inviterId', { inviterId })
      .andWhere('invite.createdAt >= :since', { since })
      .getCount();
    return count >= BURST_THRESHOLD;
  }
}

/** Postgres `unique_violation` (23505). */
function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === '23505';
}
