import { buildAppConfig } from './app-config.projection';

describe('buildAppConfig', () => {
  const build = (settings: any) => buildAppConfig(7, settings);

  it('saqlanmagan kalit blok qoldirmaydi', () => {
    expect(build({})).toEqual({ configVersion: 7 });
  });

  describe("gamification bloki uch kalitdan yig'iladi", () => {
    const settings = {
      gamification: {
        timezone: 'Asia/Tashkent',
        dayBoundaryTime: '03:00',
        currency: { name: { uz: "yong'oq" }, iconUrl: null },
        lateEventStreakWindowHours: 6,
      },
      antiCheat: {
        ebookPageTurnWindowSec: 2,
        minSecondsPerPage: 3,
        heartbeatIntervalSec: 60,
        maxDailyAcorns: 500,
        coverageRatio: 0.7,
      },
      earnRules: [
        { code: 'ACTIVE_MINUTE', amount: 1, isActive: true },
        { code: 'OLD_RULE', amount: 9, isActive: false },
      ],
    };

    it('faqat-server maydonlarni tashlaydi', () => {
      const { gamification } = build(settings);

      expect(gamification.lateEventStreakWindowHours).toBeUndefined();
      expect(gamification.antiCheat).toEqual({
        ebookPageTurnWindowSec: 2,
        minSecondsPerPage: 3,
        heartbeatIntervalSec: 60,
      });
      expect(gamification.timezone).toBe('Asia/Tashkent');
    });

    it('earnRules faqat faol qoidalar bilan', () => {
      expect(build(settings).gamification.earnRules).toEqual([
        { code: 'ACTIVE_MINUTE', amount: 1, isActive: true },
      ]);
    });
  });

  it('dailyGoal → goal (yuqori daraja), removedOptionMigration tashlanadi', () => {
    const config = build({
      dailyGoal: { options: [10, 20], changeAppliesFrom: 'TOMORROW', removedOptionMigration: {} },
    });

    expect(config.goal).toEqual({ options: [10, 20], changeAppliesFrom: 'TOMORROW' });
    expect(config.gamification).toBeUndefined();
  });

  it('yashirin nishon ilovaga chiqmaydi', () => {
    const config = build({
      badges: [
        { code: 'FIRST_STEP', isActive: true },
        { code: 'ALLOMA_2026', isActive: true, isHidden: true },
        { code: 'OLD', isActive: false },
      ],
    });

    expect(config.badges.map((b: any) => b.code)).toEqual(['FIRST_STEP']);
  });

  it('rewards.catalog faqat serverda qoladi', () => {
    const config = build({
      rewards: {
        catalog: [{ code: 'FREEZE_1', params: { count: 1 } }],
        road: [{ acorns: 300, rewardCode: 'FREEZE_1', isActive: true }],
        streak: [],
        rules: [{ uz: 'Qoida' }],
      },
    });

    expect(config.rewards.catalog).toBeUndefined();
    expect(config.rewards.road).toHaveLength(1);
    expect(config.rewards.rules).toEqual([{ uz: 'Qoida' }]);
  });

  it("sovg'a qutisidan faqat ko'rinish maydonlari chiqadi", () => {
    const config = build({
      giftBoxes: [
        {
          code: 'STREAK_7_BOX',
          title: { uz: "Sovg'a" },
          eyebrow: { uz: '7 KUN' },
          iconUrl: null,
          trigger: 'STREAK_DAYS',
          triggerValue: 7,
          contents: [{ rewardCode: 'FREEZE_1', weight: 100 }],
          isActive: true,
        },
      ],
    });

    expect(config.giftBoxes[0]).toEqual({
      code: 'STREAK_7_BOX',
      title: { uz: "Sovg'a" },
      eyebrow: { uz: '7 KUN' },
      iconUrl: null,
    });
  });

  it("avatars kaliti ikkita yuqori daraja blokiga bo'linadi", () => {
    const config = build({
      avatars: {
        avatars: [
          { code: 'OLMAXON', isActive: true },
          { code: 'OLD', isActive: false },
        ],
        frames: [{ code: 'FRAME_GOLD', isActive: true }],
      },
    });

    expect(config.avatars.map((a: any) => a.code)).toEqual(['OLMAXON']);
    expect(config.frames.map((f: any) => f.code)).toEqual(['FRAME_GOLD']);
  });

  describe('wrapped', () => {
    const settings = {
      wrapped: {
        year: 2026,
        availableFrom: '2026-12-20',
        availableUntil: '2027-01-31',
        minActivityMinutes: 60,
        maxTopPercent: 50,
        cards: [
          { code: 'BOOKS', isEnabled: true },
          { code: 'PAGES', isEnabled: false },
          { code: 'HOURS', isEnabled: true },
        ],
      },
    };

    it('cards kodlar massiviga aylanadi, tartib saqlanadi', () => {
      expect(build(settings).wrapped.cards).toEqual(['BOOKS', 'HOURS']);
    });

    it("sanalar Toshkent mintaqasi bilan ISO ga o'giriladi", () => {
      const { wrapped } = build(settings);

      expect(wrapped.availableFrom).toBe('2026-12-20T00:00:00+05:00');
      expect(wrapped.availableUntil).toBe('2027-01-31T23:59:59+05:00');
      expect(wrapped.minActivityMinutes).toBeUndefined();
      // Chegarani server qo'llaydi, ilova `cards` ga qaraydi.
      expect(wrapped.maxTopPercent).toBeUndefined();
    });
  });

  it("celebrations uch joyga bo'linadi", () => {
    const config = build({
      celebrations: {
        events: { GOAL_REACHED: { title: { uz: 'Bajarildi' } } },
        modalOrder: ['GOAL_REACHED', 'LEVEL_UP'],
        mascot: { sleepyAfterTime: '22:00' },
      },
    });

    expect(config.texts.celebrations.GOAL_REACHED.title.uz).toBe('Bajarildi');
    expect(config.texts.modalOrder).toEqual(['GOAL_REACHED', 'LEVEL_UP']);
    expect(config.mascot).toEqual({ sleepyAfterTime: '22:00' });
  });

  describe('leaderboards', () => {
    const settings = {
      leaderboards: {
        types: [
          { scope: 'FRIENDS', period: 'WEEK', isEnabled: true, minMinutesToAppear: 10 },
          { scope: 'FRIENDS', period: 'MONTH', isEnabled: true, topListSize: 50 },
          { scope: 'FRIENDS', period: 'YEAR', isEnabled: false },
          { scope: 'GLOBAL', period: 'WEEK', isEnabled: true, prizeBanner: {} },
        ],
        tieBreak: 'EARLIEST',
        weekStartsOn: 'MONDAY',
        disclaimer: { uz: 'Eslatma' },
      },
    };

    it('types → tabs, kichik harfda, yoqilganlari', () => {
      expect(build(settings).leaderboards.tabs).toEqual([
        { scope: 'friends', periods: ['week', 'month'] },
        { scope: 'global', periods: ['week'] },
      ]);
    });

    it('faqat-server maydonlar chiqmaydi', () => {
      const { leaderboards } = build(settings);

      expect(leaderboards.weekStartsOn).toBeUndefined();
      expect(leaderboards.types).toBeUndefined();
      expect(leaderboards.tieBreak).toBe('EARLIEST');
      expect(JSON.stringify(leaderboards)).not.toContain('minMinutesToAppear');
    });
  });

  it("invites referral va earnRules[INVITE] dan yig'iladi", () => {
    const config = build({
      referral: {
        inviteeBonusAcorns: 20,
        ctaLabel: { uz: 'Taklif' },
        sameDeviceBlocks: true,
        inviteLinkBase: 'https://falaq.uz/i/',
      },
      earnRules: [
        { code: 'INVITE', amount: 50, params: { inviteeMinMinutes: 10 }, isActive: true },
      ],
    });

    expect(config.invites).toEqual({
      inviteeBonusAcorns: 20,
      ctaLabel: { uz: 'Taklif' },
      rewardAcorns: 50,
      inviteeMinMinutes: 10,
      isActive: true,
      // B11: normallashtirilgan, standartda o'chiq.
      subscriptionProgram: {
        enabled: false,
        inviteeTrialDays: 3,
        inviteeMaxAccountAgeDays: 7,
        inviterRewardDays: 90,
        friendsPerReward: 5,
      },
    });
  });

  it("reviews uch kalitdan yig'iladi va teglar sortOrder bo'yicha", () => {
    const config = build({
      reviewSettings: { maxChars: 500, ratingLabels: {}, requireCompletion: true },
      reviewTags: [
        { code: 'B', sortOrder: 2, isActive: true },
        { code: 'A', sortOrder: 1, isActive: true },
        { code: 'C', sortOrder: 3, isActive: false },
      ],
      earnRules: [{ code: 'REVIEW', amount: 15, params: { minChars: 50 } }],
    });

    expect(config.reviews.tags.map((t: any) => t.code)).toEqual(['A', 'B']);
    expect(config.reviews.minCharsForReward).toBe(50);
    expect(config.reviews.maxChars).toBe(500);
    // Ilova baholash tugmasini shu bayroqqa qarab yashiradi.
    expect(config.reviews.requireCompletion).toBe(true);
  });

  it('requireCompletion normalizatsiya qilinadi — ilova va server bir xil talqin qilsin', () => {
    // Sozlama sxemasiz JSONB: admin `"true"` satrini saqlab qo'ysa,
    // server uni `boolean` emas deb standartga tushiradi. Proyeksiya
    // xom qiymatni uzatsa, ilova truthy satrni "yoqilgan" deb o'qib,
    // server bilan teskari holatda qolardi.
    const raw = (value: unknown) =>
      build({ reviewSettings: { maxChars: 500, ratingLabels: {}, requireCompletion: value } })
        .reviews.requireCompletion;

    expect(raw('true')).toBe(false);
    expect(raw('false')).toBe(false);
    expect(raw(1)).toBe(false);
    expect(raw(null)).toBe(false);
    expect(raw(true)).toBe(true);
    expect(raw(false)).toBe(false);

    // Kalit umuman bo'lmasa ham maydon javobda bo'ladi (migratsiya
    // eski qatorlarni to'ldiradi, lekin javob undan oldin ham
    // to'liq bo'lsin).
    expect(
      build({ reviewSettings: { maxChars: 500, ratingLabels: {} } }).reviews.requireCompletion,
    ).toBe(false);
  });

  it('quoteCategories → highlightCategories, arxivdagilar ham', () => {
    const config = build({
      quoteCategories: {
        categories: [
          { code: 'IMPORTANT', index: 0, isActive: true },
          { code: 'OLD', index: 1, isActive: false },
        ],
      },
    });

    expect(config.highlightCategories).toHaveLength(2);
  });

  describe('search', () => {
    it('faqat genres va popularAuthors.limit chiqadi', () => {
      const config = build({
        search: {
          genres: { mode: 'MANUAL', categoryIds: ['c1'], limit: 6, showCounts: true },
          popularAuthors: { pinnedAuthorIds: ['a1'], autoFill: true, limit: 8 },
          synonyms: [['a', 'b']],
          normalization: { latinCyrillic: true },
        },
      });

      expect(config.search).toEqual({
        genres: { categoryIds: ['c1'], limit: 6, showCounts: true },
        popularAuthors: { limit: 8 },
      });
    });

    it("AUTO rejimda categoryIds bo'shatiladi", () => {
      const config = build({
        search: { genres: { mode: 'AUTO', categoryIds: ['c1'], limit: 6 } },
      });

      expect(config.search.genres.categoryIds).toEqual([]);
    });
  });

  it("homeSections → home, o'chirilgan bo'limlar tashlanadi", () => {
    const config = build({
      homeSections: {
        audioMaxDurationFilterSec: 3600,
        books: [
          { code: 'BANNERS', enabled: true },
          { code: 'GOLD_UPSELL', enabled: false },
        ],
        audio: [{ code: 'NEW_AUDIO', enabled: true }],
      },
    });

    expect(config.home.books.map((s: any) => s.code)).toEqual(['BANNERS']);
    expect(config.home.audio).toHaveLength(1);
    expect(config.home.audioMaxDurationFilterSec).toBe(3600);
  });

  it('notificationTemplates → notifications.types, shablonlar chiqmaydi', () => {
    const config = build({
      notificationTemplates: {
        types: [
          { code: 'B', sortOrder: 2, userConfigurable: true },
          { code: 'A', sortOrder: 1, userConfigurable: true },
          { code: 'SYS', sortOrder: 3, userConfigurable: false },
        ],
        templates: { NEW_BOOK: { title: {} } },
        limits: { maxPerDay: 3 },
      },
    });

    expect(config.notifications).toEqual({
      types: [
        { code: 'A', sortOrder: 1, userConfigurable: true },
        { code: 'B', sortOrder: 2, userConfigurable: true },
      ],
    });
  });

  it('paymentMethods → payments, yoqilganlari va tanlangan maydonlar', () => {
    const config = build({
      paymentMethods: {
        methods: [
          {
            code: 'PAYME',
            name: { uz: 'Payme' },
            iconUrl: null,
            supportsAutoRenew: false,
            isEnabled: true,
            sortOrder: 1,
            merchantId: 'maxfiy',
          },
          { code: 'CLICK', isEnabled: false, sortOrder: 2 },
        ],
        defaultMethod: 'PAYME',
      },
    });

    expect(config.payments).toEqual({
      methods: [{ code: 'PAYME', name: { uz: 'Payme' }, iconUrl: null, supportsAutoRenew: false }],
      defaultMethod: 'PAYME',
    });
  });

  describe('nuqsonli qator ommaviy javobni buzmaydi', () => {
    it("null elementlar ro'yxatlardan tashlanadi", () => {
      const config = build({
        giftBoxes: [null, { code: 'B', title: {}, isActive: true }],
        paymentMethods: { methods: [null, { code: 'PAYME', isEnabled: true }] },
        badges: [null, { code: 'A' }],
        reviewTags: [null, { code: 'T' }],
      });

      expect(config.giftBoxes).toEqual([{ code: 'B', title: {}, iconUrl: undefined }]);
      expect(config.payments.methods).toHaveLength(1);
      expect(config.badges).toHaveLength(1);
      expect(config.reviews.tags).toHaveLength(1);
      expect(JSON.stringify(config)).not.toContain('null,');
    });

    it("kodi to'ldirilmagan wrapped kartasi tashlanadi", () => {
      const config = build({
        wrapped: { cards: [{ isEnabled: true }, { code: 'BOOKS', isEnabled: true }] },
      });

      expect(config.wrapped.cards).toEqual(['BOOKS']);
    });

    it('bironta maydon topilmasa blok umuman chiqmaydi', () => {
      // `genres` da faqat `mode` bor — u faqat-server, demak ilovaga
      // yuboradigan narsa yo'q; bo'sh `{}` blok qoldirilmaydi.
      expect(build({ search: { genres: { mode: 'MANUAL' } } }).search).toBeUndefined();
      expect(build({ antiCheat: { maxDailyAcorns: 500 } }).gamification).toBeUndefined();
    });
  });

  describe('survey', () => {
    it('faqat faol variantlar, `code` + `label`, tartib bilan (B12)', () => {
      const config = build({
        survey: {
          enabled: true,
          heardFromOptions: [
            { code: 'telegram', label: { uz: 'Telegram' }, sortOrder: 2, isActive: true },
            { code: 'instagram', label: { uz: 'Instagram' }, sortOrder: 1, isActive: true },
            { code: 'radio', label: { uz: 'Radio' }, sortOrder: 3, isActive: false },
          ],
        },
      });

      expect(config.survey).toEqual({
        enabled: true,
        heardFromOptions: [
          { code: 'instagram', label: { uz: 'Instagram' } },
          { code: 'telegram', label: { uz: 'Telegram' } },
        ],
      });
    });

    it('kalit saqlanmagan bo‘lsa blok chiqmaydi', () => {
      expect(build({}).survey).toBeUndefined();
    });
  });

  describe('regions', () => {
    it('faqat kod va nom chiqadi, `sortOrder` bo‘yicha', () => {
      // Ilova ro'yxatni shundan oladi va **faqat kodni** yuboradi.
      const config = build({
        regions: [
          { code: 'UZ-SA', name: { uz: 'Samarqand' }, sortOrder: 2, isActive: true },
          { code: 'UZ-TK', name: { uz: 'Toshkent' }, sortOrder: 1, isActive: true },
        ],
      });

      expect(config.regions).toEqual([
        { code: 'UZ-TK', name: { uz: 'Toshkent' } },
        { code: 'UZ-SA', name: { uz: 'Samarqand' } },
      ]);
    });

    it('`isActive: false` chiqmaydi', () => {
      // Ro'yxatdan chiqarilgan viloyat yangi manzilda tanlanmasin;
      // eski yozuvdagi snapshot nom esa joyida qoladi.
      const config = build({
        regions: [
          { code: 'UZ-SA', name: { uz: 'Samarqand' }, sortOrder: 1, isActive: true },
          { code: 'UZ-BU', name: { uz: 'Buxoro' }, sortOrder: 2, isActive: false },
        ],
      });

      expect(config.regions).toHaveLength(1);
      expect(JSON.stringify(config.regions)).not.toContain('Buxoro');
    });

    it('sozlama yo‘q bo‘lsa blok ham yo‘q', () => {
      // Qolgan bloklar bilan bir qoida.
      expect(build({}).regions).toBeUndefined();
    });

    it('kodni katta harfga keltiradi — ilova aynan shuni yuboradi', () => {
      const config = build({ regions: [{ code: 'uz-sa', name: { uz: 'Samarqand' } }] });
      expect(config.regions).toEqual([{ code: 'UZ-SA', name: { uz: 'Samarqand' } }]);
    });

    it('massiv bo‘lmagan sozlamada standart ro‘yxatga qaytadi', () => {
      // Server ham shunday qiladi (`parseRegions`), ya'ni ilova
      // ko'rgan ro'yxat server qabul qilganiga mos keladi.
      expect(build({ regions: {} }).regions).toHaveLength(14);
    });
  });

  it('prizes va reviewModeration hech qayerda chiqmaydi', () => {
    const config = build({
      prizes: { tables: [{ code: 'T1' }] },
      reviewModeration: { moderationMode: 'POST' },
    });

    expect(JSON.stringify(config)).not.toContain('T1');
    expect(JSON.stringify(config)).not.toContain('moderationMode');
  });

  /**
   * Admin panel hali `startsAt`/`endsAt` yuborib turadi (eski
   * hujjat bo'yicha). Server ularni o'qimaydi — oyna har doim
   * kalendar yil — lekin `omit` ishlatilganda ular **mobilga
   * chiqib ketardi** va ilova oynani shundan hisoblashi mumkin
   * edi. Oq ro'yxat shuni to'sadi.
   */
  it("`yearlyChallenge` da faqat ma'lum maydonlar chiqadi", () => {
    const config = buildAppConfig(1, {
      yearlyChallenge: {
        year: 2026,
        title: { uz: '{year} marafoni' },
        defaultTargetBooks: 24,
        userCanChangeTarget: false,
        targetOptions: [12, 24],
        countsAudio: true,
        completionBadgeCode: 'MARATHONER',
        startsAt: '2026-01-01',
        endsAt: '2026-12-31',
        targetsByYear: { '2026': 4 },
        startDate: '2026-11-01',
      },
    } as never);

    expect(Object.keys(config.yearlyChallenge).sort()).toEqual([
      'countsAudio',
      'defaultTargetBooks',
      'targetOptions',
      'title',
      'userCanChangeTarget',
      'year',
    ]);
    // Amaldagi maqsad — `targetsByYear` dan.
    expect(config.yearlyChallenge.defaultTargetBooks).toBe(4);
  });
});
