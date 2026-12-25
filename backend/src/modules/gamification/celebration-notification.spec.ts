import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';
import { CelebrationType } from './celebration.enum';
import { TEMPLATE_BY_CELEBRATION, celebrationVars } from './celebration-notification';

describe('celebration → bildirishnoma xaritasi', () => {
  const templates = new Map(NOTIFICATION_TEMPLATES_DEFAULT.templates.map((t) => [t.code, t]));

  it('har bir hodisa turi xaritada bor', () => {
    for (const type of Object.values(CelebrationType)) {
      expect(TEMPLATE_BY_CELEBRATION).toHaveProperty(type);
    }
  });

  /**
   * #9 ning o'zi aynan shu: shablon kodi bor, shablon yo'q (yoki
   * teskarisi) — hodisa jimgina xabarsiz qoladi.
   */
  it('xaritadagi har bir kod standart sozlamada mavjud', () => {
    const missing = Object.values(TEMPLATE_BY_CELEBRATION)
      .filter((code): code is string => code !== null)
      .filter((code) => !templates.has(code));
    expect(missing).toEqual([]);
  });

  it('taklif qabul qilinganidagi shablon ham bor (#29.1)', () => {
    expect(templates.has('INVITE_ACCEPTED')).toBe(true);
  });

  /**
   * `render` noma'lum kalitni o'z holicha qoldiradi, ya'ni
   * shablondagi har bir `{kalit}` ga xarita qiymat berishi shart —
   * aks holda foydalanuvchi matnda literal `{streak}` ko'radi.
   */
  it("shablon matnidagi har bir o'zgaruvchi hodisa payload'idan to'ladi", () => {
    const samples: Partial<Record<CelebrationType, Record<string, unknown>>> = {
      [CelebrationType.BADGE_UNLOCKED]: {
        badge: { code: 'first-step', name: { uz: 'Ilk qadam' }, iconUrl: 'https://x/b.png' },
        acorns: 20,
      },
      [CelebrationType.LEVEL_UP]: {
        level: { number: 2, name: { uz: 'Kitobxon' } },
        acornsTotal: 300,
      },
      [CelebrationType.LEADERBOARD_WIN]: { period: 'month', rank: 1, points: 900 },
      [CelebrationType.GIFT_READY]: {
        giftId: 'g-1',
        title: { uz: 'Oltin quti' },
        source: 'STREAK',
      },
      [CelebrationType.REWARD_UNLOCKED]: { rewardCode: 'road-300', title: { uz: 'Stiker' } },
      [CelebrationType.REVIEW_APPROVED]: { bookId: 'b-1', acorns: 15 },
      [CelebrationType.INVITE_QUALIFIED]: { acorns: 50, friendName: 'Madina' },
      [CelebrationType.STREAK_MILESTONE]: { streakDays: 7, acorns: 30 },
      [CelebrationType.STREAK_RESET]: { bestStreak: 40, previousStreak: 12 },
      [CelebrationType.FREEZE_USED]: { dayKey: '2026-11-01', streakKept: 9 },
    };

    for (const [type, payload] of Object.entries(samples)) {
      const code = TEMPLATE_BY_CELEBRATION[type as CelebrationType];
      const template = code ? templates.get(code) : undefined;
      expect(template).toBeDefined();

      const vars = celebrationVars(type as CelebrationType, payload!);
      const text = [
        template!.title.uz,
        template!.body.uz,
        template!.deepLink,
        template!.eyebrow?.uz ?? '',
      ].join(' ');
      const needed = Array.from(text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map((m) => m[1]);
      for (const key of needed) {
        expect(Object.keys(vars)).toContain(key);
      }
    }
  });

  it('nishon ikonkasi `imageUrl` ga tushadi (`imageSource: BADGE_ICON`)', () => {
    const vars = celebrationVars(CelebrationType.BADGE_UNLOCKED, {
      badge: { name: { uz: 'Ilk qadam' }, iconUrl: 'https://cdn/b.png' },
      acorns: 20,
    });
    expect(vars.imageUrl).toBe('https://cdn/b.png');
    expect(vars.badge).toEqual({ uz: 'Ilk qadam' });
  });

  it("ismsiz do'stda standart nom ishlatiladi", () => {
    const named = celebrationVars(CelebrationType.INVITE_QUALIFIED, {
      acorns: 50,
      friendName: 'Madina',
    });
    expect(named.friend).toBe('Madina');

    const unnamed = celebrationVars(CelebrationType.INVITE_QUALIFIED, {
      acorns: 50,
      friendName: null,
    });
    expect(unnamed.friend).toEqual(expect.objectContaining({ uz: "Do'stingiz" }));
  });

  it('mos kelmaydigan payload qiymatlari matnga tushmaydi', () => {
    // `jsonb` ichida har narsa bo'lishi mumkin; massiv yoki
    // `null` `String()` dan o'tsa matnga "[object Object]" yoki
    // "null" tushardi.
    const vars = celebrationVars(CelebrationType.STREAK_MILESTONE, {
      streakDays: [7],
      acorns: null,
    });
    expect(vars).toEqual({});
  });

  it("reyting davri matnga ko'p tilli nom bilan tushadi", () => {
    expect(
      celebrationVars(CelebrationType.LEADERBOARD_WIN, { period: 'week', rank: 2 }).period,
    ).toEqual(expect.objectContaining({ uz: 'Haftalik', ru: 'Недельный' }));
    // Noma'lum davr — kalit umuman qo'shilmaydi.
    expect(
      celebrationVars(CelebrationType.LEADERBOARD_WIN, { period: 'decade', rank: 2 }),
    ).not.toHaveProperty('period');
  });

  it("oyna bo'lib chiqadigan turlar bildirishnoma yasamaydi", () => {
    expect(TEMPLATE_BY_CELEBRATION[CelebrationType.GOAL_REACHED]).toBeNull();
    expect(TEMPLATE_BY_CELEBRATION[CelebrationType.BOOK_FINISHED]).toBeNull();
  });
});
