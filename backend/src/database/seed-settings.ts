import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import {
  CONFIG_VERSION_ROW_ID,
  ConfigVersion,
} from '@modules/settings/entities/config-version.entity';
import { Setting } from '@modules/settings/entities/setting.entity';
import { SETTING_DEFAULTS } from '@modules/settings/defaults';
import { bumpsConfigVersion, SettingKey } from '@modules/settings/settings-registry';

loadEnv();

/**
 * Sozlama kalitlariga standart qiymat yozadi.
 *
 * **Idempotent va buzmaydigan:** faqat mavjud bo'lmagan kalit
 * yoziladi. Prodda qayta ishga tushirilsa adminning
 * sozlamalarini yo'q qilmaydi — shuning uchun `ON CONFLICT DO
 * NOTHING`, `DO UPDATE` emas.
 *
 * Ommaviy kalit yozilgan bo'lsa `configVersion` **oshiriladi**:
 * `GET /app-config` ning `ETag` i faqat shu hisoblagichdan
 * quriladi (`W/"cfg-N"`). Oshirilmasa, bo'sh konfiguratsiyani
 * keshlab olgan ilova `If-None-Match` bilan kelib `304` oladi
 * va yangi sozlamalarni **hech qachon** ko'rmasdi — admin
 * tasodifan boshqa kalitni saqlamaguncha.
 */
const ds = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: [Setting, ConfigVersion],
  synchronize: false,
});

async function main(): Promise<void> {
  await ds.initialize();

  // Yozish va hisoblagichni oshirish **bitta tranzaksiyada**:
  // ikkisi orasida ulanish uzilsa, kalitlar yozilgan, `configVersion`
  // esa eski holda qolardi. Qayta ishga tushirish ham qutqarmasdi —
  // `ON CONFLICT DO NOTHING` endi 0 qator yozadi, demak hisoblagich
  // boshqa hech qachon oshmaydi va bo'sh konfiguratsiyani keshlagan
  // ilova `If-None-Match` bilan abadiy `304` olardi.
  const written = await ds.transaction(async (em) => {
    const keys: SettingKey[] = [];

    for (const [key, value] of Object.entries(SETTING_DEFAULTS)) {
      const result = await em.query(
        `INSERT INTO settings (key, value) VALUES ($1::varchar, $2::jsonb)
         ON CONFLICT (key) DO NOTHING
         RETURNING key`,
        [key, JSON.stringify(value)],
      );
      if (result.length > 0) {
        keys.push(key as SettingKey);
        console.log(`  + ${key}`);
      } else {
        console.log(`  = ${key} (mavjud, tegilmadi)`);
      }
    }

    // Hisoblagich faqat **ilovaga ko'rinadigan** kalit yozilganda
    // oshiriladi (`SettingsService.set` bilan bir qoida): faqat-server
    // kalit hech kimning keshiga ta'sir qilmaydi, uni oshirish esa
    // o'rnatilgan har bir ilovani bekorga qayta yuklashga majbur
    // qilardi.
    if (keys.some(bumpsConfigVersion)) {
      const rows = await em.query(
        `INSERT INTO app_config_version (id, version) VALUES ($1::smallint, 1)
         ON CONFLICT (id) DO UPDATE
           SET version = app_config_version.version + 1, updated_at = now()
         RETURNING version`,
        [CONFIG_VERSION_ROW_ID],
      );
      console.log(`\nconfigVersion: ${rows[0]?.version}`);
    }

    return keys.length;
  });

  console.log(
    `\nYozildi: ${written} ta, o'zgarmadi: ${Object.keys(SETTING_DEFAULTS).length - written} ta.`,
  );
  await ds.destroy();
}

main().catch((error) => {
  console.error('Sozlamalar seed qilinmadi:', error);
  process.exit(1);
});
