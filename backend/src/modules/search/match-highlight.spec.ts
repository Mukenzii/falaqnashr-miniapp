import { findMatch, MatchField } from './match-highlight';
import { DEFAULT_SEARCH_RULES, SearchRules } from './search-settings.service';

const rules = (over: Partial<SearchRules> = {}): SearchRules => ({
  ...DEFAULT_SEARCH_RULES,
  ...over,
});

describe('findMatch', () => {
  const title = { uz: 'Binafsha shuʼlasi 1' };
  const description = { uz: 'Bu yerda binafsha gul haqida yozilgan matn davom etadi' };

  it('nomdagi moslik topiladi (hujjatdagi misol)', () => {
    const match = findMatch(title, description, ['binaf'], rules(), 'uz');

    expect(match).toEqual({ field: MatchField.TITLE, snippet: null, ranges: [[0, 5]] });
  });

  // Ilova "Tavsifda: «…»" yozuvini faqat ikkinchi holatda ko'rsatadi.
  it('nom ustun turadi', () => {
    const match = findMatch({ uz: 'gul' }, { uz: 'gul gul' }, ['gul'], rules(), 'uz');

    expect(match?.field).toBe(MatchField.TITLE);
  });

  it('tavsifdagi moslik parcha bilan qaytadi', () => {
    const match = findMatch(title, description, ['yozilgan'], rules(), 'uz');

    expect(match?.field).toBe(MatchField.DESCRIPTION);
    expect(match?.snippet).toContain('yozilgan');
    // Oraliqlar parcha boshiga nisbatan.
    const [start, end] = match!.ranges[0];
    expect(match!.snippet!.slice(start, end)).toBe('yozilgan');
  });

  it('bir nechta moslik qaytadi', () => {
    const match = findMatch({ uz: 'gul va gul' }, null, ['gul'], rules(), 'uz');

    expect(match?.ranges).toEqual([
      [0, 3],
      [7, 10],
    ]);
  });

  it('moslik yo‘q bo‘lsa null', () => {
    expect(findMatch(title, description, ['mushuk'], rules(), 'uz')).toBeNull();
  });

  it('bo‘sh matnda yiqilmaydi', () => {
    expect(findMatch(null, null, ['a'], rules(), 'uz')).toBeNull();
  });

  // Apostrof folding'da **butunlay tushadi** va `q→k` qo'llanadi
  // (`kulogim`, 7 belgi), oraliq esa asl sarlavhaga nisbatan — 8 belgi.
  it('apostrof varianti orqali topilganda oraliq to‘g‘ri', () => {
    const match = findMatch({ uz: 'Qulogʻim ostida' }, null, ['kulogim'], rules(), 'uz');

    expect(match?.ranges).toEqual([[0, 8]]);
  });

  // Ko'p belgili `from` ni belgi-ba-belgi xarita qo'llamaydi, ya'ni
  // variant indekslangan matnda topilmaydi: kitob ro'yxatda chiqadi
  // (SQL tomoni zanjirni qo'llaydi), ajratib ko'rsatish esa bo'lmaydi.
  it('ko‘p belgili juftlikda moslik belgilanmaydi', () => {
    const match = findMatch(
      { uz: 'aXXb' },
      null,
      ['ab'],
      rules({ pairs: [{ from: 'XX', to: '' }] }),
      'uz',
    );

    expect(match).toBeNull();
  });

  // `normalizeQuery` matnni kesadi: agar indekslangan matn ham shu
  // bilan normallashtirilsa, bo'shliq bilan tugagan tavsifda
  // ajratib ko'rsatish butunlay yo'qolardi.
  it('tavsif \\n bilan tugasa ham moslik topiladi', () => {
    const match = findMatch(
      { uz: 'Sarlavha' },
      { uz: 'Bu yerda binafsha gul haqida yozilgan matn\n' },
      ['binafsha'],
      rules(),
      'uz',
    );

    expect(match?.field).toBe(MatchField.DESCRIPTION);
  });

  // Aks holda nomdagi moslik tavsifga yozilib, ilova "Tavsifda: «…»"
  // deb noto'g'ri ko'rsatardi.
  it('nom bo‘shliq bilan tugasa ham nomga yoziladi', () => {
    const match = findMatch(
      { uz: 'Binafsha shulasi ' },
      { uz: 'binafsha gul' },
      ['binafsha'],
      rules(),
      'uz',
    );

    expect(match?.field).toBe(MatchField.TITLE);
    expect(match?.ranges).toEqual([[0, 8]]);
  });

  it('so‘ralgan til olinadi, bo‘lmasa uz', () => {
    const value = { uz: 'uzbek matn', ru: 'русский текст' };

    expect(findMatch(value, null, ['русский'], rules(), 'ru')?.field).toBe(MatchField.TITLE);
    expect(findMatch(value, null, ['uzbek'], rules(), 'en')?.field).toBe(MatchField.TITLE);
  });
});
/**
 * `ranges` **faqat so'ralgan tildagi** sarlavhadan (B4 so'rovi,
 * 2026-11-05).
 *
 * Nega: oraliqlar belgilar indeksi, ilova esa sarlavhani o'z
 * lokalizatsiyasi bilan chizadi. Boshqa tildagi matndan olingan
 * indeks boshqa harflarni ajratib ko'rsatardi.
 */
describe('findMatch — `ranges` va til', () => {
  const title = { uz: 'Binafsha shulasi', ru: 'Сияние фиалки' };

  it("so'ralgan tilda topilsa oraliqlar beriladi", () => {
    const match = findMatch(title, null, ['binafsha'], rules(), 'uz');

    expect(match).toEqual({ field: MatchField.TITLE, snippet: null, ranges: [[0, 8]] });
  });

  it("boshqa tilda topilsa `field: TITLE`, lekin oraliq bo'sh", () => {
    // `?lang=ru`: lotin so'rov ruscha sarlavhada yo'q, o'zbekchada
    // bor. Ilgari o'zbekcha indeks qaytar va kirill sarlavhada
    // noto'g'ri joy ajratilardi.
    const match = findMatch(title, null, ['binafsha'], rules(), 'ru');

    expect(match).toEqual({ field: MatchField.TITLE, snippet: null, ranges: [] });
  });

  it("so'ralgan til yo'q bo'lsa ham oraliq bo'sh", () => {
    const match = findMatch({ uz: 'Binafsha shulasi' }, null, ['binafsha'], rules(), 'en');

    expect(match?.field).toBe(MatchField.TITLE);
    expect(match?.ranges).toEqual([]);
  });

  /**
   * Folding apostrofni **o'chiradi**, ya'ni normallashtirilgan matn
   * asl matndan qisqa. Oraliqlar baribir **asl** sarlavhadagi o'rinni
   * ko'rsatishi kerak — ilova aynan asl matnni chizadi (mobil
   * hisoboti §1.2 oxirgi talabi).
   */
  describe('oraliqlar asl matndagi o‘ringa qaytariladi', () => {
    it('apostrofsiz so‘rov apostrofli sarlavhada', () => {
      const title = "O'tkan kunlar";
      const match = findMatch({ uz: title }, null, ['otkan'], rules(), 'uz');

      expect(match?.ranges).toEqual([[0, 6]]);
      // Asl matndan kesib olinganda aynan o'sha so'z chiqadi.
      const [start, end] = match!.ranges[0];
      expect(title.slice(start, end)).toBe("O'tkan");
    });

    it('moslik matn o‘rtasida bo‘lganda ham', () => {
      const title = "Yangi o'tkan kunlar";
      const match = findMatch({ uz: title }, null, ['otkan'], rules(), 'uz');

      const [start, end] = match!.ranges[0];
      expect(title.slice(start, end)).toBe("o'tkan");
    });

    it('bir nechta apostrofdan keyin ham siljimaydi', () => {
      const title = "G'ulom o'tkan kunlar";
      const match = findMatch({ uz: title }, null, ['otkan'], rules(), 'uz');

      const [start, end] = match!.ranges[0];
      expect(title.slice(start, end)).toBe("o'tkan");
    });

    it('kirill foldingida ham asl harf ajratiladi', () => {
      const title = 'Меҳробдан чаён';
      const match = findMatch({ uz: title }, null, ['мехробдан'], rules(), 'uz');

      const [start, end] = match!.ranges[0];
      expect(title.slice(start, end)).toBe('Меҳробдан');
    });

    it('tavsifdagi parchada ham asl matnga mos', () => {
      const description = 'Kitob qulogʻim ostida degan ibora bilan boshlanadi va davom etadi';
      const match = findMatch({ uz: 'Sarlavha' }, { uz: description }, ['kulogim'], rules(), 'uz');

      expect(match?.field).toBe(MatchField.DESCRIPTION);
      const [start, end] = match!.ranges[0];
      expect(match!.snippet!.slice(start, end)).toBe('qulogʻim');
    });
  });

  it('tavsifdagi moslikda oraliqlar parchaga nisbatan qoladi', () => {
    // Tavsifda `snippet` serverdan boradi, ya'ni fallback xavfsiz.
    const match = findMatch(
      { uz: 'Sarlavha' },
      { uz: 'Kitob binafsha gullar haqida' },
      ['binafsha'],
      rules(),
      'ru',
    );

    expect(match?.field).toBe(MatchField.DESCRIPTION);
    expect(match?.snippet).toContain('binafsha');
    expect(match?.ranges.length).toBe(1);
  });

  it("moslik umuman bo'lmasa `null`", () => {
    expect(findMatch(title, null, ['yoq'], rules(), 'uz')).toBeNull();
  });
});
