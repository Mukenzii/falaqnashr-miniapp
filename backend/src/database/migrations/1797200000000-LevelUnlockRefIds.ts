import { MigrationInterface, QueryRunner } from 'typeorm';

import { changedLevels } from '../level-unlocks.data';

/**
 * `levels[].unlocks` dagi ramka ochilishiga `refId` qo'shadi.
 *
 * Nima bo'lgan: `refId` ko'rib chiqishdan keyin faqat defaults'ga
 * qo'shilgan, `1797100000000` esa `refId: null` yozib qoldirgan.
 * Natijada `seed:settings` bilan urug'langan muhit va migratsiya
 * qilingan muhit farq qilardi — mobil birida katalog kodini,
 * boshqasida `null` ni olardi.
 *
 * Nega alohida migratsiya: `1797100000000` stagingda allaqachon
 * bajarilgan, ya'ni uni tahrirlash u yerda hech narsa qilmaydi.
 * Undan ham muhimi, uning `down()` i o'zi yozgan **aynan o'sha**
 * qiymatni izlaydi — konstantasini o'zgartirsak, `migration:revert`
 * 3-darajani tozalamay qolardi. Shuning uchun o'sha migratsiya
 * tarixiy holida qoldirildi va tuzatish shu yerda.
 *
 * `from` xaritasi — `1797100000000` ning o'z konstantasi: guard
 * "o'sha migratsiya nima yozgan bo'lsa" degan ma'noni yo'qotmasin.
 * `to` esa **muzlatilgan nusxa** (migratsiya defaults o'zgarsa ham
 * bir xil ishlashi kerak); defaults bilan tengligini
 * `level-unlocks-migration.spec.ts` ushlab turadi.
 *
 * Guard **aynan eski qiymatni** talab qiladi, shuning uchun admin
 * tahrirlagan daraja tegilmaydi.
 *
 * `configVersion` oshiriladi: `levels` — ommaviy kalit.
 */
export class LevelUnlockRefIds1797200000000 implements MigrationInterface {
  name = 'LevelUnlockRefIds1797200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const { from, to } = changedLevels();
    if ((await replaceUnlocks(queryRunner, from, to)) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const { from, to } = changedLevels();
    if ((await replaceUnlocks(queryRunner, to, from)) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

/**
 * Daraja `unlocks` ini almashtiradi — faqat aynan `from` turgan
 * darajalarda.
 *
 * `WITH ORDINALITY` + `ORDER BY`: massiv tartibi ma'noli va
 * agregat uni kafolatlamaydi.
 */
async function replaceUnlocks(
  queryRunner: QueryRunner,
  from: Record<string, unknown>,
  to: Record<string, unknown>,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = (
              SELECT jsonb_agg(
                       CASE
                         WHEN $1::jsonb ? (l->>'number')
                              AND l->'unlocks' = ($1::jsonb -> (l->>'number'))
                         THEN jsonb_set(l, '{unlocks}', $2::jsonb -> (l->>'number'))
                         ELSE l
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value) WITH ORDINALITY AS e(l, ord)
            )
      WHERE key = 'levels'
        AND jsonb_typeof(value) = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value) l
               WHERE $1::jsonb ? (l->>'number')
                 AND l->'unlocks' = ($1::jsonb -> (l->>'number'))
            )`,
    [JSON.stringify(from), JSON.stringify(to)],
  );
  // TypeORM `UPDATE` uchun `[rows, affected]` qaytaradi.
  const affected = Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;

  if (affected === 0) {
    // Guard tushmadi: daraja admin tomonidan tahrirlangan yoki muhit
    // boshqa defaults bilan urug'langan. Jim qolsa, `refId` abadiy
    // `null` qolib, mobil ramkani tarjima qilingan nom bilan izlardi.
    console.warn(
      '[LevelUnlockRefIds] `levels[].unlocks` tegilmadi — guard tushmadi. ' +
        "`refId` ni admin panelidan qo'lda tekshiring.",
    );
  }

  return affected;
}

async function bumpConfigVersion(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(
    `INSERT INTO app_config_version (id, version) VALUES (1::smallint, 1)
     ON CONFLICT (id) DO UPDATE
       SET version = app_config_version.version + 1, updated_at = now()`,
  );
}
