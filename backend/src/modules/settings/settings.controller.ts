import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { I18nContext } from 'nestjs-i18n';
import { Public, ResponseMessage } from '@common/decorators';
import { SettingsService } from './settings.service';
import { PUBLIC_SETTING_KEYS, SUPPORT_INTERNAL_FIELDS } from './settings-registry';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Public()
  @ApiOperation({
    summary: 'Ilova sozlamalari (aloqa uchun raqamlar, ijtimoiy tarmoqlar, yordam sahifasi)',
    description:
      'Endpoint tokensiz ochiq, shuning uchun faqat ommaviy kalitlar qaytadi: ' +
      PUBLIC_SETTING_KEYS.join(', ') +
      '.',
  })
  @ApiOkResponse({ description: "Ommaviy sozlamalar kalit-qiymat ko'rinishida" })
  @Get()
  @ResponseMessage('common.ok')
  async getSettings(): Promise<Record<string, any>> {
    const settings = await this.settingsService.getMany(PUBLIC_SETTING_KEYS);
    const lang = I18nContext.current()?.lang || 'uz';

    return {
      ...settings,
      ...(settings.contacts ? { contacts: this.localizeContacts(settings.contacts, lang) } : {}),
      ...(settings.support ? { support: stripInternalFields(settings.support) } : {}),
    };
  }

  /** `contacts.socials[].name` ko'p tilli bo'lsa — so'ralgan tilga yassilanadi. */
  private localizeContacts(contacts: any, lang: string): any {
    if (!Array.isArray(contacts?.socials)) return contacts;

    return {
      ...contacts,
      socials: contacts.socials.map((social: any) => {
        const name = social?.name;
        if (typeof name !== 'object' || name === null) return social;
        return { ...social, name: name[lang] || name['uz'] || '' };
      }),
    };
  }
}

/** `support` dan faqat-server maydonlarini olib tashlaydi (`faqHidden`). */
function stripInternalFields(support: any): any {
  if (typeof support !== 'object' || support === null || Array.isArray(support)) return support;

  const visible = { ...support };
  for (const field of SUPPORT_INTERNAL_FIELDS) {
    delete visible[field];
  }
  return visible;
}
