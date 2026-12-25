import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kunlik maqsad, eslatma va seriya maydonlari
 * (BACKEND_API.md §3.3, §3.4, §4.8).
 *
 * Faqat qo'shish: mavjud qatorlar maqsadi `null` bo'lib qoladi va
 * o'qishda `dailyGoal` sozlamasining standart variantini oladi.
 */
export class AddGoalAndStreak1793200000000 implements MigrationInterface {
  name = 'AddGoalAndStreak1793200000000';

  private readonly columns = [
    '"goal_minutes" integer',
    '"pending_goal_minutes" integer',
    '"pending_goal_from" character varying(10)',
    '"reminder_enabled" boolean',
    '"reminder_time" character varying(5)',
    '"streak_current" integer NOT NULL DEFAULT 0',
    '"streak_best" integer NOT NULL DEFAULT 0',
    '"streak_last_day_key" character varying(10)',
    '"streak_closed_through" character varying(10)',
    '"freezes_available" integer NOT NULL DEFAULT 0',
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const column of this.columns) {
      await queryRunner.query(`ALTER TABLE "user_gamification" ADD ${column}`);
    }
    // Eslatma skaneri "bugun maqsadi bajarilmaganlar" ni shu indeks
    // bilan topadi — har kuni butun jadvalni o'qimaslik uchun.
    await queryRunner.query(
      `CREATE INDEX "IDX_user_gamification_reminder" ON "user_gamification" ("reminder_time")
       WHERE "reminder_enabled" = true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_user_gamification_reminder"`);
    for (const column of this.columns) {
      const name = column.slice(0, column.indexOf('"', 1) + 1);
      await queryRunner.query(`ALTER TABLE "user_gamification" DROP COLUMN ${name}`);
    }
  }
}
