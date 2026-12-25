import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Takliflar va do'stlik (BACKEND_API.md §3.13, social.md §6, §10).
 *
 * Uchta jadval:
 * — `invite_codes` — foydalanuvchining **doimiy** kodi (bitta);
 * — `invites` — qabul qilingan taklif, bir do'stga bittadan
 *   (`invitee_id` unikal) — kod qayta kiritilsa yangi mukofot yo'q;
 * — `friendships` — ikki tomonlama do'stlik, har yo'nalish uchun
 *   alohida qator (do'stlar reytingi `user_id` bo'yicha o'qiydi).
 *
 * Shu bilan birga: `devices("deviceId")` indeksi (qurilma mosligi
 * tekshiruvi uchun) va mavjud ledger yozuvlaridagi
 * `counts_for_leaderboard` tuzatishi.
 */
export class AddInvitesAndFriends1794300000000 implements MigrationInterface {
  name = 'AddInvitesAndFriends1794300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "invite_codes" (
        "user_id" uuid NOT NULL,
        "code" character varying(16) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_invite_codes" PRIMARY KEY ("user_id"),
        CONSTRAINT "FK_invite_codes_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_invite_codes_code" ON "invite_codes" ("code")`,
    );

    await queryRunner.query(`
      CREATE TABLE "invites" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" character varying(16) NOT NULL,
        "inviter_id" uuid NOT NULL,
        "invitee_id" uuid NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'JOINED',
        "invitee_minutes" integer NOT NULL DEFAULT 0,
        "reward_acorns" integer,
        "invitee_bonus_acorns" integer,
        "flags" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "reason" text,
        "qualified_at" TIMESTAMP WITH TIME ZONE,
        "rewarded_at" TIMESTAMP WITH TIME ZONE,
        "rejected_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_invites" PRIMARY KEY ("id"),
        CONSTRAINT "FK_invites_inviter" FOREIGN KEY ("inviter_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_invites_invitee" FOREIGN KEY ("invitee_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    // Bir foydalanuvchi **bir marta** taklif qilinadi.
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_invites_invitee" ON "invites" ("invitee_id")`);
    await queryRunner.query(
      `CREATE INDEX "IDX_invites_inviter_created" ON "invites" ("inviter_id", "created_at")`,
    );
    // Davriy ish faqat hal bo'lmagan takliflarni o'qiydi.
    await queryRunner.query(`CREATE INDEX "IDX_invites_status" ON "invites" ("status")`);

    await queryRunner.query(`
      CREATE TABLE "friendships" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "friend_id" uuid NOT NULL,
        "source" character varying(16) NOT NULL DEFAULT 'INVITE',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_friendships" PRIMARY KEY ("id"),
        CONSTRAINT "FK_friendships_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_friendships_friend" FOREIGN KEY ("friend_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_friendships_pair" ON "friendships" ("user_id", "friend_id")`,
    );

    // `devices` da faqat `(userId, deviceId)` kompozit indeksi bor —
    // qurilma mosligini tekshirish esa `deviceId` bo'yicha
    // qidiradi (`b."deviceId" = a."deviceId"`), ya'ni bosh ustun
    // mos kelmaydi va jadval to'liq skanerlanardi.
    await queryRunner.query(`CREATE INDEX "IDX_devices_device_id" ON "devices" ("deviceId")`);

    // `countsForLeaderboard` standartlari tuzatildi (§3.14, Q4):
    // reytingga faqat faollik kiradi. Mavjud yozuvlarda bayroq
    // **qatorda** saqlanadi, ya'ni standartni o'zgartirish
    // yetarli emas — bir martalik nishon yoki taklif bonusi
    // birinchi davr reytingini ko'tarib yuborardi.
    await queryRunner.query(`
      UPDATE "acorn_ledger"
         SET "counts_for_leaderboard" = false
       WHERE "counts_for_leaderboard" = true
         AND "code" IN ('HIGHLIGHT', 'INVITE', 'BADGE_UNLOCKED')
    `);
    // Teskari yozuvlar bayroqni asl yozuvdan nusxalaydi (§3.5) —
    // ular ham birga tuzatiladi, aks holda bekor qilingan
    // nishon bonusi reytingdan **ayrilib** qolardi.
    await queryRunner.query(`
      UPDATE "acorn_ledger" r
         SET "counts_for_leaderboard" = false
        FROM "acorn_ledger" o
       WHERE r."reverses_id" = o."id"
         AND r."counts_for_leaderboard" = true
         AND o."code" IN ('HIGHLIGHT', 'INVITE', 'BADGE_UNLOCKED')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // `acorn_ledger` tuzatishi qaytarilmaydi: eski qiymat noto'g'ri
    // edi va qaysi qator qo'lda o'zgartirilgani saqlanmaydi.
    await queryRunner.query(`DROP INDEX "IDX_devices_device_id"`);
    await queryRunner.query(`DROP TABLE "friendships"`);
    await queryRunner.query(`DROP TABLE "invites"`);
    await queryRunner.query(`DROP TABLE "invite_codes"`);
  }
}
