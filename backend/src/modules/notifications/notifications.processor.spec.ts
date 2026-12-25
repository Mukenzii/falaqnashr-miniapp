import { Job } from 'bullmq';
import { Repository } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { License } from '@modules/licensing/license.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { AccessService } from '@modules/access/access.service';
import { Notification } from './notification.entity';
import { NotificationType } from './notification-type.enum';
import { NotificationsService } from './notifications.service';
import { NotificationsProcessor } from './notifications.processor';
import { REMINDER_JOB } from './notifications.constants';

describe('NotificationsProcessor — "davom ettiring" eslatmasi', () => {
  const old = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const progress = (userId: string, bookId: string, percent: number, updatedAt = old) =>
    ({ userId, bookId, percent, updatedAt }) as ReadingProgress;

  const progressRepo = { find: jest.fn() } as unknown as Repository<ReadingProgress>;
  const notificationRepo = { find: jest.fn() } as unknown as Repository<Notification>;
  const bookRepo = { find: jest.fn() } as unknown as Repository<Book>;
  const sendToUser = jest.fn();
  const canAccess = jest.fn();

  const processor = new NotificationsProcessor(
    {} as Repository<User>,
    {} as Repository<License>,
    notificationRepo,
    progressRepo,
    bookRepo,
    { sendToUser } as unknown as NotificationsService,
    { canAccess } as unknown as AccessService,
    { get: jest.fn(async () => null) } as never,
    { add: jest.fn() } as never,
    { send: jest.fn(async () => ({ sent: true, pushed: false })) } as never,
  );

  const run = () => processor.process({ name: REMINDER_JOB } as Job);

  beforeEach(() => {
    jest.resetAllMocks();
    (notificationRepo.find as jest.Mock).mockResolvedValue([]);
    (bookRepo.find as jest.Mock).mockImplementation(({ where }) =>
      Promise.resolve(where.id._value.map((id: string) => ({ id }))),
    );
    canAccess.mockResolvedValue(true);
    sendToUser.mockResolvedValue(true);
  });

  it("5 ta harakatsiz kitob — foydalanuvchiga faqat 1 eslatma (eng yaqin o'qilgani)", async () => {
    const newest = new Date(old.getTime() + 1000);
    (progressRepo.find as jest.Mock).mockResolvedValue([
      progress('u1', 'b-newest', 40, newest), // order: updatedAt DESC — birinchi
      progress('u1', 'b2', 10),
      progress('u1', 'b3', 20),
      progress('u1', 'b4', 30),
      progress('u1', 'b5', 50),
    ]);

    await run();

    expect(sendToUser).toHaveBeenCalledTimes(1);
    expect(sendToUser.mock.calls[0][0]).toBe('u1');
    expect(sendToUser.mock.calls[0][4]).toBe('b-newest');
  });

  it('obunasi tugagan foydalanuvchiga eslatma ketmaydi', async () => {
    (progressRepo.find as jest.Mock).mockResolvedValue([
      progress('u1', 'b1', 40),
      progress('u2', 'b1', 60),
    ]);
    canAccess.mockImplementation((userId: string) => Promise.resolve(userId === 'u2'));

    await run();

    expect(sendToUser).toHaveBeenCalledTimes(1);
    expect(sendToUser.mock.calls[0][0]).toBe('u2');
  });

  it("eng yaqin kitobga kirish yo'q bo'lsa — kirish mumkin bo'lgan keyingisi tanlanadi", async () => {
    (progressRepo.find as jest.Mock).mockResolvedValue([
      progress('u1', 'b-sub', 40), // obuna kitobi — kirish yo'q
      progress('u1', 'b-free', 15), // bepul — kirish bor
    ]);
    canAccess.mockImplementation((_u: string, book: Book) => Promise.resolve(book.id === 'b-free'));

    await run();

    expect(sendToUser).toHaveBeenCalledTimes(1);
    expect(sendToUser.mock.calls[0][4]).toBe('b-free');
  });

  it("oxirgi 7 kunda eslatma olgan foydalanuvchi — o'tkazib yuboriladi (kitobdan qat'i nazar)", async () => {
    (progressRepo.find as jest.Mock).mockResolvedValue([progress('u1', 'b-other', 40)]);
    (notificationRepo.find as jest.Mock).mockResolvedValue([
      { userId: 'u1', type: NotificationType.REMINDER },
    ]);

    await run();

    expect(sendToUser).not.toHaveBeenCalled();
  });

  it("harakatsiz kitob yo'q — hech narsa yuborilmaydi va DB so'ralmaydi", async () => {
    (progressRepo.find as jest.Mock).mockResolvedValue([]);

    await run();

    expect(sendToUser).not.toHaveBeenCalled();
    expect(bookRepo.find).not.toHaveBeenCalled();
  });
});
