import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AcornCode } from './acorn-code.enum';
import { ActivityHistoryService } from './activity-history.service';
import { BadgesService } from './badges.service';
import { CelebrationsService } from './celebrations.service';
import { DayKey, toDayKey } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { GoalSettingsView, effectiveGoalMinutes } from './goal-state';
import { LevelView, resolveLevel } from './level-rules';
import { NextReward, nextReward } from './reward-road';
import { UserGift } from './user-gift.entity';
import { displayStreak, lastSevenDays, recentDayKeys, WeekDayView } from './streak-view';

/** Asosiy ekrandagi hafta nuqtalari (§3.2 `last7Days`). */
const WEEK_DAYS = 7;

interface TodayView {
  dayKey: DayKey;
  minutes: number;
  goalMinutes: number;
  goalReached: boolean;
  remainingMinutes: number;
  goalRewardAcorns: number;
  progress: number;
}

interface StreakView {
  current: number;
  best: number;
  freezesAvailable: number;
  freezesMax: number;
  last7Days: WeekDayView[];
}

export interface GamificationView {
  acorns: { total: number };
  level: LevelView;
  today: TodayView;
  streak: StreakView;
  totals: {
    booksFinished: number;
    listenedAndReadHours: number;
    badgesUnlocked: number;
    badgesTotal: number;
  };
  rewards: { readyToOpen: number; nextReward: NextReward | null };
  goalSettings: GoalSettingsView;
  pendingCelebrations: number;
}

/**
 * `GET /me/gamification` — bitta so'rovda Asosiy, Profil va
 * Yutuqlar ekranlari uchun kerak bo'lgan hamma narsa (§3.2).
 *
 * Endpoint gamifikatsiya **natijalarini yozmaydi**: kun yopilishi va
 * yong'oq berish heartbeat'da (`RulesEngineService`) bo'ladi (yagona
 * yozuv — `ensure` holat qatorini birinchi murojaatda yaratishi).
 * Shuning uchun seriya `displayStreak` orqali ko'rsatiladi: hali
 * yopilmagan kunlar hisobga olinadi, lekin saqlanmaydi.
 */
@Injectable()
export class GamificationViewService {
  constructor(
    private readonly state: GamificationStateService,
    private readonly settings: GamificationSettingsService,
    private readonly history: ActivityHistoryService,
    private readonly celebrations: CelebrationsService,
    private readonly badges: BadgesService,
    @InjectRepository(UserGift)
    private readonly gifts: Repository<UserGift>,
  ) {}

  async overview(userId: string): Promise<GamificationView> {
    const today = toDayKey(new Date());
    const [state, rules] = await Promise.all([this.state.ensure(userId), this.settings.getAll()]);

    const [days, lifetime, booksFinished, pendingCelebrations, badges, readyToOpen] =
      await Promise.all([
        this.history.factsByDay(userId, recentDayKeys(today, WEEK_DAYS)),
        this.history.lifetime(userId),
        this.history.booksFinished(userId),
        this.celebrations.pendingCount(userId),
        this.badges.counts(userId),
        // Ochilmagan sovg'alar soni (`GET /me/rewards.readyGifts` bilan
        // bir xil shart).
        this.gifts.count({ where: { userId, openedAt: IsNull() } }),
      ]);

    const facts = days.get(today);
    // Kun yozuvidagi suratga ustunlik beriladi: dvigatel bugun aynan
    // shu qiymat bilan hisoblagan. Suratsiz (hali o'qilmagan) kunda
    // amaldagi maqsad olinadi.
    const goalMinutes = facts?.goalMinutes ?? effectiveGoalMinutes(state, rules.goal, today);
    const minutes = facts?.minutes ?? 0;
    const streak = displayStreak(state, rules.streak, today);

    return {
      acorns: { total: state.acornsTotal },
      level: resolveLevel(state.acornsTotal, rules.levels, state.levelCode),
      today: {
        dayKey: today,
        minutes,
        goalMinutes,
        goalReached: facts?.goalMet ?? false,
        remainingMinutes: Math.max(0, goalMinutes - minutes),
        goalRewardAcorns: rewardAmount(rules.earnRules[AcornCode.DAILY_GOAL]),
        progress: share(minutes, goalMinutes),
      },
      streak: {
        current: streak.current,
        best: state.streakBest,
        freezesAvailable: streak.freezesAvailable,
        freezesMax: rules.streak.freezeMaxStored,
        last7Days: lastSevenDays(today, days),
      },
      totals: {
        booksFinished,
        listenedAndReadHours: Math.floor(lifetime.activeSeconds / 3600),
        badgesUnlocked: badges.unlocked,
        badgesTotal: badges.total,
      },
      // Ikkisi ham 5e bosqichigacha vaqtinchalik `0`/`null` edi;
      // sovg'alar moduli chiqqandan keyin ulanmay qolgan, shuning
      // uchun `GET /me/gamification` `nextReward: null` qaytarar,
      // `GET /me/rewards` esa o'sha paytda `road-300` ni ko'rsatardi
      // (mobil feedback #17).
      rewards: { readyToOpen, nextReward: nextReward(rules.rewards.road, state.acornsTotal) },
      goalSettings: this.state.goalView(state, rules.goal, today),
      pendingCelebrations,
    };
  }
}

/**
 * Va'da qilingan mukofot — qoida o'chiq bo'lsa nol.
 *
 * `AcornLedgerService.awardByRule` o'chiq qoidada hech narsa
 * bermaydi, ya'ni `amount` ni shartsiz ko'rsatish Asosiy ekranda
 * "Bajarsangiz +10 yong'oq" deb yozib, keyin hech narsa bermaslik
 * bo'lardi.
 */
function rewardAmount(rule?: { isActive: boolean; amount: number }): number {
  return rule?.isActive ? Math.max(0, rule.amount) : 0;
}

/** `0..1`, ikki kasr xonasi. */
function share(value: number, of: number): number {
  if (of <= 0) return 0;
  return Math.round(Math.min(1, value / of) * 100) / 100;
}
