import { DEFAULT_WRAPPED_RULES, WRAPPED_CARDS } from '@modules/social/wrapped-settings';

/**
 * `wrapped` — yil yakuni (`docs/v2/v2-api/social.md` §3).
 *
 * `minActivityMinutes` — **faqat server**: yil davomida shundan
 * kam valid daqiqasi bor foydalanuvchiga yakun ko'rsatilmaydi.
 * `maxTopPercent` ham faqat server: persentil shundan yomon
 * bo'lsa `TOP_PERCENT` kartasi `cards` ga qo'shilmaydi.
 * Matnlarni ilova render qiladi (statistika va ism unda bor).
 */
export const WRAPPED_DEFAULT = {
  year: DEFAULT_WRAPPED_RULES.year,
  availableFrom: DEFAULT_WRAPPED_RULES.availableFrom,
  availableUntil: DEFAULT_WRAPPED_RULES.availableUntil,
  minActivityMinutes: DEFAULT_WRAPPED_RULES.minActivityMinutes,
  maxTopPercent: DEFAULT_WRAPPED_RULES.maxTopPercent,
  cards: WRAPPED_CARDS.map((code) => ({ code, isEnabled: true })),
  texts: DEFAULT_WRAPPED_RULES.texts,
};
