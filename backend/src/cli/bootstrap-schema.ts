import AppDataSource from '../config/data-source';
import { BASELINE_MIGRATIONS, applyBaselineSchema } from '../database/baseline-schema';

/**
 * Toza bazada sxemani noldan quradi.
 *
 * Nega kerak: loyiha bazasi `DB_SYNCHRONIZE` bilan qurilgan va
 * jadvallarni yaratadigan migratsiya yozilmagan, shuning uchun
 * toza bazada `migration:run` birinchi qadamdayoq yiqilardi.
 * Yangi muhit (masalan staging) va zaxiradan tiklash shu
 * skriptdan boshlanadi:
 *
 *   createdb falaq_staging
 *   npm run schema:bootstrap
 *   npm run migration:run      # baseline'dan keyingilari
 *   npm run seed               # ixtiyoriy, demo ma'lumot
 *
 * **Mavjud bazaga tegmaydi:** jadvallar bor bo'lsa, skript
 * hech narsa qilmasdan chiqadi. Prodda uni ishga tushirish
 * xavfsiz.
 */
async function main(): Promise<void> {
  await AppDataSource.initialize();
  const runner = AppDataSource.createQueryRunner();

  try {
    if (await runner.hasTable('books')) {
      // Jadvallar bor, lekin baseline qatorlari yozilmagan bo'lsa — bu
      // `DB_SYNCHRONIZE=true` bilan ko'tarilgan baza. "Hech narsa
      // qilinmadi" deb chiqib ketish eng yomon yo'l edi: hujjatdagi
      // keyingi qadam `migration:run` birinchi migratsiyadayoq
      // `column "slug" already exists` bilan yiqilardi, ya'ni aynan
      // baseline bartaraf etadigan xato.
      const recorded: Array<{ count: string }> = (await runner.hasTable('migrations'))
        ? await runner.query(`SELECT count(*)::text AS count FROM "migrations"`)
        : [{ count: '0' }];
      if (Number(recorded[0]?.count ?? 0) === 0) {
        throw new Error(
          "Jadvallar bor, lekin `migrations` jadvali bo'sh — bu sinxronizatsiya bilan\n" +
            'qurilgan baza. Bootstrap unga tegmaydi, chunki sinxronizatsiya xom SQL\n' +
            "obyektlarini (kengaytmalar, partial indekslar, FK'lar) yaratmaydi va\n" +
            "ba'zilarini o'chirib ham yuboradi — natijada sxema jimgina chala qolardi.\n" +
            "Yo'llar: (1) bazani tozalab qayta qurish — DROP SCHEMA public CASCADE;\n" +
            "CREATE SCHEMA public; so'ng npm run schema:bootstrap; yoki (2) bu baza\n" +
            "kerak bo'lsa, sxemasini prod bilan qo'lda solishtirib tekshirish.",
        );
      }
      console.log('Sxema allaqachon mavjud — hech narsa qilinmadi.');
      return;
    }

    // `DROP TABLE ... CASCADE` enum **turlarini o'chirmaydi**, ya'ni
    // "jadvallarni tozalab qayta qurish" oqimida baza yarim bo'sh
    // qoladi: jadvallar yo'q, turlar bor. Baseline `CREATE TYPE` dan
    // boshlanadi va `type ... already exists` bilan yiqilardi —
    // sababini ko'rsatmaydigan xato. Oldindan aytamiz.
    const leftoverTypes: Array<{ typname: string }> = await runner.query(
      `SELECT t.typname FROM pg_type t
         JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = current_schema() AND t.typtype = 'e'
        ORDER BY t.typname`,
    );
    if (leftoverTypes.length > 0) {
      const names = leftoverTypes.map((row) => row.typname).join(', ');
      throw new Error(
        `Jadvallar yo'q, lekin ${leftoverTypes.length} enum turi qolgan: ${names}.\n` +
          "Bazani to'liq tozalang: DROP SCHEMA public CASCADE; CREATE SCHEMA public;",
      );
    }

    // Hammasi bitta tranzaksiyada: yarim qurilgan baza
    // migratsiyalarni ham, bootstrap'ni ham qayta ishga
    // tushirishga imkon bermasdi.
    await runner.startTransaction();
    try {
      await applyBaselineSchema(runner);

      // `migrations` jadvali bo'lmasa — TypeORM uni o'zi
      // yaratadi, lekin biz undan oldin yozamiz.
      await runner.query(`
        CREATE TABLE IF NOT EXISTS "migrations" (
          "id" SERIAL NOT NULL,
          "timestamp" bigint NOT NULL,
          "name" character varying NOT NULL,
          CONSTRAINT "PK_migrations" PRIMARY KEY ("id")
        )
      `);
      for (const [timestamp, name] of BASELINE_MIGRATIONS) {
        await runner.query(`INSERT INTO "migrations" ("timestamp", "name") VALUES ($1, $2)`, [
          timestamp,
          name,
        ]);
      }
      await runner.commitTransaction();
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    }

    console.log(
      `Sxema qurildi: ${BASELINE_MIGRATIONS.length} migratsiya bajarilgan deb belgilandi.\n` +
        'Keyingi qadam: npm run migration:run',
    );
  } finally {
    await runner.release();
    await AppDataSource.destroy();
  }
}

main().catch((error) => {
  console.error('Sxema qurilmadi:', error instanceof Error ? error.message : error);
  process.exit(1);
});
