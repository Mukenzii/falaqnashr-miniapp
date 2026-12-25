import {
  DEFAULT_LEADERBOARD_RULES,
  DEFAULT_LEADERBOARD_TYPES,
} from '@modules/social/leaderboard-settings';

/**
 * `leaderboards` — reyting turlari va qoidalar
 * (`docs/v2/v2-api/social.md` §4).
 *
 * Oltita tur (FRIENDS|GLOBAL × WEEK|MONTH|YEAR) — ilova
 * hammasini so'raydi. `topListSize`, `minMinutesToAppear`,
 * `nextTarget`, `rowSubtitleMode`, `prizeBanner`, `weekStartsOn`,
 * `resetTime` va `anonymousNameTemplate` — **faqat server**
 * (`app-config` ga chiqmaydi, `ADMIN_API.md` §3.1).
 *
 * `resetTime` `gamification.dayBoundaryTime` bilan bir xil
 * bo'lishi shart: davr chegarasi kun chegarasi bilan birga
 * almashadi.
 */
export const LEADERBOARDS_DEFAULT = {
  types: DEFAULT_LEADERBOARD_TYPES.map((type) => ({ ...type })),
  weekStartsOn: DEFAULT_LEADERBOARD_RULES.weekStartsOn,
  resetTime: DEFAULT_LEADERBOARD_RULES.resetTime,
  tieBreak: DEFAULT_LEADERBOARD_RULES.tieBreak,
  nameFormat: DEFAULT_LEADERBOARD_RULES.nameFormat,
  globalParticipationDefault: DEFAULT_LEADERBOARD_RULES.globalParticipationDefault,
  allowUserHideName: DEFAULT_LEADERBOARD_RULES.allowUserHideName,
  anonymousNameTemplate: DEFAULT_LEADERBOARD_RULES.anonymousNameTemplate,
  rules: DEFAULT_LEADERBOARD_RULES.rules,
  disclaimer: DEFAULT_LEADERBOARD_RULES.disclaimer,
};
