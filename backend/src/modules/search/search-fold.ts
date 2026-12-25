/**
 * Qidiruv uchun **o'zgarmas** harf foldingi (mobil hisoboti 2026-11-05 §1.2).
 *
 * Nega kerak: foydalanuvchi apostrofni tashlab yozadi (`otkan`), kirillni
 * esa rus klaviaturasida yozadi — unda `ҳ`, `қ`, `ғ`, `ў` **yo'q**.
 * Shuning uchun solishtirishdan oldin bu farqlar ikkala tomonda ham —
 * so'rovda va bazadagi matnda — yo'qotiladi.
 *
 * Folding admin sozlamasida **emas** (`search.normalization.pairs` da
 * emas, u apostrof variantlarini bitta `'` ga keltiradi va shu bilan
 * cheklanadi). Sabab: lotin tomonidagi `x→h`, `q→k` juftliklari
 * `transliterate.ts` jadvaliga **bog'langan** (pastda) — admin ulardan
 * birini o'chirsa, kirill so'rov lotin sarlavhani topmay qo'yardi va
 * buni hech narsa ushlamasdi. Ya'ni bu — sozlama emas, normalizatorning
 * ichki invarianti.
 *
 * Kirill va lotin tomonlari bir-biriga **mos** bo'lishi shart. Kirill
 * `ҳ→х` foldingi `ҳ`/`х` farqini yo'qotadi, `CYRILLIC_MAP` esa ularni
 * turli lotin harfiga (`h` va `x`) o'giradi — shuning uchun lotin
 * tomonida ham `x→h` qilinadi va ikkala yo'l bitta natijaga keladi:
 *
 *   `Меҳробдан` → fold → `мехробдан`
 *   `Mehrobdan` → fold → `mehrobdan` ← kirill so'rov translit qilinib
 *                                      `mexrobdan` → fold → `mehrobdan`
 *
 * Xuddi shu sabab bilan `қ→к` yoniga `q→k`. `ғ→г` uchun lotin juftligi
 * kerak emas: `g'` apostrof tushishi bilan `g` bo'ladi.
 *
 * `ў→у` ning lotin juftligi **yo'q** (`u→o` butun katalogni buzardi).
 * Bu ishlaydi, chunki transliteratsiya foldingdan **oldin** bajariladi
 * (`buildVariants`): `Ўтган` → `o'tgan` → fold → `otgan`.
 */

/**
 * Juftliklar: bir belgi → bir belgi yoki bo'sh (o'chirish).
 *
 * Har doim `lower()` dan **keyin** qo'llanadi, shuning uchun faqat
 * kichik harflar yoziladi.
 */
const FOLD_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // Kirill: rus klaviaturasida o'zbek harflari yo'q.
  ['ҳ', 'х'],
  ['қ', 'к'],
  ['ғ', 'г'],
  ['ў', 'у'],
  // Lotin: yuqoridagi kirill foldingi bilan mos bo'lishi uchun.
  ['x', 'h'],
  ['q', 'k'],
  // Apostrof — `pairs` uni bitta `'` ga keltirgandan keyin butunlay
  // tushadi: `o'tkan` = `otkan`. O'chiriladigan belgilar `FOLD_FROM`
  // oxirida turishi **shart** (pastdagi izohga qarang).
  ["'", ''],
];

const FOLD_MAP: ReadonlyMap<string, string> = new Map(FOLD_PAIRS);

/**
 * Postgres `translate(matn, from, to)` uchun satrlar.
 *
 * `translate` juftliklarni **o'rin bo'yicha** oladi: `from` dagi i-belgi
 * `to` dagi i-belgiga almashadi, `to` tugagandan keyingi belgilar esa
 * **o'chiriladi**. Shuning uchun almashtiriladiganlar oldinda,
 * o'chiriladiganlar oxirida tiziladi.
 */
const mapped = FOLD_PAIRS.filter(([, to]) => to !== '');
const dropped = FOLD_PAIRS.filter(([, to]) => to === '');

export const FOLD_FROM = [...mapped, ...dropped].map(([from]) => from).join('');
export const FOLD_TO = mapped.map(([, to]) => to).join('');

/** Bitta belgining folding natijasi (bo'sh satr — belgi tushadi). */
export function foldChar(char: string): string {
  return FOLD_MAP.get(char) ?? char;
}

/**
 * Matnni folding qiladi.
 *
 * `lower()` dan keyin chaqirilishi kutiladi — `FOLD_PAIRS` da faqat
 * kichik harflar bor.
 */
export function foldText(value: string): string {
  let result = '';
  for (const char of value) {
    result += foldChar(char);
  }
  return result;
}
