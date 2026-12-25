import { LocalizedText, enPlural, ruPlural } from '@common/localization';
import { LeaderboardScope, RowSubtitleMode } from './leaderboard-settings';
import { renderTemplate } from './referral-settings';

/**
 * Qator ostidagi qisqa statistika (social.md §4.1, `rowSubtitleMode`).
 *
 * Shablonlar **kodda**: `leaderboards` sxemasida ular uchun
 * maydon yo'q, ilova esa matnni o'zi yasamaydi (javobda tayyor
 * `LocalizedText` kutadi).
 *
 * **Viloyat hozircha bu yerda yo'q** (Qaror Q6). `regions`
 * sozlama kaliti va `users.region_code` yozildi, qator ham
 * `regionCode`/`regionName` qaytaradi — lekin bu funksiyaga
 * viloyat **uzatilmaydi**, shuning uchun `REGION_STREAK` va
 * `REGION_BOOKS` hamon regionsiz statistikani beradi
 * (`social.md` §4 ularda `{region}` ni kutadi).
 *
 * Qo'shish viloyat bo'yicha **filtrlanadigan** reyting turlari
 * bilan birga qilinadi: aks holda matnda viloyat ko'rinib,
 * ro'yxat esa baribir global bo'lib qolardi.
 */

/**
 * O'zbekcha (lotin va kirill) son bilan kelishmaydi — `"1 kun"`,
 * `"5 kun"` ikkisi ham to'g'ri, shuning uchun u o'zgarmaydi.
 */
const TEMPLATES = {
  yesterdayMinutes: (n: number): LocalizedText => ({
    uz: "Kecha {m} daqiqa o'qidi",
    'uz-Cyrl': 'Кеча {m} дақиқа ўқиди',
    ru: `Вчера читал(а) {m} ${ruPlural(n, 'минуту', 'минуты', 'минут')}`,
    en: `Read {m} ${enPlural(n, 'minute', 'minutes')} yesterday`,
  }),
  streak: (n: number): LocalizedText => ({
    uz: '{n} kun seriya',
    'uz-Cyrl': '{n} кун серия',
    ru: `Серия {n} ${ruPlural(n, 'день', 'дня', 'дней')}`,
    en: `{n}-day streak`,
  }),
  books: (n: number): LocalizedText => ({
    uz: '{n} ta kitob',
    'uz-Cyrl': '{n} та китоб',
    ru: `{n} ${ruPlural(n, 'книга', 'книги', 'книг')}`,
    en: `{n} ${enPlural(n, 'book', 'books')}`,
  }),
};

/** Qator uchun kerak bo'ladigan ko'rsatkichlar. */
export interface SubtitleFacts {
  streak: number;
  /** Davrda tugatilgan kitoblar. */
  books: number;
  minutesYesterday: number;
}

/** Seriya shu uzunlikdan boshlab maqtanishga arziydi (§4.1, AUTO). */
const STREAK_THRESHOLD = 7;

export function rowSubtitle(
  mode: RowSubtitleMode,
  scope: LeaderboardScope,
  facts: SubtitleFacts,
): LocalizedText | null {
  switch (mode) {
    case 'NONE':
      return null;
    case 'YESTERDAY_MINUTES':
      return minutes(facts);
    case 'REGION_STREAK':
      return streak(facts);
    case 'REGION_BOOKS':
      return books(facts);
    default:
      // AUTO: global — seriya yoki kitoblar, do'stlarda — kecha
      // o'qilgan vaqt (do'stlar bir-birining kunini kuzatadi).
      if (scope === 'FRIENDS') {
        return facts.minutesYesterday > 0 ? minutes(facts) : streak(facts);
      }
      return facts.streak >= STREAK_THRESHOLD ? streak(facts) : books(facts);
  }
}

function minutes(facts: SubtitleFacts): LocalizedText | null {
  const n = facts.minutesYesterday;
  return n > 0 ? renderTemplate(TEMPLATES.yesterdayMinutes(n), { m: n }) : null;
}

function streak(facts: SubtitleFacts): LocalizedText | null {
  const n = facts.streak;
  return n > 0 ? renderTemplate(TEMPLATES.streak(n), { n }) : null;
}

function books(facts: SubtitleFacts): LocalizedText | null {
  const n = facts.books;
  return n > 0 ? renderTemplate(TEMPLATES.books(n), { n }) : null;
}
