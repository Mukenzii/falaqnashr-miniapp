import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { PUBLIC_SETTING_KEYS } from './settings-registry';

jest.mock('nestjs-i18n', () => ({
  I18nContext: { current: () => ({ lang: 'ru' }) },
}));

describe('SettingsController (ommaviy)', () => {
  const stored: Record<string, any> = {
    contacts: {
      phones: ['+998 99 011 66 06'],
      socials: [{ name: { uz: 'Telegram kanal', ru: 'Telegram канал' }, link: 'https://t.me/x' }],
    },
    support: {
      phones: ['+998 99 011 66 06'],
      telegram: 'https://t.me/x',
      faq: [{ question: { uz: 'Savol' }, answer: { uz: 'Javob' } }],
      faqHidden: [{ question: { uz: 'Yashirin' }, answer: { uz: '...' }, position: 1 }],
    },
    antiCheat: { maxDailyAcorns: 500 },
    notificationTemplates: { templates: { welcome: 'salom' } },
  };

  const service = {
    getMany: jest.fn((keys: readonly string[]) =>
      Promise.resolve(
        Object.fromEntries(keys.filter((k) => k in stored).map((k) => [k, stored[k]])),
      ),
    ),
  } as unknown as SettingsService;

  const controller = new SettingsController(service);

  it("faqat ommaviy kalitlarni so'raydi va qaytaradi", async () => {
    const result = await controller.getSettings();

    expect(service.getMany).toHaveBeenCalledWith(PUBLIC_SETTING_KEYS);
    expect(Object.keys(result).sort()).toEqual(['contacts', 'support']);
    expect(result).not.toHaveProperty('antiCheat');
    expect(result).not.toHaveProperty('notificationTemplates');
  });

  it('support ichidan faqHidden olib tashlanadi, qolgani xom qoladi', async () => {
    const result = await controller.getSettings();

    expect(result.support).not.toHaveProperty('faqHidden');
    expect(result.support.faq).toEqual([{ question: { uz: 'Savol' }, answer: { uz: 'Javob' } }]);
    expect(result.support.telegram).toBe('https://t.me/x');
  });

  it("contacts.socials[].name so'ralgan tilga yassilanadi, manba o'zgarmaydi", async () => {
    const result = await controller.getSettings();

    expect(result.contacts.socials[0].name).toBe('Telegram канал');
    expect(stored.contacts.socials[0].name).toEqual({ uz: 'Telegram kanal', ru: 'Telegram канал' });
  });

  it('saqlanmagan kalit javobga tushmaydi', async () => {
    delete stored.support;

    const result = await controller.getSettings();

    expect(Object.keys(result)).toEqual(['contacts']);
  });
});
