import { Injectable } from '@nestjs/common';
import { ActivityHistoryService } from './activity-history.service';
import { DayKey, toDayKey } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { MonthKey, daysInMonth, monthOf, recentMonths } from './stats-buckets';
import {
  CalendarStatus,
  calendarStatus,
  displayStreak,
  finishedStreaks,
  StreakSpan,
} from './streak-view';

export interface CalendarDay {
  date: DayKey;
  status: CalendarStatus;
  minutes: number;
}

export interface StreakCalendar {
  month: MonthKey;
  firstMonth: MonthKey;
  days: CalendarDay[];
  current: number;
  longest: number;
  totalReadDays: number;
  freezes: number;
}

/**
 * Seriya kalendari va tugagan seriyalar tarixi (§3.4).
 *
 * Ikkalasi ham gamifikatsiya natijalarini yozmaydi: kun yopilishi
 * heartbeat'da bo'lgani uchun joriy seriya `displayStreak` bilan
 * ko'rsatiladi.
 */
@Injectable()
export class StreakReadService {
  constructor(
    private readonly state: GamificationStateService,
    private readonly settings: GamificationSettingsService,
    private readonly history: ActivityHistoryService,
  ) {}

  async calendar(userId: string, requested?: MonthKey): Promise<StreakCalendar> {
    const today = toDayKey(new Date());
    const [state, rules] = await Promise.all([
      this.state.ensure(userId),
      this.settings.getStreak(),
    ]);
    const lifetime = await this.history.lifetime(userId);

    // `firstMonth` **har doim** yuboriladi: yo'q bo'lsa ilova
    // cheksiz orqaga o'tkazadi (ADMIN_PANEL §5.3, Tavsiya 12).
    const oldestAllowed = recentMonths(today, rules.calendarMonthsBack)[0];
    const firstActive = lifetime.firstDayKey ? monthOf(lifetime.firstDayKey) : monthOf(today);
    const firstMonth = firstActive > oldestAllowed ? firstActive : oldestAllowed;

    const month = requested ?? monthOf(today);
    const streak = displayStreak(state, rules, today);
    const base = {
      month,
      firstMonth,
      current: streak.current,
      longest: state.streakBest,
      totalReadDays: lifetime.readDays,
      freezes: streak.freezesAvailable,
    };

    // Chegaradan tashqaridagi va kelajakdagi oy — bo'sh `days`.
    if (month < firstMonth || month > monthOf(today)) {
      return { ...base, days: [] };
    }

    const lastOfMonth = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
    const upTo = lastOfMonth < today ? lastOfMonth : today;
    const facts = await this.history.factsInMonth(userId, month, upTo);

    const days = [...facts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, day]) => ({ date, status: calendarStatus(day), minutes: day.minutes }));

    return { ...base, days };
  }

  /**
   * Tugagan seriyalar, `days` bo'yicha kamayish tartibida (§3.4).
   *
   * Joriy seriya kirmaydi. "Joriymi" degan savolga **xulosa bilan
   * bir xil** javob beriladi (`displayStreak`): holat qatoridagi
   * xom qiymat ishlatilsa, uzilib ketgan, lekin hali yopilmagan
   * zanjir ikki joyda ham yo'qolardi — `GET /me/gamification`
   * "seriya 0" deb yozar, tarixda esa o'sha zanjir "joriy" deb
   * chiqarib tashlanardi.
   */
  async spans(userId: string, limit: number): Promise<StreakSpan[]> {
    const today = toDayKey(new Date());
    const [state, rules, days] = await Promise.all([
      this.state.ensure(userId),
      this.settings.getStreak(),
      this.history.streakDays(userId),
    ]);
    const streak = displayStreak(state, rules, today);
    return finishedStreaks(
      days,
      { lastDayKey: state.streakLastDayKey, streak: streak.current },
      state.streakBest,
      limit,
      rules,
    );
  }
}
