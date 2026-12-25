import { SettingKey } from '../settings-registry';
import { AVATARS_DEFAULT } from './avatars.defaults';
import { BADGES_DEFAULT } from './badges.defaults';
import { CELEBRATIONS_DEFAULT } from './celebrations.defaults';
import { FEATURE_FLAGS_DEFAULT } from './feature-flags.defaults';
import { GAMIFICATION_DEFAULT } from './general.defaults';
import {
  ANTI_CHEAT_DEFAULT,
  DAILY_GOAL_DEFAULT,
  EARN_RULES_DEFAULT,
  LEVELS_DEFAULT,
  STREAK_DEFAULT,
} from './gamification.defaults';
import { HOME_SECTIONS_DEFAULT } from './home-sections.defaults';
import { LEADERBOARDS_DEFAULT } from './leaderboards.defaults';
import { NOTIFICATION_TEMPLATES_DEFAULT } from './notification-templates.defaults';
import { PAYMENT_METHODS_DEFAULT } from './payment-methods.defaults';
import { PRIZES_DEFAULT } from './prizes.defaults';
import { QUOTE_CATEGORIES_DEFAULT } from './quote-categories.defaults';
import { REFERRAL_DEFAULT } from './referral.defaults';
import { REGIONS_DEFAULT } from './regions.defaults';
import { REVIEW_MODERATION_DEFAULT } from './review-moderation.defaults';
import { REVIEW_SETTINGS_DEFAULT, REVIEW_TAGS_DEFAULT } from './reviews.defaults';
import { GIFT_BOXES_DEFAULT, REWARDS_DEFAULT } from './rewards.defaults';
import { SEARCH_DEFAULT } from './search.defaults';
import { SUBSCRIPTION_DEFAULT } from './subscription.defaults';
import { SURVEY_DEFAULT } from './survey.defaults';
import { CONTACTS_DEFAULT, SUPPORT_DEFAULT } from './support.defaults';
import { WRAPPED_DEFAULT } from './wrapped.defaults';
import { YEARLY_CHALLENGE_DEFAULT } from './yearly.defaults';

/**
 * Sozlama kalitlarining standart qiymatlari.
 *
 * Bo'sh baza ishga tushganda `npm run seed:settings` shularni
 * yozadi. Tartib `settings-registry.ts` dagi tartib bilan bir xil —
 * ikkisini yonma-yon solishtirish oson bo'lsin.
 *
 * Ro'yxat reyestrdagi **barcha ommaviy kalitni** qamraydi
 * (`settings-defaults.spec.ts` buni tekshiradi). Qamrovsiz kalit
 * jimgina yo'qoladi: reyestr uni e'lon qiladi, panel bo'limini
 * ko'rsatadi, `GET /app-config` esa blokni **umuman yubormaydi**
 * (`app-config.projection.ts` saqlanmagan kalitni tashlab ketadi),
 * natijada ilova o'z qotib qolgan standartiga tushadi va admin
 * hech narsani boshqara olmaydi. 2026-10-31 dagi mobil feedback'da
 * aynan shu ko'rindi: `featureFlags` yo'q edi, demak marafonni ham,
 * "Yutuqlar" tabini ham o'chirib bo'lmasdi.
 *
 * Faqat-server `content.docxStyleMap` ro'yxatda yo'q: uning
 * standarti kodda (`docx-style-map.ts`) va bo'sh hujjat
 * konvertatsiyani buzardi.
 *
 * Mavjud qiymat **hech qachon qayta yozilmaydi**: seed ishlab
 * turgan prodda qayta ishga tushirilsa, adminning sozlamalarini
 * yo'q qilmasligi kerak.
 */
export const SETTING_DEFAULTS: Partial<Record<SettingKey, unknown>> = {
  // ── Tokensiz `GET /settings` ───────────────────────────────────
  contacts: CONTACTS_DEFAULT,
  support: SUPPORT_DEFAULT,

  // ── `GET /app-config` ──────────────────────────────────────────
  featureFlags: FEATURE_FLAGS_DEFAULT,
  gamification: GAMIFICATION_DEFAULT,
  antiCheat: ANTI_CHEAT_DEFAULT,
  earnRules: EARN_RULES_DEFAULT,
  dailyGoal: DAILY_GOAL_DEFAULT,
  streak: STREAK_DEFAULT,
  levels: LEVELS_DEFAULT,
  badges: BADGES_DEFAULT,
  rewards: REWARDS_DEFAULT,
  giftBoxes: GIFT_BOXES_DEFAULT,
  avatars: AVATARS_DEFAULT,
  yearlyChallenge: YEARLY_CHALLENGE_DEFAULT,
  wrapped: WRAPPED_DEFAULT,
  celebrations: CELEBRATIONS_DEFAULT,
  leaderboards: LEADERBOARDS_DEFAULT,
  prizes: PRIZES_DEFAULT,
  referral: REFERRAL_DEFAULT,
  reviewTags: REVIEW_TAGS_DEFAULT,
  reviewSettings: REVIEW_SETTINGS_DEFAULT,
  reviewModeration: REVIEW_MODERATION_DEFAULT,
  quoteCategories: QUOTE_CATEGORIES_DEFAULT,
  search: SEARCH_DEFAULT,
  homeSections: HOME_SECTIONS_DEFAULT,
  notificationTemplates: NOTIFICATION_TEMPLATES_DEFAULT,
  subscription: SUBSCRIPTION_DEFAULT,
  paymentMethods: PAYMENT_METHODS_DEFAULT,
  regions: REGIONS_DEFAULT,
  survey: SURVEY_DEFAULT,
};
