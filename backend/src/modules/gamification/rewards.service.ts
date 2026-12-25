import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { GiftBoxDef } from './gift-box-rules';
import { GiftResult, RewardGrantService } from './reward-grant.service';
import {
  NextReward,
  RoadStepView,
  StreakRewardView,
  cycleOf,
  nextReward,
  roadStepId,
  roadView,
  streakRewardId,
  streakView,
} from './reward-road';
import { RegionsService } from '@modules/settings/regions.service';
import { RewardType, isGrantable } from './reward-rules';
import { UserGift } from './user-gift.entity';
import { RewardStatus, UserReward, effectiveRewardStatus } from './user-reward.entity';

/** Inventar elementi (§3.11). */
export interface InventoryItem {
  id: string;
  type: RewardType;
  title: LocalizedText;
  status: RewardStatus;
  count?: number;
  activateBefore?: Date;
}

/** Ochilmagan sovg'a qutisi. */
export interface ReadyGift {
  giftId: string;
  boxCode: string;
  title: LocalizedText;
  eyebrow: LocalizedText | null;
  source: string;
}

export interface RewardsView {
  acornsTotal: number;
  next: NextReward | null;
  readyGifts: ReadyGift[];
  road: RoadStepView[];
  streakRewards: StreakRewardView[];
  inventory: InventoryItem[];
  rules: LocalizedText[];
}

/**
 * `GET /me/rewards` — sovg'alar yo'li, seriya sovg'alari,
 * inventar va ochilmagan qutilar (§3.11).
 *
 * Endpoint **faqat o'qiydi**: sovg'a berish heartbeat'da bo'ladi.
 * Chegaradan o'tgan, lekin hali berilmagan qadam `READY` bo'lib
 * ko'rinadi — ilova uni "tayyor" deb chizadi, server esa
 * keyingi faollikda beradi.
 */
@Injectable()
export class RewardsService {
  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly state: GamificationStateService,
    @InjectRepository(UserReward)
    private readonly rewards: Repository<UserReward>,
    @InjectRepository(UserGift)
    private readonly gifts: Repository<UserGift>,
    private readonly grants: RewardGrantService,
    private readonly dataSource: DataSource,
    private readonly regions: RegionsService,
  ) {}

  /**
   * Qutini ochadi (§3.11).
   *
   * Tranzaksiya shu yerda ochiladi: ochish qatorni qulflaydi va
   * ichidan chiqqan sovg'ani ham o'sha tranzaksiyada beradi —
   * natija yozilib, sovg'a berilmay qolishi mumkin bo'lmasin.
   */
  async openGift(userId: string, giftId: string): Promise<GiftResult> {
    return this.dataSource.transaction((em) => this.grants.openGift(em, userId, giftId));
  }

  /** Inventar elementini faollashtiradi (§3.11). */
  async activate(userId: string, rewardId: string): Promise<InventoryItem> {
    const reward = await this.dataSource.transaction((em) =>
      this.grants.activate(em, userId, rewardId),
    );
    return this.toInventoryView(reward);
  }

  /** Jismoniy sovg'ani olishni tasdiqlaydi (§3.11). */
  async claim(
    userId: string,
    rewardId: string,
    shipping?: Record<string, unknown>,
  ): Promise<InventoryItem> {
    // Viloyat kodi **ro'yxatga qarab** tekshiriladi: shakli to'g'ri,
    // lekin mavjud bo'lmagan kod (`UZ-ZZ`) qabul qilinsa, operator
    // navbatida manzil ko'rsatib bo'lmaydigan kod bilan tursa edi.
    const regionCode = shipping?.regionCode;
    if (typeof regionCode === 'string' && regionCode) {
      if (!(await this.regions.findSelectable(regionCode))) {
        throw new BadRequestException('auth.unknown_region');
      }
    }

    const reward = await this.dataSource.transaction((em) =>
      this.grants.claim(em, userId, rewardId, shipping),
    );
    return this.toInventoryView(reward);
  }

  async view(userId: string): Promise<RewardsView> {
    const [rules, boxes, state] = await Promise.all([
      this.settings.getRewards(),
      this.settings.getGiftBoxes(),
      this.state.ensure(userId),
    ]);

    const [owned, openGifts] = await Promise.all([
      this.rewards.find({ where: { userId }, order: { createdAt: 'DESC' } }),
      this.gifts.find({ where: { userId, openedAt: IsNull() }, order: { createdAt: 'ASC' } }),
    ]);

    // Olinganlik **kalitdan** olinadi: unda qadamning chegarasi
    // va seriya tsikli bor, ko'rinish identifikatori esa aynan
    // shu ikkisidan quriladi.
    const grantedKeys = new Set([
      ...owned.map((item) => item.idempotencyKey),
      ...(await this.giftKeys(userId)),
    ]);
    const grantedRoad = new Set(
      rules.road
        .map((step) => roadStepId(step))
        .filter((id) => grantedKeys.has(`ROAD:${userId}:${id}`)),
    );
    const grantedStreak = new Set(
      rules.streak
        .map((reward) => streakRewardId(reward, cycleOf(reward, state.streakCurrent)))
        .filter((id) => grantedKeys.has(`STREAK:${userId}:${id}`)),
    );

    return {
      acornsTotal: state.acornsTotal,
      next: nextReward(rules.road, state.acornsTotal),
      readyGifts: openGifts.map((gift) => this.toGiftView(gift, boxes.get(gift.boxCode))),
      road: roadView(rules.road, state.acornsTotal, grantedRoad, (code) =>
        isGrantable(rules.catalog.get(code)),
      ),
      streakRewards: streakView(rules.streak, state.streakCurrent, grantedStreak, (reward) =>
        reward.giftBoxCode !== null
          ? boxes.get(reward.giftBoxCode)?.isActive === true
          : isGrantable(rules.catalog.get(reward.rewardCode!)),
      ),
      inventory: owned.map((item) => this.toInventoryView(item)),
      rules: rules.rules,
    };
  }

  /**
   * Berilgan qutilarning kalitlari.
   *
   * Quti — sovg'aning o'zi (alohida inventar yozuvi yo'q), ya'ni
   * seriya qadami "olingan"mi degan savolga shu javob beradi.
   */
  private async giftKeys(userId: string): Promise<string[]> {
    const rows = await this.gifts.find({ where: { userId } });
    return rows.map((gift) => gift.idempotencyKey);
  }

  private toInventoryView(item: UserReward): InventoryItem {
    const view: InventoryItem = {
      id: item.id,
      type: item.type,
      // Berilgan paytdagi nusxa: ta'rif keyin o'zgarsa ham
      // foydalanuvchi **o'zi olgan** narsani ko'rishi kerak.
      title: (item.payload.title as LocalizedText) ?? { uz: item.rewardCode },
      status: effectiveRewardStatus(item),
    };
    if (item.count !== null) {
      view.count = item.count;
    }
    if (item.activateBefore !== null) {
      view.activateBefore = item.activateBefore;
    }
    return view;
  }

  /**
   * Ochilmagan quti kartasi.
   *
   * `eyebrow` ni **server** quti ta'rifidan qo'yadi (§3.11):
   * ilova `giftBoxes` katalogini alohida o'qimaydi. Ta'rif
   * topilmasa (admin o'chirgan) kod sarlavha o'rnida qoladi —
   * bu ko'rinmay qolishdan afzal, chunki quti baribir ochiladi.
   */
  private toGiftView(gift: UserGift, box?: GiftBoxDef): ReadyGift {
    return {
      giftId: gift.id,
      boxCode: gift.boxCode,
      title: box?.title ?? { uz: gift.boxCode },
      eyebrow: box?.eyebrow ?? null,
      source: gift.source,
    };
  }
}
