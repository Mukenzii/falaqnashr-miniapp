import { DEFAULT_GENERAL_RULES } from '@modules/gamification/general-settings';

/**
 * `gamification` — umumiy sozlamalar
 * (`docs/v2/v2-api/gamification-core.md` §3).
 *
 * `dayBoundaryTime` — kun chegarasi; ilova va reyting
 * `resetTime` shu yagona manbadan oladi. Server tomonidagi
 * `day-key.ts` ham aynan 03:00 (Toshkent) bilan ishlaydi —
 * ikkisi ajralsa, foydalanuvchi kunining qachon almashishini
 * ilova boshqacha ko'rsatardi.
 */
export const GAMIFICATION_DEFAULT = {
  timezone: 'Asia/Tashkent',
  dayBoundaryTime: '03:00',
  currency: {
    name: { uz: "yong'oq", ru: 'орешки', en: 'acorns' },
    iconUrl: null,
  },
  // Faqat server: kechikkan oflayn ma'lumot seriyani shu oyna
  // ichida qayta hisoblatadi (§4.6). `app-config` ga chiqmaydi.
  lateEventStreakWindowHours: DEFAULT_GENERAL_RULES.lateEventStreakWindowHours,
};
