import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { User } from '@modules/users/entities/user.entity';
import { Device } from '@modules/devices/device.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { Notification } from './notification.entity';
import { NotificationTemplateService } from './notification-template.service';
import { NotificationPreference } from './notification-preference.entity';
import { NotificationsService } from './notifications.service';
import { NotificationType } from './notification-type.enum';
import { ADMIN_SEND_JOB, AdminSendJobData } from './notifications.constants';
import { NotificationsProcessor } from './notifications.processor';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AdminSendNotificationDto, SendActionDto } from './dto/notification.dto';

loadEnv();

/**
 * Kengaytirilgan yuborish — haqiqiy bazada.
 *
 * Nega mock yetmaydi: segmentlar qo'lda yozilgan SQL shartlari
 * (obuna, til, daraja, kitob o'quvchilari, muallif
 * kuzatuvchilari) va ular `users` bilan bog'lanadi. Mock'da
 * hech biri tekshirilmasdi — "obunachilarga yuborish" aslida
 * hammaga ketayotganini faqat jonli baza ko'rsatadi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  /** Obunachi, `ru` tilida. */
  subscriber: '00000000-0000-4000-8000-0000000bb001',
  /** Obunasiz, `uz`. */
  plain: '00000000-0000-4000-8000-0000000bb002',
  /** Bildirishnomani butunlay o'chirgan. */
  muted: '00000000-0000-4000-8000-0000000bb003',
  /** Faqat `PROMO` ni o'chirgan. */
  noPromo: '00000000-0000-4000-8000-0000000bb004',
};
const IDS = Object.values(USERS);
const ADMIN = '00000000-0000-4000-8000-0000000bb009';

/** Test o'zi yaratadigan yozuvlar — oxirida o'chiriladi. */
const FIXTURE = {
  author: '00000000-0000-4000-8000-0000000bb0a1',
  plan: '00000000-0000-4000-8000-0000000bb0a2',
};

describe('Kengaytirilgan yuborish (baza bilan)', () => {
  let dataSource: DataSource;
  let service: NotificationsService;
  let available = true;
  let bookId: string;
  let authorId: string;

  const queue = { add: jest.fn() };
  const audit = { record: jest.fn() };
  const settings = { get: jest.fn(async () => null) };
  let templateService: NotificationTemplateService;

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

    // Muallif va tarif **shu yerda** yaratiladi: dev bazada ular
    // bo'lmasligi mumkin va test seed ma'lumotiga bog'liq
    // bo'lmasligi kerak — aks holda u jimgina o'tkazib
    // yuborilardi.
    const [author] = await dataSource.query(
      `INSERT INTO authors (id, name) VALUES ($1, $2::jsonb) RETURNING id`,
      [FIXTURE.author, JSON.stringify({ uz: 'Sinov muallif' })],
    );
    authorId = author.id;
    await dataSource.query(
      `INSERT INTO subscription_plans (id, name, price, "periodDays")
       VALUES ($1, $2::jsonb, 1000, 30)`,
      [FIXTURE.plan, JSON.stringify({ uz: 'Sinov tarif' })],
    );

    const languages: Record<string, string> = {
      [USERS.subscriber]: 'ru',
      [USERS.plain]: 'uz',
      [USERS.muted]: 'uz',
      [USERS.noPromo]: 'uz',
    };
    for (const [index, id] of [...IDS, ADMIN].entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", language, created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, $4, now(), now())
         ON CONFLICT (id) DO UPDATE SET language = EXCLUDED.language`,
        [id, `+99800000${String(600 + index)}`, `Sinov ${index}`, languages[id] ?? 'uz'],
      );
    }

    templateService = new NotificationTemplateService(
      dataSource.getRepository(Notification),
      dataSource.getRepository(NotificationPreference),
      dataSource.getRepository(Device),
      dataSource.getRepository(User),
      dataSource.getRepository(Book),
      settings as never,
      { configured: false } as never,
    );
    service = new NotificationsService(
      dataSource.getRepository(Notification),
      dataSource.getRepository(NotificationPreference),
      dataSource.getRepository(Device),
      dataSource.getRepository(User),
      queue as never,
      { configured: false } as never,
      audit as never,
      settings as never,
      // Haqiqiy repozitoriy: `{bookTitle}` jonli bazadan olinadi.
      dataSource.getRepository(Book),
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [[...IDS, ADMIN]]);
    await dataSource.query('DELETE FROM subscription_plans WHERE id = $1', [FIXTURE.plan]);
    await dataSource.query('DELETE FROM authors WHERE id = $1', [FIXTURE.author]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM notifications WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM notification_preferences WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM user_subscriptions WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM reading_progress WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM author_follows WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM devices WHERE "userId" = ANY($1)', [IDS]);
  }

  /** Push darvozasini sinash uchun FCM tokeni bor qurilma. */
  async function seedDevice(userId: string, token: string): Promise<void> {
    await dataSource.query(
      `INSERT INTO devices (id, "userId", "deviceId", "fcmToken", created_at, updated_at)
       VALUES (uuid_generate_v4(), $1, $2, $3, now(), now())
       ON CONFLICT ("userId", "deviceId") DO UPDATE SET "fcmToken" = EXCLUDED."fcmToken"`,
      [userId, `sinov-qurilma-${userId.slice(-4)}`, token],
    );
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    queue.add.mockClear();
    audit.record.mockClear();

    await dataSource.query(
      `INSERT INTO notification_preferences ("userId", enabled, "disabledTypes", created_at, updated_at)
       VALUES ($1, false, '[]'::jsonb, now(), now()), ($2, true, '["PROMO"]'::jsonb, now(), now())`,
      [USERS.muted, USERS.noPromo],
    );
  });

  /**
   * FCM chaqiruvlarini **yozib boruvchi** servis.
   *
   * Qolgan testlarda FCM `configured: false` — push yo'li umuman
   * ishga tushmaydi, ya'ni `job.push` darvozasi sinalmaydi.
   */
  function serviceWithFcm(): { service: NotificationsService; sent: string[] } {
    const sent: string[] = [];
    const fcm = {
      configured: true,
      sendToToken: jest.fn(async (token: string) => {
        sent.push(token);
        return { success: true } as never;
      }),
    };
    const service = new NotificationsService(
      dataSource.getRepository(Notification),
      dataSource.getRepository(NotificationPreference),
      dataSource.getRepository(Device),
      dataSource.getRepository(User),
      queue as never,
      fcm as never,
      audit as never,
      settings as never,
      dataSource.getRepository(Book),
    );
    return { service, sent };
  }

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  function dto(over: Partial<AdminSendNotificationDto> = {}): AdminSendNotificationDto {
    return {
      type: NotificationType.PROMO,
      title: { uz: 'Sarlavha', ru: 'Заголовок' },
      body: { uz: 'Matn', ru: 'Текст' },
      segment: { type: 'ALL' },
      channels: 'IN_APP_ONLY',
      ...over,
    } as AdminSendNotificationDto;
  }

  function job(over: Partial<AdminSendJobData> = {}): AdminSendJobData {
    return {
      id: randomUUID(),
      type: NotificationType.PROMO,
      category: null,
      subtype: null,
      eyebrow: null,
      title: { uz: 'Sarlavha', ru: 'Заголовок' },
      body: { uz: 'Matn', ru: 'Текст' },
      imageUrl: null,
      refId: null,
      deepLink: null,
      meta: [],
      actions: [],
      segment: { type: 'ALL' },
      level: null,
      push: false,
      ...over,
    };
  }

  async function subscribe(userId: string) {
    await dataSource.query(
      `INSERT INTO user_subscriptions ("userId", "planId", status, "expiresAt", created_at, updated_at)
       VALUES ($1, $2, 'ACTIVE', now() + interval '30 days', now(), now())`,
      [userId, FIXTURE.plan],
    );
  }

  describe('segment', () => {
    it('obunachilar va obunasizlar ajratiladi', async () => {
      if (skipIfNoDb()) return;
      await subscribe(USERS.subscriber);

      const subs = await service.adminSend(dto({ segment: { type: 'SUBSCRIBERS' } }), ADMIN);
      const rows = await dataSource.query(
        `SELECT COUNT(*)::int AS total FROM user_subscriptions
          WHERE status = 'ACTIVE' AND "expiresAt" > now() AND deleted_at IS NULL`,
      );

      // Bazada boshqa obunachilar ham bo'lishi mumkin — faqat
      // bizniki qo'shilganini tekshiramiz.
      expect(subs.estimatedRecipients).toBeGreaterThanOrEqual(1);
      expect(subs.estimatedRecipients).toBeLessThanOrEqual(rows[0].total);
    });

    it('til segmenti faqat shu tildagilarni oladi', async () => {
      if (skipIfNoDb()) return;
      const before = await service.adminSend(
        dto({ segment: { type: 'LANGUAGE', languages: ['ru'] } }),
        ADMIN,
      );

      const [row] = await dataSource.query(
        `SELECT COUNT(*)::int AS total FROM users
          WHERE "isActive" = true AND deleted_at IS NULL AND language = 'ru'`,
      );
      expect(before.estimatedRecipients).toBe(row.total);
    });

    it('muallif kuzatuvchilari segmenti', async () => {
      if (skipIfNoDb()) return;
      await dataSource.query(`INSERT INTO author_follows (user_id, author_id) VALUES ($1, $2)`, [
        USERS.plain,
        authorId,
      ]);

      const result = await service.adminSend(
        dto({ segment: { type: 'AUTHOR_FOLLOWERS', authorId } }),
        ADMIN,
      );

      expect(result.estimatedRecipients).toBeGreaterThanOrEqual(1);
    });

    it("qo'shimcha maydonsiz segment rad etiladi", async () => {
      if (skipIfNoDb()) return;
      await expect(service.adminSend(dto({ segment: { type: 'TIER' } }), ADMIN)).rejects.toThrow(
        'notification.segment_incomplete',
      );
    });
  });

  describe('tekshiruvlar', () => {
    it('ruxsat etilmagan havola rad etiladi', async () => {
      if (skipIfNoDb()) return;
      await expect(
        service.adminSend(dto({ deepLink: 'javascript:alert(1)' }), ADMIN),
      ).rejects.toThrow('notification.deep_link_not_allowed');
    });

    it('tugmadagi havola ham tekshiriladi', async () => {
      if (skipIfNoDb()) return;
      await expect(
        service.adminSend(
          dto({ actions: [{ label: { uz: 'Och' }, deepLink: 'data:text/html,x' }] as never }),
          ADMIN,
        ),
      ).rejects.toThrow('notification.deep_link_not_allowed');
    });

    it("bo'sh havolali tugma DTO darajasida rad etiladi", async () => {
      if (skipIfNoDb()) return;
      // Yuqori darajadagi `deepLink` bo'sh bo'lishi mumkin
      // ("manzil yo'q"), tugmada esa bu hech qayerga olib
      // bormaydigan tugma degani — shuning uchun `IsNotEmpty`.
      const errors = await validate(
        plainToInstance(SendActionDto, { label: { uz: 'Och' }, deepLink: '' }),
      );

      expect(errors.map((e) => e.property)).toContain('deepLink');
    });

    it("o'tmishdagi vaqt rad etiladi", async () => {
      if (skipIfNoDb()) return;
      await expect(
        service.adminSend(dto({ scheduledAt: '2020-01-01T00:00:00Z' }), ADMIN),
      ).rejects.toThrow('notification.scheduled_in_past');
    });

    it('rejalashtirilgan yuborish kechikish bilan navbatga tushadi', async () => {
      if (skipIfNoDb()) return;
      const when = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      const result = await service.adminSend(dto({ scheduledAt: when }), ADMIN);

      expect(result.status).toBe('SCHEDULED');
      expect(queue.add.mock.calls[0][2].delay).toBeGreaterThan(0);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'NOTIFICATION_SEND', actorId: ADMIN }),
      );
    });
  });

  describe('protsessor yo‘li', () => {
    /**
     * Protsessor segment so'rovini **o'zi** quradi (parametr
     * raqamlash + `LIMIT/OFFSET`), shuning uchun u alohida
     * sinaladi: `sendRich` ni tayyor id ro'yxati bilan chaqirish
     * bu so'rovni umuman tekshirmaydi va parametri bor
     * segmentlar jimgina yiqilib yurardi.
     */
    function processorFor(): NotificationsProcessor {
      return new NotificationsProcessor(
        dataSource.getRepository(User),
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        service,
        {} as never,
        settings as never,
        queue as never,
        templateService,
      );
    }

    const SEGMENTS: { name: string; segment: AdminSendJobData['segment'] }[] = [
      { name: 'ALL', segment: { type: 'ALL' } },
      { name: 'SUBSCRIBERS', segment: { type: 'SUBSCRIBERS' } },
      { name: 'NON_SUBSCRIBERS', segment: { type: 'NON_SUBSCRIBERS' } },
      { name: 'TIER', segment: { type: 'TIER', tiers: ['GOLD'] } },
      { name: 'LANGUAGE', segment: { type: 'LANGUAGE', languages: ['uz'] } },
      { name: 'LEVEL', segment: { type: 'LEVEL', minLevel: 1 } },
      { name: 'BOOK_READERS', segment: { type: 'BOOK_READERS', bookId: undefined } },
      { name: 'AUTHOR_FOLLOWERS', segment: { type: 'AUTHOR_FOLLOWERS', authorId: undefined } },
    ];

    it.each(SEGMENTS)('$name segmenti so‘rovi ishlaydi', async ({ segment }) => {
      if (skipIfNoDb()) return;
      const spec = { ...segment };
      if (spec.type === 'BOOK_READERS') spec.bookId = bookId;
      if (spec.type === 'AUTHOR_FOLLOWERS') spec.authorId = authorId;

      // Yiqilmasligi — asosiy tekshiruv: parametr raqamlanishi
      // noto'g'ri bo'lsa Postgres "bind message supplies 1
      // parameters, but prepared statement requires 2" beradi.
      await expect(
        processorFor().process({
          name: ADMIN_SEND_JOB,
          id: randomUUID(),
          data: job({ segment: spec, level: { minAcorns: 300, codes: ['READER'] } }),
        } as never),
      ).resolves.toBeUndefined();
    });

    it('`LEVEL` segmenti yong‘oq va berilgan daraja bo‘yicha topadi', async () => {
      if (skipIfNoDb()) return;
      // Ikkita manba: `acorns_total` (joriy holat) va
      // `level_code` (berilgan daraja — heartbeat yangilaydi).
      await dataSource.query(
        `INSERT INTO user_gamification (user_id, acorns_total) VALUES ($1, 500)
         ON CONFLICT (user_id) DO UPDATE SET acorns_total = 500`,
        [USERS.plain],
      );
      await dataSource.query(
        `INSERT INTO user_gamification (user_id, acorns_total, level_code) VALUES ($1, 0, 'ALLOMA')
         ON CONFLICT (user_id) DO UPDATE SET acorns_total = 0, level_code = 'ALLOMA'`,
        [USERS.subscriber],
      );

      await processorFor().process({
        name: ADMIN_SEND_JOB,
        id: randomUUID(),
        data: job({
          segment: { type: 'LEVEL', minLevel: 3 },
          level: { minAcorns: 300, codes: ['ALLOMA'] },
        }),
      } as never);

      const rows = await dataSource.query(
        `SELECT "userId" FROM notifications WHERE "userId" = ANY($1)`,
        [IDS],
      );
      expect(rows.map((r: any) => r.userId).sort()).toEqual([USERS.plain, USERS.subscriber].sort());
    });

    it('takroriy ish dublikat yozuv yaratmaydi', async () => {
      if (skipIfNoDb()) return;
      // Worker uzilib, BullMQ ishni qaytadan bersa: `(userId,
      // send_id)` unikal indeksi ikkinchi yozuvni to'xtatadi.
      const data = job();
      const processor = processorFor();
      await processor.process({ name: ADMIN_SEND_JOB, id: 'j', data } as never);
      await processor.process({ name: ADMIN_SEND_JOB, id: 'j', data } as never);

      const rows = await dataSource.query(
        `SELECT COUNT(*)::int AS total FROM notifications WHERE "userId" = $1`,
        [USERS.plain],
      );
      expect(rows[0].total).toBe(1);
    });

    it('jim soatlarda push kechiktiriladi va navbatga tushadi', async () => {
      if (skipIfNoDb()) return;
      // Oynani hozirgi vaqtni qamrab oladigan qilib qo'yamiz.
      const tashkent = new Date(Date.now() + 5 * 60 * 60 * 1000);
      const from = `${String(tashkent.getUTCHours()).padStart(2, '0')}:00`;
      const to = `${String((tashkent.getUTCHours() + 2) % 24).padStart(2, '0')}:00`;
      settings.get.mockResolvedValue({
        limits: { quietHours: { enabled: true, from, to } },
      } as never);

      try {
        await processorFor().process({
          name: ADMIN_SEND_JOB,
          id: 'j',
          data: job({ push: true }),
        } as never);

        // In-app yozuv darhol, push esa kechiktirilgan ish bilan.
        const rows = await dataSource.query(`SELECT 1 FROM notifications WHERE "userId" = $1`, [
          USERS.plain,
        ]);
        expect(rows).toHaveLength(1);

        expect(queue.add).toHaveBeenCalledTimes(1);
        const [, , opts] = queue.add.mock.calls[0] as unknown as [string, unknown, any];
        expect(opts.delay).toBeGreaterThan(0);
        // BullMQ `:` bo'lgan id'ni rad etadi — push umuman
        // navbatga tushmasdi.
        expect(opts.jobId).not.toContain(':');
      } finally {
        settings.get.mockResolvedValue(null as never);
      }
    });

    it('`LANGUAGE` segmenti faqat shu tildagilarga yetkazadi', async () => {
      if (skipIfNoDb()) return;
      await processorFor().process({
        name: ADMIN_SEND_JOB,
        id: randomUUID(),
        data: job({ segment: { type: 'LANGUAGE', languages: ['ru'] } }),
      } as never);

      const rows = await dataSource.query(
        `SELECT "userId" FROM notifications WHERE "userId" = ANY($1)`,
        [IDS],
      );
      // `subscriber` — yagona `ru` tilli sinov foydalanuvchisi.
      expect(rows.map((r: any) => r.userId)).toEqual([USERS.subscriber]);
    });
  });

  describe('yetkazish', () => {
    it("sozlama o'chirganlarga yuborilmaydi", async () => {
      if (skipIfNoDb()) return;
      const sent = await service.sendRich(IDS, job());

      // `muted` — butunlay o'chirgan, `noPromo` — shu turni.
      expect(sent).toBe(2);
      const rows = await dataSource.query(
        `SELECT "userId" FROM notifications WHERE "userId" = ANY($1)`,
        [IDS],
      );
      expect(rows.map((r: any) => r.userId).sort()).toEqual([USERS.plain, USERS.subscriber].sort());
    });

    it("`{bookTitle}` to'ldiriladi va ustunga sig'adi (§7.3)", async () => {
      if (skipIfNoDb()) return;
      // Ikki narsa birga: o'zgaruvchi haqiqatan almashadimi va
      // uzun sarlavha `varchar(200)` ni yorib yubormaydimi.
      // `{bookTitle}` **DTO tekshiruvidan keyin** qo'yiladi, ya'ni
      // 190 belgilik sarlavha + kitob nomi `INSERT` ni yiqitar va
      // **butun tarqatma** ishi to'xtab, BullMQ uni o'sha ma'lumot
      // bilan abadiy qayta urinib yurardi.
      const bookId = randomUUID();
      const longTitle = 'A'.repeat(190);
      await dataSource.query(
        `INSERT INTO books (id, title, "accessType", status, created_at, updated_at)
         VALUES ($1, $2::jsonb, 'FREE', 'PUBLISHED', now(), now())`,
        [bookId, JSON.stringify({ uz: 'Juda uzun kitob nomi — oltmish belgidan oshadi aslida' })],
      );

      try {
        await service.sendRich(
          [USERS.plain],
          job({
            type: NotificationType.NEW_BOOK,
            refId: bookId,
            title: { uz: `${longTitle} «{bookTitle}»` },
            body: { uz: '«{bookTitle}» endi ilovada' },
            deepLink: 'falaq://book/{bookId}',
            actions: [{ label: { uz: 'Ochish' }, deepLink: 'falaq://book/{bookId}' }],
            meta: [{ uz: '{bookTitle}' }],
          }),
        );

        const [row] = await dataSource.query(
          `SELECT title, body, "deepLink", actions, meta FROM notifications
            WHERE "userId" = $1 ORDER BY created_at DESC LIMIT 1`,
          [USERS.plain],
        );

        // Clamp ishlagani: uzunlik chegarada va oxiri qisqartirish
        // belgisi bilan. Clampsiz `INSERT` butunlay yiqilardi.
        expect(row.title.length).toBe(200);
        expect(row.title.endsWith('…')).toBe(true);
        expect(row.body).toContain('Juda uzun kitob nomi');
        // Havola va chiplar ham render qilinadi: aks holda ilova
        // `falaq://book/{bookId}` ga o'tmoqchi bo'lardi.
        expect(row.deepLink).toBe(`falaq://book/${bookId}`);
        expect(row.actions[0].deepLink).toBe(`falaq://book/${bookId}`);
        expect(row.meta[0]).toContain('Juda uzun');
      } finally {
        await dataSource.query(`DELETE FROM notifications WHERE "userId" = $1`, [USERS.plain]);
        await dataSource.query(`DELETE FROM books WHERE id = $1`, [bookId]);
      }
    });

    it("har kim o'z tilida oladi", async () => {
      if (skipIfNoDb()) return;
      await service.sendRich([USERS.subscriber, USERS.plain], job());

      const rows = await dataSource.query(
        `SELECT "userId", title FROM notifications WHERE "userId" = ANY($1)`,
        [[USERS.subscriber, USERS.plain]],
      );
      const byUser = new Map(rows.map((r: any) => [r.userId, r.title]));
      expect(byUser.get(USERS.subscriber)).toBe('Заголовок');
      expect(byUser.get(USERS.plain)).toBe('Sarlavha');
    });

    it('v2 maydonlari saqlanadi', async () => {
      if (skipIfNoDb()) return;
      await service.sendRich(
        [USERS.plain],
        job({
          category: 'ACHIEVEMENTS',
          eyebrow: { uz: 'YANGI' },
          imageUrl: 'https://cdn.falaq.uz/x.webp',
          refId: bookId,
          deepLink: 'falaq://book/1',
          meta: [{ uz: '6 s 20 d' }],
          actions: [{ label: { uz: 'Tinglash' }, deepLink: 'falaq://book/1/listen' }],
        }),
      );

      const [row] = await dataSource.query(`SELECT * FROM notifications WHERE "userId" = $1`, [
        USERS.plain,
      ]);
      expect(row.category).toBe('ACHIEVEMENTS');
      expect(row.eyebrow).toBe('YANGI');
      expect(row.imageUrl).toBe('https://cdn.falaq.uz/x.webp');
      expect(row.meta).toEqual(['6 s 20 d']);
      expect(row.actions).toEqual([{ label: 'Tinglash', deepLink: 'falaq://book/1/listen' }]);
      expect(row.sender).toBe('Falaq Nashr');
      expect(row.refId).toBe(bookId);
    });

    it('kitobsiz turda `refId` tashlanadi', async () => {
      if (skipIfNoDb()) return;
      // Ilova `refId` ni kitob id deb oladi (§3.25).
      await service.sendRich(
        [USERS.plain],
        job({ type: NotificationType.ACHIEVEMENT, refId: bookId }),
      );

      const [row] = await dataSource.query(
        `SELECT "refId" FROM notifications WHERE "userId" = $1`,
        [USERS.plain],
      );
      expect(row.refId).toBeNull();
    });

    it('`IN_APP_ONLY` push YUBORMAYDI (`channels` hisobga olinadi)', async () => {
      if (skipIfNoDb()) return;
      // Adminka ishchisining savoli: logda `BOTH` yozilgan, lekin u
      // **jim soatlar rejimi**, `channels` emas. Push aynan
      // `job.push` bilan boshqariladi. FCM mock'i boshqa testlarda
      // `configured: false` bo'lgani uchun bu qoida qotirilmagan edi.
      await seedDevice(USERS.plain, 'sinov-fcm-token');
      const { service: pushService, sent } = serviceWithFcm();

      await pushService.sendRich([USERS.plain], job({ push: false }), 'BOTH');

      expect(sent).toHaveLength(0);
      const rows = await dataSource.query(`SELECT 1 FROM notifications WHERE "userId" = $1`, [
        USERS.plain,
      ]);
      // In-app yozuv esa yaratiladi.
      expect(rows).toHaveLength(1);
    });

    it('`PUSH_AND_IN_APP` da push yuboriladi', async () => {
      if (skipIfNoDb()) return;
      await seedDevice(USERS.plain, 'sinov-fcm-token');
      const { service: pushService, sent } = serviceWithFcm();

      await pushService.sendRich([USERS.plain], job({ push: true }), 'BOTH');

      expect(sent).toEqual(['sinov-fcm-token']);
    });

    it('`IN_APP` rejimida push yuborilmaydi (jim soatlar)', async () => {
      if (skipIfNoDb()) return;
      await seedDevice(USERS.plain, 'sinov-fcm-token');
      const { service: pushService, sent } = serviceWithFcm();

      await pushService.sendRich([USERS.plain], job({ push: true }), 'IN_APP');

      expect(sent).toHaveLength(0);
    });

    it('`PUSH` rejimi in-app yozuv yaratmaydi', async () => {
      if (skipIfNoDb()) return;
      // Jim soatlardan keyingi ikkinchi yurish: yozuv allaqachon bor.
      await service.sendRich([USERS.plain], job({ push: true }), 'PUSH');

      const rows = await dataSource.query(`SELECT 1 FROM notifications WHERE "userId" = $1`, [
        USERS.plain,
      ]);
      expect(rows).toHaveLength(0);
    });
  });
});
