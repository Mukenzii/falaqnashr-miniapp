import dataSource from '../config/data-source';

/**
 * Eski qidiruv so'rovlarini o'chiradi.
 *
 * `search_queries` jadvali ochiq `GET /search` dan to'ladi va
 * cheksiz o'sadi, hisobot esa eng ko'pi bilan 90 kunni o'qiydi
 * (content.md §10). Qatorda `user_id` ham bor — kerak bo'lmagan
 * shaxsiy ma'lumotni saqlab o'tirishning ma'nosi yo'q.
 *
 * Loyihada rejalashtiruvchi (cron) infratuzilmasi yo'q, shuning
 * uchun skript qo'lda yoki tizim cron'i orqali ishga tushiriladi:
 *
 *   npm run script:prune-search-queries        # 120 kundan eskisi
 *   KEEP_DAYS=90 npm run script:prune-search-queries
 *
 * Butun `AppModule` emas, migratsiya CLI'sining `DataSource` i
 * ishlatiladi: texnik xizmat skriptiga navbatlar, Redis va HTTP
 * qatlami kerak emas.
 */
const DEFAULT_KEEP_DAYS = 120;

/** Hisobotning eng uzun oynasi — undan qisqa saqlash uni buzadi. */
const MIN_KEEP_DAYS = 90;

async function prune(): Promise<void> {
  const parsed = Number(process.env.KEEP_DAYS);
  const keepDays = Number.isInteger(parsed) && parsed >= MIN_KEEP_DAYS ? parsed : DEFAULT_KEEP_DAYS;

  await dataSource.initialize();
  try {
    const result = await dataSource.query(
      `DELETE FROM search_queries WHERE created_at < now() - make_interval(days => $1)`,
      [keepDays],
    );
    // pg `DELETE` uchun [rows, affected] qaytaradi.
    const removed = Array.isArray(result) ? (result[1] ?? 0) : 0;
    console.log(`Qidiruv jurnali tozalandi: ${keepDays} kundan eski ${removed} qator o'chirildi.`);
  } finally {
    await dataSource.destroy();
  }
}

void prune();
