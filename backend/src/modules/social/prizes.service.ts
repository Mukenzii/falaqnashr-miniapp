import { Injectable } from '@nestjs/common';
import { LocalizedText } from '@common/localization';
import { LeaderboardScope, typeKey } from './leaderboard-settings';
import { PrizeKind, PrizeTable } from './prize-settings';
import { LeaderboardPeriod, PeriodRange, periodOf, periodVars } from './period-key';
import { renderTemplateByLocale } from './referral-settings';
import { SocialSettingsService } from './social-settings.service';

export interface PrizeTierView {
  rankFrom: number | null;
  rankTo: number | null;
  topN: number | null;
  kind: PrizeKind;
  title: LocalizedText;
  subtitle: LocalizedText | null;
}

export interface PrizeTableView {
  scope: string;
  period: string;
  periodKey: string;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  tiers: PrizeTierView[];
  rules: LocalizedText[];
  disclaimer: LocalizedText | null;
}

/**
 * Sovrinlar ekrani (BACKEND_API.md §3.15, social.md §5.4).
 *
 * Jadval — **joriy shablon**: joriy davr uchun render qilinadi
 * (`{month}`, `{year}` va h.k.), har til o'z oy nomi bilan.
 * `rewards[]` javobga kiritilmaydi — ilova uni o'qimaydi, ichida
 * esa ichki kodlar (nishon kodi, ramka id'si) bor.
 */
@Injectable()
export class PrizesService {
  constructor(private readonly settings: SocialSettingsService) {}

  /**
   * `scope` berilmasa: oy va yil — global, hafta — do'stlar
   * (§5.4). Jadval yo'q yoki o'chiq bo'lsa `null`.
   */
  async view(period: LeaderboardPeriod, scope?: LeaderboardScope): Promise<PrizeTableView | null> {
    const prizes = await this.settings.getPrizes();
    const rules = await this.settings.getLeaderboards();
    const table = prizes.tables.get(typeKey(scope ?? defaultScope(period), period));
    if (!table || !table.isEnabled) return null;

    const range = periodOf(period, new Date(), rules.weekStartsOn);
    return {
      scope: table.scope.toLowerCase(),
      period: table.period.toLowerCase(),
      periodKey: range.periodKey,
      ...this.render(table, range),
      rules: rules.rules,
      disclaimer: rules.disclaimer,
    };
  }

  /** Sovrin jadvali bormi — `GET /leaderboards` dagi havola uchun. */
  async hasTable(scope: LeaderboardScope, period: LeaderboardPeriod): Promise<boolean> {
    return (await this.tableFor(scope, period)) !== null;
  }

  /** Yoqilgan jadval yoki `null` — davr yopilishi shundan oladi. */
  async tableFor(scope: LeaderboardScope, period: LeaderboardPeriod): Promise<PrizeTable | null> {
    const table = (await this.settings.getPrizes()).tables.get(typeKey(scope, period));
    return table?.isEnabled ? table : null;
  }

  /**
   * Davr yopilishida saqlanadigan **render qilingan nusxa** (§5.4).
   *
   * `rewards[]` ham saqlanadi — sovrin aynan shu nusxadan
   * beriladi, shablon keyin o'zgarsa ham.
   */
  async renderTiers(table: PrizeTable, range: PeriodRange) {
    const varsFor = (locale: string) => periodVars(range, locale);
    return table.tiers.map((tier) => ({
      rankFrom: tier.rankFrom,
      rankTo: tier.rankTo,
      topN: tier.topN,
      kind: tier.kind,
      title: renderTemplateByLocale(tier.title, varsFor),
      subtitle: tier.subtitle ? renderTemplateByLocale(tier.subtitle, varsFor) : null,
      rewards: tier.rewards,
    }));
  }

  private render(table: PrizeTable, range: PeriodRange) {
    const varsFor = (locale: string) => periodVars(range, locale);
    return {
      title: renderTemplateByLocale(table.title, varsFor),
      subtitle: table.subtitle ? renderTemplateByLocale(table.subtitle, varsFor) : null,
      tiers: table.tiers.map((tier) => ({
        rankFrom: tier.rankFrom,
        rankTo: tier.rankTo,
        topN: tier.topN,
        kind: tier.kind,
        title: renderTemplateByLocale(tier.title, varsFor),
        subtitle: tier.subtitle ? renderTemplateByLocale(tier.subtitle, varsFor) : null,
      })),
    };
  }
}

/** Standart `scope` (§5.4). */
function defaultScope(period: LeaderboardPeriod): LeaderboardScope {
  return period === 'WEEK' ? 'FRIENDS' : 'GLOBAL';
}
