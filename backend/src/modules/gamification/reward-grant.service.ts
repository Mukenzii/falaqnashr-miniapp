import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { AcornCode } from './acorn-code.enum';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { AcornLedgerService } from './acorn-ledger.service';
import { CelebrationType } from './celebration.enum';
import { CelebrationView, CelebrationsService, toCelebrationView } from './celebrations.service';
import { DayKey, toDayKey } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { GiftBoxDef } from './gift-box-rules';
import { availableContents, pickWeighted } from './gift-pool';
import { cycleOf, roadStepId, streakRewardId } from './reward-road';
import { AUTO_GRANTED, RewardDef, RewardRules, RewardType, isGrantable } from './reward-rules';
import { UserGift } from './user-gift.entity';
import {
  RewardSource,
  RewardStatus,
  UserReward,
  effectiveRewardStatus,
} from './user-reward.entity';

/** Postgres `int4` ning yuqori chegarasi. */
const INT4_MAX = 2_147_483_647;

/** Ochilgan qutining natijasi (`POST /me/gifts/:id/open`). */
export interface GiftResult {
  giftId: string;
  result: {
    type: RewardType;
    count?: number;
    title: LocalizedText;
    message: LocalizedText | null;
  };
}

/**
 * Sovg'alarni berish va qutilarni ochish (BACKEND_API.md §3.11).
 *
 * Berish heartbeat tranzaksiyasi ichida, nishon va darajadan
 * **keyin**: ularning yong'og'i yo'l chegarasini kesib o'tishi
 * mumkin. Sovg'aning o'z yong'og'i (`ACORN_BONUS`) esa darajani
 * keyingi heartbeat'da oshiradi — aylanma hisobdan qochish
 * uchun ataylab shunday.
 */
@Injectable()
export class RewardGrantService {
  private readonly logger = new Logger(RewardGrantService.name);
  /** Berilmaydigan tur haqida ogohlantirish bir marta. */
  private readonly warned = new Set<string>();

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly state: GamificationStateService,
    private readonly celebrations: CelebrationsService,
    private readonly ledger: AcornLedgerService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  /**
   * Chegaradan o'tgan yo'l va seriya sovg'alarini beradi.
   *
   * Idempotentlik **bazada** (`idempotency_key` qisman unikal
   * indeksi): parallel heartbeat ikkita sovg'a yasamasin.
   */
  async grantEarned(em: EntityManager, userId: string, dayKey: DayKey): Promise<CelebrationView[]> {
    const rules = await this.settings.getRewards();
    const levels = await this.settings.getLevels();
    const hasLevelBoxes = levels.some((level) =>
      level.unlocks.some((unlock) => unlock.type === 'GIFT_BOX' && unlock.refId !== null),
    );
    // Daraja qutilari `rewards` dan mustaqil: admin faqat
    // `levels[].unlocks` ni sozlagan bo'lsa ham ular berilishi
    // kerak edi, erta qaytish esa ularni butunlay o'tkazib
    // yuborardi.
    if (!rules.road.length && !rules.streak.length && !hasLevelBoxes) {
      return [];
    }

    const state = await this.state.lock(em, userId);
    const emitted: CelebrationView[] = [];
    // Berilganlar **bir so'rovda** o'qiladi: aks holda yigirma
    // qadamni o'tgan foydalanuvchi har heartbeat'da yigirmata
    // `INSERT … ON CONFLICT` va har biri uchun zaxira sanog'ini
    // qo'zg'atardi — tizimdagi eng band endpointda.
    const already = await this.grantedKeys(em, userId);

    for (const step of rules.road) {
      const key = `ROAD:${userId}:${roadStepId(step)}`;
      // Berib bo'lmaydigan qadam ham o'tkazib yuboriladi:
      // u hech qachon yozilmagani uchun kaliti ham yo'q, ya'ni
      // `already` uni ushlamaydi va har heartbeat'da qayta
      // urinilardi (zaxira sanog'i va qulf bilan birga).
      if (
        state.acornsTotal < step.atAcorns ||
        already.has(key) ||
        !isGrantable(rules.catalog.get(step.rewardCode))
      ) {
        continue;
      }
      await this.grantOne(em, emitted, {
        userId,
        dayKey,
        key,
        rewardCode: step.rewardCode,
        source: RewardSource.ROAD,
        rules,
      });
    }

    for (const reward of rules.streak) {
      if (state.streakCurrent < reward.streakDays) {
        continue;
      }
      const key = `STREAK:${userId}:${streakRewardId(reward, cycleOf(reward, state.streakCurrent))}`;
      if (
        already.has(key) ||
        (reward.rewardCode !== null && !isGrantable(rules.catalog.get(reward.rewardCode)))
      ) {
        continue;
      }
      if (reward.giftBoxCode !== null) {
        await this.createGift(em, emitted, userId, reward.giftBoxCode, key, RewardSource.STREAK);
        continue;
      }
      await this.grantOne(em, emitted, {
        userId,
        dayKey,
        key,
        rewardCode: reward.rewardCode!,
        source: RewardSource.STREAK,
        rules,
      });
    }

    await this.grantLevelBoxes(em, emitted, userId, state.levelCode, already);
    return emitted;
  }

  /** Allaqachon berilgan sovg'a va qutilarning kalitlari. */
  private async grantedKeys(em: EntityManager, userId: string): Promise<Set<string>> {
    const rows = await em.query(
      `SELECT idempotency_key FROM user_rewards WHERE user_id = $1::uuid AND deleted_at IS NULL
       UNION ALL
       SELECT idempotency_key FROM user_gifts WHERE user_id = $1::uuid AND deleted_at IS NULL`,
      [userId],
    );
    return new Set(rows.map((row: { idempotency_key: string }) => row.idempotency_key));
  }

  /**
   * Bitta sovg'ani beradi.
   *
   * Arxivlangan ta'rif **shu yerda** filtrlanadi: ko'rinish
   * tomoni uni ro'yxatda qoldiradi (shartnoma shuni talab
   * qiladi), berish esa qilmaydi.
   */
  /**
   * Katalogdagi sovg'ani beradi (reyting sovrini — `REWARD_REF`).
   *
   * `grantOne` ning ochiq varianti: xuddi shu tekshiruvlar
   * (faol, tur ruxsat etilgan, zaxira bor) va xuddi shu
   * inventar shakli. Alohida yo'l yasalsa, `REWARD_REF`
   * orqali berilgan muzlatgich yoki avatar to'plami jismoniy
   * sovg'a sifatida operator navbatiga tushib ketardi.
   */
  async grantCatalogReward(
    em: EntityManager,
    userId: string,
    rewardCode: string,
    key: string,
    source: RewardSource,
    dayKey: DayKey,
  ): Promise<boolean> {
    const rules = await this.settings.getRewards();
    const emitted: CelebrationView[] = [];
    const before = await em.count(UserReward, { where: { idempotencyKey: key } });

    await this.grantOne(em, emitted, { userId, dayKey, key, rewardCode, source, rules });

    return (await em.count(UserReward, { where: { idempotencyKey: key } })) > before;
  }

  private async grantOne(
    em: EntityManager,
    emitted: CelebrationView[],
    input: {
      userId: string;
      dayKey: DayKey;
      key: string;
      rewardCode: string;
      source: RewardSource;
      rules: RewardRules;
    },
  ): Promise<void> {
    const def = input.rules.catalog.get(input.rewardCode);
    if (!def || !(await this.grantable(em, def))) {
      return;
    }

    // `GIFT_BOX` turidagi sovg'a — inventarga emas, yopiq quti.
    if (def.type === 'GIFT_BOX') {
      const boxCode = typeof def.params.boxCode === 'string' ? def.params.boxCode : null;
      if (boxCode !== null) {
        await this.createGift(em, emitted, input.userId, boxCode, input.key, input.source);
      }
      return;
    }

    const rewardId = await this.insertReward(em, input.userId, def, input.key, input.source);
    if (rewardId === null) {
      return;
    }
    await this.applyEffect(em, input.userId, def, input.dayKey, input.key);

    // Inventarga tushgan sovg'a ham hodisa yozadi (#9, D9-6).
    // Ilgari `REWARD_UNLOCKED` turi e'lon qilingan, lekin **hech
    // qachon emit qilinmagan** edi: foydalanuvchi narvondan sovg'a
    // olar, bu haqda hech qanday toast ham, bildirishnoma ham
    // kelmasdi. Sovg'a qutisi (`GIFT_BOX`) bu yerga tushmaydi — u
    // yuqorida `GIFT_READY` bilan o'z hodisasini yozadi.
    const celebration = await this.celebrations.emit(em, {
      userId: input.userId,
      type: CelebrationType.REWARD_UNLOCKED,
      // `key` allaqachon bitta berishga xos (`user_rewards`
      // unikal cheklovi shunga tayanadi).
      idempotencyKey: `REWARD:${input.key}`,
      payload: { rewardId, rewardCode: def.code, title: def.title, type: def.type },
    });
    if (celebration) {
      emitted.push(toCelebrationView(celebration));
    }
    this.logger.log(`Sovg'a berildi: ${def.code} → ${input.userId}`);
  }

  /** Berilishi mumkinmi: tur ruxsat etilgan, faol va zaxira bor. */
  private async grantable(em: EntityManager, def: RewardDef): Promise<boolean> {
    if (!isGrantable(def)) {
      if (!this.warned.has(def.code)) {
        this.warned.add(def.code);
        this.logger.warn(`\`${def.code}\` (${def.type}) hozircha berilmaydi — §3.11.`);
      }
      return false;
    }
    return this.hasStock(em, def);
  }

  /**
   * Zaxira chegarasi (`stockLimit`).
   *
   * Sanoq **barcha foydalanuvchilar** bo'yicha: jismoniy
   * sovg'alar cheklangan sonda bo'ladi. `null` — cheksiz.
   *
   * Sanashdan oldin **sovg'a kodi bo'yicha** qulf olinadi.
   * Chaqiruvchining qulfi foydalanuvchi bo'yicha, zaxira esa
   * global: qulfsiz holda ikki parallel so'rov (masalan ikkita
   * qutini bir vaqtda ochish) bir xil `used` ni o'qib, ikkalasi
   * ham oxirgi nusxani olib ketardi — 10 ta jismoniy sovg'a
   * o'rniga 11 tasi va'da qilinardi.
   */
  private async hasStock(em: EntityManager, def: RewardDef): Promise<boolean> {
    if (def.stockLimit === null) {
      return true;
    }
    await em.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 1))', [def.code]);
    const [row] = await em.query(
      `SELECT COUNT(*)::int AS total FROM user_rewards
        WHERE reward_code = $1::varchar AND deleted_at IS NULL`,
      [def.code],
    );
    const used = Number(row?.total ?? 0);
    if (used >= def.stockLimit) {
      this.logger.warn(`\`${def.code}\` zaxirasi tugadi (${used}/${def.stockLimit}).`);
      return false;
    }
    return true;
  }

  /**
   * Yaratilgan qator id'si; `null` — takror (qator allaqachon bor).
   *
   * Id qaytariladi, chunki `REWARD_UNLOCKED` hodisasining
   * `payload` ida `rewardId` bo'lishi kerak (`BACKEND_API.md`
   * §3.10): ilova toast'dan sovg'a kartasiga o'tadi.
   */
  private async insertReward(
    em: EntityManager,
    userId: string,
    def: RewardDef,
    key: string,
    source: RewardSource,
  ): Promise<string | null> {
    const auto = AUTO_GRANTED.includes(def.type);
    const days = Number(def.params.activateWithinDays);
    const activateBefore =
      !auto && Number.isInteger(days) && days > 0
        ? new Date(Date.now() + days * 24 * 60 * 60 * 1000)
        : null;

    const result = await em.query(
      `INSERT INTO user_rewards
         (user_id, reward_code, type, status, source, idempotency_key, count,
          activate_before, payload)
       VALUES ($1::uuid, $2::varchar, $3::varchar, $4::varchar, $5::varchar, $6::varchar,
               $7::int, $8::timestamptz, $9::jsonb)
       ON CONFLICT (idempotency_key) WHERE deleted_at IS NULL DO NOTHING
       RETURNING id`,
      [
        userId,
        def.code,
        def.type,
        initialStatus(def),
        source,
        key,
        resolvedCount(def),
        activateBefore,
        // Berilgan paytdagi nusxa — ta'rif keyin o'zgarsa ham
        // foydalanuvchi o'zi olgan narsani ko'radi.
        JSON.stringify({ title: def.title, subtitle: def.subtitle, params: def.params }),
      ],
    );
    return result.length > 0 ? String(result[0].id) : null;
  }

  /**
   * Avtomatik turlarning ta'sirini qo'llaydi.
   *
   * `AVATAR_PACK` va `PROFILE_FRAME` yon jadval talab qilmaydi:
   * avatar katalogi ochilishni `unlockType: "REWARD"` bilan
   * belgilaydi, inventardagi yozuvning o'zi dalil.
   */
  private async applyEffect(
    em: EntityManager,
    userId: string,
    def: RewardDef,
    dayKey: DayKey,
    key: string,
  ): Promise<void> {
    switch (def.type) {
      case 'STREAK_FREEZE':
        await this.addFreezes(em, userId, resolvedCount(def));
        return;
      case 'ACORN_BONUS':
        await this.addAcorns(em, userId, def, dayKey, key);
        return;
      case 'BADGE':
        await this.addBadge(em, userId, def);
        return;
      default:
        return;
    }
  }

  /**
   * Muzlatgich qo'shadi, `freezeMaxStored` dan oshmasdan.
   *
   * Q8: sovg'adan kelgan muzlatgich ham chegaraga bo'ysunadi —
   * `rewardFreezesRespectCap`.
   */
  private async addFreezes(em: EntityManager, userId: string, count: number): Promise<void> {
    const rules = await this.settings.getStreak();
    // `int4` ning yuqori chegarasi: `Number.MAX_SAFE_INTEGER`
    // `$3::int` ga sig'maydi va butun heartbeat tranzaksiyasini
    // `integer out of range` bilan yiqitardi.
    const cap = rules.rewardFreezesRespectCap ? rules.freezeMaxStored : INT4_MAX;
    // `GREATEST` muhim: admin chegarani pasaytirsa (5 → 2),
    // yolg'iz `LEAST` 4 ta muzlatgichi borni 2 ga tushirib,
    // ikkitasini yo'q qilardi. Chegara faqat **o'sishni**
    // to'xtatadi.
    await em.query(
      `UPDATE user_gamification
          SET freezes_available =
                GREATEST(freezes_available, LEAST(freezes_available + $2::int, $3::int))
        WHERE user_id = $1::uuid`,
      [userId, Math.max(0, count), cap],
    );
  }

  /** `GIFT_ACORN_BONUS` — reytingga kirmaydi (§3.5, Q4). */
  private async addAcorns(
    em: EntityManager,
    userId: string,
    def: RewardDef,
    dayKey: DayKey,
    key: string,
  ): Promise<void> {
    const amount = Number(def.params.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      this.logger.warn(`\`${def.code}\` sovg'asining \`amount\` parametri yaroqsiz.`);
      return;
    }
    await this.ledger.award(
      {
        userId,
        code: AcornCode.GIFT_ACORN_BONUS,
        amount,
        // Kalit **berish kalitidan**: bir xil bonus
        // takrorlanadigan qutidan ikki marta chiqishi mumkin,
        // sovg'a kodi bo'yicha kalitlansa ikkinchisi jimgina
        // yo'qolardi.
        idempotencyKey: `GIFT:${key}`,
        countsForLeaderboard: false,
        dayKey,
      },
      em,
    );
  }

  private async addBadge(em: EntityManager, userId: string, def: RewardDef): Promise<void> {
    const code = typeof def.params.badgeCode === 'string' ? def.params.badgeCode : null;
    if (code === null) {
      this.logger.warn(`\`${def.code}\` sovg'asining \`badgeCode\` parametri yaroqsiz.`);
      return;
    }
    await em.query(
      `INSERT INTO user_badges (user_id, code, reward_acorns)
       VALUES ($1::uuid, $2::varchar, 0)
       ON CONFLICT (user_id, code) DO NOTHING`,
      [userId, code],
    );
  }

  /**
   * Daraja ochgan qutilarni beradi (§3.6 `unlocks[type=GIFT_BOX]`).
   *
   * `LevelService` emas, **shu servis** beradi: darajalar moduli
   * sovg'alarga bog'lansa, `ledger → daraja → sovg'a → ledger`
   * aylanasi hosil bo'lardi. Daraja allaqachon berilgan
   * (`levelCode`) bo'lgani uchun bu yerda faqat o'qiladi.
   *
   * Narvonning **berilgan darajagacha** bo'lgan hamma
   * pog'onalari qaraladi: quti ta'rifi keyinroq qo'shilgan
   * bo'lsa ham foydalanuvchi uni oladi. Takrorlanmaslik
   * kalit bilan.
   */
  private async grantLevelBoxes(
    em: EntityManager,
    emitted: CelebrationView[],
    userId: string,
    levelCode: string | null,
    already: ReadonlySet<string>,
  ): Promise<void> {
    if (levelCode === null) {
      return;
    }
    const levels = await this.settings.getLevels();
    const granted = levels.find((level) => level.code === levelCode);
    if (!granted) {
      return;
    }

    for (const level of levels) {
      if (level.minAcorns > granted.minAcorns) {
        break;
      }
      for (const unlock of level.unlocks) {
        if (unlock.type !== 'GIFT_BOX' || unlock.refId === null) {
          continue;
        }
        const key = `LEVEL:${userId}:${level.code}:${unlock.refId}`;
        if (already.has(key)) {
          continue;
        }
        await this.createGift(em, emitted, userId, unlock.refId, key, RewardSource.LEVEL_UP);
      }
    }
  }

  /** Yopiq quti yaratadi va `GIFT_READY` bannerini chiqaradi. */
  private async createGift(
    em: EntityManager,
    emitted: CelebrationView[],
    userId: string,
    boxCode: string,
    key: string,
    source: RewardSource,
  ): Promise<void> {
    const boxes = await this.settings.getGiftBoxes();
    const box = boxes.get(boxCode);
    if (!box || !box.isActive) {
      this.logger.warn(`\`${boxCode}\` qutisi topilmadi yoki arxivlangan — berilmadi.`);
      return;
    }

    const rows = await em.query(
      `INSERT INTO user_gifts (user_id, box_code, source, idempotency_key)
       VALUES ($1::uuid, $2::varchar, $3::varchar, $4::varchar)
       ON CONFLICT (idempotency_key) WHERE deleted_at IS NULL DO NOTHING
       RETURNING id`,
      [userId, boxCode, source, key],
    );
    if (!rows.length) {
      return;
    }

    const created = await this.celebrations.emit(em, {
      userId,
      type: CelebrationType.GIFT_READY,
      idempotencyKey: `GIFTBOX:${key}`,
      payload: { giftId: rows[0].id, title: box.title, source },
    });
    if (created) {
      emitted.push(toCelebrationView(created));
    }
    this.logger.log(`Sovg'a qutisi berildi: ${boxCode} → ${userId}`);
  }

  /**
   * Qutini ochadi (§3.11, Q9).
   *
   * Natija **ochish paytida** aniqlanadi va saqlanadi: qayta
   * ochishda o'zgarmaydi. Oldindan aniqlansa, javob orqali
   * ichidagini bilib olish mumkin bo'lardi.
   */
  async openGift(em: EntityManager, userId: string, giftId: string): Promise<GiftResult> {
    // Qator qulflanadi: ikki parallel so'rov ikkita turli
    // natija yozib yubormasin.
    const gift = await em.findOne(UserGift, {
      where: { id: giftId, userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!gift) {
      throw new NotFoundException('gamification.gift_not_found');
    }

    const [rules, boxes] = await Promise.all([
      this.settings.getRewards(),
      this.settings.getGiftBoxes(),
    ]);
    const box = boxes.get(gift.boxCode);
    if (!box) {
      throw new ConflictException('gamification.gift_box_missing');
    }

    if (gift.openedAt !== null && gift.openedRewardCode !== null) {
      return this.giftResult(gift.id, gift.openedRewardCode, rules, box);
    }

    // Ochish muddati (`openWithinDays`) — kampaniya oynasi.
    // Tahlilchi uni o'qirdi, lekin hech kim tekshirmasdi, ya'ni
    // 7 kunlik quti bir yildan keyin ham ochilaverardi.
    if (box.openWithinDays !== null) {
      const deadline = gift.createdAt.getTime() + box.openWithinDays * 24 * 60 * 60 * 1000;
      if (Date.now() > deadline) {
        throw new ConflictException('gamification.gift_expired');
      }
    }

    const pool = await this.pool(em, box, rules);
    const picked = pickWeighted(pool);
    if (!picked) {
      this.logger.error(`\`${box.code}\` qutisida beriladigan sovg'a qolmadi.`);
      throw new ConflictException('gamification.gift_box_empty');
    }

    await em.update(
      UserGift,
      { id: gift.id },
      { openedAt: new Date(), openedRewardCode: picked.rewardCode },
    );

    const def = rules.catalog.get(picked.rewardCode)!;
    const emitted: CelebrationView[] = [];
    await this.grantOne(em, emitted, {
      userId,
      dayKey: toDayKey(new Date()),
      key: `BOX:${gift.id}`,
      rewardCode: def.code,
      source: RewardSource.GIFT_BOX,
      rules,
    });

    return this.giftResult(gift.id, picked.rewardCode, rules, box);
  }

  /**
   * Inventar elementini faollashtiradi (§3.11).
   *
   * Ilova `STREAK_FREEZE` dan boshqa har `READY` element uchun
   * "Faollashtirish" tugmasini chiqaradi, shuning uchun endpoint
   * barcha turlarni qabul qiladi va faollashtirishga narsa
   * bo'lmagan turda shunchaki holatni yopadi.
   *
   * Muddat `effectiveRewardStatus` bilan tekshiriladi — o'qish
   * tomoni bilan **bir xil** qoida: ro'yxatda "muddati o'tgan"
   * deb ko'rsatilgan sovg'ani faollashtirib bo'lmasligi kerak.
   */
  async activate(em: EntityManager, userId: string, rewardId: string): Promise<UserReward> {
    const reward = await em.findOne(UserReward, {
      where: { id: rewardId, userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!reward) {
      throw new NotFoundException('gamification.reward_not_found');
    }

    const status = effectiveRewardStatus(reward);
    if (status === RewardStatus.CLAIMED) {
      // Idempotent: ikkinchi bosish xato bermaydi.
      return reward;
    }
    if (status !== RewardStatus.READY) {
      throw new ConflictException(
        status === RewardStatus.EXPIRED
          ? 'gamification.reward_expired'
          : 'gamification.reward_not_activatable',
      );
    }

    await this.applyActivation(em, userId, reward);
    const activatedAt = new Date();
    await em.update(UserReward, { id: reward.id }, { status: RewardStatus.CLAIMED, activatedAt });
    this.logger.log(`Sovg'a faollashtirildi: ${reward.rewardCode} -> ${userId}`);
    return { ...reward, status: RewardStatus.CLAIMED, activatedAt };
  }

  /**
   * Turga qarab ta'sirni qo'llaydi.
   *
   * Obuna chaqiruvchining **o'sha tranzaksiyasida** yaratiladi:
   * alohida ulanishda commit bo'lsa, sovg'ani "ishlatilgan" deb
   * belgilash orqaga qaytishi mumkin edi — foydalanuvchida bepul
   * obuna ham, qayta faollashtiriladigan sovg'a ham qolardi.
   */
  private async applyActivation(
    em: EntityManager,
    userId: string,
    reward: UserReward,
  ): Promise<void> {
    if (reward.type !== 'SUBSCRIPTION_TRIAL' && reward.type !== 'SUBSCRIPTION_GRANT') {
      return;
    }
    const params = (reward.payload.params ?? {}) as Record<string, unknown>;
    const tier = params.tier === 'SILVER' || params.tier === 'GOLD' ? params.tier : null;
    const days = Number(params.days);

    if (tier === null || !Number.isInteger(days) || days < 1) {
      this.logger.error(`${reward.rewardCode} sovg'asining obuna parametrlari yaroqsiz.`);
      throw new ConflictException('gamification.reward_misconfigured');
    }
    await this.subscriptions.grantRewardDays(userId, tier as SubscriptionTier, days, em);
  }

  /**
   * Jismoniy sovg'ani olishni tasdiqlaydi (§3.11).
   *
   * Manzil formasi **yo'q**: operator akkaunt telefoni (yoki
   * email) orqali bog'lanadi. `shipping` kelsa saqlanadi —
   * keyingi versiyadagi forma uchun.
   *
   * Sovg'a berilgandayoq `PENDING_FULFILLMENT` bo'ladi
   * (foydalanuvchi qarori, 2026-10-27), shuning uchun `claim`
   * holatni o'zgartirmaydi va idempotent qoladi.
   */
  async claim(
    em: EntityManager,
    userId: string,
    rewardId: string,
    shipping?: Record<string, unknown>,
  ): Promise<UserReward> {
    const reward = await em.findOne(UserReward, {
      where: { id: rewardId, userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!reward) {
      throw new NotFoundException('gamification.reward_not_found');
    }
    if (reward.type !== 'PHYSICAL_ITEM') {
      throw new ConflictException('gamification.reward_not_claimable');
    }
    // Operator holatni o'zgartirgandan keyin (jo'natildi,
    // yetkazildi) manzilni qayta yozib bo'lmaydi: aks holda
    // foydalanuvchi allaqachon jo'natilgan buyurtmaning
    // manzilini almashtirib qo'yardi.
    if (reward.status !== RewardStatus.PENDING_FULFILLMENT) {
      throw new ConflictException('gamification.reward_already_processed');
    }

    if (shipping && Object.keys(shipping).length > 0) {
      await em.update(UserReward, { id: reward.id }, { payload: { ...reward.payload, shipping } });
    }
    this.logger.log(`Jismoniy sovg'a so'raldi: ${reward.rewardCode} -> ${userId}`);
    return reward;
  }

  /**
   * Ochish uchun yaroqli tarkib.
   *
   * Arxivlangan, zaxirasi tugagan va **bajarib bo'lmaydigan**
   * bandlar chiqariladi. Oxirgisi muhim: quti ochilgan deb
   * belgilangandan keyin sovg'a berilmay qolsa, foydalanuvchi
   * qutisini yo'qotib hech narsa olmasdi.
   */
  private async pool(em: EntityManager, box: GiftBoxDef, rules: RewardRules) {
    const usable = new Map<string, boolean>();
    for (const item of box.contents) {
      const def = rules.catalog.get(item.rewardCode);
      usable.set(
        item.rewardCode,
        def !== undefined &&
          this.fulfillable(def, await this.boxes()) &&
          (await this.grantable(em, def)),
      );
    }
    return availableContents(box.contents, {
      isAvailable: (code) => isGrantable(rules.catalog.get(code)),
      hasStock: (code) => usable.get(code) === true,
    });
  }

  /**
   * Sovg'ani haqiqatan berish mumkinmi.
   *
   * `GIFT_BOX` turidagi band ichki qutiga ishora qiladi: kodi
   * yo'q yoki quti arxivlangan bo'lsa, berish jimgina hech
   * narsa qilmasdi.
   */
  private fulfillable(def: RewardDef, boxes: Map<string, GiftBoxDef>): boolean {
    if (def.type !== 'GIFT_BOX') {
      return true;
    }
    const code = typeof def.params.boxCode === 'string' ? def.params.boxCode : null;
    return code !== null && boxes.get(code)?.isActive === true;
  }

  private boxes(): Promise<Map<string, GiftBoxDef>> {
    return this.settings.getGiftBoxes();
  }

  private giftResult(
    giftId: string,
    rewardCode: string,
    rules: RewardRules,
    box: GiftBoxDef,
  ): GiftResult {
    const def = rules.catalog.get(rewardCode);
    return {
      giftId,
      result: {
        type: def?.type ?? 'ACORN_BONUS',
        count: def ? resolvedCount(def) : undefined,
        title: def?.title ?? { uz: rewardCode },
        // `resultMessage` bo'lmasa sovg'aning `subtitle`i (§6).
        message: box.resultMessage ?? def?.subtitle ?? null,
      },
    };
  }
}

/**
 * Berilgan paytdagi holat.
 *
 * `PHYSICAL_ITEM` darhol `READY` bo'lmaydi: haqiqiy xarajatli
 * sovg'a operator tasdig'idan o'tishi kerak (foydalanuvchi
 * qarori, 2026-10-27). Avtomatik turlar — `CLAIMED`, qolganlari
 * foydalanuvchining "Faollashtirish" tugmasini kutadi.
 */
function initialStatus(def: RewardDef): RewardStatus {
  if (def.type === 'PHYSICAL_ITEM') {
    return RewardStatus.PENDING_FULFILLMENT;
  }
  return AUTO_GRANTED.includes(def.type) ? RewardStatus.CLAIMED : RewardStatus.READY;
}

/**
 * Sanaladigan turlar uchun miqdor.
 *
 * Bitta manba: inventarga yoziladigan son, qo'llanadigan ta'sir
 * va javobdagi `count` bir xil bo'lishi kerak — aks holda
 * foydalanuvchi bitta muzlatgich olib, kartada hech narsa
 * ko'rmasdi.
 */
function resolvedCount(def: RewardDef): number {
  const count = Number(def.params.count);
  return Number.isInteger(count) && count > 0 ? count : 1;
}
