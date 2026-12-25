import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `DB_SYNCHRONIZE` tushirib yuborgan indeks va cheklovlarni
 * qaytaradi.
 *
 * Nima bo'lgan: staging `schema:bootstrap` + `DB_SYNCHRONIZE=true`
 * bilan qurilgan. TypeORM `synchronize` entity metadata'sida
 * **nom bilan** e'lon qilinmagan obyektlarni o'chirib tashlaydi —
 * ya'ni migratsiyalarda xom SQL bilan yaratilgan partial
 * indekslar, FK'lar va UNIQUE cheklovlari yo'qolgan.
 *
 * Prod migratsiyasini prod nusxasida mashq qilganda ko'rindi:
 * migratsiya zanjiri qurgan sxemada stagingga nisbatan **8 indeks
 * va 5 cheklov ko'p**. Ya'ni staging prod qabul qilmaydigan
 * ma'lumotni saqlashi mumkin edi (`book_request_groups.key`
 * takrorlanishi, yetim `author_follows` qatorlari), mobil jamoa
 * esa stagingda o'tgan holat prodda yiqilishini bilmasdi.
 * Yo'qolgan partial indekslar reyting va skanerlar uchun ham
 * muhim (`idx_acorn_ledger_period`, `IDX_activity_sessions_open`,
 * `IDX_user_gamification_reminder`).
 *
 * **Idempotent:** zanjirni to'liq bosib o'tgan muhitda (prod)
 * hammasi allaqachon bor, ya'ni hech narsa qilinmaydi. Nomlar
 * migratsiyalardagi nom bilan bir xil — aks holda keyingi
 * `DROP INDEX` lar bir muhitda ishlab, boshqasida yiqilardi.
 *
 * `down()` yo'q: bu tuzatish, orqaga qaytarish obyektlarni
 * qaytadan yo'qotish degani bo'lardi.
 */
export class RestoreBootstrapObjects1797500000000 implements MigrationInterface {
  name = 'RestoreBootstrapObjects1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const sql of INDEXES) {
      await queryRunner.query(sql);
    }

    for (const { table, name, definition } of CONSTRAINTS) {
      // `ADD CONSTRAINT IF NOT EXISTS` yo'q, shuning uchun
      // katalogdan tekshiriladi.
      //
      // **Indeks ham** tekshiriladi: stagingda `synchronize`
      // `UQ_book_request_groups_key` ni cheklov emas, shu nomli
      // **unikal indeks** qilib yaratgan. `pg_constraint` bo'sh
      // bo'lgani uchun guard o'tib ketar, `ADD CONSTRAINT` esa
      // "relation already exists" bilan yiqilardi — va butun
      // migratsiya to'xtardi. Unikallik indeks bilan ham
      // ta'minlanadi, shuning uchun o'tkazib yuborish to'g'ri.
      const [row] = await queryRunner.query(
        `SELECT 1 AS found FROM pg_constraint
          WHERE conname = $1 AND conrelid = $2::regclass
         UNION ALL
         SELECT 1 FROM pg_class WHERE relname = $1 AND relkind = 'i'
         LIMIT 1`,
        [name, table],
      );
      if (row) continue;

      await queryRunner.query(`ALTER TABLE "${table}" ADD CONSTRAINT "${name}" ${definition}`);
    }
  }

  public async down(): Promise<void> {
    // Hech narsa: tuzatishni orqaga qaytarish ma'nosiz.
  }
}

/** `CREATE INDEX IF NOT EXISTS` — o'zi idempotent. */
const INDEXES: readonly string[] = [
  `CREATE INDEX IF NOT EXISTS idx_acorn_ledger_period
     ON acorn_ledger (day_key, user_id) WHERE counts_for_leaderboard`,
  `CREATE INDEX IF NOT EXISTS "IDX_activity_sessions_open"
     ON activity_sessions (last_heartbeat_at) WHERE ended_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS "IDX_book_v2_meta_series"
     ON book_v2_meta (series_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_book_v2_meta_series_index"
     ON book_v2_meta (series_id, "seriesIndex") WHERE series_id IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_daily_activity_period
     ON daily_activity (day_key, user_id)`,
  `CREATE INDEX IF NOT EXISTS "IDX_devices_device_id"
     ON devices ("deviceId")`,
  `CREATE INDEX IF NOT EXISTS "IDX_user_gamification_reminder"
     ON user_gamification (reminder_time) WHERE reminder_enabled = true`,
  `CREATE INDEX IF NOT EXISTS idx_users_created_at
     ON users (created_at DESC)`,
];

/**
 * Cheklovlar — nom va ta'rif migratsiyalardagidek.
 *
 * `ON DELETE` harakati ham aynan: `schema:check` uni nom bo'yicha
 * emas, jadval + ustun + harakat bo'yicha tekshiradi.
 */
const CONSTRAINTS: ReadonlyArray<{ table: string; name: string; definition: string }> = [
  {
    table: 'author_follows',
    name: 'FK_author_follows_author',
    definition: 'FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE CASCADE',
  },
  {
    table: 'author_follows',
    name: 'FK_author_follows_user',
    definition: 'FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE',
  },
  {
    table: 'banner_v2_meta',
    name: 'FK_banner_v2_meta_plan',
    definition: 'FOREIGN KEY (target_plan_id) REFERENCES subscription_plans(id) ON DELETE SET NULL',
  },
  {
    table: 'book_chapter_map',
    name: 'FK_book_chapter_map_book',
    definition: 'FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE',
  },
  {
    table: 'book_request_groups',
    name: 'UQ_book_request_groups_key',
    definition: 'UNIQUE (key)',
  },
];
