import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { Book } from '@modules/catalog/books/book.entity';
import { AuthorFollow } from './author-follow.entity';

/** Muallif sahifasidagi raqamlar (BACKEND_API.md §3.23, content.md §9). */
export interface AuthorStats {
  bookCount: number;
  audioBookCount: number;
  avgRating: number | null;
  readersCount: number;
  followersCount: number;
}

const EMPTY: AuthorStats = {
  bookCount: 0,
  audioBookCount: 0,
  avgRating: null,
  readersCount: 0,
  followersCount: 0,
};

@Injectable()
export class AuthorStatsService {
  constructor(
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(AuthorFollow)
    private readonly followRepo: Repository<AuthorFollow>,
  ) {}

  /**
   * Bir nechta muallif uchun statistika — har biri bitta so'rov.
   *
   * Muallif ro'yxati sahifa bo'lib keladi, shuning uchun har muallif
   * uchun alohida hisoblash N+1 bo'lardi.
   */
  async forAuthors(authorIds: string[]): Promise<Map<string, AuthorStats>> {
    const stats = new Map<string, AuthorStats>(authorIds.map((id) => [id, { ...EMPTY }]));
    if (!authorIds.length) {
      return stats;
    }

    const [books, readers, followers] = await Promise.all([
      this.bookAggregates(authorIds),
      this.readerCounts(authorIds),
      this.followerCounts(authorIds),
    ]);

    for (const row of books) {
      const entry = stats.get(row.authorId);
      if (entry) {
        entry.bookCount = Number(row.bookCount);
        entry.audioBookCount = Number(row.audioBookCount);
        // `AVG` pg'dan matn bo'lib keladi; kitobsiz muallifda `null`.
        entry.avgRating =
          row.avgRating === null ? null : Math.round(Number(row.avgRating) * 100) / 100;
      }
    }
    for (const row of readers) {
      const entry = stats.get(row.authorId);
      if (entry) {
        entry.readersCount = Number(row.count);
      }
    }
    for (const row of followers) {
      const entry = stats.get(row.authorId);
      if (entry) {
        entry.followersCount = Number(row.count);
      }
    }
    return stats;
  }

  async forAuthor(authorId: string): Promise<AuthorStats> {
    return (await this.forAuthors([authorId])).get(authorId) ?? { ...EMPTY };
  }

  /** Muallif kuzatayotgan foydalanuvchilarmi — `isFollowedByMe` uchun. */
  async followedBy(userId: string, authorIds: string[]): Promise<Set<string>> {
    if (!authorIds.length) {
      return new Set();
    }
    const rows = await this.followRepo.find({
      where: { userId, authorId: In(authorIds) },
      select: { id: true, authorId: true },
    });
    return new Set(rows.map((row) => row.authorId));
  }

  /**
   * Kitoblar soni, audio nashri borlari va o'rtacha baho.
   *
   * Faqat **nashr qilingan** kitoblar: qoralama kitob muallif
   * sahifasida ro'yxatda ko'rinmaydi, demak sanoqqa ham kirmasligi
   * kerak — aks holda "3 ta kitob" yozilib, ikkitasi ko'rinardi.
   */
  private bookAggregates(authorIds: string[]) {
    return (
      this.bookRepo
        .createQueryBuilder('book')
        .innerJoin('book_authors', 'ba', 'ba."booksId" = book.id')
        .select('ba."authorsId"', 'authorId')
        .addSelect('COUNT(DISTINCT book.id)', 'bookCount')
        .addSelect(
          `COUNT(DISTINCT book.id) FILTER (WHERE EXISTS (
           SELECT 1 FROM book_editions e
           WHERE e."bookId" = book.id AND e.format = :audio AND e.deleted_at IS NULL
         ))`,
          'audioBookCount',
        )
        // Bahosi yo'q kitob o'rtachani pasaytirmasin.
        .addSelect('AVG(NULLIF(book."avgRating", 0))', 'avgRating')
        .where('ba."authorsId" IN (:...authorIds)', { authorIds })
        .andWhere('book.status = :status', { status: BookStatus.PUBLISHED })
        .setParameter('audio', BookFormat.AUDIO)
        .groupBy('ba."authorsId"')
        .getRawMany<{
          authorId: string;
          bookCount: string;
          audioBookCount: string;
          avgRating: string | null;
        }>()
    );
  }

  /**
   * O'quvchilar — muallif kitoblarini ochgan unikal foydalanuvchilar.
   *
   * Gamifikatsiya sessiyalari yig'ilmaguncha manba `reading_progress`
   * (BACKEND_API.md §3.23): progress qatori bor foydalanuvchi kitobni
   * hech bo'lmasa ochgan.
   *
   * Qamrov `bookAggregates` bilan **bir xil** bo'lishi shart: faqat
   * nashr qilingan kitoblar va o'chirilmagan progress qatorlari. Aks
   * holda muallifda "0 ta kitob, 12 o'quvchi" degan holat chiqib,
   * ustiga ustak chiqmagan kitob o'qilayotgani bilinib qolardi.
   */
  private readerCounts(authorIds: string[]) {
    return this.bookRepo.manager
      .createQueryBuilder()
      .from('book_authors', 'ba')
      .innerJoin(
        'books',
        'book',
        'book.id = ba."booksId" AND book.deleted_at IS NULL AND book.status = \'PUBLISHED\'',
      )
      .innerJoin('reading_progress', 'rp', 'rp."bookId" = book.id AND rp.deleted_at IS NULL')
      .select('ba."authorsId"', 'authorId')
      .addSelect('COUNT(DISTINCT rp."userId")', 'count')
      .where('ba."authorsId" IN (:...authorIds)', { authorIds })
      .groupBy('ba."authorsId"')
      .getRawMany<{ authorId: string; count: string }>();
  }

  private followerCounts(authorIds: string[]) {
    return this.followRepo
      .createQueryBuilder('f')
      .select('f.author_id', 'authorId')
      .addSelect('COUNT(*)', 'count')
      .where('f.author_id IN (:...authorIds)', { authorIds })
      .groupBy('f.author_id')
      .getRawMany<{ authorId: string; count: string }>();
  }
}
