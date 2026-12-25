import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { Book } from '@modules/catalog/books/book.entity';
import { Device } from '@modules/devices/device.entity';
import { User } from '@modules/users/entities/user.entity';
import { NOTIFICATION_TEMPLATES_DEFAULT } from '@modules/settings/defaults/notification-templates.defaults';
import { SUBSCRIPTION_DEFAULT } from '@modules/settings/defaults/subscription.defaults';
import { Notification } from './notification.entity';
import { NotificationPreference } from './notification-preference.entity';
import { NotificationTemplateService } from './notification-template.service';
import { NotificationsProcessor } from './notifications.processor';
import { SUBSCRIPTION_EXPIRY_JOB } from './notifications.constants';

loadEnv();

/**
 * Avtomatik shablonlar — haqiqiy bazada.
 *
 * Nega mock yetmaydi: cheklovlar (`dailyLimit`,
 * `gamificationPushMaxPerDay`) bazadagi bugungi yozuvlarni
 * sanaydi, kun chegarasi esa Toshkent vaqti bo'yicha. Mock'da
 * bularning hech biri tekshirilmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-0000000ff001';

describe('Avtomatik shablonlar (baza bilan)', () => {
  let dataSource: DataSource;
  let service: NotificationTemplateService;
  let available = true;
  let bookId: string;

  let config: unknown = NOTIFICATION_TEMPLATES_DEFAULT;
  /**
   * `subscription` kaliti alohida: obuna muddati skaneri avtomatik
   * yangilash rubilnigini shundan o'qiydi.
   */
  let subscriptionConfig: unknown = SUBSCRIPTION_DEFAULT;
  const settings = {
    get: jest.fn(async (key: string) => (key === 'subscription' ? subscriptionConfig : config)),
  };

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

    await dataSource.query(
      `INSERT INTO users (id, phone, "fullName", role, "isActive", language, created_at, updated_at)
       VALUES ($1, '+998000009001', 'Sinov', 'USER', true, 'uz', now(), now())
       ON CONFLICT (id) DO NOTHING`,
      [USER],
    );

    service = new NotificationTemplateService(
      dataSource.getRepository(Notification),
      dataSource.getRepository(NotificationPreference),
      dataSource.getRepository(Device),
      dataSource.getRepository(User),
      dataSource.getRepository(Book),
      settings as never,
      // Push o'chiq: bu testlar in-app qismini va cheklovlarni
      // tekshiradi, FCM esa tashqi xizmat.
      { configured: false } as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM notifications WHERE "userId" = $1', [USER]);
    await dataSource.query('DELETE FROM notification_preferences WHERE "userId" = $1', [USER]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    config = NOTIFICATION_TEMPLATES_DEFAULT;
    // Kesh har testda yangilansin.
    service['cache'] = undefined;
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  async function rows(): Promise<any[]> {
    return dataSource.query(`SELECT * FROM notifications WHERE "userId" = $1 ORDER BY created_at`, [
      USER,
    ]);
  }

  it('shablon matni va havolasi o‘zgaruvchilar bilan to‘ldiriladi', async () => {
    if (skipIfNoDb()) return;
    const result = await service.send('NEW_AUDIO_EDITION', USER, {
      bookTitle: 'Binafsha shu’lasi',
      bookId,
    });

    expect(result.sent).toBe(true);
    const [row] = await rows();
    expect(row.title).toBe('«Binafsha shu’lasi» endi audio formatda');
    expect(row.eyebrow).toBe('YANGI AUDIOKITOB');
    expect(row.deepLink).toBe(`falaq://book/${bookId}`);
    expect(row.template_code).toBe('NEW_AUDIO_EDITION');
    expect(row.sender).toBe('Falaq Nashr');
    // `BOOK_COVER` manbai kitobdan olinadi.
    expect(row.actions).toEqual([
      { label: 'Tinglash', deepLink: `falaq://book/${bookId}/listen` },
      { label: 'Kitob sahifasi', deepLink: `falaq://book/${bookId}` },
    ]);
  });

  it('ko‘p tilli o‘zgaruvchi qabul qiluvchining tilida qo‘yiladi', async () => {
    if (skipIfNoDb()) return;
    // Chaqiruvchi qabul qiluvchining tilini bilmaydi, shuning
    // uchun tarjima render paytida bajariladi — aks holda
    // ruscha jumlaga o'zbekcha kitob nomi tushib qolardi.
    await dataSource.query(`UPDATE users SET language = 'ru' WHERE id = $1`, [USER]);
    try {
      await service.send('REVIEW_REPLY', USER, {
        bookTitle: { uz: 'Binafsha', ru: 'Фиалка' },
        bookId,
      });

      const [row] = await rows();
      expect(row.body).toContain('Фиалка');
      expect(row.body).not.toContain('Binafsha');
    } finally {
      await dataSource.query(`UPDATE users SET language = 'uz' WHERE id = $1`, [USER]);
    }
  });

  it('foydalanuvchi turni o‘chirgan bo‘lsa yuborilmaydi', async () => {
    if (skipIfNoDb()) return;
    await dataSource.query(
      `INSERT INTO notification_preferences ("userId", enabled, "disabledTypes", created_at, updated_at)
       VALUES ($1, true, '["ACHIEVEMENT"]'::jsonb, now(), now())`,
      [USER],
    );

    const result = await service.send('BADGE', USER, { badge: 'Alloma' });

    expect(result).toEqual({ sent: false, pushed: false, reason: 'OPTED_OUT' });
    expect(await rows()).toHaveLength(0);
  });

  it('o‘chirilgan shablon yuborilmaydi', async () => {
    if (skipIfNoDb()) return;
    config = {
      ...NOTIFICATION_TEMPLATES_DEFAULT,
      templates: NOTIFICATION_TEMPLATES_DEFAULT.templates.map((item) =>
        item.code === 'BADGE' ? { ...item, isActive: false } : item,
      ),
    };

    const result = await service.send('BADGE', USER, { badge: 'Alloma' });

    expect(result.reason).toBe('INACTIVE');
    expect(await rows()).toHaveLength(0);
  });

  it('kunlik chegara shablon bo‘yicha hisoblanadi', async () => {
    if (skipIfNoDb()) return;
    // `REMINDER_GOAL` — `dailyLimit: 1`.
    const first = await service.send('REMINDER_GOAL', USER, { left: 10, bookId });
    const second = await service.send('REMINDER_GOAL', USER, { left: 5, bookId });

    expect(first.sent).toBe(true);
    expect(second).toEqual({ sent: false, pushed: false, reason: 'DAILY_LIMIT' });
    expect(await rows()).toHaveLength(1);

    // Boshqa shablon chegaraga kirmaydi — u o'z hisobida.
    const other = await service.send('GIFT_READY', USER, { streak: 7 });
    expect(other.sent).toBe(true);
  });

  it('noma’lum kod jimgina o‘tkazib yuboriladi', async () => {
    if (skipIfNoDb()) return;
    const result = await service.send('YOQ_BUNDAY_KOD', USER);

    expect(result.reason).toBe('UNKNOWN_CODE');
    expect(await rows()).toHaveLength(0);
  });

  it('uzun matn ustunga sig‘adigan qilib qisqartiriladi', async () => {
    if (skipIfNoDb()) return;
    // Shablon matni + almashtirilgan kitob nomi `varchar(200)`
    // dan oshsa, `INSERT` yiqilar va bildirishnoma jimgina
    // yo'qolardi.
    const result = await service.send('NEW_AUDIO_EDITION', USER, {
      bookTitle: 'A'.repeat(400),
      bookId,
    });

    expect(result.sent).toBe(true);
    const [row] = await rows();
    expect(row.title.length).toBe(200);
    expect(row.title.endsWith('…')).toBe(true);
  });

  describe('obuna muddati skaneri', () => {
    const PLAN = '00000000-0000-4000-8000-0000000ff0a1';

    function processorFor(): NotificationsProcessor {
      return new NotificationsProcessor(
        dataSource.getRepository(User),
        {} as never,
        dataSource.getRepository(Notification),
        {} as never,
        dataSource.getRepository(Book),
        {} as never,
        {} as never,
        settings as never,
        { add: jest.fn() } as never,
        service,
      );
    }

    async function subscribe(daysLeft: number, autoRenew = false) {
      await dataSource.query(
        `INSERT INTO subscription_plans (id, name, price, "periodDays")
         VALUES ($1, $2::jsonb, 1000, 30) ON CONFLICT (id) DO NOTHING`,
        [PLAN, JSON.stringify({ uz: 'Gold' })],
      );
      await dataSource.query(
        `INSERT INTO user_subscriptions ("userId", "planId", status, "expiresAt", "autoRenew",
                                         created_at, updated_at)
         VALUES ($1, $2, 'ACTIVE', now() + ($3 || ' days')::interval, $4, now(), now())`,
        [USER, PLAN, String(daysLeft), autoRenew],
      );
    }

    afterEach(async () => {
      if (!available) return;
      await dataSource.query('DELETE FROM user_subscriptions WHERE "userId" = $1', [USER]);
      await dataSource.query('DELETE FROM subscription_plans WHERE id = $1', [PLAN]);
    });

    it('muddati yaqin obunaga ogohlantirish yuboradi', async () => {
      if (skipIfNoDb()) return;
      await subscribe(2);

      await processorFor().process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

      const [row] = await rows();
      expect(row.type).toBe('SUBSCRIPTION_EXPIRY');
      expect(row.template_code).toBe('SUBSCRIPTION_EXPIRY');
      expect(row.title).toBe('Obunangiz 2 kundan keyin tugaydi');
      expect(row.body).toContain('Gold');
    });

    it('muddati uzoq obunaga tegmaydi', async () => {
      if (skipIfNoDb()) return;
      // Standart ogohlantirish — 3 kun oldin.
      await subscribe(10);

      await processorFor().process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

      expect(await rows()).toHaveLength(0);
    });

    it('rubilnik o`chiq bo`lsa `autoRenew` ga ham ogohlantirish KETADI', async () => {
      if (skipIfNoDb()) return;
      // Admin avtomatik yangilashni o'chirsa, `autoRenew: true`
      // qatorlar yangilanmaydi — ya'ni ular "obunangiz tugayapti"
      // ogohlantirishini olishi **kerak**, aks holda kirishni
      // jimgina yo'qotardilar.
      subscriptionConfig = {
        ...SUBSCRIPTION_DEFAULT,
        autoRenew: { ...SUBSCRIPTION_DEFAULT.autoRenew, isEnabled: false },
      };
      try {
        await subscribe(2, true);

        await processorFor().process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

        expect(await rows()).toHaveLength(1);
      } finally {
        subscriptionConfig = SUBSCRIPTION_DEFAULT;
      }
    });

    it('`autoRenew` yoqilgan obunaga bu ogohlantirish KETMAYDI', async () => {
      if (skipIfNoDb()) return;
      // 2026-11-05 dan avtomatik yangilash bor: bunday obunaga
      // `SUBSCRIPTION_RENEW_SOON` ("yangilanadi") ketadi, bu shablon
      // esa "tugaydi, uzaytiring" deydi — ikkisi bir odamga ketsa
      // qarama-qarshi bo'lardi.
      await subscribe(2, true);

      await processorFor().process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

      expect(await rows()).toHaveLength(0);
    });

    it('muddatidan oldin uzaytirgan odamga ogohlantirish ketmaydi', async () => {
      if (skipIfNoDb()) return;
      // Uzaytirishda eski qator **faol** holicha qoladi, yangisi
      // uning ustiga qo'yiladi. Eskisiga qarab yuborsak, kirishi
      // yana bir oy davom etadigan odam "obunangiz tugayapti"
      // degan xabar olardi.
      await subscribe(2);
      await subscribe(32);

      await processorFor().process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

      expect(await rows()).toHaveLength(0);
    });

    it('bitta yurishda bitta ogohlantirish yuboriladi', async () => {
      if (skipIfNoDb()) return;
      // Bir xil muddatli ikkita faol qator — `NOT EXISTS` bitta
      // so'rov ichida hali yozilmagan qatorlarni ko'rmaydi.
      await subscribe(2);
      await subscribe(2);

      await processorFor().process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

      expect(await rows()).toHaveLength(1);
    });

    it('ikkinchi yurish takrorlamaydi', async () => {
      if (skipIfNoDb()) return;
      await subscribe(2);
      const processor = processorFor();

      await processor.process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);
      await processor.process({ name: SUBSCRIPTION_EXPIRY_JOB, data: {} } as never);

      expect(await rows()).toHaveLength(1);
    });
  });

  it('kitobga oid bo‘lmagan shablonda `refId` bo‘sh qoladi', async () => {
    if (skipIfNoDb()) return;
    // Ilova `refId` ni kitob id deb oladi (§3.25).
    await service.send('LEVEL_UP', USER, { level: 'Alloma', prev: 'Bilimdon', acorns: 3000 });

    const [row] = await rows();
    expect(row.refId).toBeNull();
    expect(row.title).toBe('Yangi daraja: Alloma!');
  });
});
