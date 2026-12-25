import { DEFAULT_AUTO_FLAG_RULES, parseAutoFlagRules } from './auto-flag-rules';

describe('parseAutoFlagRules', () => {
  it("bo'sh/buzuq qiymatda standart qoladi", () => {
    expect(parseAutoFlagRules(null)).toEqual(DEFAULT_AUTO_FLAG_RULES);
    expect(parseAutoFlagRules('matn')).toEqual(DEFAULT_AUTO_FLAG_RULES);
    expect(parseAutoFlagRules({})).toEqual(DEFAULT_AUTO_FLAG_RULES);
  });

  it("`null` qoidani o'chiradi", () => {
    const rules = parseAutoFlagRules({ longSessionMinutes: null, accountsPerDevice: null });

    expect(rules.longSessionMinutes).toBeNull();
    expect(rules.accountsPerDevice).toBeNull();
    // Qolganlari tegilmaydi.
    expect(rules.activeHoursPerDay).toBe(DEFAULT_AUTO_FLAG_RULES.activeHoursPerDay);
  });

  it('oraliqdagi qiymat olinadi', () => {
    const rules = parseAutoFlagRules({
      longSessionMinutes: 120,
      activeHoursPerDay: 18,
      fastPageTurnSharePercent: 30,
      accountsPerDevice: 5,
    });

    expect(rules).toMatchObject({
      longSessionMinutes: 120,
      activeHoursPerDay: 18,
      fastPageTurnSharePercent: 30,
      accountsPerDevice: 5,
    });
  });

  it('oraliqdan chiqqan va kasr qiymat standart bilan almashadi', () => {
    const rules = parseAutoFlagRules({
      longSessionMinutes: 10, // < 30
      activeHoursPerDay: 25, // > 24
      fastPageTurnSharePercent: 0, // < 1
      accountsPerDevice: 2.5, // kasr
    });

    expect(rules).toEqual(DEFAULT_AUTO_FLAG_RULES);
  });

  it('boolean qoidalar faqat boolean qabul qiladi', () => {
    expect(parseAutoFlagRules({ uniformIntervals: false }).uniformIntervals).toBe(false);
    expect(parseAutoFlagRules({ concurrentDevices: false }).concurrentDevices).toBe(false);
    expect(parseAutoFlagRules({ unknownDevice: false }).unknownDevice).toBe(false);
    // `'false'` satri — buzuq qiymat, standart qoladi.
    expect(parseAutoFlagRules({ uniformIntervals: 'false' }).uniformIntervals).toBe(true);
  });

  it("boolean kalitda `null` ham qoidani o'chiradi", () => {
    // Raqamli kalitlar bilan bir xil ma'no: admin boshqalarga
    // qarab `null` yozsa, qoida yoqilgan holda qolmasin.
    expect(parseAutoFlagRules({ concurrentDevices: null }).concurrentDevices).toBe(false);
    expect(parseAutoFlagRules({ uniformIntervals: null }).uniformIntervals).toBe(false);
    expect(parseAutoFlagRules({ unknownDevice: null }).unknownDevice).toBe(false);
  });
});
