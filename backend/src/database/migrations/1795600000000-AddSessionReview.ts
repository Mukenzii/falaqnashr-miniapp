import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sessiya ko'rib chiqish holati (`moderation.md` §3.1–3.4).
 *
 * Bayroqli sessiya operator uchun **ish** bo'lib qoladi: u yoki
 * "normal" deb yopiladi (`DISMISSED`), yoki yong'og'i qaytarib
 * olinadi (`CONFIRMED`). Holatsiz ro'yxatni filtrlash ham,
 * "nechta ochiq ish bor" degan savolga javob berish ham mumkin
 * emas edi.
 *
 * Mavjud bayroqli sessiyalar `OPEN` bo'ladi — ular aynan shu
 * ro'yxatga tushishi kerak. Allaqachon bekor qilinganlari
 * (ledgerda `SESSION_REVERSAL` bor) — `CONFIRMED`. Bayroqsizida
 * `NULL`: ko'rib chiqiladigan narsa yo'q.
 */
export class AddSessionReview1795600000000 implements MigrationInterface {
  name = 'AddSessionReview1795600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "activity_sessions"
        ADD "review_status" character varying(16),
        ADD "review_reason" text,
        ADD "reviewed_at" TIMESTAMP WITH TIME ZONE,
        ADD "reviewed_by" uuid,
        ADD "acorns_revoked" integer NOT NULL DEFAULT 0
    `);

    // Allaqachon bekor qilinganlar — `CONFIRMED`. Ularni `OPEN`
    // qilsak, operatorning ish navbatiga tugallangan ishlar
    // qaytib tushar va ularni "qayta bekor qilish" yong'oqni
    // o'zgartirmagani holda `acorns_revoked = 0` yozib
    // qo'yardi.
    await queryRunner.query(`
      UPDATE "activity_sessions" s
         SET "review_status" = CASE
               WHEN EXISTS (
                 SELECT 1 FROM acorn_ledger l
                  WHERE l.session_id = s.id AND l.code = 'SESSION_REVERSAL'
               ) THEN 'CONFIRMED'
               ELSE 'OPEN'
             END
       -- Bekor qilinganlari bayroqsiz ham belgilanadi: eski
       -- revokeSession sessiyani faqat id bo'yicha topardi va
       -- bayroq talab qilmasdi. Ularni NULL qoldirsak, operator
       -- ularni qaytadan bekor qilib, acorns_revoked ni nolga
       -- yozib qo'yardi.
       WHERE array_length(s.flags, 1) > 0
          OR EXISTS (
               SELECT 1 FROM acorn_ledger l
                WHERE l.session_id = s.id AND l.code = 'SESSION_REVERSAL'
             )
    `);

    // Ro'yxat standart holda ochiq ishlarni, eng yangisidan
    // boshlab ko'rsatadi.
    await queryRunner.query(
      `CREATE INDEX "IDX_sessions_review" ON "activity_sessions"
         ("review_status", "started_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_sessions_review"`);
    await queryRunner.query(`
      ALTER TABLE "activity_sessions"
        DROP COLUMN "acorns_revoked",
        DROP COLUMN "reviewed_by",
        DROP COLUMN "reviewed_at",
        DROP COLUMN "review_reason",
        DROP COLUMN "review_status"
    `);
  }
}
