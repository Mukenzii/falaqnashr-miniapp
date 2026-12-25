import {
  DEFAULT_LEVELS,
  earnedLevel,
  levelProgress,
  parseLevelRules,
  resolveLevel,
} from './level-rules';

describe('parseLevelRules', () => {
  const valid = [
    { number: 1, code: 'A', name: { uz: 'A' }, minAcorns: 0 },
    { number: 2, code: 'B', name: { uz: 'B' }, minAcorns: 100 },
  ];

  it('sozlama yozilmagan bo‘lsa standart narvon, buzuq belgisisiz', () => {
    expect(parseLevelRules(undefined)).toEqual({ levels: DEFAULT_LEVELS, broken: false });
  });

  it('to‘g‘ri narvonni qabul qiladi', () => {
    const { levels, broken } = parseLevelRules(valid);
    expect(broken).toBe(false);
    expect(levels.map((level) => level.code)).toEqual(['A', 'B']);
  });

  it.each([
    ['bo‘sh massiv', []],
    ['massiv emas', { number: 1 }],
    ['birinchi pog‘ona 0 emas', [{ ...valid[0], minAcorns: 50 }]],
    ['chegara o‘smaydi', [valid[0], { ...valid[1], minAcorns: 0 }]],
    ['raqam tartibi buzuq', [valid[0], { ...valid[1], number: 5 }]],
    ['nom yo‘q', [valid[0], { ...valid[1], name: {} }]],
  ])('%s — butunlay rad etiladi', (_name, raw) => {
    const { levels, broken } = parseLevelRules(raw);
    expect(broken).toBe(true);
    expect(levels).toEqual(DEFAULT_LEVELS);
  });

  it('bitta yaroqsiz pog‘ona qolganlarini ham bekor qiladi', () => {
    // Narvonning bir pog‘onasini tashlab yuborish foydalanuvchini
    // jimgina boshqa darajaga ko‘chirardi.
    const { levels } = parseLevelRules([valid[0], { code: 'B' }, valid[1]]);
    expect(levels).toEqual(DEFAULT_LEVELS);
  });
});

describe('resolveLevel', () => {
  it('dizayndagi misol: 1240 yong‘oq → 2-daraja, 260 qoldi, 0.83', () => {
    const view = resolveLevel(1240, DEFAULT_LEVELS);
    expect(view.number).toBe(2);
    expect(view.code).toBe('KITOBXON');
    expect(view.nextLevel?.minAcorns).toBe(1500);
    expect(view.acornsToNext).toBe(260);
    expect(view.progress).toBe(0.83);
  });

  it('nol yong‘oqda ham daraja bor', () => {
    expect(resolveLevel(0, DEFAULT_LEVELS).number).toBe(1);
  });

  it('chegaraga aniq teng qiymat keyingi darajani beradi', () => {
    expect(resolveLevel(300, DEFAULT_LEVELS).number).toBe(2);
  });

  it('oxirgi darajada keyingisi yo‘q', () => {
    const view = resolveLevel(999_999, DEFAULT_LEVELS);
    expect(view.number).toBe(5);
    expect(view.nextLevel).toBeNull();
    expect(view.acornsToNext).toBeNull();
    expect(view.progress).toBe(1);
  });

  it('manfiy yig‘indi (admin tuzatishi) birinchi darajada qoladi', () => {
    const view = resolveLevel(-50, DEFAULT_LEVELS);
    expect(view.number).toBe(1);
    expect(view.progress).toBe(0);
  });
});

describe('levelProgress', () => {
  const codes = (crossed: { code: string }[]) => crossed.map((level) => level.code);

  it('yangi ochilgan pog‘onani qaytaradi', () => {
    const { crossed, granted } = levelProgress('HAVASKOR', 300, DEFAULT_LEVELS);
    expect(codes(crossed)).toEqual(['KITOBXON']);
    expect(granted?.code).toBe('KITOBXON');
  });

  it('bir hodisada bir nechta daraja oshsa hammasi qaytadi', () => {
    // Admin katta tuzatish kiritdi — har daraja uchun alohida bayram.
    const { crossed, granted } = levelProgress('HAVASKOR', 3000, DEFAULT_LEVELS);
    expect(codes(crossed)).toEqual(['KITOBXON', 'BILIMDON', 'DONISHMAND']);
    expect(granted?.code).toBe('DONISHMAND');
  });

  it('chegaraga yetmasa o‘zgarish yo‘q', () => {
    expect(levelProgress('HAVASKOR', 299, DEFAULT_LEVELS)).toEqual({
      crossed: [],
      granted: null,
    });
  });

  it('yong‘oq kamaysa daraja pasaymaydi va bayram bo‘lmaydi', () => {
    // Admin manfiy tuzatdi: BILIMDON egasi 0 yong'oqda qoldi.
    expect(levelProgress('BILIMDON', 0, DEFAULT_LEVELS)).toEqual({ crossed: [], granted: null });
  });

  it('oxirgi darajada boshqa ochilmaydi', () => {
    expect(levelProgress('ALLOMA', 999_999, DEFAULT_LEVELS)).toEqual({
      crossed: [],
      granted: null,
    });
  });

  it('yangi foydalanuvchi birinchi pog‘ona uchun bayram ko‘rmaydi', () => {
    // 1-daraja nishonlanmaydi — u boshlang'ich holat.
    const { crossed, granted } = levelProgress(null, 0, DEFAULT_LEVELS);
    expect(crossed).toEqual([]);
    expect(granted?.code).toBe('HAVASKOR');
  });

  it('kod yo‘qolgan bo‘lsa jim tiklanadi, bayramsiz', () => {
    // Pol nolga tushsa, allaqachon egallab turilgan pog'onalar
    // "yangi ochildi" deb bayram qilinardi — ya'ni daraja
    // pasayishi ham bayramga aylanardi.
    const { crossed, granted } = levelProgress(null, 1240, DEFAULT_LEVELS);
    expect(crossed).toEqual([]);
    expect(granted?.code).toBe('KITOBXON');
  });

  it('narvon tahriri berilgan darajani boshqa pog‘onaga ko‘chirmaydi', () => {
    // Admin KITOBXON pog'onasini o'chirdi: qolganlar qayta
    // raqamlandi, ya'ni eski "2-daraja" endi BILIMDON. Kod
    // bo'yicha solishtirilgani uchun 300 yong'oqli odam 1 500
    // chegarasini kesib o'tmasdan BILIMDON ololmaydi.
    const edited = [
      DEFAULT_LEVELS[0],
      { ...DEFAULT_LEVELS[2], number: 2 },
      { ...DEFAULT_LEVELS[3], number: 3 },
    ];
    const { crossed, granted } = levelProgress('KITOBXON', 300, edited);
    expect(crossed).toEqual([]);
    expect(granted?.code).toBe('HAVASKOR');
    expect(resolveLevel(300, edited, 'KITOBXON').code).toBe('HAVASKOR');
  });
});

describe('earnedLevel', () => {
  it('chegaraga aniq teng qiymat keyingi pog‘onani beradi', () => {
    expect(earnedLevel(300, DEFAULT_LEVELS)?.code).toBe('KITOBXON');
  });

  it('manfiy yig‘indida ham pog‘ona bor', () => {
    expect(earnedLevel(-50, DEFAULT_LEVELS)?.code).toBe('HAVASKOR');
  });
});

describe('resolveLevel — berilgan daraja', () => {
  it('berilgan daraja hisoblangandan yuqori bo‘lsa u ustun', () => {
    // Admin yong'oqni manfiy tuzatdi: 3-daraja qoladi.
    const view = resolveLevel(0, DEFAULT_LEVELS, 'BILIMDON');
    expect(view.number).toBe(3);
    expect(view.nextLevel?.number).toBe(4);
    expect(view.acornsToNext).toBe(3000);
    expect(view.progress).toBe(0);
  });

  it('hisoblangan daraja yuqori bo‘lsa u ustun', () => {
    // Chegara endigina kesib o'tilgan, `checkLevelUp` hali ishlamagan.
    expect(resolveLevel(1500, DEFAULT_LEVELS, 'KITOBXON').number).toBe(3);
  });

  it('narvonda yo‘q kod pol bermaydi — yong‘oq bo‘yicha hisoblanadi', () => {
    // Admin pog'onani butunlay olib tashlagan: mavjud bo'lmagan
    // darajani saqlab turishdan ko'ra haqiqiy yig'indiga qaytish
    // xavfsizroq.
    expect(resolveLevel(0, DEFAULT_LEVELS, 'YOQOLGAN').number).toBe(1);
  });

  it('kod berilmasa pol yo‘q', () => {
    expect(resolveLevel(300, DEFAULT_LEVELS).number).toBe(2);
  });
});
