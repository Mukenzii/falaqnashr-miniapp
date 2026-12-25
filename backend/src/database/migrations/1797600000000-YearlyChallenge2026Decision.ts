import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mahsulot egasining 2026-11-05 qarorlari (#28, A1/A2).
 *
 * 1. **Mini-marafon:** 2026 maqsadi 24 emas, **4 kitob**
 *    (`yearlyChallenge.targetsByYear`). Launch oktabr oxirida
 *    bo'ldi — ikki oyda 24 kitob real emas. Ro'yxatda yo'q yil
 *    `defaultTargetBooks` (24) ni oladi, ya'ni 2027-yil
 *    1-yanvarda hech kim hech narsa o'zgartirmasa ham o'zi 24 ga
 *    qaytadi.
 * 2. **`startDate` maydoni** qo'shiladi (`null`) — operator prodga
 *    chiqishda launch kunini yozadi. `null` da "ortda" hisobi
 *    bugundan boshlanadi (hech kim ortda emas) va eski o'qishlar
 *    sanalmaydi.
 * 3. **"Yil kitobxoni" o'chiriladi:** `leaderboards` dagi
 *    `YEAR` turlari `isEnabled: false`. Shunda
 *    `app-config.leaderboards.tabs[].periods` dan `year` tushadi
 *    va ilova "Yil" tabini ko'rsatmaydi. Ochko baribir
 *    yig'iladi — 2027 da yoqilganda davr to'liq bo'ladi.
 *
 * Guardlar **aynan hozirgi qiymatni** talab qiladi: admin
 * o'zgartirgan muhitga tegilmaydi.
 *
 * `configVersion` oshiriladi: uchalasi ham ommaviy
 * (`app-config.yearlyChallenge`, `leaderboards.tabs`).
 */
export class YearlyChallenge2026Decision1797600000000 implements MigrationInterface {
  name = 'YearlyChallenge2026Decision1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    let changed = 0;
    changed += await setYearlyFields(queryRunner, { '2026': 4 }, null);
    changed += await setYearPeriodEnabled(queryRunner, true, false);

    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  /**
   * Faqat marafon maydonlarini olib tashlaydi.
   *
   * **Yillik reyting qaytadan yoqilmaydi.** Toza muhitda tartib
   * `migration:run` → `seed:settings`, ya'ni `up()` bo'sh
   * `settings` ga tegmaydi va yoqilmagan holat seed'dan keladi.
   * Teskari yurish esa `isEnabled` ni ko'r-ko'rona `true` ga
   * qaytarib, mahsulot egasi o'chirgan "Yil kitobxoni" tabini
   * ochib yuborardi. Kerak bo'lsa admin panelidan yoqiladi.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    if ((await clearYearlyFields(queryRunner)) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

function rowCount(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}

/**
 * `targetsByYear` va `startDate` ni qo'shadi — **faqat ikkisi ham
 * hali yo'q bo'lsa**.
 */
async function setYearlyFields(
  queryRunner: QueryRunner,
  targets: Record<string, number>,
  startDate: string | null,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(
                      jsonb_set(value, '{targetsByYear}', $1::jsonb),
                      '{startDate}', $2::jsonb)
      WHERE key = 'yearlyChallenge'
        AND NOT (value ? 'targetsByYear')
        AND NOT (value ? 'startDate')`,
    [JSON.stringify(targets), JSON.stringify(startDate)],
  );
  return rowCount(result);
}

/** Teskari: ikki maydonni olib tashlaydi. */
async function clearYearlyFields(queryRunner: QueryRunner): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = (value - 'targetsByYear') - 'startDate'
      WHERE key = 'yearlyChallenge'
        AND value @> '{"targetsByYear": {"2026": 4}}'::jsonb
        -- Operator launch kunini yozgan bo'lsa tegilmaydi: bu
        -- qiymat endi ishlab turgan muhitning holati.
        AND value->'startDate' = 'null'::jsonb`,
  );
  return rowCount(result);
}

/**
 * `YEAR` davri turlarining `isEnabled` ini almashtiradi — faqat
 * aynan `from` turganlarida.
 *
 * `WITH ORDINALITY` + `ORDER BY`: turlar tartibi ma'noli (ilova
 * tablarni shu tartibda chizadi) va agregat uni kafolatlamaydi.
 */
async function setYearPeriodEnabled(
  queryRunner: QueryRunner,
  from: boolean,
  to: boolean,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{types}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN t->>'period' = 'YEAR'
                              AND t->'isEnabled' = $1::jsonb
                         THEN jsonb_set(t, '{isEnabled}', $2::jsonb)
                         ELSE t
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'types') WITH ORDINALITY AS e(t, ord)
            ))
      WHERE key = 'leaderboards'
        AND jsonb_typeof(value->'types') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'types') t
               WHERE t->>'period' = 'YEAR' AND t->'isEnabled' = $1::jsonb
            )`,
    [JSON.stringify(from), JSON.stringify(to)],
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
