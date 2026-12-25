import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';
import { CONFIG_VERSION_ROW_ID, ConfigVersion } from './entities/config-version.entity';
import { bumpsConfigVersion, isSettingKey, SettingKey } from './settings-registry';

@Injectable()
export class SettingsService implements OnModuleInit {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    @InjectRepository(Setting)
    private readonly repo: Repository<Setting>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Bazada reyestrdan tashqari kalit bo'lsa ogohlantiradi. Bunday kalitni
   * adminka ro'yxatda ko'radi, lekin ocholmaydi va yozolmaydi (`400`) —
   * ogohlantirish bu holatni jimgina qolib ketishdan saqlaydi.
   */
  async onModuleInit(): Promise<void> {
    const unknown = (await this.repo.find({ select: ['key'] }))
      .map((setting) => setting.key)
      .filter((key) => !isSettingKey(key));

    if (unknown.length) {
      this.logger.warn(
        `Reyestrda yo'q sozlama kalitlari: ${unknown.join(', ')}. ` +
          "Ularni settings-registry.ts ga qo'shing — aks holda adminka " +
          'ularni tahrirlay olmaydi.',
      );
    }
  }

  async get(key: string): Promise<any> {
    const setting = await this.findRow(key);
    return setting ? setting.value : null;
  }

  /**
   * Qatorning o'zini qaytaradi. `get()` saqlanmagan kalit uchun ham,
   * qiymati `null` bo'lgan kalit uchun ham `null` qaytaradi — audit
   * CREATE/UPDATE ni ajratish uchun shu farq kerak.
   */
  async findRow(key: string): Promise<Setting | null> {
    return this.repo.findOne({ where: { key } });
  }

  /**
   * Kalitni saqlaydi (butun qiymat almashadi) va ochiq kalit bo'lsa
   * `configVersion` ni oshiradi — ikkalasi bitta tranzaksiyada, shunda
   * saqlangan qiymat bilan e'lon qilingan versiya hech qachon ajralmaydi.
   */
  async set(key: SettingKey, value: any): Promise<Setting> {
    return this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(Setting).save({ key, value });

      if (bumpsConfigVersion(key)) {
        // Upsert — hisoblagich qatori yo'q bo'lsa `increment` jimgina 0 qator
        // yangilagan va versiya muzlab qolgan bo'lardi.
        await manager.query(
          `INSERT INTO app_config_version (id, version, updated_at)
           VALUES ($1, 1, now())
           ON CONFLICT (id) DO UPDATE
             SET version = app_config_version.version + 1, updated_at = now()`,
          [CONFIG_VERSION_ROW_ID],
        );
      }

      return saved;
    });
  }

  /** Faqat berilgan kalitlarni oladi — ommaviy endpoint allowlist'i uchun. */
  async getMany(keys: readonly string[]): Promise<Record<string, any>> {
    if (keys.length === 0) return {};
    const settings = await this.repo.findBy({ key: In([...keys]) });
    return this.toMap(settings);
  }

  async getAll(): Promise<Record<string, any>> {
    return this.toMap(await this.repo.find());
  }

  /** `GET /app-config` ETag uchun joriy konfiguratsiya versiyasi. */
  async getConfigVersion(): Promise<number> {
    const row = await this.dataSource
      .getRepository(ConfigVersion)
      .findOne({ where: { id: CONFIG_VERSION_ROW_ID } });
    return row?.version ?? 0;
  }

  private toMap(settings: Setting[]): Record<string, any> {
    const result: Record<string, any> = {};
    for (const setting of settings) {
      result[setting.key] = setting.value;
    }
    return result;
  }
}
