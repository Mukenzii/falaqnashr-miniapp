import { DayKey, nextDayKey } from './day-key';
import { GoalRules, migrateGoalMinutes } from './goal-settings';

/** Maqsadga tegishli holat (`user_gamification` ning bir qismi). */
export interface GoalState {
  goalMinutes: number | null;
  pendingGoalMinutes: number | null;
  pendingGoalFrom: DayKey | null;
}

/** `PUT /me/goal` va `GET /me/gamification.goalSettings` javobi (§3.3). */
export interface GoalSettingsView {
  minutes: number;
  pendingMinutes: number | null;
  pendingFrom: DayKey | null;
  reminderEnabled: boolean;
  reminderTime: string;
}

/**
 * Shu kun uchun amal qiladigan maqsad.
 *
 * Kutilayotgan o'zgarish kuni kelgan bo'lsa (`pendingGoalFrom ≤ today`)
 * shu qiymat qaytadi — jadvalga yozilishini kutmasdan, chunki kun
 * yopilishi ham, kunlik suratga olish ham shu funksiyaga tayanadi.
 *
 * Maqsad hali tanlanmagan bo'lsa sozlamadagi standart variant
 * ishlatiladi: qiymatni ro'yxatdan o'tishda nusxalab qo'ymaymiz,
 * aks holda admin standartni o'zgartirsa hali tanlov qilmaganlar
 * eskisida qolib ketardi.
 */
export function effectiveGoalMinutes(state: GoalState, rules: GoalRules, today: DayKey): number {
  if (state.pendingGoalMinutes !== null && state.pendingGoalFrom !== null) {
    if (state.pendingGoalFrom <= today) {
      return migrateGoalMinutes(state.pendingGoalMinutes, rules);
    }
  }
  return state.goalMinutes === null
    ? rules.defaultMinutes
    : migrateGoalMinutes(state.goalMinutes, rules);
}

/** Kutilayotgan o'zgarish kuni keldimi — holatni yozib qo'yish uchun. */
export function pendingIsDue(state: GoalState, today: DayKey): boolean {
  return (
    state.pendingGoalMinutes !== null &&
    state.pendingGoalFrom !== null &&
    state.pendingGoalFrom <= today
  );
}

/**
 * Yangi maqsadni holatga qo'llaydi (§3.3).
 *
 * Yagona qoida: **o'zgarish bugungi kunni qiyinlashtirmaydi va
 * arzonlashtirmaydi.** Ilovadagi va'da ham shu —
 * `"Yangi maqsad ertadan boshlanadi — bugungi seriya buzilmaydi."`
 *
 * Shundan ikki shox kelib chiqadi:
 *
 * 1. **Pasaytirish** (`minutes <= current`) — bugun hali hech
 *    narsa o'qilmagan bo'lsa darhol kuchga kiradi. Arzonlashtirib
 *    bo'ladigan natija yo'q: odam hali o'qimagan va pastroq
 *    maqsadni o'qishdan **oldin** tanlagan. Bugun faollik bor
 *    bo'lsa esa kechiktiriladi — 15 daqiqa o'qigan odam maqsadni
 *    5 ga tushirib kunni "bajarilgan" qilib yopa olmasin (seriya,
 *    yong'oq va nishonlar shunga bog'liq).
 * 2. **Ko'tarish** (`minutes > current`) — **har doim** ertadan.
 *    Bugun o'qilmagan bo'lsa ham: aks holda 50 kunlik seriyasi
 *    bor odam kechqurun maqsadni 5 dan 30 ga ko'tarib, 10 daqiqa
 *    o'qib, kunni **yo'qotib** qo'yardi. Kun suratga olinadi
 *    (`goal_minutes_snapshot`), ya'ni zarar qaytarib bo'lmaydigan
 *    bo'lardi — ambitsiya jazolanmasligi kerak.
 *
 * Ilgari kechiktirish **har doim**, hatto hech qachon maqsad
 * qo'ymagan foydalanuvchining birinchi tanlovida ham ishlardi:
 * odam 10 daqiqa tanlab, ilovada "20 daqiqa, ertadan 10" ni
 * ko'rardi (mobil feedback #1). 1-shox aynan shuni yopadi.
 */
export function applyGoalChange(
  state: GoalState,
  minutes: number,
  rules: GoalRules,
  today: DayKey,
  /**
   * Bugungi kun maqsadga bog'lanib qolganmi — ya'ni
   * `daily_activity.goal_minutes_snapshot` muzlatilganmi.
   */
  todayCounted: boolean,
): GoalState {
  const current = effectiveGoalMinutes(state, rules, today);
  const base: GoalState = {
    // Bugungi amaldagi qiymat qatorga yoziladi: kutilayotgan
    // o'zgarish kuni kelgan bo'lsa, u shu yerda "bugunga" aylanadi.
    goalMinutes: current,
    pendingGoalMinutes: null,
    pendingGoalFrom: null,
  };

  // Pasaytirish (yoki teng) + bugun hali faollik yo'q → darhol.
  // Ko'tarish har doim ertadan, hatto o'qilmagan kunda ham.
  if (rules.changeAppliesFrom === 'IMMEDIATE' || (!todayCounted && minutes <= current)) {
    return { ...base, goalMinutes: minutes };
  }

  // Bugungi maqsadga teng qiymat — kutilayotgan o'zgarishni bekor
  // qilish ("o'zgartirmoqchi emasman") degani.
  if (minutes === current) {
    return base;
  }
  return { ...base, pendingGoalMinutes: minutes, pendingGoalFrom: nextDayKey(today) };
}
