import { BadRequestException } from '@nestjs/common';
import { NotificationSubtype, NotificationType } from './notification-type.enum';
import { NotificationsService } from './notifications.service';
import { AdminSendNotificationDto } from './dto/notification.dto';

/**
 * D9-7 (mobil feedback §2.1): bildirishnomaning `subtype` i shablon
 * kodidan to'ldiriladi. `AUTHOR_NEW_RELEASE` ga esa shablon yo'q —
 * kuzatilayotgan muallifning kitobi **admin yuborishi** orqali
 * ketadi (`AUTHOR_FOLLOWERS` segmenti), shuning uchun u yerda ham
 * `subtype` berish mumkin bo'lishi kerak edi.
 */
describe('adminSend — `subtype`', () => {
  let queueAdd: jest.Mock;
  let service: NotificationsService;

  const dto = (over: Partial<AdminSendNotificationDto> = {}): AdminSendNotificationDto =>
    ({
      type: NotificationType.NEW_BOOK,
      title: { uz: 'Sarlavha' },
      body: { uz: 'Matn' },
      segment: { type: 'ALL' },
      channels: 'IN_APP_ONLY',
      ...over,
    }) as AdminSendNotificationDto;

  beforeEach(() => {
    queueAdd = jest.fn().mockResolvedValue({ id: 'j-1' });
    service = new NotificationsService(
      {} as never, // repo
      {} as never, // prefRepo
      {} as never, // deviceRepo
      { query: jest.fn().mockResolvedValue([{ total: 0 }]) } as never, // userRepo
      { add: queueAdd } as never, // queue
      {} as never, // fcm
      { record: jest.fn() } as never, // audit
      { get: jest.fn().mockResolvedValue(null) } as never, // settings,
      { findOne: jest.fn().mockResolvedValue(null) } as never,
    );
  });

  const jobData = () => queueAdd.mock.calls[0][1];

  it('`NEW_BOOK` turida qabul qilinadi va ishga uzatiladi', async () => {
    await service.adminSend(dto({ subtype: NotificationSubtype.AUTHOR_NEW_RELEASE }), 'admin-1');

    expect(jobData().subtype).toBe(NotificationSubtype.AUTHOR_NEW_RELEASE);
  });

  it('berilmasa `null`', async () => {
    await service.adminSend(dto(), 'admin-1');

    expect(jobData().subtype).toBeNull();
  });

  /**
   * Uchala kichik tur ham yangi kitob xabarining ichki farqi. Boshqa
   * turga yozilsa, ilova `PROMO` ni "so'ragan kitobingiz chiqdi"
   * ikonkasi bilan ko'rsatardi.
   */
  it.each([NotificationType.PROMO, NotificationType.SYSTEM, NotificationType.ACHIEVEMENT])(
    '%s turida rad etiladi',
    async (type) => {
      await expect(
        service.adminSend(dto({ type, subtype: NotificationSubtype.AUTHOR_NEW_RELEASE }), 'a-1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
