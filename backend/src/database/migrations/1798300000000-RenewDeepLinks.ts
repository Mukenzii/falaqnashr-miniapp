import { MigrationInterface, QueryRunner } from 'typeorm';
import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';

/**
 * Avtomatik yangilash bildirishnomalariga `deepLink` qo'shadi
 * (mobil so'rovi 2026-11-06 §2.2).
 *
 * Uchta shablon ham `deepLink: ''` bilan tushgan, ya'ni ilova
 * bildirishnomani bossa **hech qayerga o'tmaydi**. Mexanizmning o'zi
 * ishlaydi (`REVIEW_REPLY` da `falaq://book/{bookId}` bor), shunchaki
 * qiymat yozilmagan.
 *
 * `SUBSCRIPTION_RENEW_FAILED` → `falaq://payment-cards`: xabar kartadan
 * pul yechib bo'lmagani haqida, ya'ni foydalanuvchi qiladigan ish
 * kartada. Qolgan ikkisi → `falaq://subscription`.
 *
 * Guard **aynan bo'sh satrni** talab qiladi: admin havolani o'zi
 * yozgan bo'lsa tegilmaydi. `coalesce` kerak, chunki shablon
 * obyektida `deepLink` kaliti **umuman bo'lmasligi** mumkin — unda
 * `t->>'deepLink'` `NULL` bo'lib, `NULL = ''` hech qachon rost
 * bo'lmasdi va qator jimgina tashlab ketilardi.
 *
 * Qiymatlar defaultlardan olinadi — qo'lda takrorlansa ikki manba
 * ajralib ketardi.
 */
export class RenewDeepLinks1798300000000 implements MigrationInterface {
  name = 'RenewDeepLinks1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    let changed = 0;
    for (const code of TEMPLATE_CODES) {
      changed += await replaceDeepLink(queryRunner, code, '', defaultDeepLink(code));
    }
    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    let changed = 0;
    for (const code of TEMPLATE_CODES) {
      changed += await replaceDeepLink(queryRunner, code, defaultDeepLink(code), '');
    }
    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

const TEMPLATE_CODES = [
  'SUBSCRIPTION_RENEW_SOON',
  'SUBSCRIPTION_RENEWED',
  'SUBSCRIPTION_RENEW_FAILED',
] as const;

/** Havola defaultlardan — migratsiyada qo'lda takrorlanmaydi. */
function defaultDeepLink(code: string): string {
  const template = NOTIFICATION_TEMPLATES_DEFAULT.templates.find((item) => item.code === code);
  if (!template) {
    throw new Error(`Shablon defaultlarda topilmadi: ${code}`);
  }
  const link = template.deepLink;
  if (!link) {
    throw new Error(`Shablonda deepLink yo'q: ${code}`);
  }
  return link;
}

function rowCount(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}

/**
 * Shablonning `deepLink` ini almashtiradi — faqat aynan `from`
 * turgan bo'lsa.
 *
 * `WITH ORDINALITY` + `ORDER BY`: shablonlar tartibi ma'noli (admin
 * panel ro'yxatni shu tartibda chizadi) va agregat uni kafolatlamaydi.
 */
async function replaceDeepLink(
  queryRunner: QueryRunner,
  code: string,
  from: string,
  to: string,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN t->>'code' = $1 AND coalesce(t->>'deepLink', '') = $2
                         THEN jsonb_set(t, '{deepLink}', to_jsonb($3::text))
                         ELSE t
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'templates') WITH ORDINALITY AS e(t, ord)
            ))
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'templates') t
               WHERE t->>'code' = $1 AND coalesce(t->>'deepLink', '') = $2
            )`,
    [code, from, to],
  );
  return rowCount(result);
}

async function bumpConfigVersion(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(
    `INSERT INTO app_config_version (id, version) VALUES (1::smallint, 1)
     ON CONFLICT (id) DO UPDATE
       SET version = app_config_version.version + 1, updated_at = now()`,
  );
}
