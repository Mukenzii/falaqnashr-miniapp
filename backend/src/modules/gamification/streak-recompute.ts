import { DayKey, previousDayKey } from './day-key';
import {
  AdvanceResult,
  DayFacts,
  StreakEvent,
  StreakState,
  closeDays,
  countToday,
  isDayMet,
} from './streak-engine';
import { StreakRules } from './streak-settings';

/**
 * Qayta hisoblash uchun kunning to'liq holati.
 *
 * `frozen` — kun ilgari muzlatgich bilan qoplanganmi. Qayta
 * o'ynashda u **qaytariladi**: kun endi o'z kuchi bilan
 * bajarilgan bo'lsa, sarflangan muzlatgich foydalanuvchiga
 * qaytishi kerak (§4.6).
 */
export interface ReplayDay extends DayFacts {
  frozen: boolean;
}

export interface RecomputeInput {
  /** Bazadagi joriy seriya holati. */
  state: StreakState;
  /** Qayta hisoblanadigan kunlar: kechikkan kundan kechagacha, bo'shliqsiz. */
  days: readonly ReplayDay[];
  /** Ulardan oldingi kunlar (zanjir boshini topish uchun), o'sish tartibida. */
  history: readonly ReplayDay[];
  /** Bugungi kun kaliti. */
  today: DayKey;
  rules: StreakRules;
}

/** Qayta hisoblash bajarilmagan bo'lsa — nega. */
export type RecomputeSkip = 'NO_DAYS' | 'HISTORY_TRUNCATED' | 'NOT_BETTER';

export interface RecomputeResult extends AdvanceResult {
  /** `false` — holat tegilmaydi, chaqiruvchi hech narsa yozmaydi. */
  applied: boolean;
  skip?: RecomputeSkip;
}

/**
 * Kechikkan oflayn ma'lumotdan keyin seriyani qayta hisoblaydi
 * (BACKEND_API.md §4.6).
 *
 * Nega oddiy `closeDays` yetmaydi: kun allaqachon `closedThrough`
 * ortida qolgan, ya'ni dvigatel uni **qayta ko'rmaydi** (aks holda
 * yarim tun atrofidagi har oraliq seriyani qayta yozib yuborardi).
 * Shuning uchun kechikkan kundan boshlab oyna qayta o'ynaladi.
 *
 * Qayta o'ynashning ikkita nozik joyi bor:
 *
 * 1. **Muzlatgich qayta berilmaydi.** Dushanba muzlatgichi o'sha
 *    kunlar birinchi marta yopilganda allaqachon berilgan;
 *    o'ynashda yana berilsa, har kechikkan batch zaxirani
 *    to'ldirib turardi. Shuning uchun o'ynash `freezeGrantWeekday:
 *    'NONE'` bilan bajariladi.
 * 2. **Sarflangani qaytariladi.** Oynadagi muzlatilgan kunlar
 *    soni boshlang'ich zaxiraga qo'shiladi; kun endi o'z kuchi
 *    bilan bajarilgan bo'lsa muzlatgich qayta sarflanmaydi va
 *    foydalanuvchida qoladi.
 *
 * Funksiya **hech qachon seriyani pasaytirmaydi**: natija
 * joriysidan kichik chiqsa, zanjir boshi noto'g'ri tiklangan
 * degani va holat tegilmaydi. Kechikkan ma'lumot faqat qo'shimcha
 * faollik — u seriyani uza olmaydi.
 */
export function recomputeLateStreak(input: RecomputeInput): RecomputeResult {
  const { state, days, history, rules, today } = input;
  if (!days.length) {
    return { state, events: [], applied: false, skip: 'NO_DAYS' };
  }

  const anchor = chainAnchor(history, rules);
  if (!anchor.complete) {
    // Zanjir olib kelingan tarixdan uzunroq — boshini bilmaymiz.
    // Taxmin qilish o'rniga holat tegilmaydi: pastroq boshlansa
    // uzun seriya qirqilib ketardi.
    return { state, events: [], applied: false, skip: 'HISTORY_TRUNCATED' };
  }

  // Oynadagi muzlatilgan kunlar uchun sarflangan zaxira
  // qaytariladi — lekin zaxira chegarasidan oshmaydi (Q8:
  // `freezeMaxStored` barcha manbalarga tegishli, aks holda
  // qayta hisoblash chegarani chetlab o'tadigan yagona yo'l
  // bo'lib qolardi).
  const refund = days.filter((day) => day.frozen).length;
  const base: StreakState = {
    current: anchor.current,
    best: state.best,
    lastDayKey: anchor.lastDayKey,
    closedThrough: previousDayKey(days[0].dayKey),
    freezes: Math.min(state.freezes + refund, Math.max(state.freezes, rules.freezeMaxStored)),
  };

  const replayRules: StreakRules = { ...rules, freezeGrantWeekday: 'NONE' };
  const closed = closeDays(base, days, replayRules);
  const events: StreakEvent[] = [...closed.events];

  // Bugun allaqachon seriyaga kirgan bo'lsa, u ham qayta
  // qo'shiladi: o'ynash `closedThrough` ni kechagi kunga tushirdi.
  let next = closed.state;
  if (state.lastDayKey === today) {
    const counted = countToday(next, today, replayRules);
    next = counted.state;
    events.push(...counted.events);
  }

  if (next.current < state.current) {
    return { state, events: [], applied: false, skip: 'NOT_BETTER' };
  }
  return { state: next, events, applied: true };
}

interface ChainAnchor {
  current: number;
  lastDayKey: DayKey | null;
  /** `false` — zanjir berilgan tarixdan uzun, boshi noma'lum. */
  complete: boolean;
}

/**
 * Oynadan oldingi uzluksiz zanjirni tiklaydi.
 *
 * Zanjirga bajarilgan va muzlatilgan kunlar kiradi (ikkalasi ham
 * seriyani saqlaydi), lekin `current` ga faqat haqiqatan
 * hisoblanadiganlari qo'shiladi — `frozenDayExtendsStreak: false`
 * da muzlatilgan kun seriyani uzaytirmaydi (§3.4).
 */
function chainAnchor(history: readonly ReplayDay[], rules: StreakRules): ChainAnchor {
  let current = 0;
  let lastDayKey: DayKey | null = null;
  let index = history.length - 1;

  for (; index >= 0; index -= 1) {
    const day = history[index];
    const met = isDayMet(day, rules);
    if (!met && !day.frozen) {
      break;
    }
    if (lastDayKey === null) {
      lastDayKey = day.dayKey;
    }
    if (met || rules.frozenDayExtendsStreak) {
      current += 1;
    }
  }

  // Zanjir tarixning eng boshiga yetib bordi: undan oldin ham
  // davom etgan bo'lishi mumkin, demak uzunlik ishonchsiz.
  // Tarix bo'sh bo'lsa zanjir ham yo'q — bu ishonchli holat.
  const complete = index >= 0 || history.length === 0;
  return { current, lastDayKey, complete };
}
