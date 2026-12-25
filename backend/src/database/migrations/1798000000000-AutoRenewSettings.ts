import { MigrationInterface, QueryRunner } from 'typeorm';
import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';
import { SUBSCRIPTION_DEFAULT } from '@modules/settings/defaults/subscription.defaults';

/**
 * Avtomatik yangilash sozlamalari (qaror 2026-11-05, Q12 bekor qilindi).
 *
 * Uchta kalit yangilanadi:
 * 1. `subscription.autoRenew` — rubilnik, eslatma kuni, urinishlar soni;
 * 2. `paymentMethods` → `PAYME.supportsAutoRenew: true` (ilova "avtomatik
 *    yangilanadi" yozuvini shundan biladi);
 * 3. `notificationTemplates` — uchta yangi shablon qo'shiladi.
 *
 * Qiymatlar **defaultlardan** olinadi, qo'lda takrorlanmaydi: ikki manba
 * ajralib ketsa, toza muhit va yangilangan muhit boshqacha ishlardi.
 *
 * Guardlar: har bir o'zgarish faqat **hali qilinmagan** bo'lsa
 * bajariladi (maydon yo'q / shablon yo'q / qiymat aynan `false`), ya'ni
 * admin tahrirlagan muhitga tegilmaydi va takroriy yurish hech narsa
 * o'zgartirmaydi.
 *
 * `configVersion` oshiriladi: uchalasi ham ommaviy (`app-config`).
 */
export class AutoRenewSettings1798000000000 implements MigrationInterface {
  name = 'AutoRenewSettings1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    let changed = 0;
    changed += await addAutoRenewBlock(queryRunner);
    changed += await enablePaymeAutoRenew(queryRunner);
    for (const code of RENEWAL_TEMPLATE_CODES) {
      changed += await addTemplate(queryRunner, code);
    }

    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  /**
   * Teskari yurish **shablonlarni ham** olib tashlaydi, lekin
   * `supportsAutoRenew` ni `false` ga qaytarmaydi: admin uni ataylab
   * yoqib qo'ygan bo'lishi mumkin va ilovada "avtomatik yangilanadi"
   * yozuvi bor-yo'qligi mahsulot qarori, migratsiya ishi emas.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    let changed = 0;
    changed += await removeAutoRenewBlock(queryRunner);
    for (const code of RENEWAL_TEMPLATE_CODES) {
      changed += await removeTemplate(queryRunner, code);
    }
    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

/** Yangi shablon kodlari — tartib muhim emas, har biri alohida guard bilan. */
const RENEWAL_TEMPLATE_CODES = [
  'SUBSCRIPTION_RENEW_SOON',
  'SUBSCRIPTION_RENEWED',
  'SUBSCRIPTION_RENEW_FAILED',
] as const;

function rowCount(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}

/** `subscription.autoRenew` blokini qo'shadi — faqat hali yo'q bo'lsa. */
async function addAutoRenewBlock(queryRunner: QueryRunner): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{autoRenew}', $1::jsonb)
      WHERE key = 'subscription'
        AND NOT (value ? 'autoRenew')`,
    [JSON.stringify(SUBSCRIPTION_DEFAULT.autoRenew)],
  );
  return rowCount(result);
}

/** Teskari: blokni olib tashlaydi (admin tahrirlamagan bo'lsa). */
async function removeAutoRenewBlock(queryRunner: QueryRunner): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = value - 'autoRenew'
      WHERE key = 'subscription'
        AND value->'autoRenew' = $1::jsonb`,
    [JSON.stringify(SUBSCRIPTION_DEFAULT.autoRenew)],
  );
  return rowCount(result);
}

/**
 * `PAYME` usulida `supportsAutoRenew` ni `true` qiladi — faqat aynan
 * `false` turgan bo'lsa.
 *
 * `WITH ORDINALITY` + `ORDER BY`: usullar tartibi ma'noli (`sortOrder`
 * dan tashqari ilova ro'yxatni shu tartibda oladi) va agregat uni
 * kafolatlamaydi.
 */
async function enablePaymeAutoRenew(queryRunner: QueryRunner): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{methods}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN m->>'code' = 'PAYME'
                              AND m->'supportsAutoRenew' = 'false'::jsonb
                         THEN jsonb_set(m, '{supportsAutoRenew}', 'true'::jsonb)
                         ELSE m
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'methods') WITH ORDINALITY AS e(m, ord)
            ))
      WHERE key = 'paymentMethods'
        AND jsonb_typeof(value->'methods') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'methods') m
               WHERE m->>'code' = 'PAYME' AND m->'supportsAutoRenew' = 'false'::jsonb
            )`,
  );
  return rowCount(result);
}

/** Shablonni ro'yxat oxiriga qo'shadi — faqat shu kod hali yo'q bo'lsa. */
async function addTemplate(queryRunner: QueryRunner, code: string): Promise<number> {
  const template = NOTIFICATION_TEMPLATES_DEFAULT.templates.find((item) => item.code === code);
  if (!template) {
    throw new Error(`Shablon defaultlarda topilmadi: ${code}`);
  }

  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (value->'templates') || $1::jsonb)
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND NOT (value->'templates' @> $2::jsonb)`,
    [JSON.stringify([template]), JSON.stringify([{ code }])],
  );
  return rowCount(result);
}

/** Teskari: shablonni kod bo'yicha olib tashlaydi. */
async function removeTemplate(queryRunner: QueryRunner, code: string): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (
              SELECT COALESCE(jsonb_agg(t ORDER BY ord), '[]'::jsonb)
                FROM jsonb_array_elements(value->'templates') WITH ORDINALITY AS e(t, ord)
               WHERE t->>'code' <> $1
            ))
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND value->'templates' @> $2::jsonb`,
    [code, JSON.stringify([{ code }])],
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
