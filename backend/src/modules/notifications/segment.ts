/**
 * Qo'lda yuborishdagi auditoriya segmenti
 * (`commerce-notifications-support.md` §8).
 *
 * Har segment **bitta SQL shartiga** aylanadi va foydalanuvchilar
 * partiyalab o'qiladi: yuz minglab qabul qiluvchini xotiraga
 * yig'ish kerak emas.
 */
export type SegmentType =
  | 'ALL'
  | 'SUBSCRIBERS'
  | 'NON_SUBSCRIBERS'
  | 'TIER'
  | 'LANGUAGE'
  | 'LEVEL'
  | 'BOOK_READERS'
  | 'AUTHOR_FOLLOWERS';

export interface SegmentSpec {
  type: SegmentType;
  tiers?: string[];
  languages?: string[];
  minLevel?: number;
  bookId?: string;
  authorId?: string;
}

/**
 * `LEVEL` segmenti uchun hal qilingan daraja (sozlamadan).
 *
 * `minAcorns` — shu darajaga kirish chegarasi, `codes` — shu
 * daraja va undan yuqorilarning kodlari.
 */
export interface LevelBound {
  minAcorns: number;
  codes: readonly string[];
}

/** Tayyor shart: `WHERE` bo'lagi va unga mos parametrlar. */
export interface SegmentFilter {
  /** `u` — `users` taxallusi. */
  where: string;
  params: unknown[];
}

/**
 * Faol obuna sharti.
 *
 * `status = 'ACTIVE'` yetmaydi: muddati o'tgan obuna ham shu
 * holatda qolishi mumkin (uni kechki ish yopadi), ya'ni
 * "obunachilar" ro'yxatiga allaqachon ketgan odam tushib
 * qolardi.
 */
const ACTIVE_SUBSCRIPTION = `
  SELECT 1 FROM user_subscriptions s
   WHERE s."userId" = u.id
     AND s.status = 'ACTIVE'
     AND s.deleted_at IS NULL
     AND (s."expiresAt" IS NULL OR s."expiresAt" > now())`;

/**
 * Segmentni SQL shartiga o'giradi.
 *
 * `level` — `minLevel` ning sozlamadagi tarjimasi: chegara
 * yong'oq va kodlar ro'yxati. Ikkisini bog'lash chaqiruvchining
 * ishi, chunki sozlama shu modulga bog'liq emas.
 */
export function segmentFilter(segment: SegmentSpec, level?: LevelBound): SegmentFilter {
  switch (segment.type) {
    case 'SUBSCRIBERS':
      return { where: `EXISTS (${ACTIVE_SUBSCRIPTION})`, params: [] };

    case 'NON_SUBSCRIBERS':
      return { where: `NOT EXISTS (${ACTIVE_SUBSCRIPTION})`, params: [] };

    case 'TIER':
      return {
        where: `EXISTS (
          SELECT 1 FROM user_subscriptions s
            JOIN subscription_plans p ON p.id = s."planId"
           WHERE s."userId" = u.id
             AND s.status = 'ACTIVE'
             AND s.deleted_at IS NULL
             AND (s."expiresAt" IS NULL OR s."expiresAt" > now())
             -- tier — Postgres enum'i, shuning uchun matnga
             -- o'giriladi: enum massivi bilan solishtirish
             -- "operator does not exist" bilan yiqilardi.
             AND p.tier::text = ANY($$::text[]))`,
        params: [segment.tiers ?? []],
      };

    case 'LANGUAGE':
      return { where: `u.language = ANY($$::text[])`, params: [segment.languages ?? []] };

    case 'LEVEL':
      // Birinchi daraja — hamma: shart qo'yilsa, hali bironta
      // yong'oq yig'magan (yoki `user_gamification` qatori
      // umuman yo'q) foydalanuvchilar chiqib ketardi va
      // "1-darajadan yuqori" kampaniyasi deyarli hech kimga
      // yetmasdi.
      if (!level || level.minAcorns <= 0) return { where: 'TRUE', params: [] };

      // Ikkita shart, chunki bazada **ikkita** manba bor:
      // `level_code` — berilgan daraja (u faqat heartbeat
      // o'tganda yangilanadi va `NULL` bo'lishi mumkin),
      // `acorns_total` esa joriy holat. Ilovada ko'rinadigan
      // daraja ikkisining kattasi (`resolveLevel`), shuning
      // uchun segment ham shunday hisoblanadi.
      return {
        where: `EXISTS (
          SELECT 1 FROM user_gamification g
           WHERE g.user_id = u.id
             AND (g.acorns_total >= $$::int OR g.level_code = ANY($$::text[])))`,
        params: [level.minAcorns, [...level.codes]],
      };

    case 'BOOK_READERS':
      return {
        where: `EXISTS (
          SELECT 1 FROM reading_progress r
           WHERE r."userId" = u.id AND r."bookId" = $$::uuid)`,
        params: [segment.bookId],
      };

    case 'AUTHOR_FOLLOWERS':
      return {
        where: `EXISTS (
          SELECT 1 FROM author_follows f
           WHERE f.user_id = u.id AND f.author_id = $$::uuid)`,
        params: [segment.authorId],
      };

    case 'ALL':
    default:
      return { where: 'TRUE', params: [] };
  }
}

/**
 * `$$` o'rin egallovchilarini haqiqiy raqamlarga almashtiradi.
 *
 * Shart va parametrlar alohida tuzilgani uchun raqamlash
 * chaqiruvchining qolgan parametrlariga bog'liq: `$1` qayerdan
 * boshlanishini faqat u biladi.
 */
export function numberPlaceholders(where: string, from: number): string {
  let index = from;
  return where.replace(/\$\$/g, () => `$${index++}`);
}
