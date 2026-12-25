import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '@modules/settings/settings.service';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { EarnRule } from '@modules/gamification/earn-rules';
import { GamificationSettingsService } from '@modules/gamification/gamification-settings.service';
import { LeaderboardRules, parseLeaderboardRules } from './leaderboard-settings';
import { PrizeRules, parsePrizeRules } from './prize-settings';
import { WrappedRules, parseWrappedRules } from './wrapped-settings';
import { ReferralRules, parseReferralRules } from './referral-settings';

/**
 * Keshlash muddati (ms) — `GamificationSettingsService` bilan bir xil:
 * admin saqlagandan keyin o'zgarish bir daqiqa ichida kuchga kiradi.
 */
const CACHE_TTL_MS = 60_000;

interface ParsedSettings {
  referral: ReferralRules;
  leaderboards: LeaderboardRules;
  prizes: PrizeRules;
  wrapped: WrappedRules;
}

/**
 * Ijtimoiy qism sozlamalari: `referral`, `leaderboards`, `prizes`,
 * `wrapped`.
 *
 * Taklif mukofoti, shart va oylik limit **faqat** `earnRules` da
 * (social.md §6: "ikkinchi manba bo'lmasin"), shuning uchun ular
 * gamifikatsiya sozlamalaridan o'qiladi va bu yerda takrorlanmaydi.
 */
@Injectable()
export class SocialSettingsService {
  private readonly logger = new Logger(SocialSettingsService.name);
  private cache?: { parsed: ParsedSettings; expiresAt: number };

  constructor(
    private readonly settings: SettingsService,
    private readonly gamification: GamificationSettingsService,
  ) {}

  async getReferral(): Promise<ReferralRules> {
    return (await this.load()).referral;
  }

  async getLeaderboards(): Promise<LeaderboardRules> {
    return (await this.load()).leaderboards;
  }

  async getPrizes(): Promise<PrizeRules> {
    return (await this.load()).prizes;
  }

  async getWrapped(): Promise<WrappedRules> {
    return (await this.load()).wrapped;
  }

  private async load(): Promise<ParsedSettings> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.parsed;
    }

    let raw: Record<string, unknown>;
    try {
      raw = await this.settings.getMany(['referral', 'leaderboards', 'prizes', 'wrapped']);
    } catch (error) {
      // O'qish xatosi — eski kesh yoki standart. Taklif va
      // reyting oqimi shu sababdan to'xtab qolmasligi kerak.
      this.logger.error("Ijtimoiy sozlamalar o'qilmadi.", error as Error);
      return (
        this.cache?.parsed ?? {
          referral: parseReferralRules(undefined),
          leaderboards: parseLeaderboardRules(undefined),
          prizes: parsePrizeRules(undefined),
          wrapped: parseWrappedRules(undefined),
        }
      );
    }

    if (raw.prizes === undefined || raw.prizes === null) {
      // Kod darajasida zaxira yo'q: sovrin ro'yxati o'ylab
      // topilmaydi. Lekin sukut ham yaramaydi — tashqaridan bu
      // "sovrinlar ataylab o'chirilgan" bo'lib ko'rinadi.
      this.logger.warn("`prizes` sozlamasi yozilmagan — sovrin jadvallari ko'rinmaydi.");
    }
    const prizes = parsePrizeRules(raw.prizes);
    if (prizes.rejected > 0) {
      this.logger.error(`\`prizes\` sozlamasida ${prizes.rejected} ta yaroqsiz jadval.`);
    }

    const parsed: ParsedSettings = {
      referral: parseReferralRules(raw.referral),
      leaderboards: parseLeaderboardRules(raw.leaderboards),
      prizes,
      wrapped: parseWrappedRules(raw.wrapped),
    };
    this.cache = { parsed, expiresAt: Date.now() + CACHE_TTL_MS };
    return parsed;
  }

  /** `INVITE` qoidasi — miqdor, shart daqiqasi va oylik limit. */
  async getInviteRule(): Promise<EarnRule> {
    return (await this.gamification.getEarnRules())[AcornCode.INVITE];
  }
}
