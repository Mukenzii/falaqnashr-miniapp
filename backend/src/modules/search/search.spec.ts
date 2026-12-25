import { FOLD_FROM, FOLD_TO } from './search-fold';
import {
  buildVariants,
  isUnmatchableQuery,
  likePattern,
  normalizeQuery,
  normalizedSql,
} from './search-query';
import { DEFAULT_SEARCH_RULES, parseRules, SearchRules } from './search-settings.service';
import { cyrillicToLatin, hasCyrillic, latinToCyrillic, transliterate } from './transliterate';

const rules = (over: Partial<SearchRules> = {}): SearchRules => ({
  ...DEFAULT_SEARCH_RULES,
  ...over,
});

describe('transliteratsiya', () => {
  // Ikki harfli birikmalar birinchi qo'llanmasa, "sh" "с"+"ҳ" bo'lardi.
  it.each([
    ['sharq', 'шарқ'],
    ['chiroq', 'чироқ'],
    ["o'tkan", 'ўткан'],
    ["g'alaba", 'ғалаба'],
    ['yoshlik', 'ёшлик'],
  ])('lotin "%s" → kirill "%s"', (latin, cyrillic) => {
    expect(latinToCyrillic(latin)).toBe(cyrillic);
  });

  it.each([
    ['ўткан', "o'tkan"],
    ['шарқ', 'sharq'],
    ['чироқ', 'chiroq'],
  ])('kirill "%s" → lotin "%s"', (cyrillic, latin) => {
    expect(cyrillicToLatin(cyrillic)).toBe(latin);
  });

  it('kirillni aniqlaydi', () => {
    expect(hasCyrillic('Ўтган')).toBe(true);
    expect(hasCyrillic('Otgan')).toBe(false);
  });

  it('lotin so‘rov kirill variantini beradi', () => {
    expect(transliterate('sharq')).toBe('шарқ');
  });

  it('kirill so‘rov lotin variantini beradi', () => {
    expect(transliterate('шарқ')).toBe('sharq');
  });

  // Aralash matnda o'girish ishonchsiz — bitta variant bilan qidiriladi.
  it('aralash matnda variant yo‘q', () => {
    expect(transliterate('oila ва bolalar')).toBeNull();
  });

  it('raqam va belgida variant yo‘q', () => {
    expect(transliterate('2024')).toBeNull();
  });
});

describe('normalizeQuery', () => {
  // iOS klaviaturasi `’` yozadi: `Qulogʻim` → 0 natija edi.
  it.each(['Qulogʻim', 'Qulog’im', 'Qulog‘im', 'Qulogʼim', 'Qulog`im'])(
    '"%s" bitta shaklga keladi',
    (input) => {
      expect(normalizeQuery(input, rules())).toBe("qulog'im");
    },
  );

  it('bo‘shliqlar kesiladi', () => {
    expect(normalizeQuery('  Oila  ', rules())).toBe('oila');
  });
});

describe('buildVariants', () => {
  it('bo‘sh so‘rovda variant yo‘q', () => {
    expect(buildVariants('   ', rules())).toEqual([]);
  });

  // Natija folding'dan keyin: `q→k` va `қ→к` (mobil §1.2).
  it('transliteratsiya varianti qo‘shiladi', () => {
    expect(buildVariants('sharq', rules())).toEqual(['shark', 'шарк']);
  });

  it('latinCyrillic o‘chiq bo‘lsa qo‘shilmaydi', () => {
    expect(buildVariants('sharq', rules({ latinCyrillic: false }))).toEqual(['shark']);
  });

  // Guruhdagi bir so'z uchrasa qolgani ham qidiriladi.
  it('sinonim varianti qo‘shiladi', () => {
    const result = buildVariants('kitob olami', rules({ synonyms: [['kitob', 'asar']] }));

    expect(result).toContain('kitob olami');
    expect(result).toContain('asar olami');
  });

  it('mos kelmagan sinonim guruhi e’tiborsiz', () => {
    expect(buildVariants('oila', rules({ synonyms: [['kitob', 'asar']] }))).toEqual([
      'oila',
      'оила',
    ]);
  });

  // Har variantning ikkinchi yozuvi ham qidirilsin.
  it('sinonim varianti ham transliteratsiya qilinadi', () => {
    const result = buildVariants('kitob', rules({ synonyms: [['kitob', 'asar']] }));

    expect(result).toContain('asar');
    expect(result).toContain('китоб');
  });

  /**
   * Folding `h`/`x` farqini yo'qotadi, ya'ni "hadis" ↔ "xadis"
   * guruhi endi **keraksiz** — ikki variant bitta satrga keladi va
   * takror sifatida tushadi. Admin eski guruhni qoldirsa ham qidiruv
   * buzilmaydi, shunchaki variant budjeti bekorga ketmaydi.
   */
  it('folding birlashtirgan sinonim takrorlanmaydi', () => {
    const result = buildVariants('hadis', rules({ synonyms: [['hadis', 'xadis']] }));

    expect(result).toEqual(['hadis', 'хадис']);
  });

  it('variantlar soni cheklanadi', () => {
    const synonyms = [['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']];
    expect(buildVariants('a', rules({ synonyms })).length).toBeLessThanOrEqual(8);
  });
});

describe('isUnmatchableQuery', () => {
  // `'` folding'da butunlay tushadi, ya'ni variant qolmaydi. Shart
  // tashlab ketilsa butun katalog "natija" bo'lib qaytardi.
  it.each(["'", '’', "'''", 'ʻ'])('"%s" — mazmunli, lekin variantsiz', (query) => {
    expect(buildVariants(query, rules())).toEqual([]);
    expect(isUnmatchableQuery(query, [])).toBe(true);
  });

  // Bo'shliqli so'rov ilgaridan shartsiz o'tadi (v1 shartnomasi).
  it.each(['', '   ', '\n'])('"%s" — bo‘sh so‘rov, shart qo‘shilmaydi', (query) => {
    expect(isUnmatchableQuery(query, [])).toBe(false);
  });

  it('variant bo‘lsa har doim false', () => {
    expect(isUnmatchableQuery('oila', ['oila'])).toBe(false);
  });
});

describe('normalizedSql', () => {
  it('har juftlik uchun replace qo‘shiladi', () => {
    const params: Record<string, unknown> = {};
    const sql = normalizedSql(
      'book.title',
      rules({ pairs: [{ from: '’', to: "'" }] }),
      params,
      'x',
    );

    expect(sql).toContain('replace(');
    expect(sql).toContain(':x_f0');
    // `_ff`/`_ft` — o'zgarmas folding (`search-fold.ts`), u admin
    // juftliklaridan keyin `translate()` bilan qo'llanadi.
    expect(params).toEqual({ x_f0: '’', x_t0: "'", x_ff: FOLD_FROM, x_ft: FOLD_TO });
  });

  // `CAST(title AS text)` natijasi `{"uz": "..."}` bo'lib, KALITLAR
  // ham qidiruvga tushardi: `search=uz` butun katalogni qaytarardi.
  it('faqat tillar qiymati olinadi, kalitlar emas', () => {
    const sql = normalizedSql('book.title', rules({ pairs: [] }), {}, 'x');

    expect(sql).toContain("book.title->>'uz'");
    expect(sql).toContain("book.title->>'ru'");
    expect(sql).not.toContain('CAST');
  });

  // So'rov tomonida avval almashtirish, keyin kichik harf. Teskari
  // bo'lsa, katta harfli juftlik (`Ё`→`Е`) ustun tomonida hech qachon
  // ishlamasdi.
  it('avval almashtirish, keyin kichik harf', () => {
    const sql = normalizedSql('book.title', rules({ pairs: [{ from: 'Ё', to: 'Е' }] }), {}, 'x');

    // Folding esa eng tashqarida: `FOLD_FROM` da faqat kichik harflar.
    expect(sql.startsWith('translate(lower(replace(')).toBe(true);
  });

  // Belgilar SQL'ga qo'shib yozilmaydi — parametr sifatida ketadi.
  it('belgilar SQL matniga tushmaydi', () => {
    const params: Record<string, unknown> = {};
    const sql = normalizedSql(
      'a.name',
      rules({ pairs: [{ from: "';DROP", to: 'x' }] }),
      params,
      'y',
    );

    expect(sql).not.toContain('DROP');
    expect(params.y_f0).toBe("';DROP");
  });
});

describe('likePattern', () => {
  it('foiz va pastki chiziq ekranlanadi', () => {
    expect(likePattern('50%_x')).toBe('%50\\%\\_x%');
  });
});

describe('parseRules', () => {
  it('sozlama yo‘q bo‘lsa standart', () => {
    expect(parseRules(null)).toEqual(DEFAULT_SEARCH_RULES);
  });

  // Qiymat so'zma-so'z saqlanadi (D4): adminning bitta xato yozuvi
  // butun qidiruvni ishdan chiqarmasin.
  it('yaroqsiz shakl standart bilan almashadi', () => {
    expect(parseRules({ normalization: 'x', synonyms: 'y' } as never)).toEqual(
      DEFAULT_SEARCH_RULES,
    );
  });

  it('juftliklar o‘qiladi', () => {
    const parsed = parseRules({ normalization: { pairs: [{ from: 'ʻ', to: "'" }] } });

    expect(parsed.pairs).toEqual([{ from: 'ʻ', to: "'" }]);
  });

  // Bo'sh ro'yxat ko'pincha "sozlanmagan" degani, ongli tanlov emas.
  it('bo‘sh juftliklar ro‘yxatida standart qoladi', () => {
    expect(parseRules({ normalization: { pairs: [] } }).pairs).toEqual(DEFAULT_SEARCH_RULES.pairs);
  });

  it('bitta so‘zli sinonim guruhi tashlanadi', () => {
    const parsed = parseRules({ synonyms: [{ terms: ['hadis'] }, { terms: ['oila', 'oilaviy'] }] });

    expect(parsed.synonyms).toEqual([['oila', 'oilaviy']]);
  });

  it('latinCyrillic o‘qiladi', () => {
    expect(parseRules({ normalization: { latinCyrillic: false } }).latinCyrillic).toBe(false);
  });
});
