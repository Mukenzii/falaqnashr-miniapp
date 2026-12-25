import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `antiCheat` hujjatidagi `charsPerMinute` ni `ebookSecondsPerPage`
 * ga almashtiradi.
 *
 * Sozlama `anti-cheat.ts` da qayta nomlandi, lekin
 * `seed-settings.ts` mavjud kalitni **qayta yozmaydi**
 * (`ON CONFLICT DO NOTHING`) — ya'ni allaqachon seed qilingan
 * muhitlarda (staging, prod) saqlangan hujjat o'z holida qolardi.
 *
 * Ish vaqtida bu xavfsiz: `parseAntiCheat` noma'lum kalitni
 * e'tiborsiz qoldiradi va standart 72 ni qo'llaydi. Lekin admin
 * paneli saqlangan JSON'ni ko'rsatadi, demak operator **o'lik
 * `charsPerMinute` ni ko'rib, yangi sozlamani ko'rmasdi** — va
 * formani qayta saqlasa, o'lik kalitni yana yozib qo'yardi.
 *
 * Hujjat umuman saqlanmagan bo'lsa (`WHERE` mos kelmaydi) hech
 * narsa qilinmaydi — standartni `seed:settings` yozadi.
 *
 * `configVersion` **oshirilmaydi**: `ebookSecondsPerPage`
 * app-config'ning oq ro'yxatida yo'q (`app-config.projection.ts`
 * `antiCheat` dan faqat uchta maydonni oladi), ya'ni ilovaga
 * boradigan javob o'zgarmaydi va keshni bekor qilish keraksiz
 * qayta yuklash bo'lardi.
 */
export class RenameAntiCheatReadingRate1796300000000 implements MigrationInterface {
  name = 'RenameAntiCheatReadingRate1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // jsonb `||` da **o'ng tomon ustun turadi**, shuning uchun
    // standart chapda: admin allaqachon `ebookSecondsPerPage` ni
    // yozgan bo'lsa (yoki migratsiya qayta ishga tushsa) uning
    // qiymati saqlanadi — idempotent.
    await queryRunner.query(`
      UPDATE settings
         SET value = jsonb_build_object('ebookSecondsPerPage', 72)
                     || (value - 'charsPerMinute')
       WHERE key = 'antiCheat'
         AND jsonb_typeof(value) = 'object'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE settings
         SET value = jsonb_build_object('charsPerMinute', 1200)
                     || (value - 'ebookSecondsPerPage')
       WHERE key = 'antiCheat'
         AND jsonb_typeof(value) = 'object'
    `);
  }
}
