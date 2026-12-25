import { MigrationInterface, QueryRunner } from 'typeorm';
import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';

/**
 * `SUBSCRIPTION_RENEW_FAILED` matnini to'g'rilaydi.
 *
 * Eski matn "boshqa karta qo'shib **qayta yoqishingiz** mumkin" deb
 * yozilgan edi, server esa buni qila olmaydi: uch urinishdan keyin
 * obuna muddati o'tgan va bayroq o'chirilgan bo'ladi, ya'ni
 * `PATCH /subscriptions/me/auto-renew` qo'yiladigan qator topmaydi
 * (`404`). Ya'ni xabar foydalanuvchiga **yolg'on yo'l** ko'rsatardi.
 *
 * Alohida migratsiya: matn `1798000000000` bilan birga tushgan va
 * uning guardi ("bu kod hali yo'q") endi ishlamaydi.
 *
 * Guard **aynan eski matnni** talab qiladi: admin matnni o'zi
 * tahrirlagan bo'lsa tegilmaydi.
 */
export class RenewFailedTemplateText1798100000000 implements MigrationInterface {
  name = 'RenewFailedTemplateText1798100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if ((await replaceBody(queryRunner, OLD_BODY_UZ, correctBodyUz())) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if ((await replaceBody(queryRunner, correctBodyUz(), OLD_BODY_UZ)) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

const TEMPLATE_CODE = 'SUBSCRIPTION_RENEW_FAILED';

/** `1798000000000` bilan tushgan matn. */
const OLD_BODY_UZ =
  "{plan} obunasini yangilash uchun kartadan pul yechib bo'lmadi. " +
  "Avtomatik yangilash o'chirildi — boshqa karta qo'shib qayta yoqishingiz mumkin.";

/** To'g'ri matn — defaultlardan, qo'lda takrorlanmaydi. */
function correctBodyUz(): string {
  const template = NOTIFICATION_TEMPLATES_DEFAULT.templates.find(
    (item) => item.code === TEMPLATE_CODE,
  );
  const body = template?.body as { uz?: string } | undefined;
  if (!body?.uz) {
    throw new Error(`Shablon defaultlarda topilmadi: ${TEMPLATE_CODE}`);
  }
  return body.uz;
}

function rowCount(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}

/**
 * Shablonning `body.uz` matnini almashtiradi — faqat aynan `from`
 * turgan bo'lsa.
 *
 * `WITH ORDINALITY` + `ORDER BY`: shablonlar tartibi ma'noli (admin
 * panel ro'yxatni shu tartibda chizadi) va agregat uni kafolatlamaydi.
 */
async function replaceBody(queryRunner: QueryRunner, from: string, to: string): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN t->>'code' = $1 AND t->'body'->>'uz' = $2
                         THEN jsonb_set(t, '{body,uz}', to_jsonb($3::text))
                         ELSE t
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'templates') WITH ORDINALITY AS e(t, ord)
            ))
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'templates') t
               WHERE t->>'code' = $1 AND t->'body'->>'uz' = $2
            )`,
    [TEMPLATE_CODE, from, to],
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
