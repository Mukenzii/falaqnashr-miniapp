import { QueryRunner } from 'typeorm';

/**
 * Butun sxemani noldan yaratadi (baseline).
 *
 * **Nega kerak.** Loyiha bazasi `DB_SYNCHRONIZE` bilan qurilgan
 * va jadvallarni yaratadigan migratsiya hech qachon yozilmagan.
 * Natijada toza bazada `migration:run` birinchi qadamdayoq
 * yiqilardi (`AddBookSlug` → `relation "books" does not
 * exist`), ya'ni yangi muhit ko'tarish va zaxiradan tiklash
 * migratsiyalarga tayana olmasdi.
 *
 * **Nega migratsiya emas.** TypeORM bajariladigan
 * migratsiyalar ro'yxatini yurish **boshida bir marta**
 * o'qiydi. Baseline migratsiya sifatida yozilsa, u sxemani
 * yaratar, so'ng o'sha yurishdagi qolgan 53 migratsiya
 * baribir ishga tushib "ustun allaqachon bor" xatosi bilan
 * yiqilardi — sxema ularning natijasini o'z ichiga oladi.
 * Shuning uchun baseline alohida bootstrap skriptida
 * (`npm run schema:bootstrap`) qo'llanadi.
 *
 * SQL `typeorm migration:generate` bilan bo'sh bazaga qarshi
 * generatsiya qilingan, ya'ni entity'larga **aniq** mos keladi.
 */
export async function applyBaselineSchema(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
  await queryRunner.query(
    `CREATE TYPE "public"."subscription_plans_tier_enum" AS ENUM('SILVER', 'GOLD')`,
  );
  await queryRunner.query(
    `CREATE TABLE "subscription_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" jsonb NOT NULL, "description" jsonb, "price" integer NOT NULL, "oldPrice" integer, "periodDays" integer NOT NULL, "formats" jsonb NOT NULL DEFAULT '["AUDIO","EBOOK"]', "features" jsonb NOT NULL DEFAULT '[]', "tier" "public"."subscription_plans_tier_enum", "periodMonths" integer, "badge" jsonb, "isRecommended" boolean NOT NULL DEFAULT false, "iconUrl" character varying, "mxikCode" character varying, "packageCode" character varying, "vatPercent" integer, "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_9ab8fe6918451ab3d0a4fb6bb0c" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."users_authprovider_enum" AS ENUM('PHONE', 'GOOGLE', 'APPLE')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."users_role_enum" AS ENUM('USER', 'ADMIN', 'SUPER_ADMIN')`,
  );
  await queryRunner.query(
    `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "phone" character varying(20), "phoneVerifiedAt" TIMESTAMP WITH TIME ZONE, "email" character varying(160), "passwordHash" character varying, "fullName" character varying(120), "avatarUrl" character varying, "authProvider" "public"."users_authprovider_enum" NOT NULL DEFAULT 'PHONE', "googleId" character varying, "appleId" character varying, "role" "public"."users_role_enum" NOT NULL DEFAULT 'USER', "language" character varying(10) NOT NULL DEFAULT 'uz', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_1ba4892acb86364c145fdc9d4c" ON "users" ("phone") WHERE "phone" IS NOT NULL AND "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_8fa04138a46d7eff2553b8578a" ON "users" ("email") WHERE "email" IS NOT NULL AND "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_04ad182efe6210f2a36d71c356" ON "users" ("googleId") WHERE "googleId" IS NOT NULL AND "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_458ea6c76af0b8cf161164c175" ON "users" ("appleId") WHERE "appleId" IS NOT NULL AND "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."user_subscriptions_status_enum" AS ENUM('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."user_subscriptions_source_enum" AS ENUM('PAYMENT', 'REWARD', 'PRIZE', 'TRIAL')`,
  );
  await queryRunner.query(
    `CREATE TABLE "user_subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "planId" uuid NOT NULL, "status" "public"."user_subscriptions_status_enum" NOT NULL DEFAULT 'PENDING', "startsAt" TIMESTAMP WITH TIME ZONE, "expiresAt" TIMESTAMP WITH TIME ZONE, "autoRenew" boolean NOT NULL DEFAULT false, "txnId" character varying, "amount" integer NOT NULL DEFAULT '0', "formats" jsonb, "source" "public"."user_subscriptions_source_enum" NOT NULL DEFAULT 'PAYMENT', CONSTRAINT "PK_9e928b0954e51705ab44988812c" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_565dbec603dc3f8c5b60aeda96" ON "user_subscriptions" ("userId", "status") `,
  );
  await queryRunner.query(
    `CREATE TABLE "wrapped_runs" ("year" integer NOT NULL, "state" character varying(16) NOT NULL DEFAULT 'IDLE', "last_run_at" TIMESTAMP WITH TIME ZONE, "last_run_by" uuid, "error" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_wrapped_runs" PRIMARY KEY ("year"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "wrapped_reports" ("user_id" uuid NOT NULL, "year" integer NOT NULL, "payload" jsonb NOT NULL, "minutes" integer NOT NULL DEFAULT '0', "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_wrapped_reports" PRIMARY KEY ("user_id", "year"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_wrapped_reports_year" ON "wrapped_reports" ("year", "minutes") `,
  );
  await queryRunner.query(
    `CREATE TABLE "leaderboard_periods" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "scope" character varying(16) NOT NULL, "period" character varying(16) NOT NULL, "period_key" character varying(16) NOT NULL, "start_day" date NOT NULL, "end_day" date NOT NULL, "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL, "closed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'CLOSED', "participants" integer NOT NULL DEFAULT '0', "tiers" jsonb NOT NULL DEFAULT '[]', "requires_review" boolean NOT NULL DEFAULT false, "review_deadline" TIMESTAMP WITH TIME ZONE, "announced_at" TIMESTAMP WITH TIME ZONE, "announced_by" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_leaderboard_periods" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_leaderboard_periods_key" ON "leaderboard_periods" ("scope", "period", "period_key") `,
  );
  await queryRunner.query(
    `CREATE TABLE "leaderboard_winners" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "period_id" uuid NOT NULL, "user_id" uuid NOT NULL, "snapshot_rank" integer NOT NULL, "points" integer NOT NULL, "minutes" integer NOT NULL DEFAULT '0', "participants" integer, "status" character varying(16) NOT NULL DEFAULT 'PENDING', "reason" text, "decided_by" uuid, "decided_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_leaderboard_winners" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_leaderboard_winners_period" ON "leaderboard_winners" ("period_id", "snapshot_rank") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_leaderboard_winners_user" ON "leaderboard_winners" ("period_id", "user_id") `,
  );
  await queryRunner.query(
    `CREATE TABLE "leaderboard_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "period_id" uuid NOT NULL, "user_id" uuid NOT NULL, "rank" integer NOT NULL, "points" integer NOT NULL, "minutes" integer NOT NULL DEFAULT '0', "first_reached_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_leaderboard_snapshots" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_leaderboard_snapshots_rank" ON "leaderboard_snapshots" ("period_id", "rank") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_leaderboard_snapshots_user" ON "leaderboard_snapshots" ("period_id", "user_id") `,
  );
  await queryRunner.query(
    `CREATE TABLE "invites" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "code" character varying(16) NOT NULL, "inviter_id" uuid NOT NULL, "invitee_id" uuid NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'JOINED', "invitee_minutes" integer NOT NULL DEFAULT '0', "reward_acorns" integer, "invitee_bonus_acorns" integer, "flags" jsonb NOT NULL DEFAULT '[]', "reason" text, "qualified_at" TIMESTAMP WITH TIME ZONE, "rewarded_at" TIMESTAMP WITH TIME ZONE, "rejected_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_invites" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(`CREATE UNIQUE INDEX "UQ_invites_invitee" ON "invites" ("invitee_id") `);
  await queryRunner.query(`CREATE INDEX "IDX_invites_status" ON "invites" ("status") `);
  await queryRunner.query(
    `CREATE INDEX "IDX_invites_inviter_created" ON "invites" ("inviter_id", "created_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "leaderboard_awards" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "period_id" uuid NOT NULL, "user_id" uuid NOT NULL, "scope" character varying(16) NOT NULL, "period" character varying(16) NOT NULL, "period_key" character varying(16) NOT NULL, "rank" integer NOT NULL, "points" integer NOT NULL, "participants" integer NOT NULL DEFAULT '0', "rewards" jsonb NOT NULL DEFAULT '[]', "reward_specs" jsonb NOT NULL DEFAULT '[]', "status" character varying(16) NOT NULL DEFAULT 'PENDING_CLAIM', "claimed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_leaderboard_awards" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_leaderboard_awards_user_status" ON "leaderboard_awards" ("user_id", "status") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_leaderboard_awards_user" ON "leaderboard_awards" ("period_id", "user_id") `,
  );
  await queryRunner.query(
    `CREATE TABLE "invite_codes" ("user_id" uuid NOT NULL, "code" character varying(16) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_invite_codes" PRIMARY KEY ("user_id"))`,
  );
  await queryRunner.query(`CREATE UNIQUE INDEX "UQ_invite_codes_code" ON "invite_codes" ("code") `);
  await queryRunner.query(
    `CREATE TABLE "friendships" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "friend_id" uuid NOT NULL, "source" character varying(16) NOT NULL DEFAULT 'INVITE', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_friendships" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_friendships_pair" ON "friendships" ("user_id", "friend_id") `,
  );
  await queryRunner.query(
    `CREATE TABLE "settings" ("key" character varying(50) NOT NULL, "value" jsonb NOT NULL, CONSTRAINT "PK_c8639b7626fa94ba8265628f214" PRIMARY KEY ("key"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "user_rewards" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "reward_code" character varying(64) NOT NULL, "type" character varying(32) NOT NULL, "status" character varying(32) NOT NULL DEFAULT 'READY', "source" character varying(16) NOT NULL DEFAULT 'ROAD', "idempotency_key" character varying(200) NOT NULL, "count" integer, "activate_before" TIMESTAMP WITH TIME ZONE, "activated_at" TIMESTAMP WITH TIME ZONE, "payload" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "PK_user_rewards" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "uq_user_rewards_key" ON "user_rewards" ("idempotency_key") WHERE deleted_at IS NULL`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_user_rewards_user_status" ON "user_rewards" ("user_id", "status") `,
  );
  await queryRunner.query(
    `CREATE TABLE "fulfillments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "reward_id" uuid, "user_id" uuid NOT NULL, "kind" character varying(16) NOT NULL, "source" character varying(16) NOT NULL, "source_label" character varying(200) NOT NULL, "item_title" jsonb NOT NULL, "quantity" integer NOT NULL DEFAULT '1', "reward_type" character varying(32) NOT NULL, "requires_address" boolean NOT NULL DEFAULT true, "status" character varying(24) NOT NULL DEFAULT 'PENDING_FULFILLMENT', "shipping" jsonb, "tracking_number" character varying(64), "carrier" character varying(120), "operator_note" text, "failure_reason" text, "claim_deadline" TIMESTAMP WITH TIME ZONE, "history" jsonb NOT NULL DEFAULT '[]', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_fulfillments" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_fulfillments_status_created" ON "fulfillments" ("status", "created_at") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_fulfillments_reward" ON "fulfillments" ("reward_id") WHERE reward_id IS NOT NULL`,
  );
  await queryRunner.query(
    `CREATE TABLE "search_queries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "query" character varying(200) NOT NULL, "result_count" integer NOT NULL, "user_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_search_queries_id" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(`CREATE INDEX "IDX_search_queries_query" ON "search_queries" ("query") `);
  await queryRunner.query(
    `CREATE INDEX "IDX_search_queries_created_at" ON "search_queries" ("created_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "app_config_version" ("id" smallint NOT NULL, "version" integer NOT NULL DEFAULT '0', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_app_config_version" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "authors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" jsonb NOT NULL, "bio" jsonb, "photoUrl" character varying, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_d2ed02fabd9b52847ccb85e6b88" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" jsonb NOT NULL, "iconUrl" character varying, "sortOrder" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "collections" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" jsonb NOT NULL, "description" jsonb, "coverUrl" character varying, "sortOrder" integer NOT NULL DEFAULT '0', "isExclusive" boolean NOT NULL DEFAULT false, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_21c00b1ebbd41ba1354242c5c4e" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."book_editions_format_enum" AS ENUM('AUDIO', 'EBOOK')`,
  );
  await queryRunner.query(
    `CREATE TABLE "book_editions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "bookId" uuid NOT NULL, "format" "public"."book_editions_format_enum" NOT NULL, "narrator" character varying, "durationSeconds" integer, "pageCount" integer, "toc" jsonb, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_207d07147b315eeb7746db2c15d" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_32ec2d1280db09bb51bd133245" ON "book_editions" ("bookId", "format") WHERE "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."books_accesstype_enum" AS ENUM('FREE', 'SUBSCRIPTION', 'PURCHASE')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."books_status_enum" AS ENUM('DRAFT', 'PROCESSING', 'PUBLISHED')`,
  );
  await queryRunner.query(
    `CREATE TABLE "books" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "title" jsonb NOT NULL, "slug" character varying, "description" jsonb, "coverUrl" character varying, "accessType" "public"."books_accesstype_enum" NOT NULL DEFAULT 'PURCHASE', "price" integer, "mxikCode" character varying, "packageCode" character varying, "vatPercent" integer, "publishedYear" integer, "isbn" character varying(20), "sortOrder" integer NOT NULL DEFAULT '0', "status" "public"."books_status_enum" NOT NULL DEFAULT 'DRAFT', "avgRating" numeric(3,2) NOT NULL DEFAULT '0', "reviewCount" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_f3f2f25a099d24e12545b70b022" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_4dc5a40933419641440fbd95e8" ON "books" ("slug") WHERE "slug" IS NOT NULL AND "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_d33b409e30e0e3611c530a69c0" ON "books" ("status", "avgRating") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_996eb64674610102807455f5e5" ON "books" ("status", "sortOrder") `,
  );
  await queryRunner.query(
    `CREATE TABLE "reviews" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "bookId" uuid NOT NULL, "rating" smallint NOT NULL, "text" text, "adminReply" text, "adminReplyAt" TIMESTAMP WITH TIME ZONE, "adminReplyById" uuid, "status" character varying(16) NOT NULL DEFAULT 'PENDING', "moderation_reason" text, "moderated_at" TIMESTAMP WITH TIME ZONE, "moderated_by_id" uuid, "auto_flags" text array NOT NULL DEFAULT '{}', CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_reviews_book_status" ON "reviews" ("bookId", "status") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_reviews_status_created" ON "reviews" ("status", "created_at") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_80e00ff67bf9ad21e51104105b" ON "reviews" ("bookId", "created_at") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_38c643cf9c0ea57b5fbcba2298" ON "reviews" ("userId", "bookId") `,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."purchases_status_enum" AS ENUM('PENDING', 'PAID', 'FAILED')`,
  );
  await queryRunner.query(
    `CREATE TABLE "purchases" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "bookId" uuid NOT NULL, "amount" integer NOT NULL, "status" "public"."purchases_status_enum" NOT NULL DEFAULT 'PENDING', "txnId" character varying, "paidAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_1d55032f37a34c6eceacbbca6b8" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_e0d5450d5efc605092a1aef255" ON "purchases" ("userId", "status") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_47007f4d4296ff0c90776d6d80" ON "purchases" ("userId", "bookId") `,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."notifications_type_enum" AS ENUM('NEW_BOOK', 'PROMO', 'REMINDER', 'LICENSE_EXPIRY', 'REVIEW_REPLY', 'ACHIEVEMENT', 'SUBSCRIPTION_EXPIRY', 'SYSTEM')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."notifications_subtype_enum" AS ENUM('NEW_AUDIO_EDITION', 'AUTHOR_NEW_RELEASE', 'BOOK_REQUEST_FULFILLED')`,
  );
  await queryRunner.query(
    `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "type" "public"."notifications_type_enum" NOT NULL, "title" character varying(200) NOT NULL, "body" text NOT NULL, "isRead" boolean NOT NULL DEFAULT false, "refId" uuid, "subtype" "public"."notifications_subtype_enum", "eyebrow" character varying(100), "imageUrl" character varying, "meta" jsonb, "actions" jsonb, "deepLink" character varying, "sender" character varying(100), "category" character varying(16), "send_id" uuid, "template_code" character varying(64), "pushed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_notifications_template" ON "notifications" ("userId", "template_code", "created_at") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_notifications_send" ON "notifications" ("userId", "send_id") WHERE "send_id" IS NOT NULL`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_47cff880a557a3576d670aed1b" ON "notifications" ("userId", "created_at") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_5340fc241f57310d243e5ab20b" ON "notifications" ("userId", "isRead") `,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."payme_transactions_ordertype_enum" AS ENUM('book', 'subscription')`,
  );
  await queryRunner.query(
    `CREATE TABLE "payme_transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "paymeId" character varying NOT NULL, "orderType" "public"."payme_transactions_ordertype_enum" NOT NULL, "orderId" uuid NOT NULL, "userId" uuid NOT NULL, "amount" integer NOT NULL, "state" integer NOT NULL DEFAULT '1', "reason" integer, "createTime" bigint NOT NULL, "performTime" bigint NOT NULL DEFAULT '0', "cancelTime" bigint NOT NULL DEFAULT '0', CONSTRAINT "PK_27760b5e1d6399f11f9d3f6ee40" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_a0397d36133e3f3f73b097be44" ON "payme_transactions" ("paymeId") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_payme_transactions_user_state" ON "payme_transactions" ("userId", "state") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_c22b13077a831a33f9d32efbf4" ON "payme_transactions" ("orderType", "orderId") `,
  );
  await queryRunner.query(
    `CREATE TABLE "notification_preferences" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "enabled" boolean NOT NULL DEFAULT true, "disabledTypes" jsonb NOT NULL DEFAULT '[]', CONSTRAINT "REL_b70c44e8b00757584a39322559" UNIQUE ("userId"), CONSTRAINT "PK_e94e2b543f2f218ee68e4f4fad2" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_b70c44e8b00757584a39322559" ON "notification_preferences" ("userId") `,
  );
  await queryRunner.query(
    `CREATE TABLE "licenses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "bookId" uuid NOT NULL, "deviceId" character varying(200) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "lastIssuedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_da5021501ce80efa03de6f40086" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_363eb2bec805dfb22115fa14d2" ON "licenses" ("userId", "bookId", "deviceId") `,
  );
  await queryRunner.query(
    `CREATE TABLE "saved_books" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "bookId" uuid NOT NULL, CONSTRAINT "PK_f952904f966167e4332bc814e14" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_fece2275d270fb615d2d0c0f2f" ON "saved_books" ("userId", "bookId") `,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."reading_progress_format_enum" AS ENUM('AUDIO', 'EBOOK')`,
  );
  await queryRunner.query(
    `CREATE TABLE "reading_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "bookId" uuid NOT NULL, "format" "public"."reading_progress_format_enum" NOT NULL, "position" integer NOT NULL DEFAULT '0', "percent" numeric(5,2) NOT NULL DEFAULT '0', "chapterIndex" integer, "printPage" integer, "clientUpdatedAt" TIMESTAMP WITH TIME ZONE, "deviceId" character varying, "finishedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_2360621825d1001b80d94996cbb" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_35988629809c220ab454229869" ON "reading_progress" ("userId", "updated_at") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_9b69f13e3c24dee2b81d9d05bc" ON "reading_progress" ("userId", "bookId", "format") `,
  );
  await queryRunner.query(`CREATE TYPE "public"."bookmarks_format_enum" AS ENUM('AUDIO', 'EBOOK')`);
  await queryRunner.query(
    `CREATE TABLE "bookmarks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "bookId" uuid NOT NULL, "format" "public"."bookmarks_format_enum" NOT NULL, "position" integer NOT NULL, "note" character varying(300), "chapterIndex" integer, "percent" numeric(5,2), "locator" jsonb, CONSTRAINT "PK_7f976ef6cecd37a53bd11685f32" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_518a56cf810e81f88d32b0ad49" ON "bookmarks" ("userId", "bookId") `,
  );
  await queryRunner.query(
    `CREATE TABLE "user_gifts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "box_code" character varying(64) NOT NULL, "source" character varying(16) NOT NULL DEFAULT 'STREAK', "idempotency_key" character varying(200) NOT NULL, "opened_at" TIMESTAMP WITH TIME ZONE, "opened_reward_code" character varying(64), CONSTRAINT "PK_user_gifts" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "uq_user_gifts_key" ON "user_gifts" ("idempotency_key") WHERE deleted_at IS NULL`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_user_gifts_user_opened" ON "user_gifts" ("user_id", "opened_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "user_gamification" ("user_id" uuid NOT NULL, "acorns_total" integer NOT NULL DEFAULT '0', "level_code" character varying(64), "goal_minutes" integer, "pending_goal_minutes" integer, "pending_goal_from" character varying(10), "reminder_enabled" boolean, "reminder_time" character varying(5), "streak_current" integer NOT NULL DEFAULT '0', "streak_best" integer NOT NULL DEFAULT '0', "streak_last_day_key" character varying(10), "streak_closed_through" character varying(10), "freezes_available" integer NOT NULL DEFAULT '0', "watch_reason" text, "watched_at" TIMESTAMP WITH TIME ZONE, "watched_by" uuid, "leaderboard_visibility" character varying(16), "leaderboard_ban_global" boolean NOT NULL DEFAULT false, "leaderboard_ban_friends" boolean NOT NULL DEFAULT false, "leaderboard_ban_until" date, "leaderboard_ban_reason" text, "leaderboard_banned_at" TIMESTAMP WITH TIME ZONE, "leaderboard_banned_by" uuid, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_user_gamification_user_id" PRIMARY KEY ("user_id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_user_gamification_watched" ON "user_gamification" ("watched_at") WHERE watched_at IS NOT NULL`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_user_gamification_lb_banned" ON "user_gamification" ("leaderboard_banned_at") WHERE leaderboard_banned_at IS NOT NULL`,
  );
  await queryRunner.query(
    `CREATE TABLE "user_badges" ("user_id" uuid NOT NULL, "code" character varying(64) NOT NULL, "unlocked_at" TIMESTAMP WITH TIME ZONE DEFAULT now(), "source" character varying(16) NOT NULL DEFAULT 'RULE', "reward_acorns" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_user_badges" PRIMARY KEY ("user_id", "code"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_user_badges_unlocked_at" ON "user_badges" ("unlocked_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "daily_activity" ("user_id" uuid NOT NULL, "day_key" character varying(10) NOT NULL, "reading_seconds" integer NOT NULL DEFAULT '0', "listening_seconds" integer NOT NULL DEFAULT '0', "valid_minutes" integer NOT NULL DEFAULT '0', "pages" integer NOT NULL DEFAULT '0', "goal_minutes_snapshot" integer, "goal_met" boolean NOT NULL DEFAULT false, "frozen" boolean NOT NULL DEFAULT false, "acorns" integer NOT NULL DEFAULT '0', "first_goal_at" TIMESTAMP WITH TIME ZONE, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_daily_activity" PRIMARY KEY ("user_id", "day_key"))`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."celebrations_type_enum" AS ENUM('GOAL_REACHED', 'STREAK_MILESTONE', 'LEVEL_UP', 'BADGE_UNLOCKED', 'BOOK_FINISHED', 'GIFT_READY', 'REWARD_UNLOCKED', 'REVIEW_APPROVED', 'INVITE_QUALIFIED', 'LEADERBOARD_WIN', 'STREAK_RESET', 'FREEZE_USED')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."celebrations_display_enum" AS ENUM('MODAL', 'BANNER', 'TOAST')`,
  );
  await queryRunner.query(
    `CREATE TABLE "celebrations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "type" "public"."celebrations_type_enum" NOT NULL, "display" "public"."celebrations_display_enum" NOT NULL, "payload" jsonb NOT NULL DEFAULT '{}', "priority" integer NOT NULL DEFAULT '0', "idempotency_key" character varying(200) NOT NULL, "acked_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_celebrations_idempotency" UNIQUE ("idempotency_key"), CONSTRAINT "PK_celebrations" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_celebrations_user_acked" ON "celebrations" ("user_id", "acked_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "badge_rarity" ("code" character varying(64) NOT NULL, "percent" smallint NOT NULL, "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_badge_rarity" PRIMARY KEY ("code"))`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."activity_sessions_format_enum" AS ENUM('AUDIO', 'EBOOK')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."activity_sessions_closed_by_enum" AS ENUM('CLIENT', 'TIMEOUT', 'ACCESS_LOST')`,
  );
  await queryRunner.query(
    `CREATE TABLE "activity_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "client_session_id" character varying(64) NOT NULL, "book_id" uuid NOT NULL, "edition_id" uuid, "format" "public"."activity_sessions_format_enum" NOT NULL, "device_id" character varying(128), "started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ended_at" TIMESTAMP WITH TIME ZONE, "closed_by" "public"."activity_sessions_closed_by_enum", "last_heartbeat_at" TIMESTAMP WITH TIME ZONE, "access_checked_at" TIMESTAMP WITH TIME ZONE, "last_seq" integer NOT NULL DEFAULT '0', "raw_seconds" integer NOT NULL DEFAULT '0', "accepted_seconds" integer NOT NULL DEFAULT '0', "pages_valid" integer NOT NULL DEFAULT '0', "acorns_earned" integer NOT NULL DEFAULT '0', "start_percent" numeric(5,2), "end_percent" numeric(5,2), "flags" text array NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "review_status" character varying(16), "review_reason" text, "reviewed_at" TIMESTAMP WITH TIME ZONE, "reviewed_by" uuid, "acorns_revoked" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_activity_sessions" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_sessions_review" ON "activity_sessions" ("review_status", "started_at") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_activity_sessions_user_started" ON "activity_sessions" ("user_id", "started_at") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_activity_sessions_user_client" ON "activity_sessions" ("user_id", "client_session_id") `,
  );
  await queryRunner.query(
    `CREATE TABLE "activity_intervals" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "session_id" uuid NOT NULL, "from_at" TIMESTAMP WITH TIME ZONE NOT NULL, "to_at" TIMESTAMP WITH TIME ZONE NOT NULL, "chapter_index" integer, "content_seconds" integer, CONSTRAINT "PK_activity_intervals" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_activity_intervals_user_chapter" ON "activity_intervals" ("user_id", "chapter_index") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_activity_intervals_user_to" ON "activity_intervals" ("user_id", "to_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "acorn_ledger" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "code" character varying(32) NOT NULL, "amount" integer NOT NULL, "idempotency_key" character varying(200) NOT NULL, "day_key" date NOT NULL, "counts_for_leaderboard" boolean NOT NULL DEFAULT true, "session_id" uuid, "reverses_id" uuid, "meta" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_acorn_ledger_id" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_acorn_ledger_idempotency_key" ON "acorn_ledger" ("idempotency_key") `,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_acorn_ledger_reverses" ON "acorn_ledger" ("reverses_id") WHERE reverses_id IS NOT NULL`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_acorn_ledger_session" ON "acorn_ledger" ("session_id") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_acorn_ledger_user_code_day" ON "acorn_ledger" ("user_id", "code", "day_key") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_acorn_ledger_user_created" ON "acorn_ledger" ("user_id", "created_at") `,
  );
  await queryRunner.query(`CREATE TYPE "public"."devices_platform_enum" AS ENUM('ANDROID', 'IOS')`);
  await queryRunner.query(
    `CREATE TABLE "devices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "deviceId" character varying(200) NOT NULL, "publicKey" text, "platform" "public"."devices_platform_enum", "fcmToken" character varying, "lastSeenAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_b1514758245c12daf43486dd1f0" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_5089ecd737d00bc44fbc267f91" ON "devices" ("userId", "deviceId") `,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."encrypted_assets_kind_enum" AS ENUM('CONTENT', 'PREVIEW')`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."encrypted_assets_status_enum" AS ENUM('AWAITING_UPLOAD', 'PROCESSING', 'READY', 'FAILED')`,
  );
  await queryRunner.query(
    `CREATE TABLE "encrypted_assets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "editionId" uuid NOT NULL, "kind" "public"."encrypted_assets_kind_enum" NOT NULL, "status" "public"."encrypted_assets_status_enum" NOT NULL DEFAULT 'AWAITING_UPLOAD', "order" integer NOT NULL DEFAULT '0', "title" jsonb, "durationSeconds" integer, "mime" character varying, "sizeBytes" bigint, "rawKey" character varying, "r2Key" character varying, "iv" character varying, "wrappedDek" character varying, "wrapIv" character varying, "wrapAuthTag" character varying, "kekId" character varying, "previewLocked" boolean NOT NULL DEFAULT false, "processingError" text, "conversion" jsonb, CONSTRAINT "PK_e16d7ee086f234a460c964ce380" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "IDX_7e7f8745f1474a2d70ffea3df5" ON "encrypted_assets" ("editionId", "kind", "order") WHERE "deleted_at" IS NULL`,
  );
  await queryRunner.query(
    `CREATE TABLE "series" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "name" jsonb NOT NULL, "description" jsonb, "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_series_id" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "book_v2_meta" ("book_id" uuid NOT NULL, "language" character varying(10) NOT NULL DEFAULT 'uz', "publisherLine" jsonb, "includedInTiers" jsonb NOT NULL DEFAULT '["SILVER","GOLD"]', "ebookStatus" character varying(16) NOT NULL DEFAULT 'AVAILABLE', "ebookReadingMinutes" integer, "audioStatus" character varying(16) NOT NULL DEFAULT 'AVAILABLE', "series_id" uuid, "seriesIndex" integer, "similarBookIds" jsonb NOT NULL DEFAULT '[]', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_book_v2_meta_book_id" PRIMARY KEY ("book_id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "book_chapter_map" ("book_id" uuid NOT NULL, "rows" jsonb NOT NULL DEFAULT '[]', "version" integer NOT NULL DEFAULT '1', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_book_chapter_map_book_id" PRIMARY KEY ("book_id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "book_request_groups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "key" character varying(200) NOT NULL, "query" character varying(200) NOT NULL, "request_count" integer NOT NULL DEFAULT '0', "first_requested_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "last_requested_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'OPEN', "book_id" uuid, "note" text, "notified_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_book_request_groups" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_book_request_groups_key" ON "book_request_groups" ("key") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_book_request_groups_status" ON "book_request_groups" ("status", "request_count") `,
  );
  await queryRunner.query(
    `CREATE TABLE "book_requests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "group_id" uuid NOT NULL, "user_id" uuid NOT NULL, "query" character varying(200) NOT NULL, "note" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_book_requests" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_book_requests_group" ON "book_requests" ("group_id", "created_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "book_request_aliases" ("key" character varying(200) NOT NULL, "group_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_book_request_aliases" PRIMARY KEY ("key"))`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."banners_targettype_enum" AS ENUM('BOOK', 'COLLECTION', 'URL')`,
  );
  await queryRunner.query(
    `CREATE TABLE "banners" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "title" jsonb NOT NULL, "subtitle" jsonb, "imageUrl" character varying, "targetType" "public"."banners_targettype_enum" NOT NULL, "targetBookId" uuid, "targetCollectionId" uuid, "targetUrl" character varying, "sortOrder" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, "startsAt" TIMESTAMP WITH TIME ZONE, "endsAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_e9b186b959296fcb940790d31c3" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_bdfd61a8d980bea83860730132" ON "banners" ("isActive", "sortOrder") `,
  );
  await queryRunner.query(
    `CREATE TABLE "banner_v2_meta" ("banner_id" uuid NOT NULL, "variant" character varying(16) NOT NULL DEFAULT 'IMAGE', "eyebrow" jsonb, "ctaLabel" jsonb, "backgroundColor" character varying(7), "audience" character varying(16) NOT NULL DEFAULT 'ALL', "targetType" character varying(24), "target_plan_id" uuid, "autoTitle" boolean NOT NULL DEFAULT false, "titleTemplate" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_banner_v2_meta_banner_id" PRIMARY KEY ("banner_id"))`,
  );
  await queryRunner.query(
    `CREATE TABLE "author_follows" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "author_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_author_follows_id" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_author_follows_author" ON "author_follows" ("author_id") `,
  );
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_author_follows_user_author" ON "author_follows" ("user_id", "author_id") `,
  );
  await queryRunner.query(
    `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "userId" uuid NOT NULL, "jti" uuid, "tokenHash" character varying NOT NULL, "deviceId" character varying(200), "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, "revokedAt" TIMESTAMP WITH TIME ZONE, "revokedReason" character varying(20), CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_610102b60fea1455310ccd299d" ON "refresh_tokens" ("userId") `,
  );
  await queryRunner.query(`CREATE INDEX "IDX_refresh_tokens_jti" ON "refresh_tokens" ("jti") `);
  await queryRunner.query(
    `CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "actor_id" uuid, "action" character varying(40) NOT NULL, "entity_type" character varying(40) NOT NULL, "entity_id" character varying(64) NOT NULL, "entity_label" character varying(200), "before" jsonb, "after" jsonb, "reason" character varying(500), "ip" character varying(64), "user_agent" character varying(500), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_audit_logs" PRIMARY KEY ("id"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_audit_logs_created_at" ON "audit_logs" ("created_at") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_audit_logs_actor" ON "audit_logs" ("actor_id", "created_at") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_audit_logs_entity" ON "audit_logs" ("entity_type", "entity_id", "created_at") `,
  );
  await queryRunner.query(
    `CREATE TABLE "book_authors" ("booksId" uuid NOT NULL, "authorsId" uuid NOT NULL, CONSTRAINT "PK_18f6a6b12443482633f12afcf45" PRIMARY KEY ("booksId", "authorsId"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_ff5586c52ab93d4bb395befd9b" ON "book_authors" ("booksId") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_82b9742e988d535ebf8a66283f" ON "book_authors" ("authorsId") `,
  );
  await queryRunner.query(
    `CREATE TABLE "book_categories" ("booksId" uuid NOT NULL, "categoriesId" uuid NOT NULL, CONSTRAINT "PK_7930b4961d43647f95ad191d32c" PRIMARY KEY ("booksId", "categoriesId"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_d393576379411d6f5c321536f3" ON "book_categories" ("booksId") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_78ea9e36c585bb76b40173cd3d" ON "book_categories" ("categoriesId") `,
  );
  await queryRunner.query(
    `CREATE TABLE "book_collections" ("booksId" uuid NOT NULL, "collectionsId" uuid NOT NULL, CONSTRAINT "PK_6e7bc606d864e33bfb23ad1e9d8" PRIMARY KEY ("booksId", "collectionsId"))`,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_8e2739e5412d4b027d5d69ee7e" ON "book_collections" ("booksId") `,
  );
  await queryRunner.query(
    `CREATE INDEX "IDX_353cb1b5d7d03198cfb83e182b" ON "book_collections" ("collectionsId") `,
  );
  await queryRunner.query(
    `ALTER TABLE "user_subscriptions" ADD CONSTRAINT "FK_2dfab576863bc3f84d4f6962274" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "user_subscriptions" ADD CONSTRAINT "FK_55c9f77733123bd2ead29886017" FOREIGN KEY ("planId") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "wrapped_reports" ADD CONSTRAINT "FK_wrapped_reports_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "leaderboard_winners" ADD CONSTRAINT "FK_leaderboard_winners_period" FOREIGN KEY ("period_id") REFERENCES "leaderboard_periods"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "leaderboard_winners" ADD CONSTRAINT "FK_leaderboard_winners_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "leaderboard_snapshots" ADD CONSTRAINT "FK_leaderboard_snapshots_period" FOREIGN KEY ("period_id") REFERENCES "leaderboard_periods"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "leaderboard_snapshots" ADD CONSTRAINT "FK_leaderboard_snapshots_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "invites" ADD CONSTRAINT "FK_invites_inviter" FOREIGN KEY ("inviter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "invites" ADD CONSTRAINT "FK_invites_invitee" FOREIGN KEY ("invitee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "leaderboard_awards" ADD CONSTRAINT "FK_leaderboard_awards_period" FOREIGN KEY ("period_id") REFERENCES "leaderboard_periods"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "leaderboard_awards" ADD CONSTRAINT "FK_leaderboard_awards_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "invite_codes" ADD CONSTRAINT "FK_invite_codes_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "friendships" ADD CONSTRAINT "FK_friendships_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "friendships" ADD CONSTRAINT "FK_friendships_friend" FOREIGN KEY ("friend_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "user_rewards" ADD CONSTRAINT "FK_user_rewards_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "fulfillments" ADD CONSTRAINT "FK_fulfillments_reward" FOREIGN KEY ("reward_id") REFERENCES "user_rewards"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "fulfillments" ADD CONSTRAINT "FK_fulfillments_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_editions" ADD CONSTRAINT "FK_0fecc44d5283ec180976b901619" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "reviews" ADD CONSTRAINT "FK_7ed5659e7139fc8bc039198cc1f" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "reviews" ADD CONSTRAINT "FK_cab4e55252a9c18a27e81415299" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "reviews" ADD CONSTRAINT "FK_reviews_adminReplyById" FOREIGN KEY ("adminReplyById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "reviews" ADD CONSTRAINT "FK_reviews_moderated_by" FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "purchases" ADD CONSTRAINT "FK_341f0dbe584866284359f30f3da" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "purchases" ADD CONSTRAINT "FK_e63bd5a0bd7e1fee8542f731218" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "notifications" ADD CONSTRAINT "FK_692a909ee0fa9383e7859f9b406" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "notification_preferences" ADD CONSTRAINT "FK_b70c44e8b00757584a393225593" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "licenses" ADD CONSTRAINT "FK_77982aa27a5dad35d47ce3f9ac8" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "licenses" ADD CONSTRAINT "FK_8b7f9adb29f88211f51a36ccea3" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "saved_books" ADD CONSTRAINT "FK_ef21562868cd87c1a6cf7b9ea2d" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "saved_books" ADD CONSTRAINT "FK_3b7a78aa942e3922b304455889c" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "reading_progress" ADD CONSTRAINT "FK_852b07cc623a0b04f6d44edf092" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "reading_progress" ADD CONSTRAINT "FK_d25f92c683f1db870b69cb1c709" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "bookmarks" ADD CONSTRAINT "FK_c6065536f2f6de3a0163e19a584" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "bookmarks" ADD CONSTRAINT "FK_2c733d2b9f99ec2b765e3799f3d" FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "user_gifts" ADD CONSTRAINT "FK_user_gifts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "user_gamification" ADD CONSTRAINT "FK_user_gamification_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "user_badges" ADD CONSTRAINT "FK_user_badges_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "daily_activity" ADD CONSTRAINT "FK_daily_activity_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "celebrations" ADD CONSTRAINT "FK_celebrations_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "activity_sessions" ADD CONSTRAINT "FK_activity_sessions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "activity_sessions" ADD CONSTRAINT "FK_activity_sessions_book" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "activity_sessions" ADD CONSTRAINT "FK_activity_sessions_edition" FOREIGN KEY ("edition_id") REFERENCES "book_editions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "activity_intervals" ADD CONSTRAINT "FK_activity_intervals_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "activity_intervals" ADD CONSTRAINT "FK_activity_intervals_session" FOREIGN KEY ("session_id") REFERENCES "activity_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "acorn_ledger" ADD CONSTRAINT "FK_acorn_ledger_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "acorn_ledger" ADD CONSTRAINT "FK_acorn_ledger_reverses" FOREIGN KEY ("reverses_id") REFERENCES "acorn_ledger"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "devices" ADD CONSTRAINT "FK_e8a5d59f0ac3040395f159507c6" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "encrypted_assets" ADD CONSTRAINT "FK_d6030c0d9078883e5c4c45ff126" FOREIGN KEY ("editionId") REFERENCES "book_editions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_v2_meta" ADD CONSTRAINT "FK_book_v2_meta_book" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_v2_meta" ADD CONSTRAINT "FK_book_v2_meta_series" FOREIGN KEY ("series_id") REFERENCES "series"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_request_groups" ADD CONSTRAINT "FK_book_request_groups_book" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_requests" ADD CONSTRAINT "FK_book_requests_group" FOREIGN KEY ("group_id") REFERENCES "book_request_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_requests" ADD CONSTRAINT "FK_book_requests_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_request_aliases" ADD CONSTRAINT "FK_book_request_aliases_group" FOREIGN KEY ("group_id") REFERENCES "book_request_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "banner_v2_meta" ADD CONSTRAINT "FK_banner_v2_meta_banner" FOREIGN KEY ("banner_id") REFERENCES "banners"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_610102b60fea1455310ccd299de" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_audit_logs_actor" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_authors" ADD CONSTRAINT "FK_ff5586c52ab93d4bb395befd9b3" FOREIGN KEY ("booksId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_authors" ADD CONSTRAINT "FK_82b9742e988d535ebf8a66283fc" FOREIGN KEY ("authorsId") REFERENCES "authors"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_categories" ADD CONSTRAINT "FK_d393576379411d6f5c321536f36" FOREIGN KEY ("booksId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_categories" ADD CONSTRAINT "FK_78ea9e36c585bb76b40173cd3d0" FOREIGN KEY ("categoriesId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_collections" ADD CONSTRAINT "FK_8e2739e5412d4b027d5d69ee7e4" FOREIGN KEY ("booksId") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  );
  await queryRunner.query(
    `ALTER TABLE "book_collections" ADD CONSTRAINT "FK_353cb1b5d7d03198cfb83e182b8" FOREIGN KEY ("collectionsId") REFERENCES "collections"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
  );

  await applyRawSqlObjects(queryRunner);
}

/**
 * Migratsiyalarda **xom SQL** bilan yaratilgan obyektlar.
 *
 * Yuqoridagi DDL `migration:generate` bilan, ya'ni **entity
 * metadata'sidan** olingan. TypeORM esa entity'da e'lon qilinmagan
 * indeksni, kengaytmani yoki partial unique cheklovni ko'rmaydi —
 * shuning uchun ular bu yerda qo'lda takrorlanadi. Nusxalari
 * ularni yaratgan migratsiyalardagi SQL bilan **so'zma-so'z** bir xil.
 *
 * Bootstrap o'sha migratsiyalarni "bajarilgan" deb belgilaydi, ya'ni
 * bu yerdan tushib qolgan obyekt hech qachon qayta yaratilmaydi.
 * `npm run schema:check` (src/cli/check-baseline-drift.ts) har bir
 * `CREATE INDEX` / `CREATE EXTENSION` nomi baseline'da borligini tekshiradi.
 */
async function applyRawSqlObjects(queryRunner: QueryRunner): Promise<void> {
  // AddSearchIndexes1786230000000 — ILIKE qidiruvi uchun trigram indekslari.
  await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
  await queryRunner.query(
    `CREATE INDEX "idx_books_title_trgm" ON "books" USING GIN (CAST("title" AS text) gin_trgm_ops)`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_authors_name_trgm" ON "authors" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_categories_name_trgm" ON "categories" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_collections_name_trgm" ON "collections" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
  );

  // AddUsersCreatedAtIdx1786230000001 — admin foydalanuvchilar ro'yxati tartibi.
  await queryRunner.query(
    `CREATE INDEX IF NOT EXISTS "idx_users_created_at" ON "users" ("created_at" DESC)`,
  );

  // AddActivitySessions1793100000000 — idle-timeout skaneri.
  await queryRunner.query(
    `CREATE INDEX "IDX_activity_sessions_open" ON "activity_sessions" ("last_heartbeat_at") WHERE "ended_at" IS NULL`,
  );

  // AddGoalAndStreak1793200000000 — kunlik eslatma skaneri.
  await queryRunner.query(
    `CREATE INDEX "IDX_user_gamification_reminder" ON "user_gamification" ("reminder_time")
     WHERE "reminder_enabled" = true`,
  );

  // AddSeriesAndBookV2Meta1792500000000 — turkumdagi tartib raqami
  // takrorlanmaydi (butunlik cheklovi, nafaqat tezlik).
  await queryRunner.query(
    `CREATE UNIQUE INDEX "UQ_book_v2_meta_series_index"
       ON "book_v2_meta" ("series_id", "seriesIndex")
       WHERE "series_id" IS NOT NULL`,
  );
  await queryRunner.query(`CREATE INDEX "IDX_book_v2_meta_series" ON "book_v2_meta" ("series_id")`);

  // AddInvitesAndFriends1794300000000 — taklif anti-cheat'idagi
  // `b."deviceId" = a."deviceId"` JOIN'i.
  await queryRunner.query(`CREATE INDEX "IDX_devices_device_id" ON "devices" ("deviceId")`);

  // Entity'da relation e'lon qilinmagan (ustun oddiy `@Column`), shuning
  // uchun `migration:generate` bu FK'larni ko'rmaydi. Butunlik cheklovi:
  // ularsiz o'chirilgan user/muallif/kitob/tarifga ishora qiluvchi
  // qatorlar bazada qolib ketadi.
  // AddBookChapterMap1792600000000
  await queryRunner.query(
    `ALTER TABLE "book_chapter_map" ADD CONSTRAINT "FK_book_chapter_map_book"
       FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE`,
  );
  // AddBannerV2Meta1792700000000
  await queryRunner.query(
    `ALTER TABLE "banner_v2_meta" ADD CONSTRAINT "FK_banner_v2_meta_plan"
       FOREIGN KEY ("target_plan_id") REFERENCES "subscription_plans"("id") ON DELETE SET NULL`,
  );
  // AddAuthorFollows1792800000000
  await queryRunner.query(
    `ALTER TABLE "author_follows" ADD CONSTRAINT "FK_author_follows_user"
       FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE`,
  );
  await queryRunner.query(
    `ALTER TABLE "author_follows" ADD CONSTRAINT "FK_author_follows_author"
       FOREIGN KEY ("author_id") REFERENCES "authors"("id") ON DELETE CASCADE`,
  );

  // AddLeaderboardFields1794400000000 — davr bo'yicha global reyting.
  // Mavjud indekslar `user_id` dan boshlanadi, ya'ni davrni o'qishda
  // yordam bermaydi.
  await queryRunner.query(
    `CREATE INDEX "idx_daily_activity_period" ON "daily_activity" ("day_key", "user_id")`,
  );
  await queryRunner.query(
    `CREATE INDEX "idx_acorn_ledger_period" ON "acorn_ledger" ("day_key", "user_id")
     WHERE counts_for_leaderboard`,
  );
}

/**
 * Baseline sxemasi o'z ichiga oladigan migratsiyalar.
 *
 * Bootstrap ularni **bajarilgan deb belgilaydi**, aks holda
 * ular qayta ishga tushib yiqilardi. Baseline'dan keyin yozilgan
 * migratsiyalar oddiy tartibda bajariladi.
 *
 * **Invariant:** yuqoridagi DDL va bu ro'yxat **birga** yangilanadi.
 * DDL entity'lardan generatsiya qilinadi, ya'ni qayta generatsiya
 * yangi migratsiyalarning ustunlarini ham olib keladi — ro'yxat
 * qisqa qolsa, toza bazada `migration:run` "ustun allaqachon bor"
 * bilan yiqiladi. `npm run schema:check` ikki yo'nalishni ham
 * tekshiradi: ro'yxatdagi migratsiyaning obyekti baseline'da
 * **bor**, ro'yxatdan tashqarisining obyekti esa **yo'q** bo'lishi
 * kerak.
 *
 * Nomlar **migratsiyalardagi** nom bilan yozilgan (production shu
 * nomlarni ishlatadi), TypeORM bergan hash nomlar bilan emas —
 * aks holda keyingi migratsiyaning `DROP INDEX "IDX_..."` i proddа
 * ishlab, bootstrap qilingan muhitda yiqilardi. Shuning uchun
 * `migration:generate` bootstrap qilingan bazaga qarshi shu
 * indekslarni "qayta nomlash" farqini ko'rsatadi — bu kutilgan.
 */
export const BASELINE_MIGRATIONS: ReadonlyArray<[number, string]> = [
  [1786019283520, 'AddBookSlug1786019283520'],
  [1786217673724, 'AddAmountToUserSubscription1786217673724'],
  [1786230000000, 'AddSearchIndexes1786230000000'],
  [1786230000001, 'AddUsersCreatedAtIdx1786230000001'],
  [1787658600000, 'CleanupDuplicateFcmTokens1787658600000'],
  [1790000000000, 'AddReviewAdminReply1790000000000'],
  [1790200000000, 'AddRefreshTokenJti1790200000000'],
  [1790300000000, 'AddAssetConversionInfo1790300000000'],
  [1790400000000, 'AddRefreshTokenRevokedReason1790400000000'],
  [1791500000000, 'AddSubscriptionFormats1791500000000'],
  [1791600000000, 'AddPlanFeaturesAndIcon1791600000000'],
  [1791700000000, 'AddPlanOldPrice1791700000000'],
  [1791800000000, 'BooksSlugPartialUnique1791800000000'],
  [1791900000000, 'AddAuditLogsAndConfigVersion1791900000000'],
  [1792000000000, 'AddPlanV2Fields1792000000000'],
  [1792100000000, 'AddSubscriptionSource1792100000000'],
  [1792200000000, 'AddProgressV2Fields1792200000000'],
  [1792300000000, 'AddBookmarkV2Fields1792300000000'],
  [1792400000000, 'AddNotificationV2Fields1792400000000'],
  [1792500000000, 'AddSeriesAndBookV2Meta1792500000000'],
  [1792600000000, 'AddBookChapterMap1792600000000'],
  [1792700000000, 'AddBannerV2Meta1792700000000'],
  [1792800000000, 'AddAuthorFollows1792800000000'],
  [1792900000000, 'AddSearchQueries1792900000000'],
  [1793000000000, 'AddAcornLedger1793000000000'],
  [1793100000000, 'AddActivitySessions1793100000000'],
  [1793200000000, 'AddGoalAndStreak1793200000000'],
  [1793300000000, 'AddCelebrations1793300000000'],
  [1793400000000, 'AddSessionAcorns1793400000000'],
  [1793500000000, 'AddIntervalChapter1793500000000'],
  [1793600000000, 'ClaimFinishedBooks1793600000000'],
  [1793700000000, 'AddUserLevel1793700000000'],
  [1793800000000, 'AddUserBadges1793800000000'],
  [1793900000000, 'AddUserRewards1793900000000'],
  [1794000000000, 'AddLedgerReversesIndex1794000000000'],
  [1794100000000, 'AddAdminModerationFields1794100000000'],
  [1794200000000, 'BadgeUnlockedNullable1794200000000'],
  [1794300000000, 'AddInvitesAndFriends1794300000000'],
  [1794400000000, 'AddLeaderboardFields1794400000000'],
  [1794500000000, 'AddLeaderboardPeriods1794500000000'],
  [1794600000000, 'AddLeaderboardWinners1794600000000'],
  [1794700000000, 'AddLeaderboardAwards1794700000000'],
  [1794800000000, 'AddFulfillments1794800000000'],
  [1794900000000, 'AddWrappedReports1794900000000'],
  [1795000000000, 'AddWinnerParticipants1795000000000'],
  [1795100000000, 'AddReviewModeration1795100000000'],
  [1795200000000, 'AddNotificationCategory1795200000000'],
  [1795300000000, 'CleanupDuplicateDevices1795300000000'],
  [1795400000000, 'AddNotificationSendId1795400000000'],
  [1795500000000, 'AddNotificationTemplateCode1795500000000'],
  [1795600000000, 'AddSessionReview1795600000000'],
  [1795700000000, 'AddWrappedRuns1795700000000'],
  [1795800000000, 'AddBookRequests1795800000000'],
];
