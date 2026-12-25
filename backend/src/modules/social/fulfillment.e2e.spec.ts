import { DataSource } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';
import { config as loadEnv } from 'dotenv';
import { Fulfillment, FulfillmentStatus } from './fulfillment.entity';
import { FulfillmentService } from './fulfillment.service';
import { FulfillmentFilterDto, FulfillmentStatusDto } from './dto/fulfillment.dto';

loadEnv();

/**
 * Operator navbati — haqiqiy bazada.
 *
 * Nega mock yetmaydi: navbatga tushish **skaner** orqali
 * bo'ladi (ikki jadval orasidagi `NOT EXISTS`), holat
 * o'zgarishi esa inventar qatorini ham yangilaydi. Mock har
 * ikkalasini soxtalashtirar va "yetkazilgan sovg'a ilovada
 * ham yetkazilgan ko'rinadi" degan asosiy bog'lanishni
 * tekshirmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000e101';
const ADMIN = '00000000-0000-4000-8000-00000000e102';

/**
 * Panel va ilova **faqat kodni** yuboradi; `regionName` ni backend
 * snapshot qilib yozadi, shuning uchun fixture'da yo'q.
 */
const SHIPPING = {
  fullName: 'Bekzod Rahimov',
  phone: '+998901234567',
  regionCode: 'UZ-SA',
  district: null,
  address: "Registon ko'chasi, 12-uy",
  comment: null,
};

describe('Yetkazib berish navbati (baza bilan)', () => {
  let dataSource: DataSource;
  let service: FulfillmentService;
  let available = true;
  const audit = { record: jest.fn() };

  /**
   * `regions` sozlamasi — standart ro'yxat bilan. `renamed`
   * sozlamadagi nomni o'zgartirishni taqlid qiladi (snapshot
   * sinovida kerak).
   */
  let renamed: string | null = null;
  const regions = {
    selectable: async () => REGIONS_DEFAULT.filter((region) => region.isActive),
    find: async (code: string | null) =>
      REGIONS_DEFAULT.find((region) => region.code === code) ?? null,
    snapshotName: (region: { name: { uz: string } }) => renamed ?? region.name.uz,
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

    for (const [index, id] of [USER, ADMIN].entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [id, `+99800000${String(400 + index)}`, index === 0 ? 'Bekzod Rahimov' : 'Operator'],
      );
    }

    service = new FulfillmentService(
      dataSource.getRepository(Fulfillment),
      dataSource,
      audit as never,
      regions as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [[USER, ADMIN]]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM fulfillments WHERE user_id = ANY($1)', [[USER, ADMIN]]);
    await dataSource.query('DELETE FROM user_rewards WHERE user_id = ANY($1)', [[USER, ADMIN]]);
  }

  beforeEach(async () => {
    renamed = null;
    if (!available) return;
    await cleanup();
    audit.record.mockClear();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  /** Inventarga jismoniy sovg'a qo'yadi. */
  async function seedReward(source = 'ROAD', title = 'Falaq Nashr bosma kitobi') {
    const [row] = await dataSource.query(
      `INSERT INTO user_rewards
         (user_id, reward_code, type, status, source, idempotency_key, count, payload)
       VALUES ($1::uuid, 'BOOK', 'PHYSICAL_ITEM', 'PENDING_FULFILLMENT', $2, $3, 1, $4::jsonb)
       RETURNING id`,
      [USER, source, `FFTEST:${Math.random()}`, JSON.stringify({ title: { uz: title } })],
    );
    return row.id as string;
  }

  function filter(over: Partial<FulfillmentFilterDto> = {}): FulfillmentFilterDto {
    return { page: 1, limit: 50, skip: 0, ...over } as FulfillmentFilterDto;
  }

  it('inventarga tushgan sovg‘a navbatga qo‘shiladi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();

    expect(await service.scanPending()).toBe(1);

    const list = await service.paginate(filter());
    expect(list.items[0]).toMatchObject({
      status: 'PENDING_FULFILLMENT',
      source: 'ROAD',
      sourceLabel: "Sovg'alar yo'li",
    });
    expect((list.items[0] as any).item.title.uz).toBe('Falaq Nashr bosma kitobi');
    expect((list.items[0] as any).history).toHaveLength(1);
  });

  it('uuid bo‘lmagan idempotentlik kaliti skanerni yiqitmaydi', async () => {
    if (skipIfNoDb()) return;
    // Sovrindan kelmagan inventar kaliti ixtiyoriy shaklda bo'ladi
    // (`GIFT:...`, `ROAD:...`). So'rovdagi `::uuid` kasti faqat
    // `PRIZE:` kalitiga tegishli, lekin rejalashtiruvchi shartni
    // qayta tartiblasa boshqa kalitni ham o'girishga urinar va
    // **butun navbat** to'xtab qolardi.
    await dataSource.query(
      `INSERT INTO user_rewards
         (user_id, reward_code, type, status, source, idempotency_key, count, payload)
       VALUES ($1::uuid, 'BOOK', 'PHYSICAL_ITEM', 'PENDING_FULFILLMENT', 'GIFT',
               'GIFT:uuid-emas', 1, $2::jsonb)`,
      [USER, JSON.stringify({ title: { uz: 'Sovg‘a kitob' } })],
    );

    expect(await service.scanPending()).toBe(1);
  });

  it('skaner takroran qo‘shmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();

    await service.scanPending();
    expect(await service.scanPending()).toBe(0);
    expect((await service.paginate(filter())).meta.total).toBe(1);
  });

  it('manzilsiz jo‘natib bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    // Navbat yozuvi skaner tomonidan manzilsiz yaratiladi, ya'ni
    // tekshiruv faqat "o'tishga" bog'langanda tovar manzilsiz
    // jo'natilib ketardi.
    await expect(
      service.setStatus(id, ADMIN, {
        status: FulfillmentStatus.SHIPPED,
        trackingNumber: 'UZP-1',
      } as FulfillmentStatusDto),
    ).rejects.toThrow();

    // Qo'lda topshirish ham manzilni talab qiladi.
    await expect(
      service.setStatus(id, ADMIN, {
        status: FulfillmentStatus.DELIVERED,
      } as FulfillmentStatusDto),
    ).rejects.toThrow();
  });

  it('manzil holat o‘zgarishi bilan birga ham tekshiriladi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    // Chala manzil bilan jo'natib bo'lmaydi.
    await expect(
      service.setStatus(id, ADMIN, {
        status: FulfillmentStatus.SHIPPED,
        shipping: { fullName: 'A B', phone: '+998901234567' } as never,
      } as FulfillmentStatusDto),
    ).rejects.toThrow();

    // To'liq manzil bilan — o'tadi.
    const shipped: any = await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.SHIPPED,
      shipping: SHIPPING as never,
    } as FulfillmentStatusDto);
    expect(shipped.status).toBe('SHIPPED');
    expect(shipped.shipping.address).toBe(SHIPPING.address);
  });

  it('`shipping: null` bilan manzilni o‘chirib bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;
    await service.patch(id, ADMIN, { shipping: SHIPPING as never });
    await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.DELIVERED,
    } as FulfillmentStatusDto);

    await expect(service.patch(id, ADMIN, { shipping: null as never })).rejects.toThrow(
      'social.fulfillment_shipping_locked',
    );

    const row: any = (await service.paginate(filter())).items[0];
    expect(row.shipping.address).toBe(SHIPPING.address);
  });

  it('to‘liq yo‘l: manzil → jo‘natildi → yetkazildi', async () => {
    if (skipIfNoDb()) return;
    const rewardId = await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    await service.patch(id, ADMIN, { shipping: SHIPPING as never });
    await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.SHIPPED,
      trackingNumber: 'UZP-4471-2290',
      carrier: "O'zbekiston pochtasi",
    } as FulfillmentStatusDto);
    const delivered: any = await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.DELIVERED,
    } as FulfillmentStatusDto);

    expect(delivered.status).toBe('DELIVERED');
    expect(delivered.trackingNumber).toBe('UZP-4471-2290');
    // Tarix: qo'shilgan + jo'natildi + yetkazildi.
    expect(delivered.history).toHaveLength(3);

    // Ilovadagi inventar ham yangilanadi.
    const [reward] = await dataSource.query(`SELECT status FROM user_rewards WHERE id = $1`, [
      rewardId,
    ]);
    expect(reward.status).toBe('CLAIMED');
  });

  it('yakuniy holatdan chiqib bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;
    await service.patch(id, ADMIN, { shipping: SHIPPING as never });
    await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.DELIVERED,
    } as FulfillmentStatusDto);

    await expect(
      service.setStatus(id, ADMIN, { status: FulfillmentStatus.SHIPPED } as FulfillmentStatusDto),
    ).rejects.toThrow('social.fulfillment_transition_not_allowed');
  });

  it('bekor qilishda sabab majburiy va inventar `EXPIRED` bo‘ladi', async () => {
    if (skipIfNoDb()) return;
    const rewardId = await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;
    // Bekor qilish manzilni talab qilmaydi — tovar ketmaydi.

    await expect(
      service.setStatus(id, ADMIN, {
        status: FulfillmentStatus.CANCELLED,
      } as FulfillmentStatusDto),
    ).rejects.toThrow('social.fulfillment_reason_required');

    await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.CANCELLED,
      reason: 'Foydalanuvchi muddatida manzil kiritmadi',
    } as FulfillmentStatusDto);

    const [reward] = await dataSource.query(`SELECT status FROM user_rewards WHERE id = $1`, [
      rewardId,
    ]);
    expect(reward.status).toBe('EXPIRED');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'FULFILLMENT_STATUS' }),
    );
  });

  it('yetkazilgandan keyin manzilni tahrirlab bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;
    await service.patch(id, ADMIN, { shipping: SHIPPING as never });
    await service.setStatus(id, ADMIN, {
      status: FulfillmentStatus.DELIVERED,
    } as FulfillmentStatusDto);

    await expect(service.patch(id, ADMIN, { shipping: SHIPPING as never })).rejects.toThrow(
      'social.fulfillment_shipping_locked',
    );
  });

  it('yaroqsiz viloyat kodi qabul qilinmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    // Nom yuborish ham yaroqsiz: faqat kod qabul qilinadi.
    await expect(
      service.patch(id, ADMIN, { shipping: { ...SHIPPING, regionCode: 'Samarqand' } as never }),
    ).rejects.toThrow();
    await expect(
      service.patch(id, ADMIN, { shipping: { ...SHIPPING, regionCode: 'UZ-ZZ' } as never }),
    ).rejects.toThrow();
  });

  it('snapshot keyingi holat o‘zgarishida qayta yozilmaydi', async () => {
    if (skipIfNoDb()) return;
    // Pochta yorlig'i allaqachon chop etilgan bo'lishi mumkin:
    // sozlamadagi nom keyin tuzatilsa, yozuvdagi nom o'zgarmasligi
    // kerak. Ilgari `setStatus` har o'tishda nomni qayta
    // hisoblardi va snapshotni yo'q qilardi.
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    await service.patch(id, ADMIN, { shipping: SHIPPING as never });
    renamed = 'Samarqand viloyati';

    await service.setStatus(id, ADMIN, { status: 'SHIPPED' as never });

    const [row] = await dataSource.query(`SELECT shipping FROM fulfillments WHERE id = $1`, [id]);
    expect(row.shipping.regionName).toBe('Samarqand');

    // Yangi manzil kelganda esa joriy nom yoziladi.
    await service.patch(id, ADMIN, { shipping: SHIPPING as never });
    const [updated] = await dataSource.query(`SELECT shipping FROM fulfillments WHERE id = $1`, [
      id,
    ]);
    expect(updated.shipping.regionName).toBe('Samarqand viloyati');
  });

  it('viloyat nomi yozuvga snapshot bo‘lib tushadi', async () => {
    if (skipIfNoDb()) return;
    // Sozlamadagi nom keyin o'zgarsa, eski manzil o'zgarmasligi
    // kerak — pochta yorlig'i allaqachon chop etilgan bo'lishi
    // mumkin.
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    await service.patch(id, ADMIN, { shipping: SHIPPING as never });

    const [row] = await dataSource.query(`SELECT shipping FROM fulfillments WHERE id = $1`, [id]);
    expect(row.shipping.regionCode).toBe('UZ-SA');
    expect(row.shipping.regionName).toBe('Samarqand');
  });

  it('filtr va qidiruv', async () => {
    if (skipIfNoDb()) return;
    await seedReward('ROAD', 'Birinchi kitob');
    await seedReward('PRIZE', 'Imzoli kitob');
    await service.scanPending();

    expect((await service.paginate(filter({ source: 'PRIZE' as never }))).meta.total).toBe(1);
    expect((await service.paginate(filter({ search: 'Imzoli' }))).meta.total).toBe(1);
    expect((await service.paginate(filter({ search: 'Bekzod' }))).meta.total).toBe(2);
    expect(
      (await service.paginate(filter({ status: [FulfillmentStatus.SHIPPED] }))).meta.total,
    ).toBe(0);
  });

  it('`retry` faqat raqamli va xato elementda ishlaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    await expect(service.retry(id, ADMIN)).rejects.toThrow('social.fulfillment_retry_not_allowed');
  });

  it("bo'sh `PATCH` tanasi 400 qaytaradi", async () => {
    if (skipIfNoDb()) return;
    await seedReward();
    await service.scanPending();
    const id = ((await service.paginate(filter())).items[0] as any).id;

    // Aks holda TypeORM `UpdateValuesMissingError` bilan
    // yiqilib, operator 500 ko'rardi.
    await expect(service.patch(id, ADMIN, {})).rejects.toThrow(
      'social.fulfillment_nothing_to_update',
    );
  });

  it('navbat manbasi inventar manbasidan olinadi', async () => {
    if (skipIfNoDb()) return;
    await seedReward('GIFT_BOX', 'Qutidan chiqqan kitob');
    await service.scanPending();

    const row: any = (await service.paginate(filter())).items[0];
    // Hammasi `ROAD` deb yozilsa, operatorning manba filtri
    // yolg'on bo'lardi.
    expect(row.source).toBe('GIFT_BOX');
    expect(row.sourceLabel).toBe("Sovg'a qutisi");
  });

  it('skaner haqiqatan qo‘shilganlarni sanaydi', async () => {
    if (skipIfNoDb()) return;
    await seedReward();

    expect(await service.scanPending()).toBe(1);
    // Ikkinchi yurishda hech narsa qo'shilmaydi.
    expect(await service.scanPending()).toBe(0);
  });
});
