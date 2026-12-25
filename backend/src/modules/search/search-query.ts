import { CONTENT_LOCALES } from '@common/localization';
import { FOLD_FROM, FOLD_TO, foldText } from './search-fold';
import { SearchRules } from './search-settings.service';
import { transliterate } from './transliterate';

/** Bitta so'rov uchun qancha variant qidirilishi mumkin. */
const MAX_VARIANTS = 8;

/**
 * So'rovni normallashtiradi: belgilar almashtiriladi va kichik harfga
 * o'tkaziladi.
 *
 * Xuddi shu almashtirish **indekslangan matnga ham** qo'llanadi
 * (`normalizedSql`), aks holda `Qulogʻim` so'rovi `Qulog'im` sarlavhani
 * topmasdi (BACKEND_API.md §3.22).
 *
 * Folding (`search-fold.ts`) bu yerda **qo'llanmaydi**: natija qidiruv
 * jurnaliga (`search-log.service.ts`) ham tushadi va admin "ommabop
 * so'rovlar" ro'yxatida `tarix` o'rniga `tarih` ko'rinardi. Solishtirish
 * uchun esa `buildVariants` ishlatiladi — u foldingni o'zi qo'llaydi.
 */
export function normalizeQuery(value: string, rules: SearchRules): string {
  return normalizeText(value, rules).trim();
}

/**
 * Matnni normallashtiradi, lekin **kesmaydi**.
 *
 * Indekslangan matn uchun aynan shu ishlatiladi: `trim()` uzunlikni
 * o'zgartiradi va moslik oraliqlari asl matnga nisbatan siljib
 * ketardi (tavsifi `\n` bilan tugagan kitobda ajratib ko'rsatish
 * butunlay yo'qolardi). SQL tomonidagi `normalizedSql` ham kesmaydi.
 */
export function normalizeText(value: string, rules: SearchRules): string {
  let result = value;
  for (const { from, to } of rules.pairs) {
    result = result.split(from).join(to);
  }
  return result.toLowerCase();
}

/**
 * Qidiriladigan variantlar: normallashtirilgan so'rov + boshqa yozuv
 * + sinonimlar.
 *
 * Sinonim guruhi so'rov ichida uchrasa, o'sha so'z guruhning boshqa
 * so'zlariga almashtirilgan variantlar qo'shiladi ("hadis" ↔ "xadis").
 *
 * Folding (`foldText`) **eng oxirida** qo'llanadi, chunki undan oldin
 * transliteratsiya bajarilishi kerak: `ў→у` foldingi `Ўтган` ni
 * `Утган` ga aylantiradi va `CYRILLIC_MAP` uni `utgan` deb o'girardi —
 * `O'tkan kunlar` esa `otkan` bo'lib, moslik yo'qolardi. Tartib
 * teskari bo'lsa (avval fold, keyin translit) mobil hisobotdagi
 * `Ўтган` → "O'tkan kunlar" holati ishlamay qolardi.
 *
 * Folding variantlarni **birlashtirib** ham yuboradi (`q→k` dan keyin
 * "qodiriy" va "kodiriy" bir xil), shuning uchun takrorlar
 * `MAX_VARIANTS` ni yemasligi uchun chegara foldingdan keyin
 * qo'llanadi.
 */
export function buildVariants(query: string, rules: SearchRules): string[] {
  const base = normalizeQuery(query, rules);
  if (!base) {
    return [];
  }

  const variants = new Set<string>([base]);

  // Asosiy so'rovning ikkinchi yozuvi **birinchi** qo'shiladi: variant
  // chegarasi sinonimlar bilan to'lib ketsa ham, kirillda yozgan
  // foydalanuvchi lotindagi kitobni topa olsin.
  const baseOther = rules.latinCyrillic ? transliterate(base) : null;
  if (baseOther) {
    variants.add(baseOther);
  }

  for (const group of rules.synonyms) {
    const normalized = group.map((term) => normalizeQuery(term, rules));
    for (const term of normalized) {
      if (!term || !base.includes(term)) {
        continue;
      }
      for (const other of normalized) {
        if (other && other !== term) {
          variants.add(base.split(term).join(other));
        }
      }
    }
  }

  if (rules.latinCyrillic) {
    // Transliteratsiya sinonimlardan **keyin**: har variantning
    // ikkinchi yozuvi ham qidirilsin.
    for (const variant of [...variants]) {
      const other = transliterate(variant);
      if (other) {
        variants.add(other);
      }
    }
  }

  const folded = new Set<string>();
  for (const variant of variants) {
    const value = foldText(variant).trim();
    if (value) {
      folded.add(value);
    }
  }

  return [...folded].slice(0, MAX_VARIANTS);
}

/**
 * So'rov mazmunli, lekin normalizatsiyadan keyin **hech narsa
 * qolmadimi**.
 *
 * `'` yoki `ʻ` dan iborat so'rov admin juftliklaridan keyin bitta
 * apostrofga keladi, folding esa uni butunlay o'chiradi — ya'ni
 * `buildVariants` bo'sh ro'yxat qaytaradi. Chaqiruvchi buni "qidiruv
 * yo'q" deb talqin qilsa, `WHERE` sharti umuman qo'shilmay **butun
 * katalog** "natija" bo'lib qaytardi. Aynan shu hodisa
 * `search/dto/search.dto.ts` da `@IsNotEmpty()` bilan yopilgan deb
 * o'ylangan, lekin `IsNotEmpty` apostrofni bo'sh deb hisoblamaydi.
 *
 * Faqat bo'shliqdan iborat so'rov bunga **kirmaydi**: u ilgaridan
 * shartsiz o'tadi va v1 shartnomasi o'zgarmasligi kerak.
 */
export function isUnmatchableQuery(query: string, variants: string[]): boolean {
  return !variants.length && !!query.trim();
}

/**
 * Ko'p tilli (`jsonb`) ustunni so'rov bilan bir xil normallashtiradigan
 * SQL ifodasi.
 *
 * **Faqat qiymatlar** olinadi, butun jsonb matnga aylantirilmaydi:
 * `CAST(title AS text)` natijasi `{"uz": "..."}` ko'rinishida bo'lib,
 * **kalitlar ham** qidiruvga tushardi — `search=uz` butun katalogni
 * qaytarardi (jonli tasdiqlandi).
 *
 * Tartib so'rovdagi bilan bir xil: avval almashtirish, keyin kichik
 * harf (content.md §3). Teskari bo'lsa, admin katta harfli juftlik
 * qo'shganda (`Ё`→`Е`) ustun tomonida almashtirish hech qachon
 * ishlamasdi.
 *
 * Admin juftliklari uchun `replace()` zanjiri ishlatiladi,
 * `translate()` emas: oxirgisi faqat bir belgili juftlik uchun, sozlama
 * esa ko'p belgili `from` ga ruxsat beradi. Almashtiriladigan belgilar
 * sozlamadan keladi va **parametr** sifatida uzatiladi.
 *
 * Oxirida o'zgarmas folding (`FOLD_FROM`/`FOLD_TO`) turadi — u
 * `buildVariants` qaytargan variantlar bilan bir xil bo'lishi shart,
 * aks holda hech qanday moslik topilmasdi.
 */
export function normalizedSql(
  column: string,
  rules: SearchRules,
  params: Record<string, unknown>,
  prefix: string,
): string {
  const values = CONTENT_LOCALES.map((locale) => `${column}->>'${locale}'`).join(", ' ', ");
  let expression = `concat_ws(' ', ${values})`;

  rules.pairs.forEach(({ from, to }, index) => {
    const fromKey = `${prefix}_f${index}`;
    const toKey = `${prefix}_t${index}`;
    params[fromKey] = from;
    params[toKey] = to;
    expression = `replace(${expression}, :${fromKey}, :${toKey})`;
  });

  // Folding `lower()` dan **keyin**: `FOLD_FROM` da faqat kichik
  // harflar bor. `translate()` bitta chaqiruvda hammasini bajaradi —
  // `replace()` zanjiri bu yerda 7 qavat qo'shardi.
  params[`${prefix}_ff`] = FOLD_FROM;
  params[`${prefix}_ft`] = FOLD_TO;
  return `translate(lower(${expression}), :${prefix}_ff, :${prefix}_ft)`;
}

/** `%` va `_` ni ekranlaydi — so'rovdagi belgi shablonga aylanmasin. */
export function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
