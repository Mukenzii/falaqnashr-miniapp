import { AntiCheatRules } from './anti-cheat';

/**
 * Anti-cheat **signallari** (`moderation.md` §3.7.1).
 *
 * Sof funksiyalar: baza so'rovlari natijasini qabul qiladi va
 * bayroq kodlarini qaytaradi. Shuning uchun har bir qoida
 * bazasiz sinaladi — chegaraga **tenglik** holati ham
 * (operatorga keladigan ishlar soni aynan shunga bog'liq).
 *
 * `SIGNAL` va `REASON` farqi muhim: signal operator qarashi
 * kerak bo'lgan narsa va sessiyani navbatga qo'yadi
 * (`review_status = OPEN`), sabab esa "vaqt nega kamaydi"
 * degan izoh va navbat yaratmaydi. Shu sababli bu yerda faqat
 * signallar hisoblanadi; sabablar `accepted-seconds.ts` da.
 */

/** Bitta sessiya yopilganda ma'lum bo'ladigan faktlar. */
export interface SessionSignalFacts {
  /** Sessiyaning devor-soat uzunligi (sekund). */
  sessionSeconds: number;
  /** Shu kunda faollik bo'lgan turli soatlar soni. */
  activeHoursToday: number;
  /** Kundagi qabul qilingan vaqt (sekund, chegaradan oldin). */
  acceptedSecondsToday: number;
  /** Shu sessiyada ilova da'vo qilgan sahifa o'tishlari. */
  pagesClaimed: number;
  /** Ularning qanchasi `minSecondsPerPage` dan tez edi. */
  pagesFast: number;
  /** Shu qurilmada oxirgi oyna ichida faol bo'lgan akkauntlar soni. */
  accountsOnDevice: number;
  /**
   * Sessiya qurilmasi foydalanuvchining ro'yxatdan o'tgan
   * qurilmasimi (`devices`).
   *
   * Ro'yxatdan o'tgan qurilma — litsenziya olgan, ya'ni kontentni
   * haqiqatan ochgan qurilma; uning nomini tasodifan o'ylab
   * chiqarib bo'lmaydi.
   */
  deviceRegistered: boolean;
  /** Shu sessiya bilan vaqt bo'yicha kesishgan **boshqa qurilma** sessiyalari. */
  concurrentDeviceSessions: number;
  /** Kundagi sessiyalar uzunligi (sekund) — tekislik tekshiruvi uchun. */
  sessionSecondsToday: readonly number[];
  /**
   * Shu kunning **boshqa** sessiyalarida allaqachon qo'yilgan
   * bayroqlar — `DAILY_SIGNALS` ni takrorlamaslik uchun.
   */
  dayFlags: readonly string[];
}

/**
 * Kun/qurilma darajasidagi signallar — kuniga **bir marta**.
 *
 * Bu shartlar sessiyaga tegishli emas: "kunlik limitdan oshdi" yoki
 * "qurilmada uch akkaunt" bir marta rost bo'lsa, o'sha kunning
 * qolgan **har** sessiyasida ham rost bo'ladi. Har biriga alohida
 * ish ochilsa, uch kishilik planshet bitta kunda o'nlab ish
 * yasardi — ya'ni bu o'zgarish tozalayotgan navbat shovqini
 * signallar bilan qaytib kelardi. Shuning uchun kun ichida
 * allaqachon qo'yilgan bo'lsa, qaytarilmaydi.
 */
export const DAILY_SIGNALS: readonly string[] = Object.freeze([
  'DAILY_CAP',
  'ROUND_THE_CLOCK',
  'FLAT_INTERVALS',
  'MULTI_ACCOUNT_DEVICE',
  'UNKNOWN_DEVICE',
]);

/** Tekislik tekshiruvi uchun eng kam sessiya soni. */
const FLAT_MIN_SESSIONS = 5;
/** Shundan qisqa sessiyalar tekislik tekshiruvidan tashqarida. */
const FLAT_MIN_SECONDS = 120;
/** Uzunliklar tarqalishi shu ulushdan kichik bo'lsa — tekis. */
const FLAT_MAX_SPREAD = 0.05;

/**
 * Sessiya yopilganda baholanadigan qoidalar.
 *
 * Tartib **barqaror**: bayroqlar ro'yxati har safar bir xil
 * ketma-ketlikda chiqsin (test va panel uchun).
 */
export function detectSessionSignals(facts: SessionSignalFacts, rules: AntiCheatRules): string[] {
  const auto = rules.autoFlagRules;
  const signals: string[] = [];

  if (auto.longSessionMinutes !== null && facts.sessionSeconds >= auto.longSessionMinutes * 60) {
    signals.push('TOO_LONG');
  }

  if (auto.activeHoursPerDay !== null && facts.activeHoursToday >= auto.activeHoursPerDay) {
    signals.push('ROUND_THE_CLOCK');
  }

  // Kunlik chegara (`maxDailyMinutes`) — `autoFlagRules` da emas,
  // yuqori darajadagi maydon: u ayni paytda vaqtni **kesadi** ham
  // (`DailyActivityService`). Bayroq shu kesish sodir bo'lganini
  // operatorga ko'rsatadi.
  if (facts.acceptedSecondsToday > rules.maxDailyMinutes * 60) {
    signals.push('DAILY_CAP');
  }

  if (
    auto.fastPageTurnSharePercent !== null &&
    facts.pagesClaimed > 0 &&
    (facts.pagesFast / facts.pagesClaimed) * 100 >= auto.fastPageTurnSharePercent
  ) {
    signals.push('FAST_PAGE_TURN_SHARE');
  }

  if (auto.uniformIntervals && isFlat(facts.sessionSecondsToday)) {
    signals.push('FLAT_INTERVALS');
  }

  if (auto.accountsPerDevice !== null && facts.accountsOnDevice >= auto.accountsPerDevice) {
    signals.push('MULTI_ACCOUNT_DEVICE');
  }

  if (auto.concurrentDevices && facts.concurrentDeviceSessions > 0) {
    signals.push('CONCURRENT_DEVICES');
  }

  // Qurilma nomi ilovadan keladi va ixtiyoriy. Shuning uchun
  // yuqoridagi ikki qurilma qoidasini aylanib o'tish oson bo'lardi:
  // har sessiyaga yangi nom (yoki nom yo'q) — ikkisi ham hech
  // qachon ishlamaydi. Bu bayroq o'sha yo'lni yopadi.
  if (auto.unknownDevice && !facts.deviceRegistered) {
    signals.push('UNKNOWN_DEVICE');
  }

  // Kun darajasidagi shart kuniga bir marta (`DAILY_SIGNALS` izohi).
  const seen = new Set(facts.dayFlags);
  return signals.filter((code) => !(DAILY_SIGNALS.includes(code) && seen.has(code)));
}

/**
 * Kundagi sessiyalar uzunligi **shubhali darajada bir xilmi**.
 *
 * Spetsifikatsiya (`autoFlagRules.uniformIntervals`) "juda tekis
 * intervallar" deydi, lekin heartbeat oraliqlari **tuzilishi
 * bo'yicha** tekis: ilova har `heartbeatIntervalSec` da bir
 * xil uzunlikdagi oraliq yuboradi. Ya'ni oraliqlar tekisligini
 * tekshirish hammani bayroqlab, operator navbatini aynan shu
 * o'zgarish tozalayotgan shovqin bilan to'ldirardi.
 *
 * Shuning uchun o'lchov **sessiya uzunliklari** bo'yicha olinadi:
 * skript bilan "o'qiyotgan" qurilma bir xil uzunlikdagi
 * sessiyalarni qaytaradi, odam esa yo'q. Kamida beshta, har biri
 * ikki daqiqadan uzun sessiya kerak va tarqalish 5% dan kichik
 * bo'lishi shart.
 */
export function isFlat(sessionSeconds: readonly number[]): boolean {
  const long = sessionSeconds.filter((seconds) => seconds >= FLAT_MIN_SECONDS);
  if (long.length < FLAT_MIN_SESSIONS) {
    return false;
  }

  const max = Math.max(...long);
  const min = Math.min(...long);
  // `max > 0` — yuqoridagi filtr kafolatlaydi, bo'linish xavfsiz.
  return (max - min) / max < FLAT_MAX_SPREAD;
}

/** Bitta heartbeat'dan ko'rinadigan signallar. */
export interface HeartbeatSignalFacts {
  /** Mijoz vaqti server vaqtidan qancha oldinda (sekund). */
  clockAheadSeconds: number;
  /** Shu heartbeat'dagi ijro tezligi (audio bo'lmasa `null`). */
  playbackRate: number | null;
}

/**
 * Soat farqi shundan kichik bo'lsa bayroq qo'yilmaydi.
 *
 * Qurilma soati hech qachon serverga aniq teng bo'lmaydi; bir
 * daqiqalik farq normal hodisa va uni bayroqlash navbatni
 * shovqinga to'ldirardi.
 */
const CLOCK_AHEAD_TOLERANCE_SEC = 60;

export function detectHeartbeatSignals(
  facts: HeartbeatSignalFacts,
  rules: AntiCheatRules,
): string[] {
  const signals: string[] = [];

  // Mijoz vaqti kelajakda. `maxClientClockSkewMin` dan oshgani
  // allaqachon rad etilgan (`parseClientTime`), ya'ni bu yerga
  // faqat "chegara ichida, lekin oldinda" holat keladi —
  // qabul qilinadi, biroq operator ko'rishi kerak.
  if (facts.clockAheadSeconds > CLOCK_AHEAD_TOLERANCE_SEC) {
    signals.push('FUTURE_TIME');
  }

  // `maxPlaybackRateCounted` **emas** — alohida chegara
  // (`autoFlagRules.playbackRateSignal`, standart o'chiq): to'liq
  // izoh o'sha maydonda, qisqasi — 2.5× tinglash ilova ruxsat
  // beradigan oddiy tanlov va uning vaqti allaqachon sanalmaydi
  // (`PLAYBACK_TOO_FAST` sababi), ya'ni har tez tinglovchiga
  // operator ishi ochish shovqindan boshqa narsa bermasdi.
  const threshold = rules.autoFlagRules.playbackRateSignal;
  if (threshold !== null && facts.playbackRate !== null && facts.playbackRate > threshold) {
    signals.push('HIGH_PLAYBACK_RATE');
  }

  return signals;
}
