import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { Series } from '../series/series.entity';
import { Book } from './book.entity';
import { BookFormat } from './book-format.enum';
import { BookStatus } from './book-status.enum';
import { BookV2Meta } from './book-v2-meta.entity';
import { BookV2ProjectionService } from './book-v2-projection.service';

loadEnv();

/**
 * `editions[].hasPreview` — **haqiqiy bazada** (§4).
 *
 * Nega mock yetmaydi: maydon bitta ommaviy so'rov natijasidan
 * to'ldiriladi va mock'li test repozitoriy qaytargan massivni
 * ko'chirib beradi, ya'ni TypeORM'ning o'zi qanday SQL qurganini
 * tekshirmaydi. Aynan shu joyda `select: { editionId: true }`
 * birlamchi kalitni tushirib qoldirsa, `find()` hamma qatorni
 * bittaga yig'ib qo'yishi mumkin degan shubha bo'ldi — bir nechta
 * nashrdan faqat bittasi `true` olardi. Shuni faqat jonli baza
 * ko'rsatadi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const BOOKS = {
  withPreview: 'c0000000-0000-4000-8000-0000000000a1',
  second: 'c0000000-0000-4000-8000-0000000000a2',
  draft: 'c0000000-0000-4000-8000-0000000000a3',
};

const EDITIONS = {
  ebook: 'c0000000-0000-4000-8000-0000000000b1',
  audio: 'c0000000-0000-4000-8000-0000000000b2',
  secondEbook: 'c0000000-0000-4000-8000-0000000000b3',
  draftEbook: 'c0000000-0000-4000-8000-0000000000b4',
};

describe('editions[].hasPreview (baza bilan)', () => {
  let dataSource: DataSource;
  let service: BookV2ProjectionService;
  let available = true;

  beforeAll(async () => {
    if (process.env.ALLOW_DB_SPEC !== '1' || process.env.NODE_ENV === 'production') {
      available = false;
      return;
    }

    dataSource = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: ['src/**/*.entity.ts'],
      synchronize: false,
    });

    try {
      await dataSource.initialize();
    } catch (error) {
      console.error('Bazaga ulanib bo‘lmadi — test o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    await cleanup();

    for (const [id, status] of [
      [BOOKS.withPreview, BookStatus.PUBLISHED],
      [BOOKS.second, BookStatus.PUBLISHED],
      [BOOKS.draft, BookStatus.DRAFT],
    ] as const) {
      await dataSource.query(
        `INSERT INTO books (id, title, "accessType", status, created_at, updated_at)
         VALUES ($1, $2::jsonb, 'FREE', $3, now(), now())`,
        [id, JSON.stringify({ uz: 'Sinov kitobi' }), status],
      );
    }

    for (const [id, bookId, format] of [
      [EDITIONS.ebook, BOOKS.withPreview, BookFormat.EBOOK],
      [EDITIONS.audio, BOOKS.withPreview, BookFormat.AUDIO],
      [EDITIONS.secondEbook, BOOKS.second, BookFormat.EBOOK],
      [EDITIONS.draftEbook, BOOKS.draft, BookFormat.EBOOK],
    ] as const) {
      await dataSource.query(
        `INSERT INTO book_editions (id, "bookId", format, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, true, now(), now())`,
        [id, bookId, format],
      );
    }

    service = new BookV2ProjectionService(
      dataSource.getRepository(BookV2Meta),
      dataSource.getRepository(Series),
      dataSource.getRepository(EncryptedAsset),
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await dataSource.query('DELETE FROM encrypted_assets WHERE "editionId" = ANY($1)', [
      Object.values(EDITIONS),
    ]);
  });

  async function cleanup(): Promise<void> {
    await dataSource.query('DELETE FROM encrypted_assets WHERE "editionId" = ANY($1)', [
      Object.values(EDITIONS),
    ]);
    await dataSource.query('DELETE FROM book_editions WHERE id = ANY($1)', [
      Object.values(EDITIONS),
    ]);
    await dataSource.query('DELETE FROM books WHERE id = ANY($1)', [Object.values(BOOKS)]);
  }

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  /** Namuna asseti; standart holat — ilovaga ko'rinadigan. */
  async function preview(
    editionId: string,
    over: { status?: AssetStatus; locked?: boolean; r2Key?: string | null } = {},
  ): Promise<void> {
    await dataSource.query(
      `INSERT INTO encrypted_assets
         (id, "editionId", kind, status, "order", "r2Key", "previewLocked",
          "wrappedDek", "kekId", iv, created_at, updated_at)
       VALUES (uuid_generate_v4(), $1, $2, $3, 0, $4, $5,
               'x', 'k1', 'y', now(), now())`,
      [
        editionId,
        AssetKind.PREVIEW,
        over.status ?? AssetStatus.READY,
        over.r2Key === undefined ? 'content/preview.bin' : over.r2Key,
        over.locked ?? false,
      ],
    );
  }

  /** Proyeksiya uchun kitoblarni nashrlari bilan o'qiydi. */
  async function load(ids: string[]): Promise<Book[]> {
    return dataSource.getRepository(Book).find({
      where: ids.map((id) => ({ id })),
      relations: { editions: true },
    });
  }

  const previewOf = (books: Book[], editionId: string) =>
    books
      .flatMap((book) => book.editions ?? [])
      .find((edition) => edition.id === editionId) as unknown as { hasPreview?: boolean };

  it("bir nechta nashrda bir vaqtda `true` bo'ladi", async () => {
    if (skipIfNoDb()) return;
    // Asosiy shubha: bitta so'rov bir nechta nashrni qaytarsa,
    // hammasi `true` olishi kerak. Avval faqat bittasi `true`
    // bo'lib qolishi mumkin degan xavf bor edi.
    await preview(EDITIONS.ebook);
    await preview(EDITIONS.audio);
    await preview(EDITIONS.secondEbook);

    const books = await load([BOOKS.withPreview, BOOKS.second]);
    await service.attach(books);

    expect(previewOf(books, EDITIONS.ebook)?.hasPreview).toBe(true);
    expect(previewOf(books, EDITIONS.audio)?.hasPreview).toBe(true);
    expect(previewOf(books, EDITIONS.secondEbook)?.hasPreview).toBe(true);
  });

  it("namunasi yo'q nashrda `false`", async () => {
    if (skipIfNoDb()) return;
    await preview(EDITIONS.ebook);

    const books = await load([BOOKS.withPreview]);
    await service.attach(books);

    expect(previewOf(books, EDITIONS.ebook)?.hasPreview).toBe(true);
    expect(previewOf(books, EDITIONS.audio)?.hasPreview).toBe(false);
  });

  it('qulflangan, tayyor bo‘lmagan va fayli yo‘q namuna `false`', async () => {
    if (skipIfNoDb()) return;
    // Uchalasida ham endpoint 403/404 beradi.
    await preview(EDITIONS.ebook, { locked: true });
    await preview(EDITIONS.audio, { status: AssetStatus.PROCESSING });
    await preview(EDITIONS.secondEbook, { r2Key: null });

    const books = await load([BOOKS.withPreview, BOOKS.second]);
    await service.attach(books);

    expect(previewOf(books, EDITIONS.ebook)?.hasPreview).toBe(false);
    expect(previewOf(books, EDITIONS.audio)?.hasPreview).toBe(false);
    expect(previewOf(books, EDITIONS.secondEbook)?.hasPreview).toBe(false);
  });

  it('nashr etilmagan kitobda `false` (endpoint 404 beradi)', async () => {
    if (skipIfNoDb()) return;
    await preview(EDITIONS.draftEbook);

    const books = await load([BOOKS.draft]);
    await service.attach(books, { forAdmin: true });

    expect(previewOf(books, EDITIONS.draftEbook)?.hasPreview).toBe(false);
  });
});
