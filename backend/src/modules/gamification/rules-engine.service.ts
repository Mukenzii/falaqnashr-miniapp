import { Injectable, Logger } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AcornCode } from './acorn-code.enum';
import { AcornLedgerService } from './acorn-ledger.service';
import { CelebrationType } from './celebration.enum';
import { CelebrationView, CelebrationsService, toCelebrationView } from './celebrations.service';
import { BookProgressService } from './book-progress.service';
import { ChapterProgressService } from './chapter-progress.service';
import { DailyActivityService } from './daily-activity.service';
import { DayKey, dayKeyDiff, nextDayKey, previousDayKey, shiftDayKey, toDayKey } from './day-key';
import { EarnRule, ruleParam } from './earn-rules';
import { effectiveGoalMinutes } from './goal-state';
import { GamificationSettingsService } from './gamification-settings.service';
import { lastSevenDays, recentDayKeys, WeekDayView } from './streak-view';

/** Bayram oynasidagi hafta uzunligi (§3.10). */
const WEEK_DAYS = 7;
import { ActivityHistoryService } from './activity-history.service';
import { GamificationStateService } from './gamification-state.service';
import {
  DayFacts,
  DayOutcome,
  StreakEvent,
  StreakState,
  closeDays,
  countToday,
} from './streak-engine';
import { ReplayDay, recomputeLateStreak } from './streak-recompute';
import { lateStreakDaysBack } from './general-settings';
import { Celebration } from './celebration.entity';
import { StreakRules } from './streak-settings';
import { UserGamification } from './user-gamification.entity';

/**
 * Kun yopishda bir martada ko'riladigan eng ko'p kun.
 *
 * Yarim yil kirmagan odam qaytganda 180 ta kunni yopish shart
 * emas: seriya baribir uzilgan, natija bir xil. Chegara bitta
 * heartbeat'ni uzun tranzaksiyaga aylantirib yubormaydi.
 */
const MAX_DAYS_TO_CLOSE = 60;

/**
 * Seriya faqat bugungi yoki kechagi kun uchun suriladi.
 *
 * Kechagi kun qonuniy: 03:00 chegarasini kesib o'tgan oraliq
 * ikkiga bo'linadi (`splitByDay`). Undan eskisi — kechikkan oflayn
 * ma'lumot yoki o'tgan kunni to'ldirishga urinish; §4.6 ham
 * `lateEventStreakWindowHours` dan tashqarida seriya o'zgarmasligini
 * aytadi. Vaqt va yong'oq baribir yoziladi, faqat seriya tegilmaydi.
 */
const STREAK_DAYS_BACK = 1;

/**
 * Kechikkan kun uchun zanjir boshini qidirish chuqurligi.
 *
 * Qayta hisoblash oynadan oldingi uzluksiz zanjirni tiklashi
 * kerak; zanjir shu chuqurlikdan uzun bo'lsa qayta hisoblash
 * umuman bajarilmaydi (`HISTORY_TRUNCATED`) — taxminiy boshdan
 * ko'ra tegmagani xavfsiz.
 *
 * Bir yildan uzun: qisqaroq chegara (90 kun) uzun seriyali
 * foydalanuvchini **jazolardi** — uning muzlatgichi qaytarilmay,
 * kun `frozen` bo'lib qolar, qisqa seriyali qo'shnisi esa aynan
 * shu holatda tuzatishni olardi. So'rov kun kaliti bo'yicha
 * indekslangan va bitta foydalanuvchiga tegishli, ya'ni 400
 * qator o'qish arzon.
 */
const RECOMPUTE_HISTORY_DAYS = 400;

/**
 * Bitta heartbeat'da beriladigan faol daqiqalarning mutlaq chegarasi.
 *
 * Odatda `ACTIVE_MINUTE.dailyCap` (60) to'xtatadi, lekin admin
 * chegarani olib tashlasa (`dailyCap: null`) halqa oraliq
 * uzunligicha cho'zilardi — har qadam uchta so'rov, hammasi
 * foydalanuvchi qulfi ostida, ya'ni o'sha odamning boshqa
 * qurilmalari kutib turardi.
 */
const MAX_MINUTES_PER_HEARTBEAT = 240;

export interface ApplyActivityInput {
  userId: string;
  dayKey: DayKey;
  format: BookFormat;
  acceptedSeconds: number;
  countedPages: number;
  sessionId: string;
}

export interface AwardChaptersInput {
  userId: string;
  sessionId: string;
  editionId: string | null;
  format: BookFormat;
  dayKey: DayKey;
  /**
   * Tekshirish kerak bo'lgan boblar: heartbeat'dagi joriy bob va
   * ilova aytgan `chaptersCompleted` (§4.3 — faqat maslahat).
   */
  candidates: readonly number[];
}

export interface AwardBookInput {
  userId: string;
  sessionId: string;
  bookId: string;
  format: BookFormat;
  dayKey: DayKey;
  currentPercent: number;
}

export interface ApplyActivityResult {
  acornsEarned: number;
  celebrations: CelebrationView[];
  minutesToday: number;
  goalMinutes: number;
  goalReached: boolean;
  streakCurrent: number;
}

/**
 * Qoidalar dvigateli (BACKEND_API.md §4.3).
 *
 * Qabul qilingan vaqtni yong'oq, kunlik maqsad, seriya va bayram
 * hodisalariga aylantiradi. Hammasi chaqiruvchining **bitta
 * tranzaksiyasida** va foydalanuvchi qulfi ostida bajariladi:
 * qisman yozilish eng yomon holat — yong'oq berilib, hisobchi
 * yangilanmay qolsa yoki aksincha.
 */
@Injectable()
export class RulesEngineService {
  private readonly logger = new Logger(RulesEngineService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly state: GamificationStateService,
    private readonly history: ActivityHistoryService,
    private readonly daily: DailyActivityService,
    private readonly ledger: AcornLedgerService,
    private readonly celebrations: CelebrationsService,
    private readonly chapters: ChapterProgressService,
    private readonly books: BookProgressService,
  ) {}

  /**
   * Bir kunga tushgan qabul qilingan vaqtni qoidalardan o'tkazadi.
   *
   * Tartib §4.3 bo'yicha: kun yopilishi → kunlik yig'indi → faol
   * daqiqa → maqsad → seriya.
   */
  async applyActivity(em: EntityManager, input: ApplyActivityInput): Promise<ApplyActivityResult> {
    const rules = await this.settings.getAll();
    const state = await this.state.lock(em, input.userId);
    const emitted: CelebrationView[] = [];

    // 1. O'tgan kunlarni yopish — seriya va muzlatgich (§4.3/1).
    const closed = await this.settleDays(em, state, input.dayKey, emitted);

    // 2. Kunlik yig'indi.
    const goalMinutes = effectiveGoalMinutes(state, rules.goal, input.dayKey);
    const day = await this.daily.applyTime(em, {
      userId: input.userId,
      dayKey: input.dayKey,
      format: input.format,
      seconds: input.acceptedSeconds,
      pages: input.countedPages,
      goalMinutes,
      maxDailyMinutes: rules.antiCheat.maxDailyMinutes,
    });

    // 3. Har yangi to'liq daqiqa uchun yong'oq (§4.3/2).
    let acorns = await this.awardMinutes(em, input, day.minutesBefore, day.minutesAfter);

    // 4. Maqsad birinchi marta bajarilganda (§4.3/3).
    let streakCurrent = closed.current;
    if (day.goalJustMet) {
      const result = await this.awardGoal(em, input, day.goalMinutes, day.minutesAfter, closed);
      acorns += result.acorns;
      streakCurrent = result.streakCurrent;
      emitted.push(...result.celebrations);
    }

    return {
      acornsEarned: acorns,
      celebrations: emitted,
      minutesToday: day.minutesAfter,
      goalMinutes: day.goalMinutes,
      goalReached: day.goalJustMet || day.row.goalMet,
      streakCurrent,
    };
  }

  /**
   * Tugagan boblar uchun `CHAPTER_FINISHED` beradi (§4.3/4).
   *
   * Kun bo'yicha emas, heartbeat bo'yicha chaqiriladi: bob tugashi
   * kalendar kuniga bog'liq emas.
   *
   * `idempotencyKey` da nashr va bob raqami bor — bir bob bir
   * marta, qayta o'qishda ham.
   */
  async awardChapters(em: EntityManager, input: AwardChaptersInput): Promise<number> {
    if (!input.editionId || !input.candidates.length) {
      return 0;
    }

    const rule = await this.rule(AcornCode.CHAPTER_FINISHED);
    if (!rule.isActive) {
      return 0;
    }

    const rules = await this.settings.getAntiCheat();
    const finished = await this.chapters.findFinished(em, {
      userId: input.userId,
      editionId: input.editionId,
      format: input.format,
      candidates: input.candidates,
      rules,
    });

    let total = 0;
    for (const chapter of finished) {
      const award = await this.ledger.awardByRule(
        rule,
        {
          userId: input.userId,
          idempotencyKey: `CH:${input.userId}:${input.editionId}:${chapter.chapterIndex}`,
          dayKey: input.dayKey,
          sessionId: input.sessionId,
          meta: {
            chapterIndex: chapter.chapterIndex,
            attributedSeconds: chapter.attributedSeconds,
            expectedSeconds: chapter.expectedSeconds,
          },
        },
        em,
      );
      total += award.amount;
    }
    return total;
  }

  /**
   * Bayram oynasidagi hafta — oxiri **har doim bugun** (§3.10:
   * "bugungi kun har doim oxirida").
   */
  private async celebrationWeek(em: EntityManager, userId: string): Promise<WeekDayView[]> {
    const today = toDayKey(new Date());
    return lastSevenDays(
      today,
      await this.history.factsByDay(userId, recentDayKeys(today, WEEK_DAYS), em),
    );
  }

  /**
   * Kitob tugatilganda `BOOK_FINISHED` beradi (§4.3/5, Q18).
   *
   * Ikki shart birga: foiz chegaraga yetishi va kitobga
   * sarflangan vaqtning yetarli ulushi. Yolg'iz foiz yetarli
   * emas — `5% → 100%` sakrashi faqat resume uchun saqlanadi.
   *
   * v2 dan oldin tugatilgan kitoblar `ClaimFinishedBooks`
   * migratsiyasi bilan band qilingan (Q18), ya'ni himoya
   * idempotentlik kalitida.
   *
   * Kalit formatdan qat'i nazar bitta: yarmini tinglab, yarmini
   * o'qigan odam kitobni bir marta tugatadi.
   */
  async awardBookFinished(
    em: EntityManager,
    input: AwardBookInput,
  ): Promise<{ acorns: number; celebrations: CelebrationView[] }> {
    const empty = { acorns: 0, celebrations: [] as CelebrationView[] };
    const rule = await this.rule(AcornCode.BOOK_FINISHED);
    if (!rule.isActive) {
      return empty;
    }

    const antiCheat = await this.settings.getAntiCheat();
    const check = await this.books.check(em, {
      userId: input.userId,
      bookId: input.bookId,
      format: input.format,
      currentPercent: input.currentPercent,
      thresholdPercent: ruleParam(rule, 'thresholdPercent', 95),
      rules: antiCheat,
    });
    if (!check.finished) {
      return empty;
    }

    const award = await this.ledger.awardByRule(
      rule,
      {
        userId: input.userId,
        // Formatdan qat'i nazar bir marta (§4.3/5).
        idempotencyKey: `BOOK:${input.userId}:${input.bookId}`,
        dayKey: input.dayKey,
        sessionId: input.sessionId,
        meta: {
          consumedSeconds: check.consumedSeconds,
          expectedSeconds: check.expectedSeconds,
        },
      },
      em,
    );
    if (!award.awarded) {
      // Allaqachon berilgan — bayram ham qayta ko'rsatilmaydi.
      return empty;
    }

    const emitted: CelebrationView[] = [];
    const reviewRule = await this.rule(AcornCode.REVIEW);
    await this.emit(em, emitted, {
      userId: input.userId,
      type: CelebrationType.BOOK_FINISHED,
      idempotencyKey: `BOOKC:${input.userId}:${input.bookId}`,
      payload: await this.books.celebrationPayload(em, {
        userId: input.userId,
        bookId: input.bookId,
        acorns: award.amount,
        reviewRewardAcorns: reviewRule.isActive ? reviewRule.amount : 0,
      }),
    });

    return { acorns: award.amount, celebrations: emitted };
  }

  /**
   * Bugundan oldingi yopilmagan kunlarni yopadi.
   *
   * Dangasa hisoblash (§3.4/3): alohida 03:00 cron o'rniga keyingi
   * faollikda hisoblanadi — kirmagan odamning seriyasi hisoblanishi
   * ham shart emas, u baribir uni ko'rmaydi.
   */
  private async settleDays(
    em: EntityManager,
    state: UserGamification,
    today: DayKey,
    emitted: CelebrationView[],
  ): Promise<StreakState> {
    const rules = await this.settings.getStreak();
    const current = toStreakState(state);

    const from = current.closedThrough ? nextDayKey(current.closedThrough) : null;
    const until = previousDayKey(today);
    if (from === null || dayKeyDiff(from, until) < 0) {
      // Yopiladigan kun yo'q (birinchi faollik yoki bugun allaqachon).
      return current;
    }

    const start = this.clampStart(from, until);
    const rows = await this.daily.findRange(em, state.userId, start, until);
    const byDay = new Map(rows.map((row) => [row.dayKey, row]));

    const days: DayFacts[] = [];
    for (let key = start; dayKeyDiff(key, until) >= 0; key = nextDayKey(key)) {
      const row = byDay.get(key);
      days.push({
        dayKey: key,
        validMinutes: row?.validMinutes ?? 0,
        // Faollik bo'lmagan kunda surat yo'q — maqsad `0`, ya'ni
        // kun bajarilgan deb hisoblanmaydi (`isDayMet` tekshiradi).
        goalMinutes: row?.goalMinutesSnapshot ?? 0,
      });
    }

    const result = closeDays(current, days, rules);
    await this.saveStreak(em, state.userId, result.state);

    const frozenDays: DayKey[] = [];
    for (const streakEvent of result.events) {
      if (streakEvent.outcome === DayOutcome.FROZEN) {
        frozenDays.push(streakEvent.dayKey);
        await this.emit(em, emitted, {
          userId: state.userId,
          type: CelebrationType.FREEZE_USED,
          idempotencyKey: `FREEZE:${state.userId}:${streakEvent.dayKey}`,
          payload: { dayKey: streakEvent.dayKey, streakKept: streakEvent.streakAfter },
        });
      }
    }
    // Muzlatilgan kun **kun yozuvida** ham belgilanadi: seriya
    // holati bu kunni saqlaganini biladi, lekin kalendar va hafta
    // nuqtalari `daily_activity.frozen` ni o'qiydi.
    await this.daily.markFrozen(em, state.userId, frozenDays);

    // Seriya uzilgan bo'lsa — qaytganda bitta banner (§3.4/7).
    if (current.current > 0 && result.state.current === 0) {
      await this.emit(em, emitted, {
        userId: state.userId,
        type: CelebrationType.STREAK_RESET,
        idempotencyKey: `RESET:${state.userId}:${until}`,
        payload: { bestStreak: result.state.best, previousStreak: current.current },
      });
    }

    return result.state;
  }

  /**
   * Kun yopishni oxirgi `MAX_DAYS_TO_CLOSE` kun bilan cheklaydi.
   *
   * Uzoq tanaffusdan keyin oraliqdagi kunlarning hammasi baribir
   * "o'tkazib yuborilgan" — natija bir xil, lekin tranzaksiya
   * qisqa qoladi.
   */
  private clampStart(from: DayKey, until: DayKey): DayKey {
    const span = dayKeyDiff(from, until);
    if (span < MAX_DAYS_TO_CLOSE) {
      return from;
    }
    this.logger.log(`Uzoq tanaffus: ${span + 1} kun, oxirgi ${MAX_DAYS_TO_CLOSE} tasi yopiladi.`);
    let start = until;
    for (let i = 0; i < MAX_DAYS_TO_CLOSE - 1; i += 1) {
      start = previousDayKey(start);
    }
    return start;
  }

  /**
   * Har yangi to'liq daqiqa uchun `ACTIVE_MINUTE` (§4.3/2).
   *
   * Idempotentlik kaliti daqiqa raqami bilan: qayta yuborilgan
   * heartbeat o'sha daqiqa uchun ikkinchi yong'oq bermaydi.
   * Kunlik chegara (standart 60) ledger darajasida ushlanadi.
   */
  private async awardMinutes(
    em: EntityManager,
    input: ApplyActivityInput,
    before: number,
    after: number,
  ): Promise<number> {
    if (after <= before) {
      return 0;
    }
    const rule = await this.rule(AcornCode.ACTIVE_MINUTE);
    if (!rule.isActive) {
      return 0;
    }

    let total = 0;
    const until = Math.min(after, before + MAX_MINUTES_PER_HEARTBEAT);
    if (until < after) {
      this.logger.warn(
        `Bir heartbeat'da ${after - before} daqiqa — ${until - before} tasi berildi.`,
      );
    }

    for (let minute = before + 1; minute <= until; minute += 1) {
      const result = await this.ledger.awardByRule(
        rule,
        {
          userId: input.userId,
          idempotencyKey: `MIN:${input.userId}:${input.dayKey}:${minute}`,
          dayKey: input.dayKey,
          sessionId: input.sessionId,
        },
        em,
      );
      total += result.amount;
      if (result.capped) {
        // Kunlik chegaraga yetildi — qolgan daqiqalarni tekshirish
        // shart emas, har biri bitta so'rov bo'lardi. Takroriy
        // kalitda esa (`capped` yo'q) davom etiladi: keyingi
        // daqiqalar hali berilmagan bo'lishi mumkin.
        break;
      }
    }
    return total;
  }

  /** Kunlik maqsad bajarilganda: yong'oq, seriya, bayram (§4.3/3). */
  private async awardGoal(
    em: EntityManager,
    input: ApplyActivityInput,
    goalMinutes: number,
    minutesToday: number,
    streak: StreakState,
  ): Promise<{ acorns: number; streakCurrent: number; celebrations: CelebrationView[] }> {
    const rules = await this.settings.getStreak();
    const emitted: CelebrationView[] = [];
    let acorns = 0;

    const goalRule = await this.rule(AcornCode.DAILY_GOAL);
    const goalAward = await this.ledger.awardByRule(
      goalRule,
      {
        userId: input.userId,
        idempotencyKey: `GOAL:${input.userId}:${input.dayKey}`,
        dayKey: input.dayKey,
        sessionId: input.sessionId,
      },
      em,
    );
    acorns += goalAward.amount;

    // Seriya faqat yaqin kunlar uchun suriladi (yuqoridagi izoh);
    // allaqachon yopilgan kun esa qayta hisoblash orqali (§4.6).
    const advanced = await this.advanceStreak(em, input, streak, rules, emitted);
    const streakCurrent = advanced.current;

    acorns += await this.awardStreakMilestones(em, input, streak.current, streakCurrent, emitted);

    await this.emit(em, emitted, {
      userId: input.userId,
      type: CelebrationType.GOAL_REACHED,
      idempotencyKey: `GOALC:${input.userId}:${input.dayKey}`,
      payload: {
        minutesToday,
        goalMinutes,
        streakDays: streakCurrent,
        acorns: goalAward.amount,
        // §3.10: bayram oynasi haftani ko'rsatadi — muzlatilgan
        // kunlar ham shu ro'yxatdan bilinadi. Ilgari yuborilmagani
        // uchun oynada hafta bo'sh chiqardi (mobil feedback #16).
        //
        // `em` uzatiladi: bugungi qator shu tranzaksiyada
        // yangilangan va tashqi ulanish uni hali ko'rmaydi.
        last7Days: lastSevenDays(
          input.dayKey,
          await this.history.factsByDay(input.userId, recentDayKeys(input.dayKey, WEEK_DAYS), em),
        ),
      },
    });

    return { acorns, streakCurrent, celebrations: emitted };
  }

  /**
   * Har 7-chi ketma-ket kun uchun `STREAK_7` (§3.4/5).
   *
   * Yakuniy qiymatni emas, **kesib o'tilgan** barcha karralilarni
   * ko'radi: kechikkan oflayn ma'lumot seriyani bir qadamda
   * `2 → 13` ga ko'tarishi mumkin (§4.6), unda 7-kun bosqichi
   * umuman ko'rilmay, foydalanuvchi haqiqatan to'plagan mukofotni
   * jimgina yo'qotardi.
   *
   * Muzlatilgan kun seriyani uzaytirmagani uchun hisobga kirmaydi.
   * Har bosqichning o'z idempotentlik kaliti bor, ya'ni qayta
   * hisoblash ikkinchi marta bermaydi.
   */
  private async awardStreakMilestones(
    em: EntityManager,
    input: ApplyActivityInput,
    before: number,
    after: number,
    emitted: CelebrationView[],
  ): Promise<number> {
    if (after <= 0) {
      return 0;
    }
    const rule = await this.rule(AcornCode.STREAK_7);
    if (!rule.isActive) {
      return 0;
    }

    // Seriya uzilib qaytadan boshlangan bo'lsa (`after < before`)
    // faqat yangi qiymat ko'riladi.
    const from = after < before ? 0 : before;
    let acorns = 0;
    for (let step = Math.ceil((from + 1) / 7) * 7; step <= after; step += 7) {
      const award = await this.ledger.awardByRule(
        rule,
        {
          userId: input.userId,
          // Kalitda seriya qiymati: 7, 14, 21 — har biri bir marta.
          idempotencyKey: `STREAK7:${input.userId}:${step}`,
          dayKey: input.dayKey,
          sessionId: input.sessionId,
        },
        em,
      );
      acorns += award.amount;
      if (award.awarded) {
        await this.emit(em, emitted, {
          userId: input.userId,
          type: CelebrationType.STREAK_MILESTONE,
          idempotencyKey: `STREAK7C:${input.userId}:${step}`,
          payload: { streakDays: step, acorns: award.amount },
        });
      }
    }
    return acorns;
  }

  /**
   * Maqsad bajarilgan kunni seriyaga qo'shadi.
   *
   * Uchta yo'l bor:
   *
   * 1. **Oddiy** — kun hali yopilmagan (bugun yoki yarim tunni
   *    kesib o'tgan kechagi kun): `countToday`.
   * 2. **Kechikkan** — kun allaqachon yopilgan, lekin
   *    `lateEventStreakWindowHours` ichida (§4.6): oyna qayta
   *    o'ynaladi, sarflangan muzlatgich qaytariladi.
   * 3. **Juda eski** — seriya tegilmaydi, faqat vaqt va yong'oq
   *    yoziladi.
   */
  private async advanceStreak(
    em: EntityManager,
    input: ApplyActivityInput,
    streak: StreakState,
    rules: StreakRules,
    emitted: CelebrationView[],
  ): Promise<StreakState> {
    const today = toDayKey(new Date());
    const age = dayKeyDiff(input.dayKey, today);
    // Kelajakdagi kun surmaydi: qurilma soati oldinga qo'yilgan
    // bo'lsa, ertangi kunni "bajarilgan" qilib bo'lmaydi.
    if (age < 0) {
      return streak;
    }

    const closed = streak.closedThrough !== null && input.dayKey <= streak.closedThrough;
    if (!closed && age <= STREAK_DAYS_BACK) {
      const advanced = countToday(streak, input.dayKey, rules);
      await this.saveStreak(em, input.userId, advanced.state);
      return advanced.state;
    }

    const general = await this.settings.getGeneral();
    if (age > lateStreakDaysBack(general)) {
      this.logger.warn(`Seriya oynasidan tashqari kun: ${input.dayKey} (bugun ${today}).`);
      return streak;
    }
    return this.recomputeLate(em, input.userId, streak, input.dayKey, today, rules, emitted);
  }

  /**
   * Kechikkan kundan keyin seriyani qayta hisoblaydi (§4.6).
   *
   * Kunlar faqat `daily_activity` dan o'qiladi — qayta o'ynash
   * mijoz yuborgan hech narsaga tayanmaydi. Natija joriysidan
   * past chiqsa holat tegilmaydi (`recomputeLateStreak`).
   */
  private async recomputeLate(
    em: EntityManager,
    userId: string,
    streak: StreakState,
    lateDay: DayKey,
    today: DayKey,
    rules: StreakRules,
    emitted: CelebrationView[],
  ): Promise<StreakState> {
    const until = previousDayKey(today);
    if (dayKeyDiff(lateDay, until) < 0) {
      return streak;
    }

    const days = await this.replayDays(em, userId, lateDay, until);
    const historyStart = shiftDayKey(lateDay, -RECOMPUTE_HISTORY_DAYS);
    const history = await this.replayDays(em, userId, historyStart, previousDayKey(lateDay));

    const result = recomputeLateStreak({ state: streak, days, history, today, rules });
    if (!result.applied) {
      this.logger.warn(
        `Kechikkan kun seriyani o'zgartirmadi (${userId}, ${lateDay}): ${result.skip}.`,
      );
      return streak;
    }

    await this.saveStreak(em, userId, result.state);
    await this.applyReplayEvents(em, userId, days, result.events, emitted, result.state.current);
    this.logger.log(
      `Kechikkan kun (${lateDay}) seriyani qayta hisoblatdi: ` +
        `${streak.current} → ${result.state.current}, muzlatgich ${result.state.freezes}.`,
    );
    return result.state;
  }

  /** Oyna kunlarini `daily_activity` dan bo'shliqsiz o'qiydi. */
  private async replayDays(
    em: EntityManager,
    userId: string,
    from: DayKey,
    until: DayKey,
  ): Promise<ReplayDay[]> {
    if (dayKeyDiff(from, until) < 0) {
      return [];
    }
    const rows = await this.daily.findRange(em, userId, from, until);
    const byDay = new Map(rows.map((row) => [row.dayKey, row]));

    const days: ReplayDay[] = [];
    for (let key = from; dayKeyDiff(key, until) >= 0; key = nextDayKey(key)) {
      const row = byDay.get(key);
      days.push({
        dayKey: key,
        validMinutes: row?.validMinutes ?? 0,
        goalMinutes: row?.goalMinutesSnapshot ?? 0,
        frozen: row?.frozen ?? false,
      });
    }
    return days;
  }

  /**
   * Qayta o'ynash natijasini kun yozuvlari va bayramlarga yozadi.
   *
   * Muzlatgichi qaytarilgan kunning belgisi ham, uning
   * `FREEZE_USED` bayrami ham olib tashlanadi: aks holda
   * kalendarda kun "muzlatilgan" bo'lib turardi va foydalanuvchi
   * sarflanmagan muzlatgich haqida bildirishnoma ko'rardi.
   */
  private async applyReplayEvents(
    em: EntityManager,
    userId: string,
    days: readonly ReplayDay[],
    events: readonly StreakEvent[],
    emitted: CelebrationView[],
    streakCurrent: number,
  ): Promise<void> {
    const outcomes = new Map(events.map((item) => [item.dayKey, item.outcome]));
    const nowFrozen: DayKey[] = [];
    const unfrozen: DayKey[] = [];

    for (const day of days) {
      const frozen = outcomes.get(day.dayKey) === DayOutcome.FROZEN;
      if (frozen && !day.frozen) {
        nowFrozen.push(day.dayKey);
      }
      if (!frozen && day.frozen) {
        unfrozen.push(day.dayKey);
      }
    }

    await this.daily.markFrozen(em, userId, nowFrozen);
    await this.daily.clearFrozen(em, userId, unfrozen);

    if (unfrozen.length) {
      await em.delete(Celebration, {
        userId,
        idempotencyKey: In(unfrozen.map((dayKey) => `FREEZE:${userId}:${dayKey}`)),
      });
    }
    for (const dayKey of nowFrozen) {
      const streakAfter = events.find((item) => item.dayKey === dayKey)?.streakAfter ?? 0;
      await this.emit(em, emitted, {
        userId,
        type: CelebrationType.FREEZE_USED,
        idempotencyKey: `FREEZE:${userId}:${dayKey}`,
        payload: { dayKey, streakKept: streakAfter },
      });
    }

    // Seriya tiklandi — "uzildi" banneri endi noto'g'ri. Seriya
    // baribir nolda qolgan bo'lsa banner o'rinli, tegilmaydi.
    //
    // Bildirishnoma (#9) esa qaytmaydi: hodisa va o'chirish bitta
    // tranzaksiyada bo'lsa skaner qatorni umuman ko'rmaydi, lekin
    // kechikkan heartbeat **ertasi kuni** kelsa, kechagi
    // bildirishnoma allaqachon yuborilgan bo'ladi. Shunday
    // qoldirilgan: matn yuborilgan paytdagi haqiqatni aytadi va
    // yuborilgan push'ni qaytarib bo'lmaydi.
    if (streakCurrent > 0) {
      await em.delete(Celebration, {
        userId,
        idempotencyKey: In(days.map((day) => `RESET:${userId}:${day.dayKey}`)),
      });
    }
  }

  private async rule(code: AcornCode): Promise<EarnRule> {
    return (await this.settings.getEarnRules())[code];
  }

  private async emit(
    em: EntityManager,
    collected: CelebrationView[],
    input: Parameters<CelebrationsService['emit']>[1],
  ): Promise<void> {
    const created = await this.celebrations.emit(em, input);
    if (created) {
      collected.push(toCelebrationView(created));
    }
  }

  private async saveStreak(em: EntityManager, userId: string, state: StreakState): Promise<void> {
    await em.update(
      UserGamification,
      { userId },
      {
        streakCurrent: state.current,
        streakBest: state.best,
        streakLastDayKey: state.lastDayKey,
        streakClosedThrough: state.closedThrough,
        freezesAvailable: state.freezes,
      },
    );
  }
}

function toStreakState(state: UserGamification): StreakState {
  return {
    current: state.streakCurrent,
    best: state.streakBest,
    lastDayKey: state.streakLastDayKey,
    closedThrough: state.streakClosedThrough,
    freezes: state.freezesAvailable,
  };
}
