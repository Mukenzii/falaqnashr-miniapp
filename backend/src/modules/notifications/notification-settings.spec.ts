import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';
import { inQuietHours, parseNotificationRules, TEMPLATE_TYPES } from './notification-settings';
import { NotificationCategory, NotificationType } from './notification-type.enum';

/**
 * Sozlama defaultlaridagi har bir shablon `TEMPLATE_TYPES` da borligini
 * tekshiradi.
 *
 * Nega kerak: `parseTemplates` ro'yxatda yo'q kodni **jimgina tashlab
 * yuboradi** va `deliver` `UNKNOWN_CODE` qaytaradi — bu natija hech
 * qayerda loglanmaydi. 2026-11-05 da shu sababdan to'qqizta shablon
 * (jumladan uchta yangi avtomatik yangilash xabari va oltita
 * gamifikatsiya xabari) hech qachon yetib bormagani aniqlandi.
 * `templates.size` ni sanash buni ushlamaydi: tashlab yuborilgan kod
 * sonni ham kamaytiradi.
 */
describe('TEMPLATE_TYPES — defaultlar bilan moslik', () => {
  const known = Object.keys(TEMPLATE_TYPES);

  it("har bir standart shablon ro'yxatda bor", () => {
    const missing = NOTIFICATION_TEMPLATES_DEFAULT.templates
      .map((template) => template.code)
      .filter((code) => !known.includes(code));
    expect(missing).toEqual([]);
  });

  it("ro'yxatdagi tur defaultdagi tur bilan bir xil", () => {
    // Ikkisi ajralib ketsa, foydalanuvchi o'chirgan tur boshqa nom
    // ostida yetib borardi.
    const mismatched = NOTIFICATION_TEMPLATES_DEFAULT.templates
      .filter((template) => known.includes(template.code))
      .filter((template) => TEMPLATE_TYPES[template.code] !== template.type)
      .map((template) => template.code);
    expect(mismatched).toEqual([]);
  });
});

describe('parseNotificationRules', () => {
  const rules = parseNotificationRules(NOTIFICATION_TEMPLATES_DEFAULT);

  it("standart sozlama to'liq o'qiladi", () => {
    expect(rules.types.size).toBe(8);
    expect(rules.templates.size).toBe(21);
    expect(rules.limits.gamificationPushMaxPerDay).toBe(2);
    expect(rules.limits.quietHours).toEqual({
      isEnabled: true,
      fromMinutes: 22 * 60 + 30,
      toMinutes: 8 * 60,
    });
  });

  it("har shablonning turi kod bo'yicha qat'iy", () => {
    for (const [code, template] of rules.templates) {
      expect(template.type).toBe(TEMPLATE_TYPES[code]);
    }
  });

  it("bo'sh sozlama xato tashlamaydi", () => {
    const empty = parseNotificationRules(undefined);

    expect(empty.types.size).toBe(0);
    expect(empty.templates.size).toBe(0);
  });

  it('sozlanmagan bazada jim soatlar standart bilan ishlaydi', () => {
    // Seed yurgizilmagan muhitda tungi push yuborilmasligi
    // kerak — standart shipped qiymat bilan bir xil.
    expect(parseNotificationRules(undefined).limits.quietHours).toEqual(rules.limits.quietHours);
  });

  it("admin aniq o'chirsa jim soatlar ishlamaydi", () => {
    const off = parseNotificationRules({ limits: { quietHours: { enabled: false } } });

    expect(off.limits.quietHours.isEnabled).toBe(false);
  });

  it("`SYSTEM` turini o'chirib bo'lmaydi", () => {
    // Sozlamada `true` yozilsa ham — §3.25 buni taqiqlaydi.
    const parsed = parseNotificationRules({
      types: [{ type: 'SYSTEM', name: { uz: 'A' }, userConfigurable: true }],
    });

    expect(parsed.types.get(NotificationType.SYSTEM)?.userConfigurable).toBe(false);
  });

  it("noma'lum shablon kodi tashlab yuboriladi", () => {
    const parsed = parseNotificationRules({
      templates: [
        { code: 'YOQ', type: 'SYSTEM', title: { uz: 'A' }, body: { uz: 'B' } },
        { code: 'APP_UPDATE', title: { uz: 'A' }, body: { uz: 'B' } },
      ],
    });

    expect([...parsed.templates.keys()]).toEqual(['APP_UPDATE']);
  });

  it("admin yozgan tur e'tiborga olinmaydi — kod hal qiladi", () => {
    const parsed = parseNotificationRules({
      templates: [{ code: 'BADGE', type: 'PROMO', title: { uz: 'A' }, body: { uz: 'B' } }],
    });

    // Aks holda foydalanuvchi o'chirgan tur boshqa nom ostida
    // yetib borardi.
    expect(parsed.templates.get('BADGE')?.type).toBe(NotificationType.ACHIEVEMENT);
  });

  it('matnsiz shablon qabul qilinmaydi', () => {
    const parsed = parseNotificationRules({
      templates: [{ code: 'APP_UPDATE', title: {}, body: { uz: 'B' } }],
    });

    expect(parsed.templates.size).toBe(0);
  });

  it('`imageUrl` faqat `CUSTOM` manbada saqlanadi', () => {
    const parsed = parseNotificationRules({
      templates: [
        {
          code: 'APP_UPDATE',
          title: { uz: 'A' },
          body: { uz: 'B' },
          imageSource: 'BOOK_COVER',
          imageUrl: 'https://cdn.falaq.uz/x.webp',
        },
      ],
    });

    expect(parsed.templates.get('APP_UPDATE')?.imageUrl).toBe('');
  });

  it('ikkitadan ortiq tugma kesiladi', () => {
    const action = { label: { uz: 'A' }, deepLink: 'falaq://book/1' };
    const parsed = parseNotificationRules({
      templates: [
        {
          code: 'APP_UPDATE',
          title: { uz: 'A' },
          body: { uz: 'B' },
          actions: [action, action, action],
        },
      ],
    });

    expect(parsed.templates.get('APP_UPDATE')?.actions).toHaveLength(2);
  });

  it('kategoriya berilmasa turdan olinadi', () => {
    const parsed = parseNotificationRules({ types: [{ type: 'PROMO', name: { uz: 'A' } }] });

    expect(parsed.types.get(NotificationType.PROMO)?.category).toBe(NotificationCategory.NEWS);
  });

  it("`from === to` jim soatlari o'chiq deb qaraladi", () => {
    // Bunday oraliq nol yoki butun sutka — ma'nosiz.
    const parsed = parseNotificationRules({
      limits: { quietHours: { enabled: true, from: '22:00', to: '22:00' } },
    });

    expect(parsed.limits.quietHours.isEnabled).toBe(false);
  });

  it("noto'g'ri vaqt jim soatlarini o'chiradi", () => {
    const parsed = parseNotificationRules({
      limits: { quietHours: { enabled: true, from: '25:00', to: '08:00' } },
    });

    expect(parsed.limits.quietHours.isEnabled).toBe(false);
  });
});

describe('inQuietHours', () => {
  const night = { isEnabled: true, fromMinutes: 22 * 60 + 30, toMinutes: 8 * 60 };

  it('yarim tundan o‘tadigan oraliqni to‘g‘ri hisoblaydi', () => {
    expect(inQuietHours(night, 23 * 60)).toBe(true);
    expect(inQuietHours(night, 1 * 60)).toBe(true);
    expect(inQuietHours(night, 7 * 60 + 59)).toBe(true);
  });

  it('oraliqdan tashqarida `false`', () => {
    expect(inQuietHours(night, 8 * 60)).toBe(false);
    expect(inQuietHours(night, 12 * 60)).toBe(false);
    expect(inQuietHours(night, 22 * 60 + 29)).toBe(false);
  });

  it('kun ichidagi oddiy oraliq', () => {
    const day = { isEnabled: true, fromMinutes: 9 * 60, toMinutes: 18 * 60 };

    expect(inQuietHours(day, 10 * 60)).toBe(true);
    expect(inQuietHours(day, 20 * 60)).toBe(false);
  });

  it("o'chiq bo'lsa hech qachon `true` emas", () => {
    expect(inQuietHours({ isEnabled: false, fromMinutes: 0, toMinutes: 0 }, 23 * 60)).toBe(false);
  });
});
