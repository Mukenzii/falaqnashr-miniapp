import { AppConfigService, buildEtag } from './app-config.service';
import { SettingsService } from '../settings.service';
import { APP_CONFIG_SETTING_KEYS } from '../settings-registry';

describe('AppConfigService', () => {
  it("faqat app-config kalitlarini o'qiydi", async () => {
    const settings = {
      getConfigVersion: jest.fn(async () => 3),
      getMany: jest.fn(async () => ({ streak: { freezeMax: 2 } })),
    } as unknown as SettingsService;

    const { etag, config } = await new AppConfigService(settings).build();

    expect(settings.getMany).toHaveBeenCalledWith(APP_CONFIG_SETTING_KEYS);
    expect(etag).toBe(buildEtag(3));
    expect(config).toEqual({ configVersion: 3, streak: { freezeMax: 2 } });
  });

  it("versiyani qiymatlardan OLDIN o'qiydi", async () => {
    // Tartib teskari bo'lsa, ikki so'rov orasida saqlangan o'zgarish
    // eski tanani yangi ETag bilan keshlab qo'yardi va klient 304 tufayli
    // muzlab qolardi. Tartib shu testga bog'langan — buzilsa yiqiladi.
    const order: string[] = [];
    const settings = {
      getConfigVersion: jest.fn(async () => {
        order.push('version');
        return 1;
      }),
      getMany: jest.fn(async () => {
        order.push('values');
        return {};
      }),
    } as unknown as SettingsService;

    await new AppConfigService(settings).build();

    expect(order).toEqual(['version', 'values']);
  });
});
