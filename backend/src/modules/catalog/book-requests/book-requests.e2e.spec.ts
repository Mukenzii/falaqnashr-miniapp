import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { Book } from '@modules/catalog/books/book.entity';
import { PaginationDto } from '@common/dto';
import { BookRequest } from './book-request.entity';
import { BookRequestAlias } from './book-request-alias.entity';
import { BookRequestGroup } from './book-request-group.entity';
import { BookRequestStatus } from './book-request.enum';
import { BookRequestsService } from './book-requests.service';
import { BookRequestsProcessor } from './book-requests.processor';
import { BookRequestNotifyJob } from './book-requests.constants';
import { AdminBookRequestFilterDto } from './dto/book-request.dto';

loadEnv();

/**
 * Kitob so'rovlari — haqiqiy bazada.
 *
 * Nega mock yetmaydi: guruhlash unikal kalitga, sanoq esa
 * `COUNT(DISTINCT user_id)` ga tayanadi, birlashtirish bir
 * nechta jadvalni ko'chiradi. Mock'da "bir odam ikki marta
 * so'rasa sanoq oshmaydi" degan asosiy qoida umuman
 * sinalmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const ADMIN = '00000000-0000-4000-8000-00000012a001';
const USERS = {
  first: '00000000-0000-4000-8000-00000012a002',
  second: '00000000-0000-4000-8000-00000012a003',
};
const IDS = [ADMIN, ...Object.values(USERS)];

/** Test o'zi yaratadigan `DRAFT` kitob (oxirida o'chiriladi). */
const DRAFT_BOOK = '00000000-0000-4000-8000-00000012a0a1';

describe("Kitob so'rovlari (baza bilan)", () => {
  let dataSource: DataSource;
  let service: BookRequestsService;
  let processor: BookRequestsProcessor;
  let available = true;
  let bookId: string;

  const audit = { record: jest.fn() };
  const queue = { add: jest.fn() };
  const templates = { send: jest.fn(async () => ({ sent: true, pushed: false })) };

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

    const [book] = await dataSource.query(
      `SELECT id FROM books WHERE status = 'PUBLISHED' AND deleted_at IS NULL LIMIT 1`,
    );
    if (!book) {
      console.warn('Chop etilgan kitob yo‘q — test o‘tkazib yuborildi.');
      available = false;
      return;
    }
    bookId = book.id;

    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [id, `+99800001200${index}`, `Sinov ${index}`],
      );
    }

    service = new BookRequestsService(
      dataSource.getRepository(BookRequestGroup),
      dataSource.getRepository(BookRequest),
      dataSource.getRepository(BookRequestAlias),
      dataSource.getRepository(Book),
      dataSource,
      audit as never,
      queue as never,
    );

    processor = new BookRequestsProcessor(
      dataSource.getRepository(BookRequest),
      templates as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM books WHERE id = $1', [DRAFT_BOOK]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM book_requests WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query(
      `DELETE FROM book_request_groups WHERE query ILIKE 'Sinov%' OR query ILIKE '%shu%'`,
    );
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    audit.record.mockClear();
    templates.send.mockClear();
    queue.add.mockClear();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  function filter(over: Partial<AdminBookRequestFilterDto> = {}): AdminBookRequestFilterDto {
    return Object.assign(new PaginationDto(), { page: 1, limit: 50 }, over) as never;
  }

  it('turli yozilishlar bitta guruhga tushadi', async () => {
    if (skipIfNoDb()) return;
    const a = await service.create(USERS.first, { query: "Binafsha shu'lasi" });
    const b = await service.create(USERS.second, { query: 'БИНАФША ШУЪЛАСИ' });

    // Kirill, apostrof va katta harf farqi guruhni ajratmasin.
    expect(b.id).toBe(a.id);
    const group = await service.detail(a.id);
    expect(group.requestCount).toBe(2);
  });

  it('bir odam ikki marta so‘rasa sanoq oshmaydi', async () => {
    if (skipIfNoDb()) return;
    const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });
    await service.create(USERS.first, { query: 'sinov kitobi!' });

    const group = await service.detail(id);
    expect(group.requestCount).toBe(1);
    // So'rovlar **ikkalasi ham** saqlanadi: operator izohlarni
    // ko'rishi kerak.
    expect(group.requests).toHaveLength(2);
  });

  it('chop etilmagan kitob bilan `PUBLISHED` qilib bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;
    const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });

    await expect(
      service.update(id, ADMIN, { status: BookRequestStatus.PUBLISHED, bookId: null }),
    ).rejects.toThrow('catalog.book_request_book_required');
  });

  it('`PUBLISHED` ga o‘tganda so‘raganlarga bir marta xabar ketadi', async () => {
    if (skipIfNoDb()) return;
    const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });
    await service.create(USERS.second, { query: 'Sinov kitobi' });

    const updated = await service.update(id, ADMIN, {
      status: BookRequestStatus.PUBLISHED,
      bookId,
    });

    expect(updated.status).toBe(BookRequestStatus.PUBLISHED);
    expect(updated.notifiedAt).not.toBeNull();

    // Tarqatish **navbatda**: guruhda minglab so'ragan bo'lishi
    // mumkin va admin so'rovi minutlab ketardi.
    expect(queue.add).toHaveBeenCalledTimes(1);
    const [, data] = queue.add.mock.calls[0] as unknown as [string, BookRequestNotifyJob];
    // Sarlavha **kitobdan**, so'ragan yozgan matndan emas: aks
    // holda ruscha jumlaga foydalanuvchining xato yozgan matni
    // tushardi.
    expect(data.bookTitle).toBeInstanceOf(Object);
    expect(data.bookId).toBe(bookId);

    await processor.process({ name: 'book-request-notify', data } as never);
    expect(templates.send).toHaveBeenCalledTimes(2);

    // Izohni yangilash xabarni qayta yubormaydi.
    queue.add.mockClear();
    await service.update(id, ADMIN, { note: 'Chiqdi' });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('`PUBLISHED` yakuniy — boshqa holatga o‘tmaydi', async () => {
    if (skipIfNoDb()) return;
    const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });
    await service.update(id, ADMIN, { status: BookRequestStatus.PUBLISHED, bookId });

    await expect(service.update(id, ADMIN, { status: BookRequestStatus.REJECTED })).rejects.toThrow(
      'catalog.book_request_published_final',
    );
  });

  describe('birlashtirish', () => {
    it('so‘rovlar ko‘chadi va sanoq noyob foydalanuvchilar bo‘yicha qayta hisoblanadi', async () => {
      if (skipIfNoDb()) return;
      const main = await service.create(USERS.first, { query: 'Sinov kitobi' });
      const other = await service.create(USERS.first, { query: 'Sinov kitobi ikki' });
      await service.create(USERS.second, { query: 'Sinov kitobi ikki' });

      const merged = await service.merge(main.id, ADMIN, { sourceIds: [other.id] });

      // `first` ikkala guruhda ham bor edi — bir marta sanaladi.
      expect(merged.requestCount).toBe(2);
      expect(merged.requests).toHaveLength(3);
    });

    it('manba kaliti asosiy guruhga alias bo‘lib qoladi', async () => {
      if (skipIfNoDb()) return;
      const main = await service.create(USERS.first, { query: 'Sinov kitobi' });
      const other = await service.create(USERS.second, { query: 'Sinov kitobi ikki' });
      await service.merge(main.id, ADMIN, { sourceIds: [other.id] });

      // O'sha yozilishdagi keyingi so'rov yangi guruh
      // yaratmasligi kerak, aks holda operator birlashtirishni
      // qayta-qayta takrorlardi.
      const again = await service.create(USERS.first, { query: 'sinov kitobi ikki' });
      expect(again.id).toBe(main.id);
    });

    it('o‘zini o‘ziga qo‘shib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });

      await expect(service.merge(id, ADMIN, { sourceIds: [id] })).rejects.toThrow(
        'catalog.book_request_merge_invalid',
      );
    });

    it('chiqqan guruhga birlashtirib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      // Ko'chgan foydalanuvchilar `notifiedAt` qo'yilgan guruhga
      // tushar va "kitobingiz chiqdi" xabarini hech qachon
      // olmasdi.
      const main = await service.create(USERS.first, { query: 'Sinov kitobi' });
      const other = await service.create(USERS.second, { query: 'Sinov kitobi ikki' });
      await service.update(main.id, ADMIN, { status: BookRequestStatus.PUBLISHED, bookId });

      await expect(service.merge(main.id, ADMIN, { sourceIds: [other.id] })).rejects.toThrow(
        'catalog.book_request_merge_published',
      );
    });

    it('chiqqan guruhni manba qilib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      const main = await service.create(USERS.first, { query: 'Sinov kitobi' });
      const other = await service.create(USERS.second, { query: 'Sinov kitobi ikki' });
      await service.update(other.id, ADMIN, { status: BookRequestStatus.PUBLISHED, bookId });

      await expect(service.merge(main.id, ADMIN, { sourceIds: [other.id] })).rejects.toThrow(
        'catalog.book_request_merge_published',
      );
    });
  });

  it('`PLANNED` da tayyorlanayotgan kitobni biriktirish mumkin', async () => {
    if (skipIfNoDb()) return;
    // `PLANNED` aynan shu uchun bor: kitob hali chiqmagan.
    // Kitob **shu yerda** yaratiladi — dev bazada chop
    // etilmagan kitob bo'lmasligi mumkin va test jimgina
    // o'tkazib yuborilardi.
    await dataSource.query(
      `INSERT INTO books (id, title, status) VALUES ($1, $2::jsonb, 'DRAFT')
       ON CONFLICT (id) DO NOTHING`,
      [DRAFT_BOOK, JSON.stringify({ uz: 'Tayyorlanmoqda' })],
    );
    const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });

    const updated = await service.update(id, ADMIN, {
      status: BookRequestStatus.PLANNED,
      bookId: DRAFT_BOOK,
    });

    expect(updated.status).toBe(BookRequestStatus.PLANNED);
    expect(updated.book?.id).toBe(DRAFT_BOOK);
  });

  it('mavjud bo‘lmagan kitob id rad etiladi', async () => {
    if (skipIfNoDb()) return;
    const { id } = await service.create(USERS.first, { query: 'Sinov kitobi' });

    await expect(
      service.update(id, ADMIN, {
        status: BookRequestStatus.PLANNED,
        bookId: '00000000-0000-4000-8000-0000000000ff',
      }),
    ).rejects.toThrow('catalog.book_request_book_invalid');
  });

  it('qidiruv normallashtirilgan kalit bo‘yicha ham ishlaydi', async () => {
    if (skipIfNoDb()) return;
    // Guruh kirillcha yozilishdan yaratilgan: lotincha qidiruv
    // uni `query` bo'yicha topmasdi.
    const { id } = await service.create(USERS.first, { query: 'БИНАФША ШУЪЛАСИ' });

    const list = await service.list(filter({ search: "binafsha shu'lasi" }));

    expect(list.items.map((item) => item.id)).toContain(id);
  });

  it('ro‘yxat eng ko‘p so‘ralgani bo‘yicha tartiblanadi', async () => {
    if (skipIfNoDb()) return;
    const few = await service.create(USERS.first, { query: 'Sinov kam' });
    const many = await service.create(USERS.first, { query: 'Sinov koʻp' });
    await service.create(USERS.second, { query: 'Sinov koʻp' });

    const list = await service.list(filter({ status: BookRequestStatus.OPEN }));
    const ids = list.items.map((item) => item.id);

    expect(ids.indexOf(many.id)).toBeLessThan(ids.indexOf(few.id));
  });
});
