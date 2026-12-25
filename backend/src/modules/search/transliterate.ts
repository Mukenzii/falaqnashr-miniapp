/**
 * O'zbek lotin ↔ kirill transliteratsiyasi (content.md §3,
 * `normalization.latinCyrillic`).
 *
 * Nega kerak: kitob nomi bazada odatda faqat `uz` (lotin) da saqlanadi,
 * foydalanuvchi esa kirillda yozishi mumkin (va aksincha). Ikkala
 * yozuvni ham qidirmasak, "Ўтган кунлар" hech narsa topmasdi.
 *
 * Jadval to'liq emas va bo'lishi ham shart emas: maqsad — qidiruv
 * so'rovini taxminiy moslashtirish, matnni rasmiy o'girish emas.
 * Ikki harfli birikmalar (sh, ch, o', g') **birinchi** qo'llanadi,
 * aks holda "sh" "с"+"ҳ" bo'lib ketardi.
 */

/** Ikki harfli birikmalar — tartib muhim (uzunroq oldin). */
const LATIN_DIGRAPHS: ReadonlyArray<readonly [string, string]> = [
  ["o'", 'ў'],
  ["g'", 'ғ'],
  ['sh', 'ш'],
  ['ch', 'ч'],
  ['ya', 'я'],
  ['yo', 'ё'],
  ['yu', 'ю'],
  ['ts', 'ц'],
];

const LATIN_SINGLES: Readonly<Record<string, string>> = {
  a: 'а',
  b: 'б',
  d: 'д',
  e: 'е',
  f: 'ф',
  g: 'г',
  h: 'ҳ',
  i: 'и',
  j: 'ж',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  o: 'о',
  p: 'п',
  q: 'қ',
  r: 'р',
  s: 'с',
  t: 'т',
  u: 'у',
  v: 'в',
  x: 'х',
  y: 'й',
  z: 'з',
};

/** Kirill → lotin. Ko'p harf bir necha lotin harfiga o'tadi. */
const CYRILLIC_MAP: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ғ: "g'",
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  қ: 'q',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  ў: "o'",
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ҳ: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ь: '',
  ы: 'i',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/** Matnda kirill harfi bormi. */
export function hasCyrillic(value: string): boolean {
  return /[Ѐ-ӿ]/.test(value);
}

/** Matnda lotin harfi bormi. */
export function hasLatin(value: string): boolean {
  return /[a-z]/i.test(value);
}

/** Lotin → kirill (kichik harflarda ishlaydi). */
export function latinToCyrillic(value: string): string {
  let result = value.toLowerCase();
  for (const [from, to] of LATIN_DIGRAPHS) {
    result = result.split(from).join(to);
  }
  return [...result].map((char) => LATIN_SINGLES[char] ?? char).join('');
}

/** Kirill → lotin. */
export function cyrillicToLatin(value: string): string {
  return [...value.toLowerCase()].map((char) => CYRILLIC_MAP[char] ?? char).join('');
}

/**
 * So'rovning ikkinchi yozuvdagi variantini qaytaradi.
 *
 * Aralash matnda (masalan "oila ва bolalar") o'girish ishonchsiz,
 * shuning uchun `null` — bitta variant bilan qidiriladi.
 */
export function transliterate(value: string): string | null {
  const latin = hasLatin(value);
  const cyrillic = hasCyrillic(value);
  if (latin === cyrillic) {
    return null;
  }
  return latin ? latinToCyrillic(value) : cyrillicToLatin(value);
}
