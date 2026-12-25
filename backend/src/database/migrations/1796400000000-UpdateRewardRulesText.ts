import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `rewards.rules` matnini yangilaydi (mobil feedback #20).
 *
 * Standart `rewards.defaults.ts` da tuzatildi, lekin
 * `seed-settings.ts` mavjud kalitni qayta yozmaydi
 * (`ON CONFLICT DO NOTHING`) — ya'ni staging va prodda eski matn
 * qolardi. Matn ilovada ko'rinadi (`GET /me/rewards.rules`),
 * shuning uchun u yerda ham almashtiriladi.
 *
 * Ikkinchi qoida "7 kunlik quti" deyardi, yonidagi ro'yxatdagi
 * element esa "Muzlatgich" deb nomlanardi — ikkisi bir-biriga mos
 * kelmasdi. Qolaversa matn qiymatlarni sanab o'tgani uchun admin
 * narvonni o'zgartirsa eskirib qolardi. Yangi matn qiymatlarni
 * sanamaydi va to'rt tilda yozilgan (feedback #24).
 *
 * **Faqat tegilmagan matn almashtiriladi:** `WHERE` eski aynan
 * qiymatni talab qiladi, shuning uchun admin tahrirlagan matn
 * joyida qoladi. Ikkala massiv ham `rewards.defaults.ts` dan
 * (eskisi — shu commitdan oldingi holatidan) **generatsiya
 * qilingan**, qo'lda ko'chirilmagan: bitta apostrof farqi
 * `WHERE` ni jimgina mos kelmaydigan qilib qo'yardi.
 *
 * `configVersion` oshirilmaydi: `rewards` `GET /me/rewards` orqali
 * beriladi va `app-config` ning ETag'iga kirmaydi.
 */
export class UpdateRewardRulesText1796400000000 implements MigrationInterface {
  name = 'UpdateRewardRulesText1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await replaceRules(queryRunner, OLD_RULES, NEW_RULES);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await replaceRules(queryRunner, NEW_RULES, OLD_RULES);
  }
}

async function replaceRules(queryRunner: QueryRunner, from: string, to: string): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{rules}', $1::jsonb)
      WHERE key = 'rewards'
        AND value->'rules' = $2::jsonb`,
    [to, from],
  );
}

/** Migratsiyadan oldingi matn (uchalasi faqat `uz`). */
const OLD_RULES =
  '[{"uz": "Yong\'oq hech qachon sarflanmaydi \u2014 jami yig\'ilgani sari sovg\'alar o\'zi ochiladi."}, {"uz": "Seriya sovg\u2018alari ketma-ket kunlar uchun beriladi: 7 kunlik quti har 7 kunda takrorlanadi."}, {"uz": "Muzlatgich o\'tkazib yuborilgan kunda avtomatik ishlaydi, ko\'pi bilan 2 ta saqlanadi."}]';

/** `rewards.defaults.ts` dagi yangi matn. */
const NEW_RULES =
  '[{"uz": "Yong\'oq hech qachon sarflanmaydi \u2014 jami yig\'ilgani sari sovg\'alar o\'zi ochiladi.", "uz-Cyrl": "\u0401\u043d\u0493\u043e\u049b \u04b3\u0435\u0447 \u049b\u0430\u0447\u043e\u043d \u0441\u0430\u0440\u0444\u043b\u0430\u043d\u043c\u0430\u0439\u0434\u0438 \u2014 \u0436\u0430\u043c\u0438 \u0439\u0438\u0493\u0438\u043b\u0433\u0430\u043d\u0438 \u0441\u0430\u0440\u0438 \u0441\u043e\u0432\u0493\u0430\u043b\u0430\u0440 \u045e\u0437\u0438 \u043e\u0447\u0438\u043b\u0430\u0434\u0438.", "ru": "\u041e\u0440\u0435\u0448\u043a\u0438 \u043d\u0435 \u0440\u0430\u0441\u0445\u043e\u0434\u0443\u044e\u0442\u0441\u044f \u2014 \u043d\u0430\u0433\u0440\u0430\u0434\u044b \u043e\u0442\u043a\u0440\u044b\u0432\u0430\u044e\u0442\u0441\u044f \u0441\u0430\u043c\u0438 \u043f\u043e \u043c\u0435\u0440\u0435 \u0438\u0445 \u043d\u0430\u043a\u043e\u043f\u043b\u0435\u043d\u0438\u044f.", "en": "Acorns are never spent \u2014 rewards unlock on their own as your total grows."}, {"uz": "Seriya sovg\'alari ketma-ket o\'qilgan kunlar uchun beriladi; takrorlanadigan sovg\'a har tsiklda qaytadi.", "uz-Cyrl": "\u0421\u0435\u0440\u0438\u044f \u0441\u043e\u0432\u0493\u0430\u043b\u0430\u0440\u0438 \u043a\u0435\u0442\u043c\u0430-\u043a\u0435\u0442 \u045e\u049b\u0438\u043b\u0433\u0430\u043d \u043a\u0443\u043d\u043b\u0430\u0440 \u0443\u0447\u0443\u043d \u0431\u0435\u0440\u0438\u043b\u0430\u0434\u0438; \u0442\u0430\u043a\u0440\u043e\u0440\u043b\u0430\u043d\u0430\u0434\u0438\u0433\u0430\u043d \u0441\u043e\u0432\u0493\u0430 \u04b3\u0430\u0440 \u0446\u0438\u043a\u043b\u0434\u0430 \u049b\u0430\u0439\u0442\u0430\u0434\u0438.", "ru": "\u041d\u0430\u0433\u0440\u0430\u0434\u044b \u0437\u0430 \u0441\u0435\u0440\u0438\u044e \u0432\u044b\u0434\u0430\u044e\u0442\u0441\u044f \u0437\u0430 \u0434\u043d\u0438 \u0447\u0442\u0435\u043d\u0438\u044f \u043f\u043e\u0434\u0440\u044f\u0434; \u043f\u043e\u0432\u0442\u043e\u0440\u044f\u044e\u0449\u0430\u044f\u0441\u044f \u043d\u0430\u0433\u0440\u0430\u0434\u0430 \u0432\u043e\u0437\u0432\u0440\u0430\u0449\u0430\u0435\u0442\u0441\u044f \u0432 \u043a\u0430\u0436\u0434\u043e\u043c \u0446\u0438\u043a\u043b\u0435.", "en": "Streak rewards are granted for consecutive reading days; a repeatable reward returns each cycle."}, {"uz": "Muzlatgich o\'tkazib yuborilgan kunda avtomatik ishlaydi, ko\'pi bilan 2 ta saqlanadi.", "uz-Cyrl": "\u041c\u0443\u0437\u043b\u0430\u0442\u0433\u0438\u0447 \u045e\u0442\u043a\u0430\u0437\u0438\u0431 \u044e\u0431\u043e\u0440\u0438\u043b\u0433\u0430\u043d \u043a\u0443\u043d\u0434\u0430 \u0430\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u043a \u0438\u0448\u043b\u0430\u0439\u0434\u0438, \u043a\u045e\u043f\u0438 \u0431\u0438\u043b\u0430\u043d 2 \u0442\u0430 \u0441\u0430\u049b\u043b\u0430\u043d\u0430\u0434\u0438.", "ru": "\u0417\u0430\u043c\u043e\u0440\u043e\u0437\u043a\u0430 \u0441\u0440\u0430\u0431\u0430\u0442\u044b\u0432\u0430\u0435\u0442 \u0430\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u0447\u0435\u0441\u043a\u0438 \u0432 \u043f\u0440\u043e\u043f\u0443\u0449\u0435\u043d\u043d\u044b\u0439 \u0434\u0435\u043d\u044c; \u0445\u0440\u0430\u043d\u0438\u0442\u0441\u044f \u043d\u0435 \u0431\u043e\u043b\u044c\u0448\u0435 2 \u0448\u0442\u0443\u043a.", "en": "A freeze applies automatically on a missed day; at most 2 are kept."}]';
