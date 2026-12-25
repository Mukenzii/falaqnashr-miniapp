import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reyting maydonlari (BACKEND_API.md §3.14, moderation.md §2.4).
 *
 * `leaderboard_visibility` **nullable**: `null` — foydalanuvchi
 * tanlamagan, ya'ni `leaderboards.globalParticipationDefault`
 * amal qiladi. Standartni qatorga nusxalash admin uni
 * o'zgartirganda eski foydalanuvchilarni eskisida qoldirardi.
 *
 * Chetlatish (`ban`) global va do'stlar uchun **alohida** (§2.4)
 * va muddatli bo'lishi mumkin — shuning uchun bitta bayroq emas,
 * `watch*` maydonlari bilan bir xil naqshdagi to'plam.
 */
export class AddLeaderboardFields1794400000000 implements MigrationInterface {
  name = 'AddLeaderboardFields1794400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_gamification"
        ADD "leaderboard_visibility" character varying(16),
        ADD "leaderboard_ban_global" boolean NOT NULL DEFAULT false,
        ADD "leaderboard_ban_friends" boolean NOT NULL DEFAULT false,
        ADD "leaderboard_ban_until" date,
        ADD "leaderboard_ban_reason" text,
        ADD "leaderboard_banned_at" TIMESTAMP WITH TIME ZONE,
        ADD "leaderboard_banned_by" uuid
    `);

    // Chetlatilganlar ro'yxati qisqa — qisman indeks yetarli.
    await queryRunner.query(`
      CREATE INDEX "idx_user_gamification_lb_banned" ON "user_gamification" ("leaderboard_banned_at")
        WHERE leaderboard_banned_at IS NOT NULL
    `);

    // Davr daqiqalari ham shu oraliq bo'yicha o'qiladi, `daily_activity`
    // dagi yagona indeks esa `(user_id, day_key)` birlamchi kaliti —
    // bosh ustun `user_id`, ya'ni global reyting butun jadvalni
    // skanerlardi.
    await queryRunner.query(`
      CREATE INDEX "idx_daily_activity_period" ON "daily_activity" ("day_key", "user_id")
    `);

    // Davr ochkolari `day_key` oralig'i bo'yicha yig'iladi va
    // faqat `counts_for_leaderboard` yozuvlari kerak. Mavjud
    // indekslar `user_id` dan boshlanadi, ya'ni butun davrni
    // o'qishda yordam bermaydi.
    await queryRunner.query(`
      CREATE INDEX "idx_acorn_ledger_period" ON "acorn_ledger" ("day_key", "user_id")
        WHERE counts_for_leaderboard
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_acorn_ledger_period"`);
    await queryRunner.query(`DROP INDEX "idx_daily_activity_period"`);
    await queryRunner.query(`DROP INDEX "idx_user_gamification_lb_banned"`);
    await queryRunner.query(`
      ALTER TABLE "user_gamification"
        DROP COLUMN "leaderboard_visibility",
        DROP COLUMN "leaderboard_ban_global",
        DROP COLUMN "leaderboard_ban_friends",
        DROP COLUMN "leaderboard_ban_until",
        DROP COLUMN "leaderboard_ban_reason",
        DROP COLUMN "leaderboard_banned_at",
        DROP COLUMN "leaderboard_banned_by"
    `);
  }
}
