import { DEFAULT_YEARLY_CHALLENGE } from '@modules/gamification/yearly-challenge';

/**
 * `yearlyChallenge` — yillik marafon (ADMIN_PANEL.md §2.12).
 *
 * `startsAt`/`endsAt` yozilmaydi: hozircha oyna har doim
 * kalendar yil (`{year}-01-01` … `{year}-12-31`) va server
 * uni shundan hisoblaydi — sozlamada saqlansa, ikkala manba
 * ajralib ketish xavfi paydo bo'lardi.
 */
export const YEARLY_CHALLENGE_DEFAULT = {
  year: DEFAULT_YEARLY_CHALLENGE.year,
  title: DEFAULT_YEARLY_CHALLENGE.title,
  defaultTargetBooks: DEFAULT_YEARLY_CHALLENGE.defaultTargetBooks,
  userCanChangeTarget: DEFAULT_YEARLY_CHALLENGE.userCanChangeTarget,
  targetOptions: DEFAULT_YEARLY_CHALLENGE.targetOptions,
  countsAudio: DEFAULT_YEARLY_CHALLENGE.countsAudio,
  completionBadgeCode: DEFAULT_YEARLY_CHALLENGE.completionBadgeCode,
  /**
   * 2026 — **mini-marafon, 4 kitob** (mahsulot egasi qarori,
   * 2026-11-05): launch oktabr oxirida, ikki oyda 24 kitob real
   * emas. Ro'yxatda yo'q yil `defaultTargetBooks` (24) ni oladi,
   * ya'ni 2027-yil 1-yanvarda hech kim hech narsa
   * o'zgartirmasa ham o'zi 24 ga qaytadi.
   */
  targetsByYear: DEFAULT_YEARLY_CHALLENGE.targetsByYear,
  /**
   * v2 launch kuni. **Operator prodga chiqishda yozadi**
   * (`PROD_MIGRATSIYA.md`), shu sababli standarti `null`.
   *
   * `null` da ikkita xavfsiz xulq: "ortda" hisobi bugundan
   * boshlanadi (hech kim ortda emas) va eski o'qishlar
   * sanalmaydi (chegara yo'q paytda forjlangan yozuvni haqiqiydan
   * ajratib bo'lmaydi).
   */
  startDate: DEFAULT_YEARLY_CHALLENGE.startDate,
};
