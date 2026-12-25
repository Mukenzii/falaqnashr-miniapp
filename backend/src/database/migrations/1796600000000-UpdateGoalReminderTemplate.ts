import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `REMINDER_GOAL` shablonini yangilaydi (mobil feedback #30, #24).
 *
 * Kunlik maqsad eslatmasi shu bosqichda ishga tushdi, shablon esa
 * undan **oldin** yozilgan va ikki kamchiligi bor edi:
 *
 * 1. Matn kitobga tayanardi, eslatma esa kitobi yo'q odamga ham
 *    boradi — topilmagan o'zgaruvchi matnda `{bookTitle}` bo'lib
 *    qoqilib qolardi (`render` noma'lum kalitni o'z holida
 *    qoldiradi). `deepLink` ham (`falaq://book/{bookId}`) shu
 *    sababli buzilardi; yangisi **bo'sh**, chunki ilova hozir
 *    faqat kitob havolasini taniydi va kitob bor bo'lsa `refId`
 *    shablon servisida o'zi to'ldiriladi.
 * 2. Faqat `uz` tilida edi (feedback #24).
 *
 * `seed-settings.ts` mavjud kalitni qayta yozmaydi
 * (`ON CONFLICT DO NOTHING`), shuning uchun staging va prodda
 * saqlangan hujjat ham almashtiriladi.
 *
 * **Faqat tegilmagan shablon almashtiriladi:** `WHERE` massivda
 * aynan eski obyekt borligini talab qiladi, ya'ni admin
 * tahrirlagani joyida qoladi. Qolgan shablonlar `jsonb_agg` bilan
 * o'z tartibida qayta yig'iladi.
 *
 * Ikkala obyekt ham `notification-templates.defaults.ts` dan
 * (eskisi — shu bosqichdan oldingi holatidan) **generatsiya
 * qilingan**, qo'lda ko'chirilmagan.
 *
 * `configVersion` oshirilmaydi: `notificationTemplates` dan
 * app-config'ga faqat `types` chiqadi (`notificationsBlock`),
 * shablon matni server tomonda qoladi.
 */
export class UpdateGoalReminderTemplate1796600000000 implements MigrationInterface {
  name = 'UpdateGoalReminderTemplate1796600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await replaceTemplate(queryRunner, OLD_TEMPLATE, NEW_TEMPLATE);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await replaceTemplate(queryRunner, NEW_TEMPLATE, OLD_TEMPLATE);
  }
}

async function replaceTemplate(queryRunner: QueryRunner, from: string, to: string): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{templates}', (
              SELECT jsonb_agg(CASE WHEN t = $1::jsonb THEN $2::jsonb ELSE t END)
                FROM jsonb_array_elements(value->'templates') t
            ))
      WHERE key = 'notificationTemplates'
        AND jsonb_typeof(value->'templates') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'templates') t WHERE t = $1::jsonb
            )`,
    [from, to],
  );
}

/** Migratsiyadan oldingi shablon (faqat `uz`, kitobga bog'liq). */
const OLD_TEMPLATE =
  '{"code": "REMINDER_GOAL", "type": "REMINDER", "isActive": true, "title": {"uz": "Kunlik maqsadga {left} daqiqa qoldi"}, "body": {"uz": "{bookTitle} \u2014 {chapter}dan davom eting"}, "eyebrow": null, "deepLink": "falaq://book/{bookId}", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": 1}';

/** `notification-templates.defaults.ts` dagi yangi shablon. */
const NEW_TEMPLATE =
  '{"code": "REMINDER_GOAL", "type": "REMINDER", "isActive": true, "title": {"uz": "Kunlik maqsadga {left} daqiqa qoldi", "uz-Cyrl": "\u041a\u0443\u043d\u043b\u0438\u043a \u043c\u0430\u049b\u0441\u0430\u0434\u0433\u0430 {left} \u0434\u0430\u049b\u0438\u049b\u0430 \u049b\u043e\u043b\u0434\u0438", "ru": "\u0414\u043e \u0434\u043d\u0435\u0432\u043d\u043e\u0439 \u0446\u0435\u043b\u0438 \u043e\u0441\u0442\u0430\u043b\u043e\u0441\u044c {left} \u043c\u0438\u043d", "en": "{left} min left to your daily goal"}, "body": {"uz": "Bugun {minutesToday} / {goalMinutes} daqiqa o\'qildi. Bir bet ham hisoblanadi.", "uz-Cyrl": "\u0411\u0443\u0433\u0443\u043d {minutesToday} / {goalMinutes} \u0434\u0430\u049b\u0438\u049b\u0430 \u045e\u049b\u0438\u043b\u0434\u0438. \u0411\u0438\u0440 \u0431\u0435\u0442 \u04b3\u0430\u043c \u04b3\u0438\u0441\u043e\u0431\u043b\u0430\u043d\u0430\u0434\u0438.", "ru": "\u0421\u0435\u0433\u043e\u0434\u043d\u044f \u043f\u0440\u043e\u0447\u0438\u0442\u0430\u043d\u043e {minutesToday} \u0438\u0437 {goalMinutes} \u043c\u0438\u043d. \u0414\u0430\u0436\u0435 \u043e\u0434\u043d\u0430 \u0441\u0442\u0440\u0430\u043d\u0438\u0446\u0430 \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044f.", "en": "You read {minutesToday} of {goalMinutes} min today. Even one page counts."}, "eyebrow": null, "deepLink": "", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": 1}';
