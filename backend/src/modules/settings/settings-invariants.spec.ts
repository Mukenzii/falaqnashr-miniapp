import { relatedKeysFor, validateSetting } from './settings-invariants';

describe('validateSetting', () => {
  describe('kodlar', () => {
    it("ilgari saqlangan kod yo'qolsa xato", () => {
      const errors = validateSetting('badges', [{ code: 'A' }, { code: 'B' }], [{ code: 'A' }]);

      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('"B"');
      expect(errors[0]).toContain('isActive: false');
    });

    it("isActive: false bilan o'chirish ruxsat etiladi", () => {
      expect(validateSetting('badges', [{ code: 'A' }], [{ code: 'A', isActive: false }])).toEqual(
        [],
      );
    });

    it("yangi kod qo'shish ruxsat etiladi", () => {
      expect(validateSetting('badges', [{ code: 'A' }], [{ code: 'A' }, { code: 'B' }])).toEqual(
        [],
      );
    });

    it('takrorlangan kod xato', () => {
      expect(validateSetting('reviewTags', null, [{ code: 'A' }, { code: 'A' }])[0]).toContain(
        'takrorlangan',
      );
    });

    it("ichki ro'yxatlarda ham ishlaydi (avatars.avatars va avatars.frames)", () => {
      const before = { avatars: [{ code: 'OLMAXON' }], frames: [{ code: 'FRAME_GOLD' }] };
      const after = { avatars: [{ code: 'OLMAXON' }], frames: [] };

      expect(validateSetting('avatars', before, after)[0]).toContain('FRAME_GOLD');
    });

    it("kod ro'yxati yo'q kalitlarga tegmaydi", () => {
      expect(validateSetting('streak', { freezeMax: 2 }, { freezeMax: 3 })).toEqual([]);
    });
  });

  describe('quoteCategories', () => {
    const cat = (code: string, index: number) => ({ code, index });

    it("mavjud turkumning indeksi o'zgarsa xato", () => {
      const errors = validateSetting(
        'quoteCategories',
        { categories: [cat('IMPORTANT', 0)] },
        { categories: [cat('IMPORTANT', 3)] },
      );

      expect(errors[0]).toContain('IMPORTANT');
      expect(errors[0]).toContain('iqtiboslarning rangiga');
    });

    it('takrorlangan indeks xato', () => {
      expect(
        validateSetting('quoteCategories', null, {
          categories: [cat('A', 0), cat('B', 0)],
        })[0],
      ).toContain('takrorlangan');
    });

    it('kodi hali kiritilmagan qator ham takrorni yashirmaydi', () => {
      const errors = validateSetting('quoteCategories', null, {
        categories: [{ index: 0 }, { code: 'A', index: 0 }],
      });

      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('takrorlangan');
      expect(errors[0]).not.toContain('undefined');
    });

    it("yangi turkum keyingi indeks bilan qo'shilsa — joyida", () => {
      expect(
        validateSetting(
          'quoteCategories',
          { categories: [cat('A', 0)] },
          { categories: [cat('A', 0), cat('B', 1)] },
        ),
      ).toEqual([]);
    });
  });

  describe('earnRules', () => {
    const rule = (thresholdPercent: number) => [
      { code: 'BOOK_FINISHED', params: { thresholdPercent } },
    ];

    it("thresholdPercent 95 dan kam bo'lsa xato", () => {
      expect(validateSetting('earnRules', null, rule(80))[0]).toContain('95');
    });

    it.each([95, 100])('%i — joyida', (value) => {
      expect(validateSetting('earnRules', null, rule(value))).toEqual([]);
    });

    it('maydon berilmasa tekshirilmaydi', () => {
      expect(validateSetting('earnRules', null, [{ code: 'BOOK_FINISHED', params: {} }])).toEqual(
        [],
      );
    });
  });

  describe('havolalar', () => {
    it("rewards.road ichidagi rewardCode o'z katalogida bo'lsin", () => {
      const errors = validateSetting('rewards', null, {
        catalog: [{ code: 'FREEZE_1' }],
        road: [{ acorns: 300, rewardCode: 'YOQ' }],
      });

      expect(errors[0]).toContain('"YOQ"');
      expect(errors[0]).toContain('rewards');
    });

    it('giftBoxes.contents.rewardCode rewards.catalog da tekshiriladi', () => {
      const errors = validateSetting(
        'giftBoxes',
        null,
        [{ code: 'BOX', contents: [{ rewardCode: 'YOQ' }] }],
        { rewards: { catalog: [{ code: 'FREEZE_1' }] } },
      );

      expect(errors[0]).toContain('"YOQ"');
    });

    it("havola qilingan kalit hali saqlanmagan bo'lsa tekshirilmaydi", () => {
      expect(
        validateSetting(
          'giftBoxes',
          null,
          [{ code: 'BOX', contents: [{ rewardCode: 'YOQ' }] }],
          {},
        ),
      ).toEqual([]);
    });

    it('avatarCodes massivi avatars.avatars ga ishora qiladi', () => {
      const related = { avatars: { avatars: [{ code: 'KITOBXON' }], frames: [] } };

      expect(
        validateSetting(
          'rewards',
          null,
          { catalog: [{ code: 'P', params: { avatarCodes: ['KITOBXON'] } }] },
          related,
        ),
      ).toEqual([]);
      expect(
        validateSetting(
          'rewards',
          null,
          { catalog: [{ code: 'P', params: { avatarCodes: ['KITOBXON', 'YOQ'] } }] },
          related,
        )[0],
      ).toContain('"YOQ"');
    });

    it('yearlyChallenge.completionBadgeCode badges da tekshiriladi', () => {
      expect(
        validateSetting(
          'yearlyChallenge',
          null,
          { completionBadgeCode: 'MARATHONER' },
          {
            badges: [{ code: 'MARATHONER' }],
          },
        ),
      ).toEqual([]);
    });
  });

  describe('relatedKeysFor', () => {
    it.each([
      ['rewards', ['giftBoxes', 'badges', 'avatars']],
      ['giftBoxes', ['rewards']],
      ['yearlyChallenge', ['badges']],
      ['streak', []],
    ])('%s', (key, expected) => {
      expect(relatedKeysFor(key as any)).toEqual(expected);
    });
  });
});

describe('prizes — sovrin havolalari', () => {
  const badges = [{ code: 'MONTH_SILVER' }];
  const avatars = { frames: [{ code: 'FRAME_TOP10' }], avatars: [] };
  const rewards = { catalog: [{ code: 'GIFT_BOOK' }] };

  function prizes(reward: Record<string, unknown>) {
    return {
      tables: [
        {
          scope: 'GLOBAL',
          period: 'MONTH',
          isEnabled: true,
          title: { uz: 'A' },
          tiers: [{ rankFrom: 1, rankTo: 1, kind: 'GOLD', title: { uz: 'X' }, rewards: [reward] }],
        },
      ],
    };
  }

  it('katalogdagi kodlar qabul qilinadi', () => {
    const errors = validateSetting(
      'prizes',
      null,
      prizes({ type: 'BADGE', badgeCode: 'MONTH_SILVER' }),
      {
        badges,
        avatars,
        rewards,
      },
    );

    expect(errors).toEqual([]);
  });

  /** `requiresReview` berilmaydi — standart `true`. */
  function autoTable(reward: Record<string, unknown>) {
    return {
      tables: [
        {
          scope: 'FRIENDS',
          period: 'WEEK',
          isEnabled: true,
          title: { uz: 'A' },
          requiresReview: false,
          autoAward: { minParticipants: 3, minPoints: 50 },
          tiers: [{ rankFrom: 1, rankTo: 1, kind: 'BADGE', title: { uz: 'X' }, rewards: [reward] }],
        },
      ],
    };
  }

  it('avtomatik jadvalda obuna sovrini rad etiladi', () => {
    const errors = validateSetting(
      'prizes',
      null,
      autoTable({ type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 365 }),
      { badges, avatars, rewards },
    );

    expect(errors.join(' ')).toContain('SUBSCRIPTION_GRANT');
  });

  it("avtomatik jadvalda jismoniy sovg'a rad etiladi", () => {
    const errors = validateSetting(
      'prizes',
      null,
      autoTable({ type: 'PHYSICAL_ITEM', title: { uz: 'Kitob' }, quantity: 1 }),
      { badges, avatars, rewards },
    );

    expect(errors.join(' ')).toContain('PHYSICAL_ITEM');
  });

  it('avtomatik jadvalda nishon qabul qilinadi', () => {
    const errors = validateSetting(
      'prizes',
      null,
      autoTable({ type: 'BADGE', badgeCode: 'MONTH_SILVER' }),
      { badges, avatars, rewards },
    );

    expect(errors).toEqual([]);
  });

  it("ko'rib chiqiladigan jadvalda obuna sovrini qabul qilinadi", () => {
    const errors = validateSetting(
      'prizes',
      null,
      prizes({ type: 'SUBSCRIPTION_GRANT', tier: 'GOLD', days: 365 }),
      { badges, avatars, rewards },
    );

    expect(errors).toEqual([]);
  });

  it("katalogda yo'q nishon kodi rad etiladi", () => {
    const errors = validateSetting('prizes', null, prizes({ type: 'BADGE', badgeCode: 'YOQ' }), {
      badges,
      avatars,
      rewards,
    });

    expect(errors.join(' ')).toContain('YOQ');
  });

  it("katalogda yo'q ramka kodi rad etiladi", () => {
    const errors = validateSetting(
      'prizes',
      null,
      prizes({ type: 'PROFILE_FRAME', frameId: 'fr-top10' }),
      { badges, avatars, rewards },
    );

    expect(errors.join(' ')).toContain('fr-top10');
  });

  it("katalogda yo'q sovg'a kodi rad etiladi", () => {
    const errors = validateSetting(
      'prizes',
      null,
      prizes({ type: 'REWARD_REF', rewardCode: 'YOQ_SOVGA' }),
      { badges, avatars, rewards },
    );

    expect(errors.join(' ')).toContain('YOQ_SOVGA');
  });

  it("bog'liq kalitlar ro'yxati to'liq", () => {
    expect(relatedKeysFor('prizes').sort()).toEqual(['avatars', 'badges', 'rewards']);
  });

  describe('regions (Qaror Q6)', () => {
    const ok = [
      { code: 'UZ-SA', name: { uz: 'Samarqand' }, sortOrder: 1, isActive: true },
      { code: 'UZ-TK', name: { uz: 'Toshkent shahri' }, sortOrder: 2, isActive: true },
    ];

    it('to‘g‘ri ro‘yxat o‘tadi', () => {
      expect(validateSetting('regions', ok, ok)).toEqual([]);
    });

    it('noto‘g‘ri kod shakli rad etiladi', () => {
      // `parseRegions` bunday yozuvni jimgina tashlab ketardi:
      // admin 200 olib, viloyat ro'yxatda paydo bo'lmasdi.
      const errors = validateSetting('regions', [], [{ code: 'samarqand', name: { uz: 'S' } }]);
      expect(errors.join()).toContain('ISO 3166-2');
    });

    it('`name.uz` siz yozuv rad etiladi', () => {
      const errors = validateSetting('regions', [], [{ code: 'UZ-SA', name: { ru: 'Самарканд' } }]);
      expect(errors.join()).toContain('name.uz');
    });

    it('massiv bo‘lmasa rad etiladi', () => {
      expect(validateSetting('regions', [], {}).join()).toContain('massiv');
    });

    it('takroriy kod rad etiladi', () => {
      const errors = validateSetting(
        'regions',
        [],
        [...ok, { code: 'UZ-SA', name: { uz: 'Yana' } }],
      );
      expect(errors.join()).toContain('takrorlangan');
    });

    it('saqlangan kodni o‘chirib bo‘lmaydi — `isActive: false` kerak', () => {
      // `users.region_code` va yetkazib berish yozuvlari kodga
      // tayanadi; o'chirilsa profil `regionName: null` qaytarardi.
      const errors = validateSetting('regions', ok, [ok[0]]);
      expect(errors.join()).toContain('UZ-TK');
      expect(errors.join()).toContain('isActive: false');
    });

    it('kichik harfli kod qabul qilinadi va normallashtiriladi', () => {
      // Panel kodni katta harfga keltirishi shart emas: `parseRegion`
      // uni baribir `trim().toUpperCase()` qiladi.
      const stored = [{ code: 'UZ-SA', name: { uz: 'Samarqand' } }];
      const sent = [{ code: ' uz-sa ', name: { uz: 'Samarqand' } }];
      expect(validateSetting('regions', stored, sent)).toEqual([]);
    });

    it('kichik harfli saqlangan kodni tuzatish boshi berk ko‘chaga olib kelmaydi', () => {
      // Xom solishtirishda `uz-sa` → `UZ-SA` "kod olib tashlandi" deb
      // rad etilardi, kichik harfda qoldirish esa shakl tekshiruvidan
      // o'tmasdi — ya'ni hujjatni umuman saqlab bo'lmasdi.
      const stored = [{ code: 'uz-sa', name: { uz: 'Samarqand' } }];
      expect(
        validateSetting('regions', stored, [{ code: 'UZ-SA', name: { uz: 'Samarqand' } }]),
      ).toEqual([]);
    });

    it('hech qachon o‘qilmagan buzuq kodni olib tashlash mumkin', () => {
      // `samarqand` ni `parseRegions` baribir tashlab ketgan, ya'ni unga
      // hech bir profil tayanmaydi — himoya qilishning ma'nosi yo'q.
      const stored = [...ok, { code: 'samarqand', name: { uz: 'Xato' } }];
      expect(validateSetting('regions', stored, ok)).toEqual([]);
    });

    it('`sortOrder` satr bo‘lsa rad etiladi', () => {
      const errors = validateSetting(
        'regions',
        [],
        [{ code: 'UZ-SA', name: { uz: 'S' }, sortOrder: '11' }],
      );
      expect(errors.join()).toContain('sortOrder');
    });

    it('sozlama hali yozilmagan bo‘lsa birinchi saqlash erkin', () => {
      // Himoya faqat haqiqatan saqlangan hujjatga nisbatan. Aks holda
      // toza muhitda birinchi `PUT` 14 ta "kod olib tashlandi" xatosi
      // bilan rad etilardi va panel uni bajara olmasdi — standart
      // ro'yxat hech bir ochiq endpointda ko'rinmaydi.
      expect(validateSetting('regions', null, [ok[0]])).toEqual([]);
      expect(validateSetting('regions', undefined, [ok[0]])).toEqual([]);
      expect(validateSetting('regions', [], [ok[0]])).toEqual([]);
      expect(validateSetting('regions', {}, [ok[0]])).toEqual([]);
    });

    it('saqlangandan keyin esa himoya ishlaydi', () => {
      expect(validateSetting('regions', ok, [ok[0]]).join()).toContain('UZ-TK');
    });

    it('`isActive` satr bo‘lsa rad etiladi', () => {
      // `parseRegion` faqat mantiqiy `false` ni o'chirilgan deb biladi,
      // ya'ni `"false"` yuborilsa viloyat faol qolaverardi — admin esa
      // uni ro'yxatdan chiqardim deb o'ylardi.
      const errors = validateSetting('regions', ok, [ok[0], { ...ok[1], isActive: 'false' }]);
      expect(errors.join()).toContain('isActive');
    });

    it('`isActive: false` qilish mumkin', () => {
      const disabled = [ok[0], { ...ok[1], isActive: false }];
      expect(validateSetting('regions', ok, disabled)).toEqual([]);
    });
  });
});
