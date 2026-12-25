import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { AcornCode } from './acorn-code.enum';
import { AcornLedgerService } from './acorn-ledger.service';
import { BadgeProgressService, Measured, measureKey } from './badge-progress.service';
import { BadgeRarityService } from './badge-rarity.service';
import { BadgeRule } from './badge-rules';
import { CelebrationType } from './celebration.enum';
import { CelebrationView, CelebrationsService, toCelebrationView } from './celebrations.service';
import { DayKey } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { UserBadge } from './user-badge.entity';

/** `/me/badges` elementi — ilova katalogni alohida olmaydi (§3.7). */
export interface BadgeView {
  code: string;
  name: LocalizedText;
  description: LocalizedText;
  iconUrl: string | null;
  icon: string | null;
  style: string;
  unlockedAt: Date | null;
  progress: { current: number; target: number } | null;
  rarityPercent: number | null;
  rewardAcorns: number;
}

export interface BadgesView {
  unlocked: number;
  total: number;
  items: BadgeView[];
}

/**
 * Nishonlar (BACKEND_API.md §3.7).
 *
 * Ta'riflar `settings.badges` da, berilganlari `user_badges` da.
 * Ochilish **faqat server hodisalarida** tekshiriladi (heartbeat
 * yakuni), ya'ni `GET /me/badges` hech narsa ochmaydi: o'qish
 * so'rovi yong'oq berib yubormasligi kerak.
 */
@Injectable()
export class BadgesService {
  private readonly logger = new Logger(BadgesService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly state: GamificationStateService,
    private readonly progress: BadgeProgressService,
    private readonly celebrations: CelebrationsService,
    private readonly ledger: AcornLedgerService,
    private readonly rarityService: BadgeRarityService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Ilovaga ko'rinadigan ro'yxat (§3.7).
   *
   * `total` — yashirin bo'lmagan faol nishonlar + ochilgan
   * yashirinlar ("6 / 12"). Yashirin nishon ochilmaguncha
   * ro'yxatda umuman ko'rinmaydi.
   *
   * Arxivlangan (`isActive: false`) ta'rif ham, agar
   * foydalanuvchida bor bo'lsa, ko'rsatiladi: berilgan narsa
   * qolishi kerak (gamification-catalog.md §1).
   */
  async view(userId: string): Promise<BadgesView> {
    const [badges, state] = await Promise.all([
      this.settings.getBadges(),
      this.state.ensure(userId),
    ]);
    const owned = await this.owned(userId);
    const shown = visible(badges, owned);
    // Faqat progress ko'rsatiladigan **qulfli** nishonlar
    // o'lchanadi: ochilganiga `target/target` yoziladi,
    // `showProgressWhenLocked: false` da esa natija baribir
    // tashlab yuborilardi.
    const needsMeasure = shown.filter(
      (badge) => !isUnlocked(owned.get(badge.code)) && badge.showProgressWhenLocked,
    );
    const measured = await this.progress.measure(userId, needsMeasure, state);
    const rarity = await this.rarity();

    const items: BadgeView[] = [];
    for (const badge of shown) {
      const mine = owned.get(badge.code);
      items.push({
        code: badge.code,
        name: badge.name,
        description: badge.description,
        iconUrl: badge.iconUrl,
        icon: badge.icon,
        style: badge.style,
        unlockedAt: mine?.unlockedAt ?? null,
        progress: this.progressOf(badge, measured, isUnlocked(mine)),
        rarityPercent: rarity.get(badge.code) ?? null,
        // Berilgan nishonda — o'sha paytdagi miqdor: ta'rif keyin
        // o'zgarsa ham foydalanuvchi olgani ko'rinsin.
        rewardAcorns: mine?.rewardAcorns ?? badge.rewardAcorns,
      });
    }

    // `unlocked` ro'yxatdagilar bo'yicha: admin ta'rifni butunlay
    // o'chirsa, `owned.size` ro'yxatdan katta chiqib, ilova
    // "5 / 4" deb chizardi.
    const unlocked = items.filter((item) => item.unlockedAt !== null).length;
    return { unlocked, total: items.length, items };
  }

  /**
   * Xulosa uchun sanoq (`GET /me/gamification.totals`).
   *
   * To'liq ro'yxatdan farqli — progress o'lchanmaydi: xulosaga
   * faqat ikkita son kerak, o'lchov esa oltita agregat so'rov.
   */
  async counts(userId: string): Promise<{ unlocked: number; total: number }> {
    const [badges, owned] = await Promise.all([this.settings.getBadges(), this.owned(userId)]);
    const shown = visible(badges, owned);
    return {
      unlocked: shown.filter((badge) => isUnlocked(owned.get(badge.code))).length,
      total: shown.length,
    };
  }

  /**
   * Shartlari bajarilgan nishonlarni ochadi (§3.7).
   *
   * Heartbeat tranzaksiyasi ichida chaqiriladi. Yozuv `INSERT …
   * ON CONFLICT DO NOTHING` bilan: ikki parallel heartbeat
   * ikkita bayram yasamasin. Yong'oq ham, bayram ham faqat
   * **qator haqiqatan yaratilganda** beriladi.
   */
  async unlock(em: EntityManager, userId: string, dayKey: DayKey): Promise<CelebrationView[]> {
    const badges = (await this.settings.getBadges()).filter(
      // Qo'lda va sovrin nishonlari shart bo'yicha ochilmaydi —
      // ularni reyting yakuni yoki admin beradi.
      (badge) => badge.isActive && badge.awardType === 'AUTO',
    );
    if (!badges.length) {
      return [];
    }

    const owned = await this.owned(userId, em);
    const pending = badges.filter((badge) => !owned.has(badge.code));
    if (!pending.length) {
      return [];
    }

    const state = await this.state.lock(em, userId);
    const measured = await this.progress.measure(userId, pending, state, em);

    // Kamyoblik faqat nishon haqiqatan ochilganda o'qiladi:
    // heartbeat eng band endpoint, har chaqiruvda ortiqcha
    // so'rov qilish kerak emas.
    let rarity: Map<string, number> | null = null;

    const emitted: CelebrationView[] = [];
    for (const badge of pending) {
      const value = measured.get(measureKey(badge));
      // `null` — o'lchab bo'lmaydi; nishon ochilmaydi.
      if (value === null || value === undefined || value < badge.target) {
        continue;
      }

      const created = await this.insert(em, userId, badge);
      if (!created) {
        continue;
      }

      const acorns = await this.reward(em, userId, badge, dayKey);
      // Haqiqatan berilgan miqdor yoziladi: qoida o'chiq bo'lsa
      // ledger hech narsa bermaydi, nishon kartasi esa "+20"
      // deb yolg'on va'da berib turardi.
      if (acorns !== badge.rewardAcorns) {
        await em.update(UserBadge, { userId, code: badge.code }, { rewardAcorns: acorns });
      }
      rarity ??= await this.rarity();
      const celebration = await this.celebrations.emit(em, {
        userId,
        type: CelebrationType.BADGE_UNLOCKED,
        idempotencyKey: `BADGE:${userId}:${badge.code}`,
        payload: {
          badge: {
            code: badge.code,
            name: badge.name,
            description: badge.description,
            iconUrl: badge.iconUrl,
            icon: badge.icon,
            style: badge.style,
          },
          rarityPercent: rarity.get(badge.code) ?? null,
          acorns,
        },
      });
      if (celebration) {
        emitted.push(toCelebrationView(celebration));
      }
      this.logger.log(`Nishon ochildi: ${badge.code} → ${userId}`);
    }
    return emitted;
  }

  /** Berilgan nishonlar, kod bo'yicha. */
  private async owned(userId: string, em?: EntityManager): Promise<Map<string, UserBadge>> {
    const rows = await (em ?? this.dataSource.manager).find(UserBadge, { where: { userId } });
    return new Map(rows.map((row) => [row.code, row]));
  }

  /** `true` — qator shu chaqiruvda yaratildi (takror emas). */
  private async insert(em: EntityManager, userId: string, badge: BadgeRule): Promise<boolean> {
    const result = await em.query(
      `INSERT INTO user_badges (user_id, code, reward_acorns)
       VALUES ($1::uuid, $2::varchar, $3::int)
       ON CONFLICT (user_id, code) DO NOTHING
       RETURNING code`,
      [userId, badge.code, badge.rewardAcorns],
    );
    return result.length > 0;
  }

  /** Nishon mukofoti; qoida o'chiq bo'lsa 0. */
  private async reward(
    em: EntityManager,
    userId: string,
    badge: BadgeRule,
    dayKey: DayKey,
  ): Promise<number> {
    if (badge.rewardAcorns <= 0) {
      return 0;
    }
    const rules = await this.settings.getEarnRules();
    const rule = rules[AcornCode.BADGE_UNLOCKED];
    if (!rule?.isActive) {
      return 0;
    }
    const result = await this.ledger.award(
      {
        userId,
        code: AcornCode.BADGE_UNLOCKED,
        // Miqdor **nishon ta'rifidan**: har nishonning o'z
        // mukofoti bo'lishi mumkin (`rewardAcorns`), qoidadagi
        // qiymat esa faqat yoqish/o'chirish uchun.
        amount: badge.rewardAcorns,
        idempotencyKey: `BADGE:${userId}:${badge.code}`,
        countsForLeaderboard: rule.countsForLeaderboard,
        dayKey,
      },
      em,
    );
    return result.amount;
  }

  private progressOf(
    badge: BadgeRule,
    measured: Map<string, Measured>,
    isOwned: boolean,
  ): { current: number; target: number } | null {
    if (isOwned) {
      return { current: badge.target, target: badge.target };
    }
    if (!badge.showProgressWhenLocked) {
      return null;
    }
    const value = measured.get(measureKey(badge));
    return value === null || value === undefined
      ? null
      : { current: Math.min(value, badge.target), target: badge.target };
  }

  /** Kamyoblik foizlari — kunlik cron yozadi. */
  private async rarity(): Promise<Map<string, number>> {
    return this.rarityService.percents();
  }
}

/**
 * Ro'yxatda ko'rinadigan nishonlar.
 *
 * Yashirin (`isHidden`) — faqat ochilgandan keyin. Arxivlangan
 * (`isActive: false`) — faqat foydalanuvchida bor bo'lsa.
 */
function visible(badges: readonly BadgeRule[], owned: Map<string, UserBadge>): BadgeRule[] {
  return badges.filter((badge) => {
    // Operator olib qo'ygan nishon (`unlockedAt: null`) qatori
    // saqlanadi, lekin u "bor" hisoblanmaydi.
    const mine = isUnlocked(owned.get(badge.code));
    if (!badge.isActive) return mine;
    return badge.isHidden ? mine : true;
  });
}

/** Qator bor, lekin `unlockedAt` nol bo'lsa — nishon berilmagan. */
function isUnlocked(badge?: UserBadge): boolean {
  return badge?.unlockedAt != null;
}
