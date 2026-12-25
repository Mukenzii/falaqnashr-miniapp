import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Do'stlar reytingida daqiqa chegarasini olib tashlaydi (#29.2).
 *
 * `minMinutesToAppear` (standart 10) global reytingdagi shovqinni
 * to'sish uchun kiritilgan: bir necha daqiqa kirib chiqqan minglab
 * odam ro'yxatni to'ldirmasin. Do'stlar ro'yxatida esa u boshqa
 * narsa qilardi — hali o'qimagan yangi do'st **hech qayerda**
 * ko'rinmasdi, chunki ilovada alohida do'stlar ro'yxati yo'q. Ya'ni
 * taklif qilgan odam do'sti qo'shilganini bilmasdi.
 *
 * Guard **aynan hozirgi standartni** (10) talab qiladi: admin
 * o'zgartirgan muhitga tegilmaydi. `isEnabled`, `topListSize` va
 * qolgan maydonlar tegilmaydi.
 *
 * `configVersion` oshirilmaydi: `minMinutesToAppear` faqat-server
 * kaliti, `app-config` ga chiqmaydi (BACKEND_API.md §2.2), ya'ni
 * mobil ko'radigan konfig o'zgarmaydi.
 */
export class FriendsNoMinMinutes1797300000000 implements MigrationInterface {
  name = 'FriendsNoMinMinutes1797300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await setFriendsThreshold(queryRunner, OLD_THRESHOLD, NEW_THRESHOLD);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await setFriendsThreshold(queryRunner, NEW_THRESHOLD, OLD_THRESHOLD);
  }
}

/** Kod standarti bilan bir xil bo'lishi `leaderboard-settings.spec.ts` da. */
const OLD_THRESHOLD = 10;
const NEW_THRESHOLD = 0;

/**
 * FRIENDS turlarining chegarasini almashtiradi — faqat aynan
 * `from` turganlarida.
 *
 * `WITH ORDINALITY` + `ORDER BY`: turlar tartibi ma'noli
 * (ilova tablarni shu tartibda chizadi) va agregat uni
 * kafolatlamaydi.
 */
async function setFriendsThreshold(
  queryRunner: QueryRunner,
  from: number,
  to: number,
): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{types}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN t->>'scope' = 'FRIENDS'
                              AND t->'minMinutesToAppear' = $1::jsonb
                         THEN jsonb_set(t, '{minMinutesToAppear}', $2::jsonb)
                         ELSE t
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'types') WITH ORDINALITY AS e(t, ord)
            ))
      WHERE key = 'leaderboards'
        AND jsonb_typeof(value->'types') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'types') t
               WHERE t->>'scope' = 'FRIENDS'
                 AND t->'minMinutesToAppear' = $1::jsonb
            )`,
    [JSON.stringify(from), JSON.stringify(to)],
  );
}
