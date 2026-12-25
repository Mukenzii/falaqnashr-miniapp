import {
  APP_CONFIG_SETTING_KEYS,
  bumpsConfigVersion,
  isSettingKey,
  PUBLIC_SETTING_KEYS,
  SETTING_KEYS,
  SETTING_REGISTRY,
} from './settings-registry';

describe('settings-registry', () => {
  it('ADMIN_API §2 dagi 28 ta kalitning hammasini qamraydi', () => {
    const v2Keys = [
      'contacts',
      'support',
      'featureFlags',
      'gamification',
      'antiCheat',
      'earnRules',
      'dailyGoal',
      'streak',
      'levels',
      'badges',
      'rewards',
      'giftBoxes',
      'avatars',
      'yearlyChallenge',
      'wrapped',
      'celebrations',
      'leaderboards',
      'prizes',
      'referral',
      'reviewTags',
      'reviewSettings',
      'reviewModeration',
      'quoteCategories',
      'search',
      'homeSections',
      'notificationTemplates',
      'subscription',
      'paymentMethods',
    ];
    expect(v2Keys).toHaveLength(28);
    expect(SETTING_KEYS).toEqual(expect.arrayContaining(v2Keys));
  });

  it("v2 dan oldingi content.docxStyleMap kaliti ham yoziladigan bo'lib qoladi", () => {
    // DocxConvertService uni o'qiydi — reyestrdan tushib qolsa adminka
    // uni yangilay olmay qolardi (PUT 400).
    expect(isSettingKey('content.docxStyleMap')).toBe(true);
    expect(bumpsConfigVersion('content.docxStyleMap')).toBe(false);
  });

  it("ommaviy GET /settings da faqat contacts va support bo'ladi", () => {
    expect(PUBLIC_SETTING_KEYS).toEqual(['contacts', 'support']);
  });

  it("app-config qolgan ochiq kalitlardan yig'iladi", () => {
    expect(APP_CONFIG_SETTING_KEYS).toHaveLength(26);
    expect(APP_CONFIG_SETTING_KEYS).toContain('regions');
    expect(APP_CONFIG_SETTING_KEYS).toContain('survey');
    expect(APP_CONFIG_SETTING_KEYS).not.toContain('prizes');
    expect(APP_CONFIG_SETTING_KEYS).not.toContain('reviewModeration');
  });

  it('faqat-server kalit configVersion ni oshirmaydi', () => {
    expect(bumpsConfigVersion('reviewModeration')).toBe(false);
    // `prizes` app-config'da yo'q, lekin GET /leaderboards/prizes keshi uchun oshadi.
    expect(bumpsConfigVersion('prizes')).toBe(true);
    expect(bumpsConfigVersion('levels')).toBe(true);
  });

  it('isSettingKey prototip kalitlarini rad etadi', () => {
    expect(isSettingKey('__proto__')).toBe(false);
    expect(isSettingKey('constructor')).toBe(false);
    expect(isSettingKey('toString')).toBe(false);
    expect(isSettingKey('levels')).toBe(true);
  });

  it('har kalitda yorliq bor (audit jurnali uchun)', () => {
    for (const key of SETTING_KEYS) {
      expect(SETTING_REGISTRY[key].label.length).toBeGreaterThan(0);
    }
  });
});
