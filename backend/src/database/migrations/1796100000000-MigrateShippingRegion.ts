import { MigrationInterface, QueryRunner } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';

/**
 * `fulfillments.shipping` dagi eski `region` (nom) → `regionCode` +
 * `regionName` (Qaror Q6).
 *
 * Nega kerak: `validateShipping` endi **kod** talab qiladi. Eski
 * yozuvda faqat nom bor, ya'ni hali jo'natilmagan sovrinni
 * `SHIPPED`/`DELIVERED` ga o'tkazishda operator `400` olardi va
 * manzilni qayta kiritishga majbur bo'lardi.
 *
 * Bu migratsiya yozilgan paytda prodda `fulfillments` jadvali
 * hali yo'q (v2 deploy qilinmagan) va devda 0 qator — lekin v2 ni
 * proddan oldin ishlatgan muhitda (staging) qator to'planishi
 * mumkin, shuning uchun o'tkazish baribir yoziladi.
 *
 * Nomni kodga **standart ro'yxat** bo'yicha o'girtiradi: eski
 * qattiq yozilgan ro'yxat aynan shu nomlardan iborat edi. Nom
 * mos kelmasa `regionCode` `null` qoladi va nom `regionName` da
 * saqlanadi — ma'lumot yo'qolmaydi, operator ro'yxatdan qayta
 * tanlaydi.
 */
export class MigrateShippingRegion1796100000000 implements MigrationInterface {
  name = 'MigrateShippingRegion1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Jadval hali yaratilmagan muhitda (toza baza + baseline)
    // qiladigan ish yo'q.
    if (!(await queryRunner.hasTable('fulfillments'))) return;

    // `jsonb_build_object` emas, `||` va `-` ishlatiladi: qolgan
    // maydonlar (`fullName`, `phone`, `address`, …) tegilmasin.
    for (const region of REGIONS_DEFAULT) {
      await queryRunner.query(
        `UPDATE fulfillments
            SET shipping = (shipping - 'region')
                           || jsonb_build_object('regionCode', $1::text,
                                                 'regionName', shipping->>'region')
          WHERE shipping ? 'region'
            AND NOT (shipping ? 'regionCode')
            AND shipping->>'region' = $2::text`,
        [region.code, region.name.uz],
      );
    }

    // Nomi ro'yxatga mos kelmaganlar: kod `null`, nom saqlanadi.
    await queryRunner.query(
      `UPDATE fulfillments
          SET shipping = (shipping - 'region')
                         || jsonb_build_object('regionCode', NULL,
                                               'regionName', shipping->>'region')
        WHERE shipping ? 'region' AND NOT (shipping ? 'regionCode')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('fulfillments'))) return;

    await queryRunner.query(
      `UPDATE fulfillments
          SET shipping = (shipping - 'regionCode' - 'regionName')
                         || jsonb_build_object('region', shipping->>'regionName')
        WHERE shipping ? 'regionCode' OR shipping ? 'regionName'`,
    );
  }
}
