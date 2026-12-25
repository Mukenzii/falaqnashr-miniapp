import { maxPrizeRank, parsePrizeRules, tierForRank, topNTiersForRank } from './prize-settings';
import { PRIZES_DEFAULT } from '@modules/settings/defaults/prizes.defaults';
import { typeKey } from './leaderboard-settings';

describe('parsePrizeRules', () => {
  it("sozlama yo'q bo'lsa jadval ham yo'q", () => {
    expect(parsePrizeRules(undefined).tables.size).toBe(0);
    expect(parsePrizeRules({ tables: 'matn' }).tables.size).toBe(0);
  });

  it('standart sozlama to‘liq o‘qiladi', () => {
    const rules = parsePrizeRules(PRIZES_DEFAULT);

    expect(rules.rejected).toBe(0);
    expect(rules.tables.size).toBe(3);
    expect(rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.tiers).toHaveLength(4);
    expect(rules.tables.get(typeKey('FRIENDS', 'WEEK'))!.autoAward).toEqual({
      minParticipants: 3,
      minPoints: 50,
      minMinutes: 10,
    });
  });

  it('takrorlangan `scope + period` — ikkinchisi tashlanadi', () => {
    const rules = parsePrizeRules({
      tables: [
        { scope: 'GLOBAL', period: 'MONTH', isEnabled: true, title: { uz: 'A' }, tiers: tier() },
        { scope: 'GLOBAL', period: 'MONTH', isEnabled: true, title: { uz: 'B' }, tiers: tier() },
      ],
    });

    expect(rules.tables.size).toBe(1);
    expect(rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.title.uz).toBe('A');
    expect(rules.rejected).toBe(1);
  });

  it("o'rinsiz yoqilgan jadval o'chiq bo'lib qoladi", () => {
    const rules = parsePrizeRules({
      tables: [{ scope: 'GLOBAL', period: 'WEEK', isEnabled: true, title: { uz: 'A' }, tiers: [] }],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'WEEK'))!.isEnabled).toBe(false);
  });

  it('kesishgan oraliqlar qabul qilinmaydi', () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'MONTH',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [
            { rankFrom: 1, rankTo: 3, kind: 'GOLD', title: { uz: '1-3' }, rewards: reward() },
            { rankFrom: 3, rankTo: 5, kind: 'GOLD', title: { uz: '3-5' }, rewards: reward() },
            { rankFrom: 6, rankTo: 10, kind: 'GOLD', title: { uz: '6-10' }, rewards: reward() },
          ],
        },
      ],
    });

    const tiers = rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.tiers;
    expect(tiers.map((t) => [t.rankFrom, t.rankTo])).toEqual([
      [1, 3],
      [6, 10],
    ]);
  });

  it('takrorlangan `topN` qabul qilinmaydi', () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'YEAR',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [
            { topN: 100, kind: 'BADGE', title: { uz: 'Top 100' }, rewards: reward() },
            { topN: 100, kind: 'BADGE', title: { uz: 'Yana' }, rewards: reward() },
          ],
        },
      ],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'YEAR'))!.tiers).toHaveLength(1);
  });

  it("sovrin yo'q bo'lsa o'rin ham yo'q", () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'MONTH',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [{ rankFrom: 1, rankTo: 1, kind: 'GOLD', title: { uz: 'X' }, rewards: [] }],
        },
      ],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.tiers).toHaveLength(0);
  });

  describe('sovrin turlari', () => {
    function rewardsOf(rewards: unknown[]) {
      const rules = parsePrizeRules({
        tables: [
          {
            scope: 'GLOBAL',
            period: 'MONTH',
            isEnabled: true,
            title: { uz: 'A' },
            tiers: [{ rankFrom: 1, rankTo: 1, kind: 'GOLD', title: { uz: 'X' }, rewards }],
          },
        ],
      });
      return rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.tiers[0]?.rewards ?? [];
    }

    it("to'liq bo'lmagan yozuv butun bosqichni tashlaydi", () => {
      // Kunsiz obuna — berish paytida xato bo'lardi.
      expect(rewardsOf([{ type: 'SUBSCRIPTION_GRANT', tier: 'GOLD' }])).toEqual([]);
      expect(rewardsOf([{ type: 'ACORN_BONUS' }])).toEqual([]);
      expect(rewardsOf([{ type: 'BADGE', badgeCode: 'yo q' }])).toEqual([]);
      expect(rewardsOf([{ type: 'PHYSICAL_ITEM', title: { uz: 'X' } }])).toEqual([]);
      expect(rewardsOf([{ type: 'NOMA_LUM' }])).toEqual([]);
    });

    it('chegaradan tashqaridagi qiymatlar tashlanadi', () => {
      expect(rewardsOf([{ type: 'ACORN_BONUS', amount: 0 }])).toEqual([]);
      expect(rewardsOf([{ type: 'ACORN_BONUS', amount: 1_000_000 }])).toEqual([]);
      expect(rewardsOf([{ type: 'PROMO_CODE', percent: 101, validDays: 30 }])).toEqual([]);
    });

    it("to'g'ri yozuvlar saqlanadi", () => {
      expect(rewardsOf([{ type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 365 }])).toEqual([
        { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 365 },
      ]);
      expect(rewardsOf([{ type: 'PHYSICAL_ITEM', title: { uz: 'Kitob' }, quantity: 2 }])).toEqual([
        { type: 'PHYSICAL_ITEM', title: { uz: 'Kitob' }, quantity: 2, requiresAddress: true },
      ]);
    });
  });

  it('noaniq bosqich (oraliq **va** `topN`) rad etiladi', () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'YEAR',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [
            // Admin `topN` ni o'chirishni unutgan: `topN` kumulyativ,
            // ya'ni "faqat 1-o'rin" sovrini 100 kishiga ketardi.
            {
              rankFrom: 1,
              rankTo: 1,
              topN: 100,
              kind: 'GOLD',
              title: { uz: 'X' },
              rewards: reward(),
            },
          ],
        },
      ],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'YEAR'))!.tiers).toHaveLength(0);
    expect(rules.rejected).toBe(1);
  });

  it('yaroqsiz `topN` oddiy oraliqqa aylanib ketmaydi', () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'YEAR',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [{ topN: '100', kind: 'BADGE', title: { uz: 'X' }, rewards: reward() }],
        },
      ],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'YEAR'))!.tiers).toHaveLength(0);
  });

  it('bitta yaroqsiz sovrin butun bosqichni rad etadi', () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'MONTH',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [
            {
              rankFrom: 1,
              rankTo: 1,
              kind: 'GOLD',
              title: { uz: '1 yillik Gold obuna' },
              rewards: [
                // Matn ko'rinishidagi `days` — odatiy xato.
                { type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: '365' },
                { type: 'PHYSICAL_ITEM', title: { uz: 'Kitob' }, quantity: 1 },
              ],
            },
          ],
        },
      ],
    });

    // Aks holda ilova "1 yillik Gold obuna" deb e'lon qilar,
    // g'olib esa faqat kitob olardi.
    expect(rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.tiers).toHaveLength(0);
    expect(rules.rejected).toBe(1);
  });

  it('tashlangan bosqichlar hisobga olinadi', () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'MONTH',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [
            { rankFrom: 1, rankTo: 3, kind: 'GOLD', title: { uz: '1-3' }, rewards: reward() },
            { rankFrom: 2, rankTo: 5, kind: 'GOLD', title: { uz: '2-5' }, rewards: reward() },
            { rankFrom: 0, rankTo: 1, kind: 'GOLD', title: { uz: 'xato' }, rewards: reward() },
          ],
        },
      ],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.tiers).toHaveLength(1);
    expect(rules.rejected).toBe(2);
  });

  it("`autoAward` faqat do'stlar jadvalida", () => {
    const rules = parsePrizeRules({
      tables: [
        {
          scope: 'GLOBAL',
          period: 'MONTH',
          isEnabled: true,
          title: { uz: 'A' },
          autoAward: { minParticipants: 5, minPoints: 10 },
          tiers: tier(),
        },
      ],
    });

    expect(rules.tables.get(typeKey('GLOBAL', 'MONTH'))!.autoAward).toBeNull();
  });
});

describe("o'rin va bosqich", () => {
  const table = parsePrizeRules(PRIZES_DEFAULT).tables.get(typeKey('GLOBAL', 'YEAR'))!;

  it('eng katta sovrinli o‘rin `topN` ni ham hisobga oladi', () => {
    expect(maxPrizeRank(table)).toBe(100);
  });

  it('asosiy bosqich oddiy oraliqdan olinadi', () => {
    expect(tierForRank(table, 1)?.rankFrom).toBe(1);
    expect(tierForRank(table, 3)?.rankTo).toBe(3);
    // 50-o'rinda oddiy oraliq yo'q — faqat `topN`.
    expect(tierForRank(table, 50)).toBeNull();
  });

  it('`topN` bosqichi yuqori o‘rinlarga ham qo‘shiladi', () => {
    expect(topNTiersForRank(table, 1)).toHaveLength(1);
    expect(topNTiersForRank(table, 100)).toHaveLength(1);
    expect(topNTiersForRank(table, 101)).toHaveLength(0);
  });
});

function reward() {
  return [{ type: 'ACORN_BONUS', amount: 10 }];
}

function tier() {
  return [{ rankFrom: 1, rankTo: 1, kind: 'GOLD', title: { uz: 'X' }, rewards: reward() }];
}
