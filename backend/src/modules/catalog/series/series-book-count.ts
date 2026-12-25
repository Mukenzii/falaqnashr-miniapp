import { Repository } from 'typeorm';
import { BookV2Meta } from '@modules/catalog/books/book-v2-meta.entity';

/**
 * Turkumlardagi kitoblar sonini bitta `GROUP BY` so'rovi bilan hisoblaydi.
 *
 * Bir joyda: adminka ro'yxati ham, ommaviy kitob sahifasi ham shu
 * sanoqni ko'rsatadi, faqat qamrovi boshqa. Ikki nusxada turganda
 * birikma sharti ertami-kechmi ajralib ketardi.
 *
 * `book_v2_meta` da `deleted_at` yo'q, shuning uchun o'chirilgan
 * kitoblarni chiqarib tashlash uchun `books` bilan birikma shart.
 *
 * @param onlyPublished ommaviy javob uchun `true` — chiqmagan kitob
 *   sanoqqa kirsa, turkum hajmi foydalanuvchiga yolg'on ko'rinardi.
 */
export async function countBooksBySeries(
  repo: Repository<BookV2Meta>,
  seriesIds: string[],
  onlyPublished: boolean,
): Promise<Map<string, number>> {
  if (!seriesIds.length) {
    return new Map();
  }

  const joinCondition = [
    'book.id = meta.book_id',
    'book.deleted_at IS NULL',
    ...(onlyPublished ? ["book.status = 'PUBLISHED'"] : []),
  ].join(' AND ');

  const rows = await repo
    .createQueryBuilder('meta')
    .innerJoin('books', 'book', joinCondition)
    .select('meta.series_id', 'seriesId')
    .addSelect('COUNT(*)', 'count')
    .where('meta.series_id IN (:...seriesIds)', { seriesIds })
    .groupBy('meta.series_id')
    .getRawMany<{ seriesId: string; count: string }>();

  // `COUNT(*)` pg'dan matn bo'lib keladi; guruh qatori yo'q turkum — 0.
  const counts = new Map(seriesIds.map((id) => [id, 0]));
  for (const row of rows) {
    counts.set(row.seriesId, Number(row.count));
  }
  return counts;
}
