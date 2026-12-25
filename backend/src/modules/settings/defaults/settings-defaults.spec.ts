import { parseAntiCheat } from '@modules/gamification/anti-cheat';
import { parseBadgeRules } from '@modules/gamification/badge-rules';
import { parseEarnRules } from '@modules/gamification/earn-rules';
import { parseGiftBoxRules } from '@modules/gamification/gift-box-rules';
import { parseGoalRules } from '@modules/gamification/goal-settings';
import { parseLevelRules } from '@modules/gamification/level-rules';
import { parseRewardRules } from '@modules/gamification/reward-rules';
import { parseStreakRules } from '@modules/gamification/streak-settings';
import { SETTING_KEYS, SETTING_REGISTRY } from '../settings-registry';
import { validateSetting } from '../settings-invariants';
import { isAllowedDeepLink } from '@modules/notifications/deep-link';
import { parseNotificationRules } from '@modules/notifications/notification-settings';
import { NOTIFICATION_TEMPLATES_DEFAULT } from './notification-templates.defaults';
import { SETTING_DEFAULTS } from './index';

/**
 * Standart qiymatlar **ish vaqtidagi tahlilchilardan** o'tishi
 * shart.
 *
 * Seed va tahlilchi ajralib qolsa, bo'sh bazaga yozilgan
 * qiymatni server o'zi rad etib, jimgina zaxiraga qaytardi —
 * admin esa panelda "sozlangan" qiymatni ko'rib turardi.
 */
describe('standart sozlamalar', () => {
  it('faqat reyestrdagi kalitlarni yozadi', () => {
    const unknown = Object.keys(SETTING_DEFAULTS).filter((key) => !(key in SETTING_REGISTRY));
    expect(unknown).toEqual([]);
  });

  /**
   * Standarti **ataylab** yo'q kalitlar. Sababi yozilmagan kalit
   * bu ro'yxatga qo'shilmaydi — testdan o'tmaydi.
   */
  const WITHOUT_DEFAULT = new Set([
    // Standarti kodda (`docx-style-map.ts`); bo'sh hujjat
    // DOCX → EPUB konvertatsiyasini buzardi.
    'content.docxStyleMap',
  ]);

  it('reyestrdagi har bir kalitning standarti bor', () => {
    // Qamrovsiz kalit jimgina yo'qoladi: `GET /app-config`
    // saqlanmagan kalitning blokini umuman yubormaydi, ilova esa
    // o'z qotib qolgan standartiga tushib, admin boshqaruvidan
    // chiqib ketadi (2026-10-31 mobil feedback: `featureFlags`).
    const missing = SETTING_KEYS.filter(
      (key) => !(key in SETTING_DEFAULTS) && !WITHOUT_DEFAULT.has(key),
    );
    expect(missing).toEqual([]);
  });

  it('`antiCheat` tahlilchidan o‘zgarishsiz o‘tadi', () => {
    expect(parseAntiCheat(SETTING_DEFAULTS.antiCheat)).toEqual(parseAntiCheat(undefined));
  });

  it('`earnRules` massiv sifatida o‘qiladi', () => {
    const parsed = parseEarnRules(SETTING_DEFAULTS.earnRules);
    expect(parsed).toEqual(parseEarnRules(undefined));
  });

  it('`dailyGoal` variantlari va eslatmasi o‘qiladi', () => {
    const rules = parseGoalRules(SETTING_DEFAULTS.dailyGoal);
    expect(rules.optionsBroken).toBe(false);
    expect(rules.options).toEqual([5, 10, 20, 30]);
    expect(rules.defaultMinutes).toBe(20);
    expect(rules.reminderDefaultTime).toBe('21:00');
  });

  it('`streak` tahlilchidan o‘zgarishsiz o‘tadi', () => {
    expect(parseStreakRules(SETTING_DEFAULTS.streak)).toEqual(parseStreakRules(undefined));
  });

  it('`levels` narvoni butunlay qabul qilinadi', () => {
    const { levels, broken } = parseLevelRules(SETTING_DEFAULTS.levels);
    expect(broken).toBe(false);
    expect(levels.map((level) => level.minAcorns)).toEqual([0, 300, 1500, 3000, 15000]);
  });

  describe('`badges`', () => {
    const parsed = parseBadgeRules(SETTING_DEFAULTS.badges);

    it('16 ta nishon, rad etilgansiz', () => {
      expect(parsed.rejected).toBe(0);
      expect(parsed.badges).toHaveLength(16);
    });

    it('reyting nishonlari yashirin va progresssiz', () => {
      const prize = parsed.badges.filter((badge) => badge.awardType === 'PRIZE');
      expect(prize).toHaveLength(4);
      expect(prize.every((badge) => badge.isHidden && !badge.showProgressWhenLocked)).toBe(true);
    });

    it('kodlar takrorlanmaydi', () => {
      const codes = parsed.badges.map((badge) => badge.code);
      expect(new Set(codes).size).toBe(codes.length);
    });
  });

  describe('`rewards`', () => {
    const parsed = parseRewardRules(SETTING_DEFAULTS.rewards);

    it('rad etilgan yozuv yo‘q', () => {
      expect(parsed.rejected).toBe(0);
    });

    it('yo‘l va seriya katalogdagi kodlarga ishora qiladi', () => {
      for (const step of parsed.road) {
        expect(parsed.catalog.has(step.rewardCode)).toBe(true);
      }
      for (const reward of parsed.streak) {
        if (reward.rewardCode !== null) {
          expect(parsed.catalog.has(reward.rewardCode)).toBe(true);
        }
      }
    });

    it('promokodlar arxivlangan — hozircha berilmaydi (§3.11)', () => {
      expect(parsed.catalog.get('PROMO_10')?.isActive).toBe(false);
      expect(parsed.catalog.get('PROMO_50')?.isActive).toBe(false);
    });

    it('yo‘l chegaralari Q1 qiymatlari', () => {
      expect(parsed.road.map((step) => step.atAcorns)).toEqual([
        300, 700, 1000, 1500, 2500, 5000, 15000,
      ]);
    });
  });

  describe('`giftBoxes`', () => {
    const parsed = parseGiftBoxRules(SETTING_DEFAULTS.giftBoxes);
    const rewards = parseRewardRules(SETTING_DEFAULTS.rewards);

    it('uchta quti, rad etilgansiz', () => {
      expect(parsed.rejected).toBe(0);
      expect(parsed.boxes.size).toBe(3);
    });

    it('tarkibdagi kodlar katalogda bor', () => {
      for (const box of parsed.boxes.values()) {
        for (const item of box.contents) {
          expect(rewards.catalog.has(item.rewardCode)).toBe(true);
        }
      }
    });

    it('har qutida kamida bitta beriladigan sovg‘a qoladi', () => {
      // Hammasi arxivlangan bo'lsa quti ochilmaydi va
      // foydalanuvchida abadiy ochilmaydigan sovg'a qolardi.
      for (const box of parsed.boxes.values()) {
        const usable = box.contents.filter(
          (item) => rewards.catalog.get(item.rewardCode)?.isActive === true,
        );
        expect(usable.length).toBeGreaterThan(0);
      }
    });

    it('yo‘ldagi `GIFT_BOX` sovg‘asi mavjud qutiga ishora qiladi', () => {
      const def = rewards.catalog.get('GIFT_BOX_ROAD');
      expect(parsed.boxes.has(def?.params.boxCode as string)).toBe(true);
    });
  });
});

describe('havolalar yaxlitligi', () => {
  const rewards = parseRewardRules(SETTING_DEFAULTS.rewards);
  const avatars = SETTING_DEFAULTS.avatars as { avatars: { code: string }[] };

  it('`avatarCodes` avatarlar ro‘yxatida bor', () => {
    // Bo'lmasa, `settings-invariants` keyinchalik **har qanday**
    // `rewards` saqlashni rad etar va admin undan chiqib keta
    // olmasdi (kodni o'chirish ham taqiqlangan).
    const known = new Set(avatars.avatars.map((avatar) => avatar.code));
    for (const def of rewards.catalog.values()) {
      for (const code of (def.params.avatarCodes as string[]) ?? []) {
        expect(known.has(code)).toBe(true);
      }
    }
  });

  it('`gamification` kun chegarasi server bilan bir xil', () => {
    // `day-key.ts` 03:00 (Toshkent) bilan ishlaydi; ajralsa,
    // ilova kun qachon almashishini boshqacha ko'rsatardi.
    const general = SETTING_DEFAULTS.gamification as Record<string, unknown>;
    expect(general.dayBoundaryTime).toBe('03:00');
    expect(general.timezone).toBe('Asia/Tashkent');
  });

  it('jismoniy sovg‘alarda zaxira chegarasi bor', () => {
    // Qaytarib bo'lmaydigan xarajat: cheksiz qoldirilmaydi
    // (foydalanuvchi qarori, 2026-10-27).
    for (const def of rewards.catalog.values()) {
      if (def.type === 'PHYSICAL_ITEM') {
        expect(def.stockLimit).not.toBeNull();
      }
    }
  });
});

describe('prizes standartlari', () => {
  it('sovrin kodlari kataloglarda bor', () => {
    const errors = validateSetting('prizes', null, SETTING_DEFAULTS.prizes, {
      badges: SETTING_DEFAULTS.badges,
      avatars: SETTING_DEFAULTS.avatars,
      rewards: SETTING_DEFAULTS.rewards,
    });

    // Noto'g'ri kod faqat davr yopilgandan keyin, sovrin berish
    // paytida bilinardi — standartlar o'zi ham tekshiriladi.
    expect(errors).toEqual([]);
  });
});

describe('`notificationTemplates` standartlari', () => {
  const parsed = parseNotificationRules(SETTING_DEFAULTS.notificationTemplates);

  it('sakkiz tur va yigirma bir shablon o‘qiladi', () => {
    expect(parsed.types.size).toBe(8);
    // Son `TEMPLATE_TYPES` bilan teng bo'lishi kerak: ro'yxatda yo'q
    // kod **jimgina tashlab yuboriladi**. 2026-11-05 da shu sababdan
    // to'qqizta shablon hech qachon yetib bormagani aniqlandi, shuning
    // uchun moslik `notification-settings.spec.ts` da alohida
    // tekshiriladi.
    expect(parsed.templates.size).toBe(21);
    expect(parsed.templates.size).toBe(NOTIFICATION_TEMPLATES_DEFAULT.templates.length);
  });

  it('jim soatlar sozlanmagan bazada ham bir xil ishlaydi', () => {
    // Seed alohida qadam: u yurgizilmagan muhitda tahlilchi
    // standarti shipped qiymat bilan mos kelishi kerak, aks
    // holda tungi push jimgina yuborilardi.
    expect(parsed.limits.quietHours).toEqual(parseNotificationRules(undefined).limits.quietHours);
  });

  /**
   * Avtomatik yangilash xabarlari bosilganda ilova kerakli sahifani
   * ochishi kerak (mobil so'rovi 2026-11-06 §2.2). Uchtasi ham
   * `deepLink: ''` bilan tushgan edi — ya'ni bosilganda hech qayerga
   * o'tmasdi.
   *
   * `RENEW_FAILED` → kartalar sahifasi: xabar kartadan pul yechib
   * bo'lmagani haqida, foydalanuvchi qiladigan ish o'sha yerda.
   */
  it.each([
    ['SUBSCRIPTION_RENEW_SOON', 'falaq://subscription'],
    ['SUBSCRIPTION_RENEWED', 'falaq://subscription'],
    ['SUBSCRIPTION_RENEW_FAILED', 'falaq://payment-cards'],
  ])('`%s` havolasi: %s', (code, link) => {
    expect(parsed.templates.get(code)?.deepLink).toBe(link);
  });

  it('shablon havolalari oq ro‘yxatdan o‘tadi', () => {
    for (const template of parsed.templates.values()) {
      expect(isAllowedDeepLink(template.deepLink)).toBe(true);
      for (const action of template.actions) {
        expect(isAllowedDeepLink(action.deepLink)).toBe(true);
      }
    }
  });
});
