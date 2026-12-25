import { DayKey, dayKeyDiff, previousDayKey, weekdayOf } from './day-key';

/** Haftalik nuqtaning holati (§3.2 `last7Days[].state`). */
export type WeekDayState = 'DONE' | 'FROZEN' | 'MISSED' | 'TODAY' | 'FUTURE';

/**
 * Kalendar kunining holati (§3.4).
 *
 * Bu `WeekDayState` dan **ALOHIDA** enum (shartnomada shunday):
 * `GOAL_MET`↔`DONE`, `FREEZE`↔`FROZEN`, `READ` — o'qildi, lekin
 * maqsad bajarilmadi.
 */
export type CalendarStatus = 'GOAL_MET' | 'FREEZE' | 'READ' | 'MISSED';

/** Bir kunlik faollikdan ko'rinishga kerak bo'lgan qismi. */
export interface DayFacts {
  goalMet: boolean;
  frozen: boolean;
  minutes: number;
  /** To'liq daqiqaga yetmagan o'qish ham "o'qildi" hisoblanadi. */
  activeSeconds: number;
  /** O'sha kuni amal qilgan maqsad (`goal_minutes_snapshot`). */
  goalMinutes: number | null;
}

export interface WeekDayView {
  dayKey: DayKey;
  /** Qisqa o'zbekcha nom: `Du Se Ch Pa Ju Sh Ya`. */
  weekday: string;
  state: WeekDayState;
}

/** Hafta kunining qisqa o'zbekcha nomi. */
const WEEKDAY_LABELS: Readonly<Record<string, string>> = {
  MON: 'Du',
  TUE: 'Se',
  WED: 'Ch',
  THU: 'Pa',
  FRI: 'Ju',
  SAT: 'Sh',
  SUN: 'Ya',
};

export function weekdayLabel(key: DayKey): string {
  return WEEKDAY_LABELS[weekdayOf(key)];
}

/** Bugundan orqaga `count` ta kun kaliti (o'suvchi tartibda, oxirgisi — bugun). */
export function recentDayKeys(today: DayKey, count: number): DayKey[] {
  const keys: DayKey[] = [today];
  for (let i = 1; i < count; i += 1) {
    keys.unshift(previousDayKey(keys[0]));
  }
  return keys;
}

/**
 * So'nggi 7 o'qish kuni — bugun **har doim oxirida** (§3.2).
 *
 * Bugungi kun hali tugamagani uchun maqsad bajarilmagan bo'lsa
 * `MISSED` emas, `TODAY`: seriya hali uzilgani yo'q.
 */
export function lastSevenDays(today: DayKey, byDay: ReadonlyMap<DayKey, DayFacts>): WeekDayView[] {
  return recentDayKeys(today, 7).map((dayKey) => ({
    dayKey,
    weekday: weekdayLabel(dayKey),
    state: weekDayState(dayKey, today, byDay.get(dayKey)),
  }));
}

function weekDayState(dayKey: DayKey, today: DayKey, facts?: DayFacts): WeekDayState {
  if (facts?.goalMet) return 'DONE';
  if (dayKey > today) return 'FUTURE';
  if (dayKey === today) return 'TODAY';
  return facts?.frozen ? 'FROZEN' : 'MISSED';
}

/** Kalendar kunining holati (§3.4). */
export function calendarStatus(facts: DayFacts): CalendarStatus {
  if (facts.goalMet) return 'GOAL_MET';
  if (facts.frozen) return 'FREEZE';
  return facts.activeSeconds > 0 ? 'READ' : 'MISSED';
}

/** Tugagan seriya (§3.4 `GET /me/streak/history`). */
export interface StreakSpan {
  startDate: DayKey;
  endDate: DayKey;
  days: number;
  isLongest: boolean;
}

/** Seriyaga kirgan kun — maqsad bajarilgan yoki muzlatilgan. */
interface StreakDay {
  dayKey: DayKey;
  goalMet: boolean;
}

/**
 * Tugagan seriyalarni faollik kunlaridan yig'adi (§3.4).
 *
 * Seriya — ketma-ket kunlar zanjiri (maqsad bajarilgan yoki
 * muzlatilgan). Muzlatilgan kun `frozenDayExtendsStreak` bo'yicha
 * sanaladi — aynan dvigateldagi qoida (`streak-engine.ts`). Sozlama
 * admin tomonidan o'zgartiriladi, shuning uchun uni bu yerda
 * `false` deb qotirib qo'yib bo'lmaydi: aks holda u yoqilganda
 * tarixdagi har zanjir kam ko'rsatilar va `isLongest` hech qachon
 * `streakBest` ga mos tushmasdi.
 *
 * Joriy seriya chiqarib tashlanadi. "Joriymi" degan savolga
 * faollik kunlarining o'zi javob bermaydi: kecha o'tkazib
 * yuborilgan bo'lsa ham kun hali yopilmagan bo'lishi mumkin va
 * muzlatgich zanjirni davom ettirishi mumkin. Shuning uchun haqiqat
 * manbai holat qatori — `streakLastDayKey` da tugagan zanjir hali
 * joriy hisoblanadi.
 *
 * `best` — `user_gamification.streakBest`; joriy seriya eng uzuni
 * bo'lsa hech bir yozuvda `isLongest` bo'lmaydi, bu to'g'ri.
 */
export function finishedStreaks(
  days: readonly StreakDay[],
  current: { lastDayKey: DayKey | null; streak: number },
  best: number,
  limit: number,
  rules: { frozenDayExtendsStreak: boolean },
): StreakSpan[] {
  const spans: StreakSpan[] = [];
  let start: DayKey | null = null;
  let previous: DayKey | null = null;
  let counted = 0;

  const flush = (): void => {
    if (start !== null && previous !== null && counted >= 2) {
      spans.push({ startDate: start, endDate: previous, days: counted, isLongest: false });
    }
    start = null;
    previous = null;
    counted = 0;
  };

  for (const day of days) {
    if (previous !== null && dayKeyDiff(previous, day.dayKey) !== 1) {
      flush();
    }
    if (start === null) {
      start = day.dayKey;
    }
    previous = day.dayKey;
    if (day.goalMet || rules.frozenDayExtendsStreak) counted += 1;
  }
  flush();

  const ongoingEnd = current.streak > 0 ? current.lastDayKey : null;
  const finished = spans.filter((span) => span.endDate !== ongoingEnd);

  finished.sort((a, b) =>
    b.days - a.days !== 0 ? b.days - a.days : b.endDate.localeCompare(a.endDate),
  );

  // `isLongest` — ko'pi bilan bitta yozuvda (shartnoma talabi).
  const longest = finished.find((span) => span.days === best);
  if (longest) {
    longest.isLongest = true;
  }
  return finished.slice(0, limit);
}

/** Ko'rinishdagi seriya holati (§3.2, §3.4). */
export interface StreakDisplay {
  current: number;
  freezesAvailable: number;
}

/**
 * Hali yopilmagan kunlarni hisobga olib seriyani ko'rsatadi.
 *
 * Kun yopilishi **dangasa**: u keyingi faollikda (heartbeat'da)
 * bajariladi. Shuning uchun uch kun o'qimagan odamning holat
 * qatorida seriya hamon `7` turadi va o'qish tomoni uni shundayligida
 * ko'rsatsa, Asosiy ekran "7 kun" deb yozar, yonidagi hafta
 * nuqtalari esa uchta `MISSED` ko'rsatardi — keyin birinchi
 * heartbeat'da seriya yo'qolardi.
 *
 * Bu funksiya dvigatel qiladigan ishni **yozmasdan** oldindan
 * ko'rsatadi: oxirgi hisoblangan kundan keyingi har o'tkazilgan kun
 * bitta muzlatgich yeydi, yetmasa seriya nolga tushadi. Oraliqda
 * beriladigan yangi muzlatgichlar (har dushanba) hisobga olinmaydi —
 * ya'ni natija dvigateldan **past** bo'lishi mumkin, lekin yuqori
 * emas: foydalanuvchiga yo'q seriyani ko'rsatmaslik muhimroq.
 *
 * `frozenDayExtendsStreak` yoqilgan bo'lsa muzlatilgan kun
 * dvigatelda seriyani **uzaytiradi** — bu yerda ham shunday.
 */
export function displayStreak(
  state: {
    streakCurrent: number;
    streakLastDayKey: DayKey | null;
    freezesAvailable: number;
  },
  rules: { freezeAutoUse: boolean; frozenDayExtendsStreak: boolean },
  today: DayKey,
): StreakDisplay {
  const { streakCurrent: current, streakLastDayKey: last, freezesAvailable: freezes } = state;
  if (current <= 0 || last === null) {
    return { current: 0, freezesAvailable: freezes };
  }

  // Bugun hali tugamagan — o'tkazilgan deb hisoblanmaydi.
  const missed = Math.max(0, dayKeyDiff(last, today) - 1);
  if (missed === 0) {
    return { current, freezesAvailable: freezes };
  }
  if (rules.freezeAutoUse && freezes >= missed) {
    return {
      current: rules.frozenDayExtendsStreak ? current + missed : current,
      freezesAvailable: freezes - missed,
    };
  }
  return { current: 0, freezesAvailable: rules.freezeAutoUse ? 0 : freezes };
}
