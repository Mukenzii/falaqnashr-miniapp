import { Injectable } from '@nestjs/common';
import { ActivityHistoryService } from './activity-history.service';
import { DayKey, toDayKey } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { effectiveGoalMinutes } from './goal-state';
import {
  DayBucket,
  MonthBucket,
  StatsPeriod,
  dayBuckets,
  dayLabeler,
  monthBuckets,
  periodDayKeys,
  periodMonthKeys,
} from './stats-buckets';

export interface StatsView {
  period: StatsPeriod;
  from: DayKey;
  to: DayKey;
  goalMinutes: number;
  totals: {
    minutes: number;
    readingMinutes: number;
    listeningMinutes: number;
    pages: number;
    booksFinished: number;
  };
  buckets: (DayBucket | MonthBucket)[];
}

/**
 * `GET /me/stats` — hafta / oy / yil grafigi (§3.8).
 *
 * Davrlar **sirpanuvchi**: `week` — so'nggi 7 kun, `month` —
 * so'nggi 30 kun, `year` — so'nggi 12 oy; bugun (yoki `anchor`)
 * har doim oxirgi ustun.
 */
@Injectable()
export class ActivityStatsService {
  constructor(
    private readonly state: GamificationStateService,
    private readonly settings: GamificationSettingsService,
    private readonly history: ActivityHistoryService,
  ) {}

  async stats(userId: string, period: StatsPeriod, anchor?: DayKey): Promise<StatsView> {
    const today = toDayKey(new Date());
    // Kelajak so'ralmaydi: `anchor` bilan ertangi kunga o'tib
    // bo'sh grafik olish mumkin, lekin bu faqat chalkashlik beradi.
    const to = anchor && anchor < today ? anchor : today;

    const [state, rules] = await Promise.all([this.state.ensure(userId), this.settings.getGoal()]);
    // Maqsad chizig'i **so'ralgan oraliq** bo'yicha: `anchor` bilan
    // o'tgan haftaga qaralganda bugungi maqsadni chizish ustunlarni
    // chiziqdan past ko'rsatar, lekin ular o'sha kungi surat bilan
    // "bajarilgan" deb belgilangan bo'lardi.
    const goalMinutes = effectiveGoalMinutes(state, rules, to);

    const dayKeys = periodDayKeys(period, to);
    const months = periodMonthKeys(period, to);
    const from = period === 'year' ? `${months[0]}-01` : dayKeys[0];

    const [totals, booksFinished, buckets] = await Promise.all([
      this.history.periodTotals(userId, from, to),
      this.history.booksFinished(userId, { from, to }),
      period === 'year'
        ? this.yearBuckets(userId, months, to, goalMinutes)
        : this.dayBuckets(userId, period, dayKeys),
    ]);

    return { period, from, to, goalMinutes, totals: { ...totals, booksFinished }, buckets };
  }

  private async dayBuckets(
    userId: string,
    period: StatsPeriod,
    keys: DayKey[],
  ): Promise<DayBucket[]> {
    const facts = await this.history.factsByDay(userId, keys);
    return dayBuckets(keys, facts, dayLabeler(period));
  }

  private async yearBuckets(
    userId: string,
    months: string[],
    to: DayKey,
    goalMinutes: number,
  ): Promise<MonthBucket[]> {
    const minutes = await this.history.minutesByMonth(userId, months);
    return monthBuckets(months, minutes, to, goalMinutes);
  }
}
