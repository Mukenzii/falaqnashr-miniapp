import { LocalizedText } from '@common/localization';
import { TemplateVars } from '@modules/notifications/notification-template.service';
import { CelebrationType } from './celebration.enum';

/**
 * Bayram hodisasi → bildirishnoma shabloni (mobil feedback #9, D9-6).
 *
 * D9-6 ning qarori: hodisalarning bir qismi ilovada **oyna emas**,
 * ya'ni foydalanuvchi ularni faqat `ack` qiladi va hech narsa
 * ko'rmaydi. Shuning uchun har biri `notificationTemplates` dagi
 * shablon bo'yicha bildirishnoma ham yaratadi: u tarixda qoladi va
 * push bo'lib ham boradi.
 *
 * `Record` ataylab: yangi `CelebrationType` qo'shilganda TypeScript
 * bu yerni to'ldirishni **majburlaydi**. Oddiy `Map` bo'lsa, yangi
 * hodisa jimgina bildirishnomasiz qolardi — aynan #9 dagi xato shu
 * (nishon ochilar, `GET /notifications/me` esa bo'sh qolardi).
 *
 * `null` — bildirishnoma **kerak emas**: `GOAL_REACHED` va
 * `BOOK_FINISHED` ilovada to'laqonli oyna bo'lib chiqadi, ustiga
 * push yuborish ortiqcha bezovtalik bo'lardi.
 */
export const TEMPLATE_BY_CELEBRATION: Readonly<Record<CelebrationType, string | null>> = {
  [CelebrationType.GOAL_REACHED]: null,
  [CelebrationType.BOOK_FINISHED]: null,
  [CelebrationType.BADGE_UNLOCKED]: 'BADGE',
  [CelebrationType.LEVEL_UP]: 'LEVEL_UP',
  [CelebrationType.LEADERBOARD_WIN]: 'LEADERBOARD_WIN',
  [CelebrationType.GIFT_READY]: 'GIFT_READY',
  [CelebrationType.REWARD_UNLOCKED]: 'REWARD_UNLOCKED',
  [CelebrationType.REVIEW_APPROVED]: 'REVIEW_APPROVED',
  [CelebrationType.INVITE_QUALIFIED]: 'INVITE_QUALIFIED',
  [CelebrationType.STREAK_MILESTONE]: 'STREAK_MILESTONE',
  [CelebrationType.STREAK_RESET]: 'STREAK_RESET',
  [CelebrationType.FREEZE_USED]: 'FREEZE_USED',
};

/** Reyting davri — matnga qo'yiladigan ko'p tilli nom. */
const PERIOD_LABEL: Readonly<Record<string, LocalizedText>> = {
  week: { uz: 'Haftalik', 'uz-Cyrl': 'Ҳафталик', ru: 'Недельный', en: 'Weekly' },
  month: { uz: 'Oylik', 'uz-Cyrl': 'Ойлик', ru: 'Месячный', en: 'Monthly' },
  year: { uz: 'Yillik', 'uz-Cyrl': 'Йиллик', ru: 'Годовой', en: 'Annual' },
};

/**
 * Taklif qilingan odamning ismi yo'q bo'lsa (`INVITE_QUALIFIED`
 * va `INVITE_ACCEPTED` shablonlari uchun).
 *
 * Zarur: `render` noma'lum o'zgaruvchini **o'z holicha** qoldiradi,
 * ya'ni ismsiz foydalanuvchida sarlavha "{friend} qo'shildi" bo'lib
 * chiqardi.
 */
export const UNNAMED_FRIEND: LocalizedText = {
  uz: "Do'stingiz",
  'uz-Cyrl': 'Дўстингиз',
  ru: 'Ваш друг',
  en: 'Your friend',
};

/**
 * Hodisa `payload` idan shablon o'zgaruvchilari.
 *
 * Toza funksiya: hodisa qatori bazadan o'qilgandan keyin hech
 * qanday qo'shimcha so'rov qilinmaydi — matnga kerak bo'lgan
 * hamma narsa `payload` ga **hodisa yuz berganda** yozilgan
 * (ta'rif keyin o'zgarsa ham foydalanuvchi o'zi olgan narsani
 * ko'radi).
 */
export function celebrationVars(
  type: CelebrationType,
  payload: Record<string, unknown>,
): TemplateVars {
  switch (type) {
    case CelebrationType.BADGE_UNLOCKED: {
      const badge = asRecord(payload.badge);
      return {
        ...pick(payload, { acorns: 'acorns' }),
        ...pick(badge, { badge: 'name' }),
        // `imageSource: 'BADGE_ICON'` manzilni shu o'zgaruvchidan oladi.
        ...pick(badge, { imageUrl: 'iconUrl' }),
      };
    }
    case CelebrationType.LEVEL_UP: {
      const level = asRecord(payload.level);
      return {
        ...pick(level, { level: 'name' }),
        ...pick(payload, { acorns: 'acornsTotal' }),
      };
    }
    case CelebrationType.LEADERBOARD_WIN: {
      const period = typeof payload.period === 'string' ? PERIOD_LABEL[payload.period] : undefined;
      return {
        ...pick(payload, { rank: 'rank', points: 'points' }),
        ...(period ? { period } : {}),
      };
    }
    case CelebrationType.GIFT_READY:
    case CelebrationType.REWARD_UNLOCKED:
      return pick(payload, { title: 'title' });
    case CelebrationType.REVIEW_APPROVED:
      return pick(payload, { acorns: 'acorns', bookId: 'bookId' });
    case CelebrationType.INVITE_QUALIFIED:
      return {
        friend: UNNAMED_FRIEND,
        ...pick(payload, { amount: 'acorns', friend: 'friendName', imageUrl: 'friendAvatarUrl' }),
      };
    case CelebrationType.STREAK_MILESTONE:
      return pick(payload, { days: 'streakDays', acorns: 'acorns' });
    case CelebrationType.STREAK_RESET:
      return pick(payload, { best: 'bestStreak', previous: 'previousStreak' });
    case CelebrationType.FREEZE_USED:
      return pick(payload, { streak: 'streakKept' });
    case CelebrationType.GOAL_REACHED:
    case CelebrationType.BOOK_FINISHED:
      return {};
  }
}

/**
 * `payload` dan o'zgaruvchi oladi, **mos turdagilarini** olib.
 *
 * Nega filtr: `payload` — `jsonb`, ya'ni ichida har narsa bo'lishi
 * mumkin (massiv, `null`, ichma-ich obyekt). Ular `String()` dan
 * o'tsa matnga "[object Object]" yoki "null" tushardi. Qiymat mos
 * kelmasa kalit **qo'shilmaydi** va `render` o'rin egallovchini o'z
 * holicha qoldiradi — buzuq matndan ko'ra ko'rinadigan kamchilik
 * yaxshi.
 */
function pick(
  source: Record<string, unknown>,
  keys: Readonly<Record<string, string>>,
): TemplateVars {
  const vars: Record<string, string | number | LocalizedText> = {};
  for (const [varName, field] of Object.entries(keys)) {
    const value = source[field];
    if (typeof value === 'string' || typeof value === 'number') {
      vars[varName] = value;
    } else if (isLocalizedText(value)) {
      vars[varName] = value;
    }
  }
  return vars;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** `LocalizedText` — kamida `uz` matni bo'lgan oddiy obyekt. */
function isLocalizedText(value: unknown): value is LocalizedText {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { uz?: unknown }).uz === 'string'
  );
}
