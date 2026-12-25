import { DEFAULT_GOAL_RULES, GoalRules } from './goal-settings';
import { applyGoalChange, effectiveGoalMinutes, GoalState, pendingIsDue } from './goal-state';

const RULES = DEFAULT_GOAL_RULES;
const TODAY = '2026-10-14';

const empty = { goalMinutes: null, pendingGoalMinutes: null, pendingGoalFrom: null };

describe('effectiveGoalMinutes', () => {
  it('tanlanmagan maqsad — sozlamadagi standart', () => {
    expect(effectiveGoalMinutes(empty, RULES, TODAY)).toBe(20);
  });

  it("standart o'zgarsa tanlov qilmaganlar yangisini oladi", () => {
    const rules: GoalRules = { ...RULES, defaultMinutes: 10 };

    expect(effectiveGoalMinutes(empty, rules, TODAY)).toBe(10);
  });

  it('kutilayotgan o‘zgarish kuni kelgach u amal qiladi', () => {
    const state = { goalMinutes: 20, pendingGoalMinutes: 30, pendingGoalFrom: '2026-10-14' };

    expect(effectiveGoalMinutes(state, RULES, TODAY)).toBe(30);
  });

  it('kuni kelmagan o‘zgarish e‘tiborga olinmaydi', () => {
    const state = { goalMinutes: 20, pendingGoalMinutes: 30, pendingGoalFrom: '2026-10-15' };

    expect(effectiveGoalMinutes(state, RULES, TODAY)).toBe(20);
  });

  it("ro'yxatdan olib tashlangan maqsad eng yaqiniga ko'chiriladi", () => {
    const state = { ...empty, goalMinutes: 15 };

    expect(effectiveGoalMinutes(state, RULES, TODAY)).toBe(10);
  });
});

describe('pendingIsDue', () => {
  it('kuni kelgan o‘zgarish — rost', () => {
    expect(
      pendingIsDue({ goalMinutes: 20, pendingGoalMinutes: 30, pendingGoalFrom: TODAY }, TODAY),
    ).toBe(true);
  });

  it('kelmagan yoki yo‘q o‘zgarish — yolg‘on', () => {
    expect(
      pendingIsDue(
        { goalMinutes: 20, pendingGoalMinutes: 30, pendingGoalFrom: '2026-10-20' },
        TODAY,
      ),
    ).toBe(false);
    expect(pendingIsDue(empty, TODAY)).toBe(false);
  });
});

describe('applyGoalChange', () => {
  /**
   * Ikkinchi argument — bugun hisobga olingan faollik bormi.
   * Kechiktirish faqat shu holatda qo'llanadi: himoyaning maqsadi
   * bugungi natijani arzonlashtirishdan saqlash.
   */
  const withActivity = (state: GoalState, minutes: number, rules: GoalRules = RULES) =>
    applyGoalChange(state, minutes, rules, TODAY, true);
  const withoutActivity = (state: GoalState, minutes: number, rules: GoalRules = RULES) =>
    applyGoalChange(state, minutes, rules, TODAY, false);

  it("bugun o'qilgan bo'lsa o'zgarish ertangi kundan", () => {
    const result = withActivity(empty, 30);

    expect(result.goalMinutes).toBe(20);
    expect(result.pendingGoalMinutes).toBe(30);
    expect(result.pendingGoalFrom).toBe('2026-10-15');
  });

  it('bugun faollik yo‘q + pasaytirish — darhol kuchga kiradi (#1)', () => {
    // Hech qachon maqsad qo'ymagan foydalanuvchi ham shu yo'ldan
    // o'tadi: standart 20, u 5 ni tanlaydi.
    const result = withoutActivity(empty, 5);

    expect(result.goalMinutes).toBe(5);
    expect(result.pendingGoalMinutes).toBeNull();
    expect(result.pendingGoalFrom).toBeNull();
  });

  it("ko'tarish bugun o'qilmagan bo'lsa ham ertadan", () => {
    // 50 kunlik seriyasi bor odam kechqurun maqsadni ko'tarib,
    // kunni yo'qotib qo'ymasligi kerak: kun suratga olinadi va
    // zararni qaytarib bo'lmaydi.
    const state = { goalMinutes: 5, pendingGoalMinutes: null, pendingGoalFrom: null };

    const result = withoutActivity(state, 30);

    expect(result.goalMinutes).toBe(5);
    expect(result.pendingGoalMinutes).toBe(30);
    expect(result.pendingGoalFrom).toBe('2026-10-15');
  });

  it("bugun o'qilmagan bo'lsa pasaytirish darhol, lekin faollik bo'lsa — yo'q", () => {
    const state = { goalMinutes: 20, pendingGoalMinutes: null, pendingGoalFrom: null };

    expect(withoutActivity(state, 10).goalMinutes).toBe(10);
    expect(withActivity(state, 10).goalMinutes).toBe(20);
    expect(withActivity(state, 10).pendingGoalMinutes).toBe(10);
  });

  it('bugun o‘qilgan bo‘lsa maqsadni pasaytirib kunni yopib bo‘lmaydi', () => {
    // Himoyaning asl sababi: 15 daqiqa o'qigan odam maqsadni 5 ga
    // tushirib, kunni "bajarilgan" qilib olmasin.
    const result = withActivity(
      { goalMinutes: 20, pendingGoalMinutes: null, pendingGoalFrom: null },
      5,
    );

    expect(result.goalMinutes).toBe(20);
    expect(result.pendingGoalMinutes).toBe(5);
  });

  it('bugungi maqsadga teng qiymat kutilayotgan o‘zgarishni bekor qiladi', () => {
    const state = { goalMinutes: 20, pendingGoalMinutes: 30, pendingGoalFrom: '2026-10-15' };

    const result = withActivity(state, 20);

    expect(result.goalMinutes).toBe(20);
    expect(result.pendingGoalMinutes).toBeNull();
    expect(result.pendingGoalFrom).toBeNull();
  });

  it('kun ichida ikkinchi o‘zgarish oxirgisini qoldiradi', () => {
    const first = withActivity(empty, 30);
    const second = withActivity(first, 5);

    expect(second.pendingGoalMinutes).toBe(5);
    expect(second.goalMinutes).toBe(20);
  });

  it('kuni kelgan o‘zgarish qatorga "bugungi" bo‘lib yoziladi', () => {
    const state = { goalMinutes: 20, pendingGoalMinutes: 30, pendingGoalFrom: TODAY };

    const result = withActivity(state, 5);

    expect(result.goalMinutes).toBe(30);
    expect(result.pendingGoalMinutes).toBe(5);
    expect(result.pendingGoalFrom).toBe('2026-10-15');
  });

  it('IMMEDIATE rejimida faollikdan qat‘i nazar darhol', () => {
    const rules: GoalRules = { ...RULES, changeAppliesFrom: 'IMMEDIATE' };

    const result = withActivity(empty, 30, rules);

    expect(result.goalMinutes).toBe(30);
    expect(result.pendingGoalMinutes).toBeNull();
  });
});
