import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { CelebrationType } from '@modules/gamification/celebration.enum';
import { CelebrationsService } from '@modules/gamification/celebrations.service';
import { dayKeyStart, toDayKey } from '@modules/gamification/day-key';
import { EarnRule, ruleParam } from '@modules/gamification/earn-rules';
import { Invite } from './invite.entity';
import { InviteFlag, InviteStatus } from './invite.enum';
import { ReferralRules } from './referral-settings';
import { SocialSettingsService } from './social-settings.service';

/** Bir yurishda ko'riladigan taklif soni. */
const BATCH_SIZE = 200;

/** `inviteeMinMinutes` berilmagan bo'lsa (§3.13). */
const DEFAULT_MIN_MINUTES = 10;

/** `monthlyCap` berilmagan yoki yaroqsiz bo'lsa (social.md §6). */
const DEFAULT_MONTHLY_CAP = 10;

/**
 * Taklif shartni bajarishi uchun beriladigan muddat (kun).
 *
 * Chegarasiz skaner **tiqilib qolardi**: kodni kiritib, keyin
 * umuman o'qimagan odamning taklifi abadiy `JOINED` bo'lib
 * qoladi va har besh daqiqada qayta o'qiladi. Ikki yuzta shunday
 * yozuv yig'ilishi bilan yangi takliflar partiyaga umuman
 * tushmay qolardi — ya'ni taklif tizimi jimgina ishdan chiqardi.
 *
 * Ikki oy: oylik chegara (`monthlyCap`) tufayli kutib turgan
 * taklif keyingi oyda yana bir imkoniyat oladi.
 */
const QUALIFY_WINDOW_DAYS = 60;

export interface ProcessResult {
  /** Shartni endi bajarganlar. */
  qualified: number;
  /** Mukofot berilganlar. */
  rewarded: number;
}

/**
 * Taklif mukofoti (BACKEND_API.md §3.13, social.md §6).
 *
 * Shart vaqt o'tib bajariladi, shuning uchun heartbeat oqimiga
 * ulanmaydi: davriy ish hali hal bo'lmagan takliflarni ko'rib
 * chiqadi. Shu bilan gamifikatsiya moduli ijtimoiy modul haqida
 * hech narsa bilmaydi va issiq yo'lga bironta so'rov qo'shilmaydi.
 *
 * **Faqat taklifdan keyingi vaqt sanaladi.** Aks holda allaqachon
 * o'nlab soat o'qigan eski akkaunt kodni kiritgan zahoti
 * "shartni bajargan" bo'lib qolardi — ya'ni mukofot haqiqiy yangi
 * o'quvchi uchun emas, oddiy kod almashish uchun berilardi
 * (§3.13 dagi "do'stingiz 10 daqiqa o'qisa" shartining ma'nosi).
 */
@Injectable()
export class InviteRewardService {
  private readonly logger = new Logger(InviteRewardService.name);

  constructor(
    @InjectRepository(Invite)
    private readonly invites: Repository<Invite>,
    private readonly dataSource: DataSource,
    private readonly ledger: AcornLedgerService,
    private readonly celebrations: CelebrationsService,
    private readonly settings: SocialSettingsService,
  ) {}

  /**
   * Hal bo'lmagan takliflarni ko'rib chiqadi.
   *
   * `SAME_DEVICE` belgisi bo'lgan taklif **umuman olinmaydi**: qaror
   * qabul qilinganda yakuniy. Aks holda blok vaqtinchalik bo'lardi —
   * foydalanuvchi o'z qurilmasini `DELETE /devices/:id` bilan
   * o'chirib (hard-delete, o'z qurilmasi uchun ruxsat etilgan),
   * keyingi yurishda mukofotni olib ketardi.
   *
   * `QUALIFY_WINDOW_DAYS` dan eski taklif ham olinmaydi — aks
   * holda hal bo'lmaydigan yozuvlar partiyani to'ldirib,
   * yangilariga navbat qolmasdi.
   */
  async processPending(): Promise<ProcessResult> {
    const pending = await this.invites
      .createQueryBuilder('invite')
      .where('invite.status IN (:...statuses)', {
        statuses: [InviteStatus.JOINED, InviteStatus.QUALIFIED],
      })
      .andWhere(`NOT (invite.flags @> :blocked::jsonb)`, {
        blocked: JSON.stringify([InviteFlag.SAME_DEVICE]),
      })
      .andWhere('invite.createdAt >= :since', { since: qualifyWindowStart() })
      .orderBy('invite.createdAt', 'ASC')
      .take(BATCH_SIZE)
      .getMany();
    if (!pending.length) {
      return { qualified: 0, rewarded: 0 };
    }

    const referral = await this.settings.getReferral();
    const rule = await this.settings.getInviteRule();
    const minMinutes = ruleParam(rule, 'inviteeMinMinutes', DEFAULT_MIN_MINUTES);

    const result: ProcessResult = { qualified: 0, rewarded: 0 };
    for (const invite of pending) {
      try {
        await this.processOne(invite, referral, rule, minMinutes, result);
      } catch (error) {
        // Bitta taklifdagi xato qolganlarini to'xtatmasin: keyingi
        // yurishda yana ko'riladi (holat o'zgarmagan).
        this.logger.error(`Taklif (${invite.id}) qayta ishlanmadi.`, error as Error);
      }
    }
    return result;
  }

  private async processOne(
    invite: Invite,
    referral: ReferralRules,
    rule: EarnRule,
    minMinutes: number,
    result: ProcessResult,
  ): Promise<void> {
    const minutes = await this.inviteeMinutes(invite);
    if (minutes !== invite.inviteeMinutes) {
      await this.invites.update({ id: invite.id }, { inviteeMinutes: minutes });
      invite.inviteeMinutes = minutes;
    }

    if (invite.status === InviteStatus.JOINED) {
      if (minutes < minMinutes) return;
      // Shartli yangilash: orada admin rad etgan bo'lsa hech narsa
      // o'zgarmaydi va xotiradagi holat ham suriladi.
      const updated = await this.invites.update(
        { id: invite.id, status: InviteStatus.JOINED },
        { status: InviteStatus.QUALIFIED, qualifiedAt: new Date() },
      );
      if (!updated.affected) return;
      invite.status = InviteStatus.QUALIFIED;
      result.qualified += 1;
    }

    if (!rule.isActive) return;

    if (referral.sameDeviceBlocks && (await this.sharesDevice(invite))) {
      await this.addFlag(invite, InviteFlag.SAME_DEVICE);
      return;
    }

    const cap = monthlyCap(rule);
    if (cap !== null && (await this.rewardedThisMonth(invite.inviterId)) >= cap) {
      await this.addFlag(invite, InviteFlag.MONTHLY_CAP);
      return;
    }

    if (await this.reward(invite, referral, rule)) {
      result.rewarded += 1;
    }
  }

  /**
   * Mukofotni beradi — taklif qiluvchiga va (sozlangan bo'lsa) do'stga.
   *
   * Hammasi bitta tranzaksiyada: yozuv berilib, taklif holati
   * eskiligicha qolsa, keyingi yurish yana urinardi (ledger kaliti
   * takrorni to'xtatsa ham, holat abadiy `QUALIFIED` bo'lib
   * qolardi).
   */
  private async reward(invite: Invite, referral: ReferralRules, rule: EarnRule): Promise<boolean> {
    return this.dataSource.transaction(async (em: EntityManager) => {
      // Qator **qulf ostida qayta o'qiladi**: skaner 200 tagacha
      // taklifni bir yo'la oladi va oxirgisiga navbat yetguncha
      // o'nlab soniya o'tishi mumkin. Shu orada admin rad etgan
      // bo'lsa, eskirgan nusxaga qarab yong'oq berilardi — ledgerda
      // yozuv paydo bo'lib, taklif `REJECTED` bo'lib qolardi, ya'ni
      // operator uni qaytara ham olmasdi.
      const fresh = await em.findOne(Invite, {
        where: { id: invite.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!fresh || fresh.status !== InviteStatus.QUALIFIED) {
        return false;
      }

      const award = await this.ledger.awardByRule(
        rule,
        {
          userId: invite.inviterId,
          idempotencyKey: `INVITE:${invite.inviteeId}`,
          meta: { inviteId: invite.id, inviteeId: invite.inviteeId },
        },
        em,
      );

      let inviteeBonus: number | null = null;
      if (referral.inviteeBonusAcorns > 0) {
        const bonus = await this.ledger.award(
          {
            userId: invite.inviteeId,
            code: AcornCode.INVITE,
            amount: referral.inviteeBonusAcorns,
            idempotencyKey: `INVITE_BONUS:${invite.inviteeId}`,
            // Taklif bonusi faollik emas — reytingga kirmaydi (Q4).
            countsForLeaderboard: false,
            meta: { inviteId: invite.id, inviterId: invite.inviterId },
          },
          em,
        );
        inviteeBonus = bonus.amount;
      }

      await em.update(
        Invite,
        { id: invite.id },
        {
          status: InviteStatus.REWARDED,
          rewardedAt: new Date(),
          rewardAcorns: award.amount,
          inviteeBonusAcorns: inviteeBonus,
        },
      );

      // Do'stning ismi va avatari **hodisa paytida** yoziladi
      // (#29.1): bildirishnoma matni "Madina sizning taklifingiz
      // bilan qo'shildi" bo'lishi kerak, skaner esa keyin ishga
      // tushadi va do'st shu orada ismini o'zgartirishi mumkin.
      // Ismi bo'lmasa kalit **qo'shilmaydi** — shablon xaritasi
      // o'zi "Do'stingiz" ga tushadi.
      const invitee = await em.findOne(User, {
        where: { id: invite.inviteeId },
        select: { id: true, fullName: true, avatarUrl: true },
      });

      await this.celebrations.emit(em, {
        userId: invite.inviterId,
        type: CelebrationType.INVITE_QUALIFIED,
        idempotencyKey: `INVITE:${invite.inviteeId}`,
        payload: {
          acorns: award.amount,
          friendName: invitee?.fullName ?? null,
          friendAvatarUrl: invitee?.avatarUrl ?? null,
        },
      });

      return true;
    });
  }

  /** Taklifdan keyin yig'ilgan valid daqiqalar. */
  private async inviteeMinutes(invite: Invite): Promise<number> {
    const rows: { seconds: string | null }[] = await this.invites.query(
      `SELECT SUM(accepted_seconds)::bigint AS seconds
         FROM activity_sessions
        WHERE user_id = $1::uuid AND created_at >= $2::timestamptz`,
      [invite.inviteeId, invite.createdAt],
    );
    return Math.floor(Number(rows[0]?.seconds ?? 0) / 60);
  }

  /**
   * Taklif qiluvchi va do'st hozir bitta qurilmani baham ko'ryaptimi.
   *
   * Bu **ikkinchi** tekshiruv: asosiysi taklif qabul qilingan
   * paytda bajariladi va natijasi belgi sifatida saqlanadi
   * (`InvitesService.redeem`). Sabab — `devices` qatorini
   * foydalanuvchining o'zi `DELETE /devices/:id` bilan butunlay
   * o'chira oladi, ya'ni faqat shu yerdagi tekshiruvga tayanib
   * bo'lmaydi.
   */
  private async sharesDevice(invite: Invite): Promise<boolean> {
    const rows: unknown[] = await this.invites.query(
      `SELECT 1
         FROM devices a
         JOIN devices b ON b."deviceId" = a."deviceId"
        WHERE a."userId" = $1::uuid AND b."userId" = $2::uuid
        LIMIT 1`,
      [invite.inviterId, invite.inviteeId],
    );
    return rows.length > 0;
  }

  /** Shu kalendar oyida (Toshkent, 03:00 chegarasi) berilgan mukofotlar. */
  private async rewardedThisMonth(inviterId: string): Promise<number> {
    const monthStart = dayKeyStart(`${toDayKey(new Date()).slice(0, 7)}-01`);
    return this.invites
      .createQueryBuilder('invite')
      .where('invite.inviterId = :inviterId', { inviterId })
      .andWhere('invite.status = :status', { status: InviteStatus.REWARDED })
      .andWhere('invite.rewardedAt >= :monthStart', { monthStart })
      .getCount();
  }

  private async addFlag(invite: Invite, flag: InviteFlag): Promise<void> {
    if (invite.flags.includes(flag)) return;
    invite.flags = [...invite.flags, flag];
    await this.invites.update({ id: invite.id }, { flags: invite.flags });
  }
}

/**
 * `monthlyCap`: `null` — cheksiz, butun son — chegara.
 *
 * Yaroqsiz qiymat (manfiy, kasr, matn) cheksizga **aylanmaydi**:
 * adminning bir harf xatosi oylik chegarani jimgina olib
 * tashlardi. Noaniq holatda standart (`DEFAULT_MONTHLY_CAP`)
 * ishlatiladi; `0` esa ongli qiymat — mukofot berilmaydi.
 */
function monthlyCap(rule: EarnRule): number | null {
  const value = rule.params.monthlyCap;
  if (value === null) return null;
  if (value === undefined) return DEFAULT_MONTHLY_CAP;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : DEFAULT_MONTHLY_CAP;
}

/** Shartni bajarish muddati boshlangan vaqt. */
function qualifyWindowStart(): Date {
  return new Date(Date.now() - QUALIFY_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}
