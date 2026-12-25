/**
 * Avtomatik signal qoidalarining sozlamasi
 * (`antiCheat.autoFlagRules`, gamification-core.md §5).
 *
 * `null` — qoida **o'chiq**. Boolean qoidalarda `false` o'chiq
 * degani. Oraliqdan chiqqan qiymat standart bilan almashadi:
 * buzuq konfiguratsiya anti-cheat'ni jimgina o'chirib
 * qo'ymasligi kerak (`parseAntiCheat` bilan bir xil tamoyil).
 *
 * Bu qoidalar **faqat bayroq** qo'yadi: yong'oq avtomatik
 * olinmaydi va foydalanuvchi bloklanmaydi. Qaror operatorda
 * (`moderation.md` §3).
 */
export interface AutoFlagRules {
  /** Sessiya shu daqiqadan uzoq bo'lsa — `TOO_LONG`. */
  longSessionMinutes: number | null;
  /** Bir kunda shuncha turli soatda faollik bo'lsa — `ROUND_THE_CLOCK`. */
  activeHoursPerDay: number | null;
  /** Juda tez varaqlangan sahifalar ulushi — `FAST_PAGE_TURN_SHARE`. */
  fastPageTurnSharePercent: number | null;
  /** Kundagi sessiyalar uzunligi bir xil bo'lsa — `FLAT_INTERVALS`. */
  uniformIntervals: boolean;
  /** Bitta qurilmada shuncha akkaunt bo'lsa — `MULTI_ACCOUNT_DEVICE`. */
  accountsPerDevice: number | null;
  /** Bir vaqtda ikki qurilmada o'qilsa — `CONCURRENT_DEVICES`. */
  concurrentDevices: boolean;
  /**
   * Sessiya ro'yxatdan o'tmagan qurilmadan ochilsa —
   * `UNKNOWN_DEVICE`.
   *
   * Spetsifikatsiya jadvalida yo'q, ataylab qo'shilgan: qurilma
   * nomini ilova o'zi yuboradi va u **ixtiyoriy**, ya'ni
   * `MULTI_ACCOUNT_DEVICE` va `CONCURRENT_DEVICES` ni aylanib
   * o'tish uchun har sessiyaga tasodifiy nom berish (yoki umuman
   * bermaslik) yetarli bo'lardi — aynan shu ikkisi "bitta
   * qurilmadan o'nlab akkaunt" naqshini tutadi. Shu bayroq bilan
   * nom bermaslik foydalanuvchi uchun foydali bo'lmay qoladi.
   *
   * Prodda tekshirildi (2026-11-18): 810 sessiyaning **hammasida**
   * qurilma nomi bor va hammasi foydalanuvchining ro'yxatdan
   * o'tgan qurilmasiga mos, ya'ni halol ilovaga shovqin bermaydi.
   * Shunga qaramay o'chirgich qoldirilgan: kelajakda nom
   * yubormaydigan ilova versiyasi chiqsa, admin qoidani
   * `false` bilan to'xtatib tura oladi.
   */
  unknownDevice: boolean;
  /**
   * Ijro tezligi shundan yuqori bo'lsa — `HIGH_PLAYBACK_RATE`.
   *
   * `maxPlaybackRateCounted` dan **alohida** va standart `null`
   * (o'chiq). Ikkisi boshqa savolga javob beradi:
   * `maxPlaybackRateCounted` (standart 2) — "qancha tezlikkacha
   * vaqtni sanaymiz", undan tez tinglagan odamning vaqti
   * allaqachon hisoblanmaydi (`PLAYBACK_TOO_FAST` sababi). Ilova
   * esa 4× gacha ruxsat beradi (`AudioHeartbeatDto`), ya'ni 2.5× —
   * oddiy foydalanuvchi tanlovi. O'sha chegarani signal sifatida
   * ishlatish har bir tez tinglovchiga operator ishi ochardi,
   * holbuki vaqti baribir sanalmagan.
   *
   * Buzilgan mijozni tutish kerak bo'lsa admin qiymat qo'yadi
   * (masalan `4` — ilova ruxsat beradigan eng yuqori qiymat).
   */
  playbackRateSignal: number | null;
}

export const DEFAULT_AUTO_FLAG_RULES: Readonly<AutoFlagRules> = Object.freeze({
  longSessionMinutes: 360,
  activeHoursPerDay: 20,
  fastPageTurnSharePercent: 50,
  uniformIntervals: true,
  accountsPerDevice: 3,
  concurrentDevices: true,
  unknownDevice: true,
  playbackRateSignal: null,
});

/** Har maydonning ruxsat etilgan oralig'i (gamification-core.md §5). */
const RANGES: Readonly<Record<string, { min: number; max: number; integer?: boolean }>> = {
  longSessionMinutes: { min: 30, max: 1440 },
  activeHoursPerDay: { min: 1, max: 24 },
  fastPageTurnSharePercent: { min: 1, max: 100 },
  accountsPerDevice: { min: 2, max: 50 },
  // Kasr bo'lishi mumkin — ijro tezligi 2.5× kabi qiymat oladi.
  playbackRateSignal: { min: 1, max: 10, integer: false },
};

/**
 * Sozlamani o'qiydi.
 *
 * `null` **ataylab** qabul qilinadi (o'chirish usuli), lekin
 * `undefined` yoki buzuq qiymat standartni qoldiradi: admin
 * maydonni tasodifan yo'q qilib qoidani o'chirib qo'ymasin.
 */
export function parseAutoFlagRules(raw: unknown): AutoFlagRules {
  const entry = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result = { ...DEFAULT_AUTO_FLAG_RULES } as AutoFlagRules;

  for (const [key, { min, max, integer = true }] of Object.entries(RANGES)) {
    const value = entry[key];
    if (value === null) {
      (result as unknown as Record<string, number | null>)[key] = null;
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      continue;
    }
    if (integer && !Number.isInteger(value)) {
      continue;
    }
    (result as unknown as Record<string, number>)[key] = value;
  }

  for (const key of ['uniformIntervals', 'concurrentDevices', 'unknownDevice'] as const) {
    if (typeof entry[key] === 'boolean') {
      result[key] = entry[key];
      continue;
    }
    // `null` — raqamli kalitlar bilan bir xil ma'noda "o'chiq".
    // Admin boshqa kalitlarga qarab `null` yozsa, qoida jimgina
    // yoqilgan holda qolib ketmasin.
    if (entry[key] === null) {
      result[key] = false;
    }
  }

  return result;
}
