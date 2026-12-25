import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResult } from '@common/dto';
import { AuditService } from '@modules/audit/audit.service';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { GamificationStateService } from '@modules/gamification/gamification-state.service';
import { flagViews } from '@modules/gamification/anti-cheat-flags';
import { AdminInviteDto, AdminInviteFilterDto } from './dto/admin-invite.dto';
import { Invite } from './invite.entity';
import { InviteStatus } from './invite.enum';

/** Audit amali (§13). */
const AUDIT_ACTION = 'INVITE_REJECT';
const AUDIT_ENTITY = 'INVITE';

/**
 * Takliflar moderatsiyasi (social.md §10).
 *
 * Rad etish **balansga tegadi**, shuning uchun sabab majburiy va
 * har qaror audit jurnaliga tushadi.
 */
@Injectable()
export class AdminInvitesService {
  constructor(
    @InjectRepository(Invite)
    private readonly invites: Repository<Invite>,
    private readonly dataSource: DataSource,
    private readonly ledger: AcornLedgerService,
    private readonly state: GamificationStateService,
    private readonly audit: AuditService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async paginate(filter: AdminInviteFilterDto): Promise<PaginatedResult<AdminInviteDto>> {
    const qb = this.invites
      .createQueryBuilder('invite')
      .leftJoinAndSelect('invite.inviter', 'inviter')
      .leftJoinAndSelect('invite.invitee', 'invitee')
      .orderBy('invite.createdAt', 'DESC')
      .skip(filter.skip)
      .take(filter.limit);

    if (filter.status) {
      qb.andWhere('invite.status = :status', { status: filter.status });
    }
    if (filter.flagged) {
      qb.andWhere(`jsonb_array_length(invite.flags) > 0`);
    }
    if (filter.search) {
      const search = `%${filter.search.trim()}%`;
      qb.andWhere(
        new Brackets((where) => {
          where
            .where('invite.code ILIKE :search', { search })
            .orWhere('inviter.fullName ILIKE :search', { search })
            .orWhere('invitee.fullName ILIKE :search', { search })
            .orWhere('inviter.phone ILIKE :search', { search })
            .orWhere('invitee.phone ILIKE :search', { search });
        }),
      );
    }

    const [rows, total] = await qb.getManyAndCount();
    return new PaginatedResult(rows.map(toDto), total, filter.page, filter.limit);
  }

  /**
   * Taklifni rad etadi; mukofot berilgan bo'lsa qaytariladi (§10.2).
   *
   * Qaytarish **balansni manfiyga tushirmaydi**: foydalanuvchi
   * yong'oqni allaqachon sarflagan bo'lishi mumkin, manfiy balans
   * esa butun gamifikatsiyani (daraja, sovg'alar yo'li) buzardi.
   */
  async reject(id: string, adminId: string, reason: string): Promise<AdminInviteDto> {
    const invite = await this.invites.findOne({
      where: { id },
      relations: { inviter: true, invitee: true },
    });
    if (!invite) {
      throw new NotFoundException('social.invite_not_found');
    }
    if (invite.status === InviteStatus.REJECTED) {
      throw new BadRequestException('social.invite_already_rejected');
    }

    const before = { status: invite.status, rewardAcorns: invite.rewardAcorns };
    const returned = { inviter: 0, invitee: 0 };

    await this.dataSource.transaction(async (em) => {
      if (invite.status === InviteStatus.REWARDED) {
        returned.inviter = await this.revert(
          em,
          invite.inviterId,
          invite.rewardAcorns,
          `INVITE_REVERSAL:${invite.id}`,
          { inviteId: invite.id, reason },
        );
        returned.invitee = await this.revert(
          em,
          invite.inviteeId,
          invite.inviteeBonusAcorns,
          `INVITE_BONUS_REVERSAL:${invite.id}`,
          { inviteId: invite.id, reason },
        );
      }

      // Referal sinovi (B11) ham to'xtatiladi — soxta hisob bepul
      // obunada qolmasin. Undan keyin navbatga qo'yilgan obunalar
      // qolgan kunlarga suriladi (`revokeGiftedPlan`). Taklif
      // qilganga allaqachon berilgan "N do'st" mukofoti qaytarilmaydi,
      // lekin rad etilgan do'st keyingi bosqichlarda sanalmaydi.
      if (invite.trialSubscriptionId) {
        await this.subscriptions.revokeGiftedPlan(invite.trialSubscriptionId, em);
      }

      await em.update(
        Invite,
        { id: invite.id },
        { status: InviteStatus.REJECTED, rejectedAt: new Date(), reason },
      );
    });

    invite.status = InviteStatus.REJECTED;
    invite.rejectedAt = new Date();
    invite.reason = reason;

    await this.audit.record({
      actorId: adminId,
      action: AUDIT_ACTION,
      entityType: AUDIT_ENTITY,
      entityId: invite.id,
      entityLabel: invite.code,
      before,
      after: { status: InviteStatus.REJECTED, returned },
      reason,
    });

    return toDto(invite);
  }

  /**
   * Teskari yozuv: balans yetmasa qolganigacha qaytariladi.
   *
   * Qulf tekshiruv va yozuv orasiga boshqa heartbeat tushmasligi
   * uchun — aks holda hisob-kitob eskirgan balansda bo'lardi.
   */
  private async revert(
    em: EntityManager,
    userId: string,
    amount: number | null,
    idempotencyKey: string,
    meta: Record<string, unknown>,
  ): Promise<number> {
    if (!amount || amount <= 0) return 0;

    const state = await this.state.lock(em, userId);
    const take = Math.min(amount, Math.max(0, state.acornsTotal));
    if (take === 0) return 0;

    const result = await this.ledger.award(
      {
        userId,
        code: AcornCode.INVITE,
        amount: -take,
        idempotencyKey,
        countsForLeaderboard: false,
        meta,
      },
      em,
    );
    return result.awarded ? take : 0;
  }
}

function toDto(invite: Invite): AdminInviteDto {
  return {
    id: invite.id,
    code: invite.code,
    inviter: {
      id: invite.inviterId,
      fullName: invite.inviter?.fullName ?? null,
      phone: invite.inviter?.phone ?? null,
    },
    invitee: {
      id: invite.inviteeId,
      fullName: invite.invitee?.fullName ?? null,
      phone: invite.invitee?.phone ?? null,
      registeredAt: invite.invitee?.createdAt,
    },
    status: invite.status,
    inviteeMinutes: invite.inviteeMinutes,
    rewardAcorns: invite.rewardAcorns,
    flags: flagViews(invite.flags),
    reason: invite.reason,
    createdAt: invite.createdAt,
    qualifiedAt: invite.qualifiedAt,
    rewardedAt: invite.rewardedAt,
    rejectedAt: invite.rejectedAt,
  };
}
