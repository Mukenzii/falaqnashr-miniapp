import {
  DEFAULT_LEADERBOARD_TYPES,
  DEFAULT_LEADERBOARD_RULES,
  parseLeaderboardRules,
  typeKey,
} from './leaderboard-settings';

describe('parseLeaderboardRules', () => {
  it("sozlama yo'q bo'lsa oltala tur standart qiymat bilan keladi", () => {
    const rules = parseLeaderboardRules(undefined);

    expect(rules.types.size).toBe(6);
    expect(rules.types.get(typeKey('GLOBAL', 'MONTH'))).toMatchObject({
      topListSize: 50,
      minMinutesToAppear: 10,
      nextTarget: { mode: 'TOP_N', value: 1000 },
    });
  });

  it("standartdan nusxa beradi — chaqiruvchi o'zgartirsa, keyingisi buzilmaydi", () => {
    const first = parseLeaderboardRules(undefined);
    first.types.get(typeKey('GLOBAL', 'MONTH'))!.topListSize = 5;
    first.rules.push({ uz: 'qoshildi' });

    const second = parseLeaderboardRules(undefined);
    expect(second.types.get(typeKey('GLOBAL', 'MONTH'))!.topListSize).toBe(50);
    expect(second.rules).toHaveLength(DEFAULT_LEADERBOARD_RULES.rules.length);
  });

  it('chegaradan tashqaridagi qiymatlar standartga qaytadi', () => {
    const rules = parseLeaderboardRules({
      types: [{ scope: 'GLOBAL', period: 'WEEK', topListSize: 1, minMinutesToAppear: 10_000 }],
    });

    expect(rules.types.get(typeKey('GLOBAL', 'WEEK'))).toMatchObject({
      topListSize: 50,
      minMinutesToAppear: 10,
    });
  });

  it("noma'lum scope/period yozuvi e'tiborsiz qoladi", () => {
    const rules = parseLeaderboardRules({
      types: [{ scope: 'EVERYONE', period: 'WEEK', topListSize: 5 }, { scope: 'GLOBAL' }],
    });

    expect(rules.types.size).toBe(6);
    expect(rules.types.get(typeKey('GLOBAL', 'WEEK'))!.topListSize).toBe(50);
  });

  it("do'stlar reytingida TOP_N qabul qilinmaydi", () => {
    const rules = parseLeaderboardRules({
      types: [{ scope: 'FRIENDS', period: 'WEEK', nextTarget: { mode: 'TOP_N', value: 100 } }],
    });

    expect(rules.types.get(typeKey('FRIENDS', 'WEEK'))!.nextTarget).toEqual({
      mode: 'NEXT_USER',
      value: null,
    });
  });

  it("TOP_N qiymati bo'lmasa standart qoladi", () => {
    const rules = parseLeaderboardRules({
      types: [{ scope: 'GLOBAL', period: 'YEAR', nextTarget: { mode: 'TOP_N', value: null } }],
    });

    expect(rules.types.get(typeKey('GLOBAL', 'YEAR'))!.nextTarget).toEqual({
      mode: 'TOP_PERCENT',
      value: 10,
    });
  });

  it('matnsiz yoqilgan banner rad etiladi', () => {
    const rules = parseLeaderboardRules({
      types: [
        {
          scope: 'GLOBAL',
          period: 'WEEK',
          prizeBanner: { isEnabled: true, eyebrow: { uz: 'SOVRIN' }, text: null },
        },
      ],
    });

    expect(rules.types.get(typeKey('GLOBAL', 'WEEK'))!.prizeBanner.isEnabled).toBe(false);
  });

  it("matni tozalangan banner standart sovrin va'dasini qaytarmaydi", () => {
    const rules = parseLeaderboardRules({
      types: [{ scope: 'GLOBAL', period: 'MONTH', prizeBanner: { isEnabled: true, text: null } }],
    });

    // Standart global·oy banneri yoqilgan va unda haqiqiy sovrin
    // matni bor — unga qaytish va'dani qayta e'lon qilardi.
    expect(rules.types.get(typeKey('GLOBAL', 'MONTH'))!.prizeBanner).toEqual({
      isEnabled: false,
      eyebrow: null,
      text: null,
    });
  });

  it("o'chirilgan tur saqlanadi", () => {
    const rules = parseLeaderboardRules({
      types: [{ scope: 'FRIENDS', period: 'YEAR', isEnabled: false }],
    });

    expect(rules.types.get(typeKey('FRIENDS', 'YEAR'))!.isEnabled).toBe(false);
  });

  it('umumiy maydonlar', () => {
    const rules = parseLeaderboardRules({
      weekStartsOn: 'SUN',
      resetTime: '05:30',
      tieBreak: 'MORE_MINUTES',
      nameFormat: 'FULL_NAME',
      globalParticipationDefault: 'ANONYMOUS',
      allowUserHideName: false,
      disclaimer: null,
    });

    expect(rules).toMatchObject({
      weekStartsOn: 'SUN',
      resetTime: '05:30',
      tieBreak: 'MORE_MINUTES',
      nameFormat: 'FULL_NAME',
      globalParticipationDefault: 'ANONYMOUS',
      allowUserHideName: false,
      disclaimer: null,
    });
  });

  it('yaroqsiz umumiy maydonlar standartga qaytadi', () => {
    const rules = parseLeaderboardRules({
      weekStartsOn: 'WED',
      resetTime: '25:00',
      nameFormat: 'NICKNAME',
      globalParticipationDefault: 'SECRET',
      rules: [],
    });

    expect(rules).toMatchObject({
      weekStartsOn: 'MON',
      resetTime: '03:00',
      nameFormat: 'FIRST_NAME_LAST_INITIAL',
      globalParticipationDefault: 'PUBLIC',
    });
    expect(rules.rules).toHaveLength(DEFAULT_LEADERBOARD_RULES.rules.length);
  });

  it("qoidalar ro'yxati butunlay almashadi", () => {
    const rules = parseLeaderboardRules({ rules: [{ uz: 'Bitta qoida' }, { ru: 'uz yo‘q' }] });

    expect(rules.rules).toEqual([{ uz: 'Bitta qoida' }]);
  });
});

describe('standart reyting turlari', () => {
  /**
   * Do'stlar reytingida daqiqa chegarasi yo'q (#29.2).
   *
   * Nega test: `1797300000000` migratsiyasi aynan `10` → `0` ni
   * almashtiradi. Standart o'zgarsa (masalan 15 bo'lsa), migratsiya
   * jimgina hech narsa qilmas va urug'langan muhit bilan
   * migratsiya qilingan muhit ajralib ketardi.
   */
  it('FRIENDS turlarida `minMinutesToAppear` 0, GLOBAL da 10', () => {
    for (const type of DEFAULT_LEADERBOARD_TYPES) {
      expect(type.minMinutesToAppear).toBe(type.scope === 'FRIENDS' ? 0 : 10);
    }

    expect(DEFAULT_LEADERBOARD_TYPES.filter((t) => t.scope === 'FRIENDS')).toHaveLength(3);
  });
});
