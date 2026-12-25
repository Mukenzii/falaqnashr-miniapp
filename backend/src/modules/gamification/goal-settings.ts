/** Maqsad o'zgarishi qachon kuchga kiradi. */
export type GoalChangeAppliesFrom = 'NEXT_DAY' | 'IMMEDIATE';

/** Variant olib tashlanganda uni tanlaganlar qayerga ko'chiriladi. */
export type RemovedOptionMigration = 'NEAREST' | 'DEFAULT';

/** `dailyGoal` sozlamasining serverga kerakli qismi (gamification-core.md §7). */
export interface GoalRules {
  /** Ruxsat etilgan daqiqalar — `PUT /me/goal` faqat shulardan birini oladi. */
  options: number[];
  /** Yangi foydalanuvchining maqsadi (`isDefault`). */
  defaultMinutes: number;
  changeAppliesFrom: GoalChangeAppliesFrom;
  reminderDefaultEnabled: boolean;
  reminderDefaultTime: string;
  reminderSkipIfGoalDone: boolean;
  reminderMaxPerDay: number;
  removedOptionMigration: RemovedOptionMigration;
  /**
   * Adminning variant ro'yxati o'qib bo'lmas holatda (yozilgan,
   * lekin hech bir bandi yaroqli emas).
   *
   * Bunda o'qish standart variantlar bilan davom etadi — seriya va
   * kunlik maqsad ishlashdan to'xtamasligi kerak — lekin
   * `PUT /me/goal` rad etiladi: aks holda admin ro'yxatdan olib
   * tashlagan past maqsadni (masalan 5 daqiqa) qo'lda yasalgan
   * so'rov bilan tanlab olish mumkin bo'lardi, va o'sha qiymat
   * seriya hisobiga ham tushardi.
   */
  optionsBroken: boolean;
}

/** `HH:mm`, 24 soat. */
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DEFAULT_GOAL_RULES: GoalRules = {
  options: [5, 10, 20, 30],
  optionsBroken: false,
  defaultMinutes: 20,
  changeAppliesFrom: 'NEXT_DAY',
  reminderDefaultEnabled: true,
  reminderDefaultTime: '21:00',
  reminderSkipIfGoalDone: true,
  reminderMaxPerDay: 1,
  removedOptionMigration: 'NEAREST',
};

/**
 * `dailyGoal` sozlamasini tekshirilgan qoidalarga aylantiradi.
 *
 * Qiymat so'zma-so'z saqlanadi (D4): yaroqli variantlar ro'yxati
 * bo'sh chiqsa standartga qaytiladi, aks holda `PUT /me/goal`
 * hamma qiymatni rad etib, foydalanuvchi maqsadini o'zgartira
 * olmay qolardi.
 */
export function parseGoalRules(raw: unknown): GoalRules {
  const result: GoalRules = { ...DEFAULT_GOAL_RULES, options: [...DEFAULT_GOAL_RULES.options] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const entry = raw as Record<string, any>;

  // Ro'yxat **kengaytirilmaydi**: admin bitta majburiy maqsad
  // qoldirsa ham o'shasi qabul qilinadi. Ilgari "kamida ikkita"
  // sharti bor edi va bir variantli sozlamada jimgina standart
  // to'rtlikka qaytardi — ya'ni admin olib tashlagan qiymat qayta
  // ruxsat etilardi.
  const options = parseOptions(entry.options);
  if (options.length >= 1) {
    result.options = options.map((option) => option.minutes);
    result.defaultMinutes = pickDefault(options, result.options);
  } else if (entry.options !== undefined) {
    // Yozilgan, lekin yaroqsiz: o'qish standart bilan davom etadi,
    // yozish esa rad etiladi.
    result.optionsBroken = true;
  }

  if (entry.changeAppliesFrom === 'NEXT_DAY' || entry.changeAppliesFrom === 'IMMEDIATE') {
    result.changeAppliesFrom = entry.changeAppliesFrom;
  }
  if (entry.removedOptionMigration === 'NEAREST' || entry.removedOptionMigration === 'DEFAULT') {
    result.removedOptionMigration = entry.removedOptionMigration;
  }

  const reminder = entry.reminder;
  if (reminder && typeof reminder === 'object' && !Array.isArray(reminder)) {
    if (typeof reminder.defaultEnabled === 'boolean') {
      result.reminderDefaultEnabled = reminder.defaultEnabled;
    }
    if (typeof reminder.skipIfGoalDone === 'boolean') {
      result.reminderSkipIfGoalDone = reminder.skipIfGoalDone;
    }
    if (typeof reminder.defaultTime === 'string' && TIME_PATTERN.test(reminder.defaultTime)) {
      result.reminderDefaultTime = reminder.defaultTime;
    }
    const max = reminder.maxPerDay;
    if (typeof max === 'number' && Number.isInteger(max) && max >= 1 && max <= 5) {
      result.reminderMaxPerDay = max;
    }
  }

  return result;
}

interface ParsedOption {
  minutes: number;
  isDefault: boolean;
}

/** Yaroqli variantlarni ajratadi: butun, 1–240, takrorlanmaydigan. */
function parseOptions(raw: unknown): ParsedOption[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const byMinutes = new Map<number, ParsedOption>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const record = item as Record<string, unknown>;
    const minutes = record.minutes;
    if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > 240) {
      continue;
    }

    const existing = byMinutes.get(minutes);
    if (existing) {
      // Takrorlangan band tashlanadi, lekin `isDefault` bayrog'i
      // saqlanadi: aks holda belgilangan variant ikkinchi nusxada
      // bo'lsa, standart jimgina boshqa qiymatga ko'chib ketardi.
      existing.isDefault = existing.isDefault || record.isDefault === true;
      continue;
    }
    byMinutes.set(minutes, { minutes, isDefault: record.isDefault === true });
  }
  return [...byMinutes.values()].sort((a, b) => a.minutes - b.minutes);
}

/**
 * Standart variantni tanlaydi.
 *
 * Sozlamada aynan bittasi `isDefault` bo'lishi kerak, lekin
 * bo'lmasligi ham mumkin: unda ro'yxatning o'rtasidagi qiymat
 * olinadi — eng kichigi "hech narsa kutmaydigan" maqsad bo'lib
 * qolardi.
 */
function pickDefault(options: ParsedOption[], minutes: number[]): number {
  const marked = options.find((option) => option.isDefault);
  return marked ? marked.minutes : minutes[Math.floor(minutes.length / 2)];
}

/**
 * Maqsadni ruxsat etilgan variantga keltiradi.
 *
 * Admin variantni olib tashlasa, uni tanlagan foydalanuvchining
 * maqsadi ro'yxatdan tushib qoladi — `removedOptionMigration`
 * bo'yicha eng yaqin (teng masofada — kichigi) yoki standart
 * variantga ko'chiriladi.
 */
export function migrateGoalMinutes(minutes: number, rules: GoalRules): number {
  if (rules.options.includes(minutes)) {
    return minutes;
  }
  if (rules.removedOptionMigration === 'DEFAULT') {
    return rules.defaultMinutes;
  }

  return rules.options.reduce((best, option) => {
    const diff = Math.abs(option - minutes);
    const bestDiff = Math.abs(best - minutes);
    // Teng masofada kichigi: `options` o'sish tartibida kelgani
    // uchun qat'iy `<` solishtirish shuni ta'minlaydi.
    return diff < bestDiff ? option : best;
  }, rules.options[0]);
}
