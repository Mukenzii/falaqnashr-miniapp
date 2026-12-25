import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '@modules/settings/settings.service';
import { AntiCheatRules, parseAntiCheat } from './anti-cheat';
import { AcornCode } from './acorn-code.enum';
import { EarnRule, parseEarnRules } from './earn-rules';
import { GoalRules, parseGoalRules } from './goal-settings';
import { BadgeRule, parseBadgeRules } from './badge-rules';
import { LevelRule, parseLevelRules } from './level-rules';
import { GiftBoxDef, parseGiftBoxRules } from './gift-box-rules';
import { YearlyChallengeRules, parseYearlyChallenge } from './yearly-challenge';
import { RewardRules, emptyRewards, parseRewardRules } from './reward-rules';
import { StreakRules, parseStreakRules } from './streak-settings';
import { GeneralRules, parseGeneralRules } from './general-settings';

/** Gamifikatsiya o'qiydigan sozlama kalitlari. */
const KEYS = [
  'gamification',
  'antiCheat',
  'earnRules',
  'dailyGoal',
  'streak',
  'levels',
  'badges',
  'rewards',
  'giftBoxes',
  'yearlyChallenge',
] as const;

/**
 * Sozlamalar har heartbeat'da bazadan o'qilmasligi uchun (ms).
 *
 * TTL — yangilanishning **yagona** kafolati: admin saqlagandan keyin
 * o'zgarish bir daqiqa ichida kuchga kiradi. `SettingsModule` dan
 * keshni to'g'ridan-to'g'ri bo'shatish aylanaviy bog'liqlik yasardi
 * (`GamificationModule` → `Settings`), PM2 cluster'da esa u baribir
 * faqat bitta worker'ni tozalardi — `search` da shu sabab shunday
 * qabul qilingan. Gamifikatsiya parametrlari shoshilinch emas.
 */
const CACHE_TTL_MS = 60_000;

interface ParsedSettings {
  /** `gamification` kalitining server qismi (kechikkan hodisa oynasi). */
  general: GeneralRules;
  antiCheat: AntiCheatRules;
  earnRules: Record<AcornCode, EarnRule>;
  goal: GoalRules;
  streak: StreakRules;
  /** Daraja narvoni — butunlay qabul qilinadi yoki standartga qaytadi. */
  levels: readonly LevelRule[];
  /**
   * Narvon ishonchsiz: admin yozuvi yaroqsiz yoki sozlamalar
   * umuman o'qilmadi, ya'ni `levels` — standart zaxira.
   *
   * O'qish uchun bu yetarli (profil standart chegaralarni
   * ko'rsatadi), lekin **yozish uchun emas**: shu paytda daraja
   * berilsa, admin qattiqroq narvon yozgan holatda kesib
   * o'tilmagan daraja abadiy berilib qolardi.
   */
  levelsBroken: boolean;
  /**
   * Nishon ta'riflari.
   *
   * Narvondan farqli — band bo'yicha tiklanadi: nishonlar
   * bir-biridan mustaqil, adminning bitta buzuq yozuvi qolganini
   * yo'qotmasligi kerak. Shuning uchun "butunlay buzuq" bayrog'i
   * ham yo'q: yaroqsizi shunchaki ro'yxatga kirmaydi.
   */
  badges: readonly BadgeRule[];
  /** Sovg'alar: katalog, yo'l, seriya, qoidalar. */
  rewards: RewardRules;
  /** Sovg'a qutilari; tarkib va og'irliklar faqat serverda. */
  giftBoxes: Map<string, GiftBoxDef>;
  /** Yillik marafon (§3.9). */
  yearlyChallenge: YearlyChallengeRules;
}

/**
 * Gamifikatsiya sozlamalarini o'qiydi va tekshirilgan qoidalarga
 * aylantiradi (`SearchSettingsService` bilan bir xil naqsh).
 *
 * Barcha kalitlar **bitta** so'rovda olinadi va birga keshlanadi:
 * heartbeat ularning ko'piga qaraydi, alohida o'qish esa har
 * heartbeat'ni bir necha so'rovga aylantirardi.
 *
 * Qiymatlar bazada so'zma-so'z saqlanadi (D4), shuning uchun har
 * maydon alohida tekshiriladi: adminning bitta xato yozuvi butun
 * gamifikatsiyani to'xtatib qo'ymasligi kerak.
 */
@Injectable()
export class GamificationSettingsService {
  private readonly logger = new Logger(GamificationSettingsService.name);
  private cache?: { parsed: ParsedSettings; expiresAt: number };

  constructor(private readonly settings: SettingsService) {}

  async getGeneral(): Promise<GeneralRules> {
    return (await this.load()).general;
  }

  async getAntiCheat(): Promise<AntiCheatRules> {
    return (await this.load()).antiCheat;
  }

  async getEarnRules(): Promise<Record<AcornCode, EarnRule>> {
    return (await this.load()).earnRules;
  }

  async getGoal(): Promise<GoalRules> {
    return (await this.load()).goal;
  }

  async getStreak(): Promise<StreakRules> {
    return (await this.load()).streak;
  }

  async getLevels(): Promise<readonly LevelRule[]> {
    return (await this.load()).levels;
  }

  async getBadges(): Promise<readonly BadgeRule[]> {
    return (await this.load()).badges;
  }

  async getRewards(): Promise<RewardRules> {
    return (await this.load()).rewards;
  }

  async getGiftBoxes(): Promise<Map<string, GiftBoxDef>> {
    return (await this.load()).giftBoxes;
  }

  async getYearlyChallenge(): Promise<YearlyChallengeRules> {
    return (await this.load()).yearlyChallenge;
  }

  /** Hammasi birga — qoidalar dvigateli to'rttasini ham ishlatadi. */
  async getAll(): Promise<ParsedSettings> {
    return this.load();
  }

  private async load(): Promise<ParsedSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.parsed;
    }

    let raw: Record<string, unknown>;
    try {
      raw = await this.settings.getMany(KEYS);
    } catch (error) {
      // O'qish xatosini "sozlama yozilmagan" deb talqin qilish
      // mumkin emas: standart variantlar ro'yxati adminning
      // ro'yxatidan kengroq bo'lishi mumkin, ya'ni bazaga ulanish
      // uzilgan bir daqiqada olib tashlangan maqsadni tanlab olish
      // mumkin bo'lardi. Eski kesh bo'lsa u ishlatiladi, aks holda
      // maqsad o'zgartirish vaqtincha yopiladi.
      this.logger.error("Gamifikatsiya sozlamalari o'qilmadi.", error as Error);
      if (this.cache) {
        return this.cache.parsed;
      }
      return {
        general: parseGeneralRules(undefined),
        antiCheat: parseAntiCheat(undefined),
        earnRules: parseEarnRules(undefined),
        goal: { ...parseGoalRules(undefined), optionsBroken: true },
        streak: parseStreakRules(undefined),
        levels: parseLevelRules(undefined).levels,
        // Sozlamalar o'qilmadi — narvon haqiqiy emas, standart.
        levelsBroken: true,
        // Nishonlar uchun zaxira yo'q: ta'riflar faqat adminda
        // yashaydi, o'ylab topilgani esa yo'q nishonni ochib
        // yuborardi.
        badges: [],
        rewards: emptyRewards(),
        giftBoxes: new Map(),
        yearlyChallenge: parseYearlyChallenge(undefined),
      };
    }

    const levels = parseLevelRules(raw.levels);
    if (levels.broken) {
      // Narvon butunlay rad etildi — profil standart chegaralarni
      // ko'rsatadi, admin esa jurnalda sababini topadi.
      this.logger.error('`levels` sozlamasi yaroqsiz — standart darajalar ishlatildi.');
    }

    const badges = parseBadgeRules(raw.badges);
    if (badges.rejected > 0) {
      this.logger.error(`\`badges\` sozlamasida ${badges.rejected} ta yaroqsiz yozuv.`);
    }

    const rewards = parseRewardRules(raw.rewards);
    if (rewards.rejected > 0) {
      this.logger.error(`\`rewards\` sozlamasida ${rewards.rejected} ta yaroqsiz yozuv.`);
    }

    const giftBoxes = parseGiftBoxRules(raw.giftBoxes);
    if (giftBoxes.rejected > 0) {
      this.logger.error(`\`giftBoxes\` sozlamasida ${giftBoxes.rejected} ta yaroqsiz yozuv.`);
    }

    const parsed: ParsedSettings = {
      general: parseGeneralRules(raw.gamification),
      antiCheat: parseAntiCheat(raw.antiCheat),
      earnRules: parseEarnRules(raw.earnRules),
      goal: parseGoalRules(raw.dailyGoal),
      streak: parseStreakRules(raw.streak),
      levels: levels.levels,
      levelsBroken: levels.broken,
      badges: badges.badges,
      rewards,
      giftBoxes: giftBoxes.boxes,
      yearlyChallenge: parseYearlyChallenge(raw.yearlyChallenge),
    };

    this.cache = { parsed, expiresAt: Date.now() + CACHE_TTL_MS };
    return parsed;
  }
}
