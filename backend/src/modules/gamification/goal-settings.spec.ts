import { DEFAULT_GOAL_RULES, migrateGoalMinutes, parseGoalRules } from './goal-settings';

describe('parseGoalRules', () => {
  it("sozlama bo'lmasa standart qoidalar", () => {
    expect(parseGoalRules(null)).toEqual(DEFAULT_GOAL_RULES);
    expect(parseGoalRules('matn')).toEqual(DEFAULT_GOAL_RULES);
    expect(parseGoalRules([])).toEqual(DEFAULT_GOAL_RULES);
  });

  it('variantlarni o‘qiydi va tartiblaydi', () => {
    const rules = parseGoalRules({
      options: [{ minutes: 30 }, { minutes: 10, isDefault: true }, { minutes: 5 }],
    });

    expect(rules.options).toEqual([5, 10, 30]);
    expect(rules.defaultMinutes).toBe(10);
  });

  it('yaroqsiz variantlar tashlanadi', () => {
    const rules = parseGoalRules({
      options: [
        { minutes: 10 },
        { minutes: 0 },
        { minutes: 999 },
        { minutes: 2.5 },
        { minutes: '20' },
        { minutes: 10 },
        null,
        { minutes: 30 },
      ],
    });

    expect(rules.options).toEqual([10, 30]);
  });

  it("bitta variant ham hurmat qilinadi — ro'yxat kengaytirilmaydi", () => {
    // Ilgari "kamida ikkita" sharti bor edi va bir variantli
    // sozlamada standart to'rtlikka qaytardi: admin olib tashlagan
    // 5 daqiqalik maqsad qayta ruxsat etilib qolardi.
    const rules = parseGoalRules({ options: [{ minutes: 30, isDefault: true }] });

    expect(rules.options).toEqual([30]);
    expect(rules.defaultMinutes).toBe(30);
    expect(rules.optionsBroken).toBe(false);
  });

  it("yozilgan, lekin butunlay yaroqsiz ro'yxat buzuq deb belgilanadi", () => {
    const rules = parseGoalRules({ options: [{ minutes: 0 }, { minutes: 'yigirma' }] });

    expect(rules.optionsBroken).toBe(true);
    // O'qish davom etadi — seriya va kunlik maqsad to'xtamasligi kerak.
    expect(rules.options).toEqual(DEFAULT_GOAL_RULES.options);
  });

  it("sozlama umuman yozilmagan bo'lsa buzuq hisoblanmaydi", () => {
    // Loyihada `dailyGoal` hali seed qilinmagan: standart qiymatlar
    // shartnomadagilar bilan bir xil, ya'ni ular to'g'ri konfiguratsiya.
    expect(parseGoalRules({ reminder: { maxPerDay: 2 } }).optionsBroken).toBe(false);
    expect(parseGoalRules(null).optionsBroken).toBe(false);
  });

  it("isDefault belgilanmagan bo'lsa o'rtadagi variant olinadi", () => {
    const rules = parseGoalRules({
      options: [{ minutes: 5 }, { minutes: 10 }, { minutes: 20 }, { minutes: 30 }],
    });

    expect(rules.defaultMinutes).toBe(20);
  });

  it('eslatma sozlamalarini o‘qiydi', () => {
    const rules = parseGoalRules({
      reminder: {
        defaultEnabled: false,
        defaultTime: '08:30',
        skipIfGoalDone: false,
        maxPerDay: 3,
      },
    });

    expect(rules.reminderDefaultEnabled).toBe(false);
    expect(rules.reminderDefaultTime).toBe('08:30');
    expect(rules.reminderSkipIfGoalDone).toBe(false);
    expect(rules.reminderMaxPerDay).toBe(3);
  });

  it('yaroqsiz vaqt va chegara standart bilan almashadi', () => {
    const rules = parseGoalRules({
      reminder: { defaultTime: '25:99', maxPerDay: 99 },
    });

    expect(rules.reminderDefaultTime).toBe('21:00');
    expect(rules.reminderMaxPerDay).toBe(1);
  });

  it('changeAppliesFrom va removedOptionMigration enum bilan cheklangan', () => {
    expect(parseGoalRules({ changeAppliesFrom: 'IMMEDIATE' }).changeAppliesFrom).toBe('IMMEDIATE');
    expect(parseGoalRules({ changeAppliesFrom: 'NEVER' }).changeAppliesFrom).toBe('NEXT_DAY');
    expect(parseGoalRules({ removedOptionMigration: 'DEFAULT' }).removedOptionMigration).toBe(
      'DEFAULT',
    );
  });
});

describe('migrateGoalMinutes', () => {
  const rules = { ...DEFAULT_GOAL_RULES };

  it("ro'yxatdagi qiymat o'zgarmaydi", () => {
    expect(migrateGoalMinutes(20, rules)).toBe(20);
  });

  it('eng yaqin variantga ko‘chiriladi', () => {
    expect(migrateGoalMinutes(12, rules)).toBe(10);
    expect(migrateGoalMinutes(25, rules)).toBe(20);
    expect(migrateGoalMinutes(100, rules)).toBe(30);
  });

  it('teng masofada kichigi tanlanadi', () => {
    // 15 → 10 va 20 ga teng masofada.
    expect(migrateGoalMinutes(15, rules)).toBe(10);
  });

  it('DEFAULT rejimida standart variantga ko‘chiriladi', () => {
    const byDefault = { ...rules, removedOptionMigration: 'DEFAULT' as const };

    expect(migrateGoalMinutes(12, byDefault)).toBe(20);
  });
});
