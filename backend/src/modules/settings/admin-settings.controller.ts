import { BadRequestException, Body, Controller, Get, Param, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { isDeepStrictEqual } from 'node:util';
import type { Request } from 'express';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { AuditService, requestContext } from '@modules/audit/audit.service';
import { SettingsService } from './settings.service';
import { SearchSettingsService } from '@modules/search/search-settings.service';
import { RegionsService } from './regions.service';
import { UpdateSettingDto } from './dto/update-setting.dto';
import { isSettingKey, SETTING_KEYS, SETTING_REGISTRY, SettingKey } from './settings-registry';
import { relatedKeysFor, validateSetting } from './settings-invariants';

@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly auditService: AuditService,
    private readonly searchSettings: SearchSettingsService,
    private readonly regions: RegionsService,
  ) {}

  @ApiOperation({ summary: 'Barcha xom (unlocalized) sozlamalarni olish' })
  @Get()
  @ResponseMessage('common.ok')
  async getAllSettings() {
    return this.settingsService.getAll();
  }

  @ApiOperation({
    summary: "Bitta sozlamani kalit bo'yicha olish",
    description: 'Hali saqlanmagan kalit uchun 200 va value: null qaytadi.',
  })
  @Get(':key')
  @ResponseMessage('common.ok')
  async getSettingByKey(@Param('key') key: string) {
    const settingKey = this.assertKnownKey(key);
    return { key: settingKey, value: await this.settingsService.get(settingKey) };
  }

  @ApiOperation({
    summary: 'Sozlamani yangilash yoki yaratish',
    description:
      "Butun qiymat almashadi (PATCH emas) va so'zma-so'z saqlanadi. " +
      'Ochiq kalitda configVersion oshadi; har yozuv audit jurnaliga tushadi.',
  })
  @Put(':key')
  @ResponseMessage('common.ok')
  async updateSetting(
    @Param('key') key: string,
    @Body() dto: UpdateSettingDto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const settingKey = this.assertKnownKey(key);
    const existing = await this.settingsService.findRow(settingKey);

    // Tahrirlanmagan formani saqlash — yozuv emas: configVersion oshsa
    // barcha mobil klientlar app-config'ni bekorga qayta yuklardi, audit
    // jurnalida esa o'zgarishsiz yozuv paydo bo'lardi.
    if (existing && isDeepStrictEqual(existing.value, dto.value)) {
      return { key: settingKey, value: existing.value };
    }

    await this.assertInvariants(settingKey, existing?.value ?? null, dto.value);

    const saved = await this.settingsService.set(settingKey, dto.value);

    // Qidiruv qoidalari xotirada 60s keshlanadi — saqlagan admin
    // o'zgarishni darhol ko'rsin. Eslatma: PM2 cluster'da bu faqat
    // so'rovni qabul qilgan worker'ni tozalaydi, qolganlari TTL
    // tugashini kutadi (qoidalar uchun maqbul).
    if (settingKey === 'search') {
      this.searchSettings.invalidate();
    }
    // Viloyatlar ham 60s keshlanadi. Tozalanmasa admin yangi
    // viloyatni saqlab, darhol profilga qo'yolmasdi: `app-config`
    // uni ko'rsatardi-yu, `PATCH /users/me` rad etardi.
    if (settingKey === 'regions') {
      this.regions.invalidate();
    }

    await this.auditService.record({
      actorId,
      action: existing ? AuditAction.UPDATE : AuditAction.CREATE,
      entityType: AuditEntityType.SETTING,
      entityId: settingKey,
      entityLabel: SETTING_REGISTRY[settingKey].label,
      before: existing?.value ?? null,
      after: saved.value,
      reason: dto.reason ?? null,
      ...requestContext(req),
    });

    return { key: saved.key, value: saved.value };
  }

  /**
   * §1.6 invariantlari. Buzilsa hech narsa saqlanmaydi va javob
   * `errors[]` bilan 400 bo'ladi — admin panel ularni shundayligicha
   * ko'rsatadi.
   */
  private async assertInvariants(key: SettingKey, before: any, after: any): Promise<void> {
    const related = await this.settingsService.getMany(relatedKeysFor(key));
    const errors = validateSetting(key, before, after, related);

    if (errors.length) {
      throw new BadRequestException({ message: errors });
    }
  }

  /** Reyestrda yo'q kalit — 400; shunda xato yozuv jimgina saqlanib qolmaydi. */
  private assertKnownKey(key: string): SettingKey {
    if (!isSettingKey(key)) {
      throw new BadRequestException(
        `Noma'lum sozlama kaliti: ${key}. Mumkin bo'lganlari: ${SETTING_KEYS.join(', ')}`,
      );
    }
    return key;
  }
}
