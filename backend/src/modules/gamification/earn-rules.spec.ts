import { AcornCode } from './acorn-code.enum';
import { DEFAULT_EARN_RULES, parseEarnRules, ruleParam } from './earn-rules';

describe('parseEarnRules', () => {
  it('sozlama yo‘q bo‘lsa standart qoidalar', () => {
    const rules = parseEarnRules(null);

    expect(rules[AcornCode.ACTIVE_MINUTE]).toEqual(DEFAULT_EARN_RULES[AcornCode.ACTIVE_MINUTE]);
    expect(rules[AcornCode.BOOK_FINISHED].amount).toBe(50);
  });

  // Qiymat massiv (qaror D1) — obyekt kelsa ham yiqilmasin.
  it('massiv bo‘lmagan qiymat standart bilan almashadi', () => {
    expect(parseEarnRules({ ACTIVE_MINUTE: { amount: 99 } })[AcornCode.ACTIVE_MINUTE].amount).toBe(
      1,
    );
  });

  it('miqdor va chegara o‘qiladi', () => {
    const rules = parseEarnRules([{ code: 'ACTIVE_MINUTE', amount: 2, dailyCap: 30 }]);

    expect(rules[AcornCode.ACTIVE_MINUTE]).toMatchObject({ amount: 2, dailyCap: 30 });
  });

  it('dailyCap null — cheksiz', () => {
    expect(
      parseEarnRules([{ code: 'ACTIVE_MINUTE', dailyCap: null }])[AcornCode.ACTIVE_MINUTE].dailyCap,
    ).toBeNull();
  });

  it('noma‘lum kod e‘tiborsiz qoldiriladi', () => {
    const rules = parseEarnRules([{ code: 'HACK', amount: 9999 }]);

    expect(Object.keys(rules)).not.toContain('HACK');
  });

  // Tizim kodlari `earnRules` dan boshqarilmaydi (§3.5).
  it('tizim kodi qoidalarga kirmaydi', () => {
    const rules = parseEarnRules([{ code: 'ADMIN_ADJUSTMENT', amount: 5 }]);

    expect(rules[AcornCode.ADMIN_ADJUSTMENT as never]).toBeUndefined();
  });

  // `Number(null)`/`Number('')` nolga aylanadi — qiymat
  // ko'rsatilmagan qoida jimgina "0 yong'oq" bo'lib qolmasin.
  it.each([-5, 1.5, 'ko‘p', null, '', [], {}, undefined])(
    'yaroqsiz miqdor (%p) standart bilan almashadi',
    (amount) => {
      expect(parseEarnRules([{ code: 'DAILY_GOAL', amount }])[AcornCode.DAILY_GOAL].amount).toBe(
        10,
      );
    },
  );

  it('miqdor 0 — ongli tanlov, qabul qilinadi', () => {
    expect(parseEarnRules([{ code: 'DAILY_GOAL', amount: 0 }])[AcornCode.DAILY_GOAL].amount).toBe(
      0,
    );
  });

  it('isActive: false o‘qiladi', () => {
    expect(parseEarnRules([{ code: 'REVIEW', isActive: false }])[AcornCode.REVIEW].isActive).toBe(
      false,
    );
  });

  // Admin bitta parametrni yozib qolganini tushirib qoldirsa,
  // standart qiymat yo'qolmasligi kerak.
  it('parametrlar birlashtiriladi', () => {
    const rules = parseEarnRules([{ code: 'REVIEW', params: { minChars: 50 } }]);

    expect(rules[AcornCode.REVIEW].params).toEqual({ minChars: 50, requiresModeration: true });
  });

  it('capUnit faqat COUNT yoki AMOUNT qabul qilinadi', () => {
    expect(
      parseEarnRules([{ code: 'HIGHLIGHT', capUnit: 'COUNT' }])[AcornCode.HIGHLIGHT].capUnit,
    ).toBe('COUNT');
    expect(
      parseEarnRules([{ code: 'DAILY_GOAL', capUnit: 'AMOUNT' }])[AcornCode.DAILY_GOAL].capUnit,
    ).toBe('AMOUNT');
  });

  // Admin faqat `amount` ni tahrirlab yuborsa, `HIGHLIGHT` ning
  // `COUNT` chegarasi `AMOUNT` ga aylanib, "kuniga 10 ta iqtibos"
  // "kuniga 10 yong'oq" bo'lib qolardi.
  it.each(['XXX', undefined, null, 5])('yaroqsiz capUnit (%p) standartni saqlaydi', (capUnit) => {
    expect(
      parseEarnRules([{ code: 'HIGHLIGHT', amount: 3, capUnit }])[AcornCode.HIGHLIGHT].capUnit,
    ).toBe('COUNT');
  });

  // Standartlardan havola emas, nusxa qaytadi.
  it('qaytgan qoidalar standartlarga havola emas', () => {
    const first = parseEarnRules(null);
    first[AcornCode.DAILY_GOAL].isActive = false;
    first[AcornCode.BOOK_FINISHED].params.thresholdPercent = 1;

    const second = parseEarnRules(null);

    expect(second[AcornCode.DAILY_GOAL].isActive).toBe(true);
    expect(second[AcornCode.BOOK_FINISHED].params.thresholdPercent).toBe(95);
  });

  it('standart qoidalar o‘zgarmaydi (freeze)', () => {
    parseEarnRules([{ code: 'DAILY_GOAL', amount: 99 }]);

    expect(DEFAULT_EARN_RULES[AcornCode.DAILY_GOAL].amount).toBe(10);
  });
});

describe('ruleParam', () => {
  // `Number(null)` nolga aylanadi: admin `thresholdPercent` maydonini
  // tozalab qo'ysa, har kitob 0% da "tugatilgan" bo'lib, birinchi
  // ochishdayoq 50 yong'oq berilardi.
  it.each([null, '', [], undefined, 'matn'])(
    'yaroqsiz parametr (%p) standart bilan almashadi',
    (value) => {
      const rule = { ...DEFAULT_EARN_RULES[AcornCode.BOOK_FINISHED], params: { t: value } };

      expect(ruleParam(rule, 't', 95)).toBe(95);
    },
  );

  it('nol — ongli qiymat, qabul qilinadi', () => {
    const rule = { ...DEFAULT_EARN_RULES[AcornCode.BOOK_FINISHED], params: { t: 0 } };

    expect(ruleParam(rule, 't', 95)).toBe(0);
  });

  it('mavjud parametr qaytadi', () => {
    expect(ruleParam(DEFAULT_EARN_RULES[AcornCode.BOOK_FINISHED], 'thresholdPercent', 90)).toBe(95);
  });

  it('yo‘q parametrda standart', () => {
    expect(ruleParam(DEFAULT_EARN_RULES[AcornCode.DAILY_GOAL], 'yoq', 7)).toBe(7);
  });

  it('yaroqsiz qiymatda standart', () => {
    const rule = { ...DEFAULT_EARN_RULES[AcornCode.DAILY_GOAL], params: { x: 'matn' } };

    expect(ruleParam(rule, 'x', 7)).toBe(7);
  });
});

describe('standart `countsForLeaderboard` (§3.14, Q4)', () => {
  it('reytingga faqat faollik kodlari kiradi', () => {
    const counting = Object.values(DEFAULT_EARN_RULES)
      .filter((rule) => rule.countsForLeaderboard)
      .map((rule) => rule.code)
      .sort();

    expect(counting).toEqual(
      [
        AcornCode.ACTIVE_MINUTE,
        AcornCode.BOOK_FINISHED,
        AcornCode.CHAPTER_FINISHED,
        AcornCode.DAILY_GOAL,
        AcornCode.STREAK_7,
      ].sort(),
    );
  });
});
