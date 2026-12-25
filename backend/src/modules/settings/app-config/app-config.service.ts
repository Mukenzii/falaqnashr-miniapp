import { Injectable } from '@nestjs/common';
import { SettingsService } from '../settings.service';
import { APP_CONFIG_SETTING_KEYS } from '../settings-registry';
import { buildAppConfig } from './app-config.projection';

export interface AppConfigPayload {
  /** `If-None-Match` bilan solishtiriladigan weak ETag. */
  etag: string;
  config: Record<string, any>;
}

@Injectable()
export class AppConfigService {
  constructor(private readonly settings: SettingsService) {}

  /**
   * Ochiq kalitlardan konfiguratsiyani yig'adi (BACKEND_API.md §3.1).
   * Alohida jadval yoki nashr bosqichi yo'q — manba o'sha settings store.
   */
  async build(): Promise<AppConfigPayload> {
    // Tartib muhim: avval versiya, keyin qiymatlar. Ikkisining orasida yangi
    // qiymat saqlansa, javob yangi tana bilan eski ETag'ni oladi — klient
    // keyingi so'rovda yangi versiyani ko'rib qaytadan oladi. Teskari tartibda
    // esa eski tana yangi ETag bilan keshlanib, 304 tufayli muzlab qolardi.
    const configVersion = await this.settings.getConfigVersion();
    const stored = await this.settings.getMany(APP_CONFIG_SETTING_KEYS);

    return {
      etag: buildEtag(configVersion),
      config: buildAppConfig(configVersion, stored),
    };
  }
}

/**
 * ETag faqat `configVersion` dan yasaladi: u har ochiq kalit yozilganda
 * oshadi, demak javob o'zgarganini aniq bildiradi. Weak — javob tanasining
 * bayt-ma-bayt nusxasi kafolatlanmaydi (maydon tartibi farq qilishi mumkin).
 */
export function buildEtag(configVersion: number): string {
  return `W/"cfg-${configVersion}"`;
}
