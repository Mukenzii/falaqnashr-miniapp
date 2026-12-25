import { FOLD_FROM, FOLD_TO, foldText } from './search-fold';
import { buildVariants, normalizeText } from './search-query';
import { DEFAULT_SEARCH_RULES, SearchRules } from './search-settings.service';

const rules = (over: Partial<SearchRules> = {}): SearchRules => ({
  ...DEFAULT_SEARCH_RULES,
  ...over,
});

/**
 * Postgres `translate()` ning aynan semantikasi: `from` dagi i-belgi
 * `to` dagi i-belgiga almashadi, `to` tugagandan keyingi belgilar
 * **o'chiriladi**.
 */
function pgTranslate(value: string, from: string, to: string): string {
  let result = '';
  for (const char of value) {
    const index = from.indexOf(char);
    if (index === -1) {
      result += char;
    } else if (index < to.length) {
      result += to[index];
    }
  }
  return result;
}

/**
 * `normalizedSql` qaytaradigan ifodaning TS dagi aynan ekvivalenti:
 * admin juftliklari → `lower()` → `translate(FOLD_FROM, FOLD_TO)`.
 *
 * Bazasiz test shuning uchun ham ma'noli: so'rov tomoni bilan ustun
 * tomoni **bir xil** natija berishini tekshiradi. Ular ajralib ketsa
 * qidiruv jimgina 0 natija qaytarardi.
 */
function storedKey(text: string, searchRules: SearchRules): string {
  return pgTranslate(normalizeText(text, searchRules), FOLD_FROM, FOLD_TO);
}

/** So'rov bazadagi matnni topadimi (`LIKE %variant%` ning ekvivalenti). */
function finds(query: string, text: string, searchRules = rules()): boolean {
  const key = storedKey(text, searchRules);
  return buildVariants(query, searchRules).some((variant) => key.includes(variant));
}

describe('foldText', () => {
  it('apostrof butunlay tushadi', () => {
    expect(foldText("o'tkan")).toBe('otkan');
    expect(foldText("g'ulom")).toBe('gulom');
  });

  it('kirillda rus klaviaturasidagi harflarga keladi', () => {
    expect(foldText('меҳробдан')).toBe('мехробдан');
    expect(foldText('қодирий')).toBe('кодирий');
    expect(foldText('ғалаба')).toBe('галаба');
    expect(foldText('ўтган')).toBe('утган');
  });

  // Kirill foldingi `ҳ/х` va `қ/к` farqini yo'qotadi, shuning uchun
  // transliteratsiya natijasi mos tushishi uchun lotin tomoni ham
  // birlashtiriladi.
  it('lotinda kirill foldingiga mos juftliklar bor', () => {
    expect(foldText('mexrobdan')).toBe(foldText('mehrobdan'));
    expect(foldText('qodiriy')).toBe(foldText('kodiriy'));
  });

  /**
   * Eng muhim invariant: `foldText` (so'rov tomoni) va
   * `translate(FOLD_FROM, FOLD_TO)` (ustun tomoni) bir xil ishlashi
   * shart. `FOLD_PAIRS` ga o'chiriladigan juftlik qo'shilib, u
   * `FOLD_FROM` oxirida turmasa, `translate` boshqa belgini
   * o'chirardi va bu test yiqiladi.
   */
  it('Postgres `translate()` bilan bir xil natija beradi', () => {
    const samples = [
      "o'tkan kunlar",
      'меҳробдан чаён',
      'қодирий ғафур ўғли',
      'mexrobdan qodiriy',
      'ЖУМА 2024 — oila, bolalar!',
      '',
    ];

    for (const sample of samples) {
      expect(foldText(sample)).toBe(pgTranslate(sample, FOLD_FROM, FOLD_TO));
    }
  });
});

/**
 * Mobil hisoboti (2026-11-05) §1.2 jadvali — har bir qatori alohida
 * holat sifatida. Chap tomonda — foydalanuvchi so'rovi, o'ngda —
 * bazadagi matn.
 */
describe('qidiruv normalizatsiyasi — mobil §1.2 jadvali', () => {
  it.each([
    // [so'rov, bazadagi matn]
    ["o'tkan", "O'tkan kunlar"],
    ['otkan', "O'tkan kunlar"],
    ['oʻtkan', "O'tkan kunlar"],
    ['меҳробдан', 'Mehrobdan chayon'],
    ['Мехробдан', 'Mehrobdan chayon'],
    ['Қодирий', 'Abdulla Qodiriy'],
    ['кодирий', 'Abdulla Qodiriy'],
    ["g'ulom", "G'ulom Karimov"],
    ['gulom', "G'ulom Karimov"],
  ])('"%s" → "%s" topiladi', (query, text) => {
    expect(finds(query, text)).toBe(true);
  });

  // Kirill sarlavha (`uz-Cyrl`) rus klaviaturasida yozilganda ham
  // topilsin: `ў` foldingi ikkala tomonga ham qo'llanadi.
  it('rus klaviaturasida yozilgan so‘rov kirill sarlavhani topadi', () => {
    expect(finds('Утган', 'Ўтган кунлар')).toBe(true);
  });

  // Folding qidiruvni "hamma narsa topiladi" ga aylantirmasligi kerak.
  it('aloqasiz so‘rov baribir topilmaydi', () => {
    expect(finds('mushuk', "O'tkan kunlar")).toBe(false);
    expect(finds('otkan', 'Mehrobdan chayon')).toBe(false);
  });

  // `latinCyrillic` o'chiq bo'lsa ham folding ishlaydi: u sozlama
  // emas, normalizatorning o'zgarmas qismi.
  it('latinCyrillic o‘chiq bo‘lsa ham apostrof foldingi ishlaydi', () => {
    const off = rules({ latinCyrillic: false });

    expect(finds('otkan', "O'tkan kunlar", off)).toBe(true);
    expect(finds('меҳробдан', 'Mehrobdan chayon', off)).toBe(false);
  });
});
