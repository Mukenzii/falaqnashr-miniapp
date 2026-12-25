import { Logger } from '@nestjs/common';
import { In, IsNull, Repository } from 'typeorm';
import { PaginationDto } from '@common/dto';
import { Notification } from './notification.entity';
import { NotificationsService } from './notifications.service';
import {
  BOOKLESS_TYPES,
  CATEGORY_MAP,
  DISABLEABLE_TYPES,
  NotificationCategory,
  NotificationSubtype,
  NotificationType,
  categoryOf,
} from './notification-type.enum';
import { NotificationDto, NotificationFilter } from './dto/notification.dto';

describe('Bildirishnoma turlari va kategoriyalari (§3.25)', () => {
  it('yangiliklar tabida kitob va aksiya', () => {
    expect(categoryOf(NotificationType.NEW_BOOK)).toBe(NotificationCategory.NEWS);
    expect(categoryOf(NotificationType.PROMO)).toBe(NotificationCategory.NEWS);
  });

  it('yutuqlar tabida faqat ACHIEVEMENT', () => {
    const achievements = Object.values(NotificationType).filter(
      (t) => categoryOf(t) === NotificationCategory.ACHIEVEMENTS,
    );

    expect(achievements).toEqual([NotificationType.ACHIEVEMENT]);
  });

  it('qolganlari faqat "Barchasi" da', () => {
    for (const type of [
      NotificationType.REMINDER,
      NotificationType.SUBSCRIPTION_EXPIRY,
      NotificationType.LICENSE_EXPIRY,
      NotificationType.REVIEW_REPLY,
      NotificationType.SYSTEM,
    ]) {
      expect(categoryOf(type)).toBe(NotificationCategory.SYSTEM);
    }
  });

  // `categoryOf` oxirida `?? SYSTEM` bor, shuning uchun uning natijasini
  // `toBeDefined()` bilan tekshirish doim o'tardi — xarita to'liqligini
  // xaritaning o'zidan so'rash kerak.
  it('har bir tur kategoriya xaritasida bor', () => {
    for (const type of Object.values(NotificationType)) {
      expect(Object.keys(CATEGORY_MAP)).toContain(type);
    }
  });

  // §3.25: ilova yangilanishi haqidagi xabarni o'chirib bo'lmaydi.
  it("SYSTEM o'chirib bo'lmaydigan turlar ichida emas", () => {
    expect(DISABLEABLE_TYPES).not.toContain(NotificationType.SYSTEM);
    expect(DISABLEABLE_TYPES).toContain(NotificationType.ACHIEVEMENT);
    expect(DISABLEABLE_TYPES).toContain(NotificationType.SUBSCRIPTION_EXPIRY);
  });

  // Ro'yxatlar endi `TYPE_RULES` dan hosil bo'ladi — yangi tur
  // qo'shilganda TypeScript qoidani to'ldirishni majburlaydi.
  it("har bir tur ikkala ro'yxatda ham hal qilingan", () => {
    for (const type of Object.values(NotificationType)) {
      const decided = DISABLEABLE_TYPES.includes(type) || type === NotificationType.SYSTEM;
      expect(decided).toBe(true);
    }
  });

  it("kitobsiz turlar ro'yxati shartnomaga mos", () => {
    expect([...BOOKLESS_TYPES].sort()).toEqual(
      [
        NotificationType.ACHIEVEMENT,
        NotificationType.SUBSCRIPTION_EXPIRY,
        NotificationType.SYSTEM,
      ].sort(),
    );
  });
});

describe('NotificationDto.from', () => {
  const entity = (over: Partial<Notification> = {}): Notification =>
    ({
      id: 'n1',
      type: NotificationType.NEW_BOOK,
      title: 'Sarlavha',
      body: 'Matn',
      isRead: false,
      refId: 'b1',
      createdAt: new Date('2026-10-25T09:14:00Z'),
      subtype: null,
      eyebrow: null,
      imageUrl: null,
      meta: null,
      actions: null,
      deepLink: null,
      sender: null,
      ...over,
    }) as Notification;

  it('kategoriya turdan hisoblanadi', () => {
    expect(NotificationDto.from(entity()).category).toBe(NotificationCategory.NEWS);
    expect(NotificationDto.from(entity({ type: NotificationType.ACHIEVEMENT })).category).toBe(
      NotificationCategory.ACHIEVEMENTS,
    );
  });

  // Ilova bu maydonlarni shartsiz aylanib chiqadi — `null` kelsa yiqilardi.
  it("ro'yxat maydonlari hech qachon null emas", () => {
    const dto = NotificationDto.from(entity());

    expect(dto.meta).toEqual([]);
    expect(dto.actions).toEqual([]);
  });

  it("to'ldirilgan maydonlar o'z joyida qaytadi", () => {
    const dto = NotificationDto.from(
      entity({
        subtype: NotificationSubtype.NEW_AUDIO_EDITION,
        eyebrow: 'YANGI AUDIOKITOB',
        imageUrl: 'https://cdn/x.webp',
        meta: ['6 s 20 d', '16 bob'],
        actions: [{ label: 'Tinglash', deepLink: 'falaq://book/b1/listen' }],
        deepLink: 'falaq://book/b1',
        sender: 'Falaq Nashr',
      }),
    );

    expect(dto).toMatchObject({
      subtype: NotificationSubtype.NEW_AUDIO_EDITION,
      eyebrow: 'YANGI AUDIOKITOB',
      meta: ['6 s 20 d', '16 bob'],
      actions: [{ label: 'Tinglash', deepLink: 'falaq://book/b1/listen' }],
      sender: 'Falaq Nashr',
    });
  });

  it("mavjud maydonlar o'zgarmaydi (eski ilova)", () => {
    const dto = NotificationDto.from(entity());

    expect(dto).toMatchObject({
      id: 'n1',
      type: NotificationType.NEW_BOOK,
      title: 'Sarlavha',
      body: 'Matn',
      isRead: false,
      refId: 'b1',
    });
    // Matn maydonlari satr bo'lib qoladi — obyekt kelsa ilova ro'yxatni
    // umuman ocholmaydi (§3.25).
    expect(typeof dto.title).toBe('string');
    expect(typeof dto.body).toBe('string');
  });
});

describe('NotificationsService.listMine — filtr', () => {
  const USER = 'u1';
  let findAndCount: jest.Mock;
  let service: NotificationsService;

  const pagination = () => new PaginationDto();

  beforeEach(() => {
    jest.resetAllMocks();
    findAndCount = jest.fn().mockResolvedValue([[], 0]);
    service = new NotificationsService(
      { findAndCount } as unknown as Repository<Notification>,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { record: jest.fn() } as never,
      { get: jest.fn(async () => null) } as never,
      { findOne: jest.fn().mockResolvedValue(null) } as never,
    );
  });

  it('filtrsiz — barchasi', async () => {
    await service.listMine(USER, pagination());

    expect(findAndCount.mock.calls[0][0].where).toEqual([{ userId: USER }]);
  });

  it("unread — faqat o'qilmaganlar", async () => {
    await service.listMine(USER, pagination(), NotificationFilter.UNREAD);

    expect(findAndCount.mock.calls[0][0].where).toEqual([{ userId: USER, isRead: false }]);
  });

  it('news — yangiliklar turlari', async () => {
    await service.listMine(USER, pagination(), NotificationFilter.NEWS);

    // Ikki shart **YOKI** bilan: admin ko'chirgan xabar
    // (`category` ustuni to'ldirilgan) ham shu tabda ko'rinadi.
    expect(findAndCount.mock.calls[0][0].where).toEqual([
      { userId: USER, category: NotificationCategory.NEWS },
      {
        userId: USER,
        category: IsNull(),
        type: In([NotificationType.NEW_BOOK, NotificationType.PROMO]),
      },
    ]);
  });

  it('achievements — faqat yutuqlar', async () => {
    await service.listMine(USER, pagination(), NotificationFilter.ACHIEVEMENTS);

    expect(findAndCount.mock.calls[0][0].where).toEqual([
      { userId: USER, category: NotificationCategory.ACHIEVEMENTS },
      {
        userId: USER,
        category: IsNull(),
        type: In([NotificationType.ACHIEVEMENT]),
      },
    ]);
  });

  it('filtr egalikni kengaytirmaydi', async () => {
    for (const filter of Object.values(NotificationFilter)) {
      findAndCount.mockClear();
      await service.listMine(USER, pagination(), filter);

      for (const condition of findAndCount.mock.calls[0][0].where) {
        expect(condition.userId).toBe(USER);
      }
    }
  });
});

/**
 * `refId` qoidasi (§3.25) — saqlangan qator va push **bir xil** qiymat
 * bermasligi aynan shu testlar yo'qligi uchun sezilmay qolgan edi.
 */
describe('NotificationsService — refId faqat kitob id', () => {
  const USER = 'u1';
  const BOOK = 'c1cbe37d-29ca-47b7-b5fb-f83fcb66d019';

  let saved: Record<string, unknown> | undefined;
  let pushData: Record<string, string> | undefined;
  let service: NotificationsService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    saved = undefined;
    pushData = undefined;

    service = new NotificationsService(
      {
        create: (row: Record<string, unknown>) => row,
        save: async (row: Record<string, unknown>) => {
          saved = row;
          return row;
        },
      } as unknown as Repository<Notification>,
      { findOne: async () => null } as never,
      { find: async () => [{ fcmToken: 'tok' }], update: async () => undefined } as never,
      { findOne: async () => ({ id: USER, language: 'uz' }) } as never,
      {} as never,
      {
        configured: true,
        sendToToken: async (
          _token: string,
          _title: string,
          _body: string,
          data: Record<string, string>,
        ) => {
          pushData = data;
          return 'ok';
        },
      } as never,
      { record: jest.fn() } as never,
      { get: jest.fn(async () => null) } as never,
      { findOne: jest.fn().mockResolvedValue(null) } as never,
    );
  });

  const send = (type: NotificationType) =>
    service.sendToUser(USER, type, { uz: 'Sarlavha' }, { uz: 'Matn' }, BOOK);

  it("kitobga bog'liq turda refId saqlanadi", async () => {
    await send(NotificationType.NEW_BOOK);

    expect(saved?.refId).toBe(BOOK);
  });

  it.each(BOOKLESS_TYPES)('%s turida refId tozalanadi', async (type) => {
    await send(type);

    expect(saved?.refId).toBeNull();
  });

  // Code review (2026-10-25): saqlangan qator `null`, push esa xom
  // `refId` yuborardi — ilova pushni bosganda mavjud bo'lmagan kitobni
  // yuklamoqchi bo'lardi.
  it.each(BOOKLESS_TYPES)('%s turida push ham refId yubormaydi', async (type) => {
    await send(type);

    expect(pushData).toEqual({ type });
    expect(pushData).not.toHaveProperty('refId');
  });

  it("kitobga bog'liq turda push refId yuboradi", async () => {
    await send(NotificationType.NEW_BOOK);

    expect(pushData).toEqual({ refId: BOOK, type: NotificationType.NEW_BOOK });
  });

  it('saqlangan qator va push bir xil refId beradi', async () => {
    for (const type of Object.values(NotificationType)) {
      await send(type);

      expect(pushData?.refId ?? null).toBe(saved?.refId ?? null);
    }
  });
});

/**
 * Yaroqsiz FCM tokeni — qurilma yozuvi **saqlanadi**
 * (`PUSH-DUPLICATE-FIX.md` §5.3).
 */
describe('NotificationsService — yaroqsiz push tokeni', () => {
  it('tokenni bo‘shatadi, qurilma qatorini o‘chirmaydi', async () => {
    const update = jest.fn(async () => undefined);
    const remove = jest.fn(async () => undefined);
    const service = new NotificationsService(
      {
        create: (row: Record<string, unknown>) => row,
        save: async (row: Record<string, unknown>) => row,
      } as unknown as Repository<Notification>,
      { findOne: async () => null } as never,
      { find: async () => [{ fcmToken: 'eskirgan' }], update, delete: remove } as never,
      { findOne: async () => ({ id: 'u1', language: 'uz' }) } as never,
      {} as never,
      { configured: true, sendToToken: async () => 'invalid-token' } as never,
      { record: jest.fn() } as never,
      { get: jest.fn(async () => null) } as never,
      { findOne: jest.fn().mockResolvedValue(null) } as never,
    );

    await service.sendToUser('u1', NotificationType.SYSTEM, { uz: 'A' }, { uz: 'B' });

    // Qatorda qurilmaning RSA ochiq kaliti bor: uni o'chirsak,
    // push tokeni eskirgani uchun foydalanuvchi yuklab olingan
    // kitobini ocholmay qolardi.
    expect(remove).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ fcmToken: In(['eskirgan']) }, { fcmToken: null });
  });
});
