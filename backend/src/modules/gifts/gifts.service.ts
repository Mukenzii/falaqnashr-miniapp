import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { localize, LocalizedText } from '@common/localization';
import { PaymentInfo } from '@modules/payment/payment-info.interface';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { User } from '@modules/users/entities/user.entity';
import { NotificationsService } from '@modules/notifications/notifications.service';
import { NotificationType } from '@modules/notifications/notification-type.enum';
import { SubscriptionGift } from './subscription-gift.entity';
import { GiftStatus } from './gift-status.enum';
import { generateGiftCode, normalizeGiftCode } from './gift-code';
import {
  CreateGiftDto,
  GiftAvailability,
  GiftPlanDto,
  GiftPreviewDto,
  RedeemGiftResultDto,
  SentGiftDto,
} from './dto/gift.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
/** To'langan sovg'ani qabul qilish muddati. */
export const GIFT_REDEEM_DAYS = 365;
/** Unikal kod to'qnashuvida qayta urinish (ehtimoli ~0, lekin nolga teng emas). */
const CODE_ATTEMPTS = 3;
const UNIQUE_VIOLATION = '23505';

/**
 * Sovg'a obunasi (B13, taqdimot 3.1): xarid, Payme fulfillment, qabul
 * qilish va qaytarish.
 *
 * Pul faqat **xaridda** olinadi (tushum shu jadvalda); oluvchiga
 * to'lovsiz obuna qatori yaratiladi (`SubscriptionsService.grantGiftedPlan`).
 */
@Injectable()
export class GiftsService {
  private readonly logger = new Logger(GiftsService.name);

  constructor(
    @InjectRepository(SubscriptionGift)
    private readonly repo: Repository<SubscriptionGift>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly subscriptions: SubscriptionsService,
    private readonly notifications: NotificationsService,
    private readonly dataSource: DataSource,
  ) {}

  // ── Xaridor ────────────────────────────────────────────────────

  /**
   * Sovg'ani boshlaydi (`PENDING`). Narx — tarifning joriy narxi:
   * kirish narxi (B4) va promokod (B1) sovg'aga **qo'llanmaydi** —
   * ular xaridorning o'z birinchi obunasi uchun.
   */
  async create(buyerId: string, dto: CreateGiftDto): Promise<SentGiftDto> {
    const plan = await this.planRepo.findOne({ where: { id: dto.planId } });
    if (!plan || !plan.isActive) {
      throw new BadRequestException('subscription.plan_inactive');
    }

    for (let attempt = 1; ; attempt++) {
      try {
        const gift = await this.repo.save(
          this.repo.create({
            buyerId,
            planId: plan.id,
            amount: plan.price,
            status: GiftStatus.PENDING,
            code: generateGiftCode(),
            recipientPhone: dto.recipientPhone ?? null,
            message: dto.message ?? null,
          }),
        );
        return this.toSentDto(gift, plan);
      } catch (error) {
        if ((error as { code?: string }).code !== UNIQUE_VIOLATION || attempt >= CODE_ATTEMPTS) {
          throw error;
        }
      }
    }
  }

  /** Xaridor yuborgan (to'langan) sovg'alar, yangisi birinchi. */
  async listSent(buyerId: string): Promise<SentGiftDto[]> {
    const gifts = await this.repo.find({
      where: { buyerId, status: In([GiftStatus.PAID, GiftStatus.REDEEMED, GiftStatus.REFUNDED]) },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    const plans = await this.loadPlans(gifts);
    return gifts.map((gift) => this.toSentDto(gift, plans.get(gift.planId)!));
  }

  // ── Oluvchi ────────────────────────────────────────────────────

  /**
   * Kod bo'yicha sovg'a (qabul qilishdan oldingi ekran). To'lanmagan
   * yoki mavjud bo'lmagan kod — bir xil `404`: kodlar ro'yxatini
   * taxmin qilib bo'lmasin.
   */
  async preview(userId: string, rawCode: string): Promise<GiftPreviewDto> {
    const gift = await this.findVisibleByCode(rawCode);
    const [plans, phone, senders] = await Promise.all([
      this.loadPlans([gift]),
      this.phoneOf(userId),
      this.senderNames([gift]),
    ]);
    return this.toPreviewDto(gift, plans.get(gift.planId)!, phone, senders.get(gift.buyerId));
  }

  /**
   * Shu akkaunt telefoniga atalgan, hali qabul qilinmagan sovg'alar —
   * ilova "Sizga sovg'a bor" kartasini shundan chizadi (oluvchi
   * havolani yo'qotgan bo'lsa ham).
   */
  async listReceived(userId: string): Promise<GiftPreviewDto[]> {
    const phone = await this.phoneOf(userId);
    if (!phone) return [];
    const gifts = await this.repo.find({
      where: { recipientPhone: phone, status: GiftStatus.PAID, redeemBy: MoreThan(new Date()) },
      order: { paidAt: 'DESC' },
      take: 50,
    });
    const [plans, senders] = await Promise.all([this.loadPlans(gifts), this.senderNames(gifts)]);
    return gifts.map((gift) =>
      this.toPreviewDto(gift, plans.get(gift.planId)!, phone, senders.get(gift.buyerId)),
    );
  }

  /**
   * Sovg'ani qabul qiladi: oluvchiga tarifning to'liq davri (faol
   * obunasi bo'lsa — uning oxiriga qo'shiladi).
   *
   * Sovg'a qatori `FOR UPDATE` bilan qulflanadi: bitta kodni ikki
   * qurilmadan bir vaqtda qabul qilib, ikki obuna olib bo'lmasin.
   */
  async redeem(userId: string, rawCode: string): Promise<RedeemGiftResultDto> {
    const code = this.normalizeOrThrow(rawCode);
    const phone = await this.phoneOf(userId);

    return this.dataSource.transaction(async (manager) => {
      const gift = await manager.findOne(SubscriptionGift, {
        where: { code },
        lock: { mode: 'pessimistic_write' },
      });
      if (!gift || gift.status === GiftStatus.PENDING) {
        throw new NotFoundException('gift.not_found');
      }
      const availability = this.availabilityOf(gift);
      if (availability !== GiftAvailability.AVAILABLE) {
        throw new BadRequestException(`gift.${availability.toLowerCase()}`);
      }
      if (!this.isAddressedTo(gift, phone)) {
        throw new ForbiddenException('gift.wrong_recipient');
      }

      const sub = await this.subscriptions.grantGiftedPlan(userId, gift.planId, manager);
      gift.status = GiftStatus.REDEEMED;
      gift.redeemedById = userId;
      gift.redeemedAt = new Date();
      gift.redeemedSubscriptionId = sub.id;
      await manager.save(gift);

      const plan = await manager
        .getRepository(SubscriptionPlan)
        .findOne({ where: { id: gift.planId }, withDeleted: true });
      this.logger.log(`Sovg'a qabul qilindi: ${gift.id} → user ${userId}, obuna ${sub.id}`);
      return { plan: this.toPlanDto(plan!), startsAt: sub.startsAt!, expiresAt: sub.expiresAt! };
    });
  }

  // ── Payme ko'prigi (`PaymeOrderService`) ───────────────────────

  /** To'lov uchun buyurtma ma'lumoti; topilmasa `null`. */
  async getPaymentInfo(giftId: string): Promise<PaymentInfo | null> {
    const gift = await this.repo.findOne({ where: { id: giftId } });
    if (!gift) return null;
    const plan = await this.planRepo.findOne({ where: { id: gift.planId }, withDeleted: true });
    return {
      userId: gift.buyerId,
      amountSom: gift.amount,
      status: gift.status,
      title: `Sovg'a: ${plan ? localize(plan.name, 'uz') : 'obuna'}`,
      mxikCode: plan?.mxikCode ?? null,
      packageCode: plan?.packageCode ?? null,
      vatPercent: plan?.vatPercent ?? null,
    };
  }

  /**
   * Sovg'a tarifi hali sotuvdami (to'lovdan oldin). Admin tarifni
   * o'chirgan yoki sotuvdan olgan bo'lsa — to'lanmaydi.
   */
  async isPlanStillSold(giftId: string): Promise<boolean> {
    const gift = await this.repo.findOne({
      where: { id: giftId },
      select: { id: true, planId: true },
    });
    if (!gift) return false;
    const plan = await this.planRepo.findOne({ where: { id: gift.planId } });
    return !!plan?.isActive;
  }

  /**
   * To'lov tushdi: `PENDING` → `PAID`. Idempotent (takroriy webhook
   * hech narsa qilmaydi). Oluvchiga bildirishnoma commitdan keyin —
   * uning xatosi to'lovni orqaga qaytarmasin.
   */
  async markPaidByProvider(giftId: string, txnId: string): Promise<void> {
    const paid = await this.dataSource.transaction(async (manager) => {
      const gift = await this.lockGift(manager, giftId);
      if (gift.status !== GiftStatus.PENDING) {
        return null;
      }
      const now = new Date();
      gift.status = GiftStatus.PAID;
      gift.txnId = txnId;
      gift.paidAt = now;
      gift.redeemBy = new Date(now.getTime() + GIFT_REDEEM_DAYS * DAY_MS);
      return manager.save(gift);
    });
    if (paid) {
      await this.notifyRecipient(paid);
    }
  }

  /**
   * To'lov qaytarildi: sovg'a bekor. Qabul qilingan bo'lsa — oluvchining
   * sovg'a obunasi ham to'xtatiladi (pul qaytgan, kirish qolmasin).
   * Idempotent.
   */
  async revokeByProvider(giftId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const gift = await this.lockGift(manager, giftId);
      if (gift.status === GiftStatus.REFUNDED) {
        return;
      }
      const previous = gift.status;
      if (gift.redeemedSubscriptionId) {
        await this.subscriptions.revokeGiftedPlan(gift.redeemedSubscriptionId, manager);
      }
      gift.status = GiftStatus.REFUNDED;
      await manager.save(gift);
      this.logger.warn(`Sovg'a to'lovi qaytarildi: ${gift.id} (holat edi: ${previous})`);
    });
  }

  // ── Yordamchilar ───────────────────────────────────────────────

  private async lockGift(manager: EntityManager, giftId: string): Promise<SubscriptionGift> {
    const gift = await manager.findOne(SubscriptionGift, {
      where: { id: giftId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!gift) {
      throw new NotFoundException('gift.not_found');
    }
    return gift;
  }

  private normalizeOrThrow(rawCode: string): string {
    const code = normalizeGiftCode(rawCode);
    if (!code) {
      throw new NotFoundException('gift.not_found');
    }
    return code;
  }

  private async findVisibleByCode(rawCode: string): Promise<SubscriptionGift> {
    const gift = await this.repo.findOne({ where: { code: this.normalizeOrThrow(rawCode) } });
    if (!gift || gift.status === GiftStatus.PENDING) {
      throw new NotFoundException('gift.not_found');
    }
    return gift;
  }

  private availabilityOf(gift: SubscriptionGift, now = new Date()): GiftAvailability {
    if (gift.status === GiftStatus.REDEEMED) return GiftAvailability.REDEEMED;
    if (gift.status === GiftStatus.REFUNDED) return GiftAvailability.REFUNDED;
    if (!gift.redeemBy || gift.redeemBy <= now) return GiftAvailability.EXPIRED;
    return GiftAvailability.AVAILABLE;
  }

  /** Telefonga atalmagan sovg'a — hammaga; atalgan — faqat shu raqamga. */
  private isAddressedTo(gift: SubscriptionGift, phone: string | null): boolean {
    return gift.recipientPhone === null || gift.recipientPhone === phone;
  }

  private async phoneOf(userId: string): Promise<string | null> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: { id: true, phone: true },
    });
    return user?.phone ?? null;
  }

  private async senderNames(gifts: SubscriptionGift[]): Promise<Map<string, string | null>> {
    const ids = [...new Set(gifts.map((g) => g.buyerId))];
    if (!ids.length) return new Map();
    const users = await this.userRepo.find({
      where: { id: In(ids) },
      select: { id: true, fullName: true },
      withDeleted: true,
    });
    return new Map(users.map((u) => [u.id, u.fullName ?? null]));
  }

  private async loadPlans(gifts: SubscriptionGift[]): Promise<Map<string, SubscriptionPlan>> {
    const ids = [...new Set(gifts.map((g) => g.planId))];
    if (!ids.length) return new Map();
    const plans = await this.planRepo.find({ where: { id: In(ids) }, withDeleted: true });
    return new Map(plans.map((p) => [p.id, p]));
  }

  /**
   * Oluvchi ro'yxatdan o'tgan bo'lsa — bildirishnoma (in-app + push).
   * O'tmagan bo'lsa jim: ro'yxatdan o'tgach `GET /gifts/received` da
   * ko'radi. Xato to'lovni buzmasin — faqat loglanadi.
   */
  private async notifyRecipient(gift: SubscriptionGift): Promise<void> {
    if (!gift.recipientPhone) return;
    try {
      const recipient = await this.userRepo.findOne({
        where: { phone: gift.recipientPhone },
        select: { id: true },
      });
      if (!recipient) return;
      const sender = (await this.senderNames([gift])).get(gift.buyerId);
      await this.notifications.sendToUser(
        recipient.id,
        NotificationType.SYSTEM,
        GIFT_TITLE,
        giftBody(sender ?? null),
      );
    } catch (error) {
      this.logger.error(`Sovg'a bildirishnomasi yuborilmadi: ${gift.id}`, error as Error);
    }
  }

  private toPlanDto(plan: SubscriptionPlan): GiftPlanDto {
    return {
      id: plan.id,
      name: plan.name,
      periodDays: plan.periodDays,
      periodMonths: plan.periodMonths ?? null,
    };
  }

  private toSentDto(gift: SubscriptionGift, plan: SubscriptionPlan): SentGiftDto {
    return {
      id: gift.id,
      status: gift.status,
      code: gift.code,
      amount: gift.amount,
      plan: this.toPlanDto(plan),
      recipientPhone: gift.recipientPhone,
      message: gift.message,
      paidAt: gift.paidAt,
      redeemBy: gift.redeemBy,
      redeemedAt: gift.redeemedAt,
    };
  }

  private toPreviewDto(
    gift: SubscriptionGift,
    plan: SubscriptionPlan,
    phone: string | null,
    senderName: string | null | undefined,
  ): GiftPreviewDto {
    const availability = this.availabilityOf(gift);
    // Boshqa raqamga atalgan sovg'a: havola begona qo'lga tushgan
    // bo'lishi mumkin — xaridor ismi va shaxsiy tabrigi ko'rsatilmaydi.
    const addressed = this.isAddressedTo(gift, phone);
    return {
      code: gift.code,
      availability,
      canRedeem: availability === GiftAvailability.AVAILABLE && addressed,
      plan: this.toPlanDto(plan),
      senderName: addressed ? (senderName ?? null) : null,
      message: addressed ? gift.message : null,
      redeemBy: gift.redeemBy,
    };
  }
}

const GIFT_TITLE: LocalizedText = {
  uz: "Sizga sovg'a! 🎁",
  'uz-Cyrl': 'Сизга совға! 🎁',
  ru: 'Вам подарок! 🎁',
  en: 'You have a gift! 🎁',
};

function giftBody(sender: string | null): LocalizedText {
  const who = sender?.trim();
  return who
    ? {
        uz: `${who} sizga Falaq obunasini sovg'a qildi. Qabul qilish uchun bosing.`,
        'uz-Cyrl': `${who} сизга Falaq обунасини совға қилди. Қабул қилиш учун босинг.`,
        ru: `${who} подарил(а) вам подписку Falaq. Нажмите, чтобы принять.`,
        en: `${who} gave you a Falaq subscription. Tap to accept.`,
      }
    : {
        uz: "Sizga Falaq obunasi sovg'a qilindi. Qabul qilish uchun bosing.",
        'uz-Cyrl': 'Сизга Falaq обунаси совға қилинди. Қабул қилиш учун босинг.',
        ru: 'Вам подарили подписку Falaq. Нажмите, чтобы принять.',
        en: 'You were gifted a Falaq subscription. Tap to accept.',
      };
}
