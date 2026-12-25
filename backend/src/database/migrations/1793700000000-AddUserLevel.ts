import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Foydalanuvchiga berilgan daraja (BACKEND_API.md §3.6).
 *
 * Yong'oq yig'indisidan hisoblab olish mumkin edi, lekin daraja
 * o'z-o'zidan pasaymaydi: admin chegarani ko'tarsa, allaqachon
 * berilgan daraja va u ochgan narsalar (avatar, ramka)
 * foydalanuvchida qolishi kerak. Hisoblab olingan qiymat buni esda
 * tuta olmaydi — shuning uchun ustun.
 *
 * Saqlanadigan narsa — **kod**, raqam emas: `levels[].number`
 * massivdagi o'rni, ya'ni admin o'rtadagi pog'onani o'chirsa
 * yuqoridagilar qayta raqamlanadi va saqlangan raqam boshqa
 * pog'onaga ishora qilib qolardi.
 *
 * Mavjud qatorlarga hozirgi yig'indiga mos kod yoziladi, aks holda
 * 1 240 yong'oqli odam birinchi heartbeat'da "Kitobxon" bayramini
 * qayta ko'rardi. Chegaralar **jonli sozlamadan** o'qiladi
 * (`settings.levels`), kodda qotirilganidan emas: admin qattiqroq
 * narvon yozgan bo'lsa, qotirilgan qiymatlar minglab odamga
 * kesib o'tilmagan darajani berib yuborardi.
 */
export class AddUserLevel1793700000000 implements MigrationInterface {
  name = 'AddUserLevel1793700000000';

  /** `levels` sozlamasi yo'q bo'lsa — Q1 qiymatlari (`DEFAULT_LEVELS`). */
  private readonly fallback: Array<{ code: string; minAcorns: number }> = [
    { code: 'HAVASKOR', minAcorns: 0 },
    { code: 'KITOBXON', minAcorns: 300 },
    { code: 'BILIMDON', minAcorns: 1500 },
    { code: 'DONISHMAND', minAcorns: 3000 },
    { code: 'ALLOMA', minAcorns: 15000 },
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_gamification" ADD "level_code" character varying(64)`,
    );

    const ladder = await this.ladder(queryRunner);
    if (!ladder.length) {
      return;
    }

    // Eng past pog'onadan boshlab yoziladi: har keyingi `UPDATE`
    // chegarani kesib o'tganlarni yuqoriroq pog'onaga ko'chiradi,
    // ya'ni oxirida har kimda eng yuqori mos kod qoladi.
    for (const level of ladder) {
      await queryRunner.query(
        `UPDATE "user_gamification" SET "level_code" = $1 WHERE acorns_total >= $2`,
        [level.code, level.minAcorns],
      );
    }
  }

  /**
   * Jonli narvon: `(code, minAcorns)` juftliklari, chegara
   * bo'yicha o'suvchi tartibda.
   *
   * Tekshiruv ish vaqtidagi `parseLevelRules` bilan **bir xil**:
   * narvon butunlay qabul qilinadi yoki butunlay rad etiladi
   * (birinchi pog'ona 0, chegaralar qat'iy o'suvchi). Bu yerda
   * yumshoqroq bo'lsa, migratsiya adminning yarim buzuq
   * ro'yxatidan kod yozar, dvigatel esa standart narvonda ishlar
   * edi — qatorlarda dvigatel hech qachon ko'rmaydigan kodlar
   * qolardi.
   */
  private async ladder(
    queryRunner: QueryRunner,
  ): Promise<Array<{ code: string; minAcorns: number }>> {
    const rows: Array<{ value: unknown }> = await queryRunner.query(
      `SELECT value FROM settings WHERE key = 'levels'`,
    );
    const raw = rows[0]?.value;
    if (!Array.isArray(raw) || raw.length === 0) {
      return this.fallback;
    }

    const ladder: Array<{ code: string; minAcorns: number }> = [];
    for (let index = 0; index < raw.length; index += 1) {
      const level: any = raw[index];
      const valid =
        level &&
        typeof level.code === 'string' &&
        level.code !== '' &&
        Number.isInteger(level.minAcorns) &&
        (index === 0 ? level.minAcorns === 0 : level.minAcorns > ladder[index - 1].minAcorns);
      if (!valid) {
        return this.fallback;
      }
      ladder.push({ code: level.code, minAcorns: level.minAcorns });
    }
    return ladder;
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_gamification" DROP COLUMN "level_code"`);
  }
}
