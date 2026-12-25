import { DayKey, nextDayKey, weekdayOf } from './day-key';
import { StreakRules } from './streak-settings';

/** Kun yopilganda qanday natija bilan yopilgani. */
export enum DayOutcome {
  /** Maqsad bajarildi — seriya +1. */
  GOAL_MET = 'GOAL_MET',
  /** Maqsad bajarilmadi, muzlatgich ishlatildi — seriya saqlandi. */
  FROZEN = 'FROZEN',
  /** O'qildi, lekin maqsadga yetmadi va muzlatgich yo'q — seriya uzildi. */
  READ = 'READ',
  /** Faollik bo'lmadi — seriya uzildi. */
  MISSED = 'MISSED',
}

/** Bir kunning yopilish uchun kerakli ma'lumoti. */
export interface DayFacts {
  dayKey: DayKey;
  validMinutes: number;
  /** O'sha kun uchun amal qilgan maqsad (`goalMinutesSnapshot`). */
  goalMinutes: number;
}

/** Seriya holati — `user_gamification` ning tegishli qismi. */
export interface StreakState {
  current: number;
  best: number;
  /** Seriyaga **kirgan** oxirgi kun (maqsad bajarilgan yoki muzlatilgan). */
  lastDayKey: DayKey | null;
  /** Natijasi hal qilingan oxirgi kun — hisoblash shundan keyin boshlanadi. */
  closedThrough: DayKey | null;
  freezes: number;
}

/** Kun yopilishidan kelib chiqqan hodisa — chaqiruvchi ularni yozadi. */
export interface StreakEvent {
  dayKey: DayKey;
  outcome: DayOutcome;
  /** Kun yopilgandan keyingi seriya qiymati. */
  streakAfter: number;
  /** Shu kun boshida berilgan muzlatgich (0 — berilmagan). */
  freezesGranted: number;
}

export interface AdvanceResult {
  state: StreakState;
  events: StreakEvent[];
}

/**
 * O'tgan kunlarni yopadi va seriyani yangilaydi (BACKEND_API.md §3.4).
 *
 * **Bugun yopilmaydi**: kun hali tugamagan, maqsadga kech kirishga
 * ulgurish mumkin. Shuning uchun `days` ichida faqat bugundan
 * oldingi kunlar bo'lishi kerak; bugungi maqsad bajarilsa
 * `countToday` chaqiriladi.
 *
 * Sof funksiya: bazaga tegmaydi, chunki bu gamifikatsiyaning eng
 * nozik mantig'i — har bir o'tish alohida sinaladi.
 */
export function closeDays(
  state: StreakState,
  days: ReadonlyArray<DayFacts>,
  rules: StreakRules,
): AdvanceResult {
  const next: StreakState = { ...state };
  const events: StreakEvent[] = [];

  for (const day of days) {
    // Allaqachon hal qilingan kun qayta ishlanmaydi. `countToday`
    // bugungi maqsadni darhol hisoblaydi, keyin ertaga kun yopuvchi
    // o'sha kunni ro'yxatga qo'shib yuborishi mumkin — unda seriya
    // ikki marta oshib, muzlatgich ham ikki marta berilardi.
    if (next.closedThrough !== null && day.dayKey <= next.closedThrough) {
      continue;
    }

    // Muzlatgich kun **boshida** beriladi, ya'ni o'sha kunning
    // o'zini ham qoplashi mumkin (§3.4/4: dushanba 03:00 da).
    const granted = grantFreezes(next, day.dayKey, rules);
    const met = isDayMet(day, rules);

    if (met) {
      next.current += 1;
      next.best = Math.max(next.best, next.current);
      next.lastDayKey = day.dayKey;
      events.push(event(day.dayKey, DayOutcome.GOAL_MET, next, granted));
    } else if (rules.freezeAutoUse && next.freezes > 0 && next.current > 0) {
      // Muzlatgich faqat **tirik** seriyani saqlaydi: seriya allaqachon
      // nol bo'lsa, saqlanadigan narsa yo'q va zaxira behuda ketardi.
      next.freezes -= 1;
      next.lastDayKey = day.dayKey;
      if (rules.frozenDayExtendsStreak) {
        next.current += 1;
        next.best = Math.max(next.best, next.current);
      }
      events.push(event(day.dayKey, DayOutcome.FROZEN, next, granted));
    } else {
      next.current = 0;
      events.push(
        event(
          day.dayKey,
          day.validMinutes > 0 ? DayOutcome.READ : DayOutcome.MISSED,
          next,
          granted,
        ),
      );
    }
    next.closedThrough = day.dayKey;
  }

  return { state: next, events };
}

/**
 * Bugungi maqsad bajarilganini seriyaga qo'shadi.
 *
 * Idempotent: shu kun allaqachon hisoblangan bo'lsa (`lastDayKey`)
 * hech narsa o'zgarmaydi — kun ichida maqsaddan oshib ketgan har
 * heartbeat seriyani oshirib yubormasligi kerak.
 */
export function countToday(state: StreakState, today: DayKey, rules: StreakRules): AdvanceResult {
  if (state.lastDayKey === today) {
    return { state: { ...state }, events: [] };
  }
  // Natijasi allaqachon hal qilingan kun seriyani **qayta
  // yozmaydi**. Aks holda o'tgan kunga tushgan faollik (yarim tun
  // atrofidagi oraliq yoki kechikkan oflayn ma'lumot)
  // `closedThrough` ni orqaga surib, uzun seriyani 1 ga tushirib
  // yuborardi — keyingi faollikda esa yopilgan kunlar qaytadan
  // hisoblanardi.
  if (state.closedThrough !== null && today <= state.closedThrough) {
    return { state: { ...state }, events: [] };
  }

  const next: StreakState = { ...state };
  const granted = grantFreezes(next, today, rules);

  // Seriya uzluksizligi: kecha ham seriyada bo'lsa davom etadi,
  // aks holda yangi seriya boshlanadi. `closeDays` o'tgan kunlarni
  // allaqachon yopgani uchun bu yerda faqat qo'shni kun tekshiriladi.
  const continues = next.lastDayKey !== null && nextDayKey(next.lastDayKey) === today;
  next.current = continues ? next.current + 1 : 1;
  next.best = Math.max(next.best, next.current);
  next.lastDayKey = today;
  // Maqsad bajarilgan kunning natijasi yakuniy — qancha o'qilsa
  // ham `GOAL_MET` o'zgarmaydi. Shuning uchun kun shu yerda
  // "yopilgan" deb belgilanadi va kun yopuvchi uni qayta sanamaydi.
  next.closedThrough = today;

  return {
    state: next,
    events: [event(today, DayOutcome.GOAL_MET, next, granted)],
  };
}

/** Kun "bajarilgan" deb hisoblanadimi (§3.4). */
export function isDayMet(day: DayFacts, rules: StreakRules): boolean {
  if (rules.dayCountsWhen === 'ANY_ACTIVITY') {
    return day.validMinutes >= 1;
  }
  // Maqsad noma'lum (suratga olinmagan kun → `0`) bo'lsa kun
  // bajarilgan deb hisoblanmaydi: aks holda faollik bo'lmagan kun
  // ham `0 >= 0` bilan `GOAL_MET` bo'lib, seriya o'z-o'zidan
  // cheksiz o'sardi.
  return day.goalMinutes > 0 && day.validMinutes >= day.goalMinutes;
}

/**
 * Shu kun uchun tegishli muzlatgichni beradi.
 *
 * Zaxira chegarasidan oshmaydi: `freezeMaxStored` dan ortig'i
 * berilmaydi (Q8 — sovg'adan kelganlar ham shu chegarada).
 */
function grantFreezes(state: StreakState, dayKey: DayKey, rules: StreakRules): number {
  if (rules.freezeGrantWeekday === 'NONE' || weekdayOf(dayKey) !== rules.freezeGrantWeekday) {
    return 0;
  }
  const granted = Math.min(rules.freezeGrantAmount, rules.freezeMaxStored - state.freezes);
  if (granted <= 0) {
    return 0;
  }
  state.freezes += granted;
  return granted;
}

function event(
  dayKey: DayKey,
  outcome: DayOutcome,
  state: StreakState,
  freezesGranted: number,
): StreakEvent {
  return { dayKey, outcome, streakAfter: state.current, freezesGranted };
}
