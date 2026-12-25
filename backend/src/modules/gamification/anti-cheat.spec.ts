import { DEFAULT_ANTI_CHEAT, parseAntiCheat } from './anti-cheat';

describe('parseAntiCheat — oflayn zaxira oynasi', () => {
  it('standart zaxira oynasi seriya oynasi bilan bir xil (3 kun = 72 soat)', () => {
    expect(DEFAULT_ANTI_CHEAT.maxOfflineBackfillDays).toBe(3);
  });

  it('haqiqiy qiymatni oladi', () => {
    expect(parseAntiCheat({ maxOfflineBackfillDays: 7 }).maxOfflineBackfillDays).toBe(7);
  });

  it('yaroqsiz qiymat standart bilan almashadi', () => {
    for (const value of [0, 31, 2.5, '3', null]) {
      expect(parseAntiCheat({ maxOfflineBackfillDays: value }).maxOfflineBackfillDays).toBe(
        DEFAULT_ANTI_CHEAT.maxOfflineBackfillDays,
      );
    }
  });

  it('mutlaq oynadan oshmaydi', () => {
    // Admin mutlaq oynani qisqartirsa, zaxira oynasi ham qisqaradi —
    // aks holda qattiqrog'i jimgina boshqa sozlama bo'lib qolardi.
    const rules = parseAntiCheat({ maxOfflineEventAgeDays: 2, maxOfflineBackfillDays: 20 });
    expect(rules.maxOfflineBackfillDays).toBe(2);
  });
});
