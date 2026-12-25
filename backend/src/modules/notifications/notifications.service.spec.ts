import { NotificationsService } from './notifications.service';
import { NotificationType } from './notification-type.enum';

/** Minimal mock'lar bilan NotificationsService quradi. */
function build() {
  const repo = { save: jest.fn(), create: jest.fn((x) => x), insert: jest.fn() };
  const prefRepo = {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((x) => x),
    save: jest.fn(async (p) => p),
  };
  const deviceRepo = { find: jest.fn().mockResolvedValue([]) };
  const userRepo = {
    findOne: jest.fn().mockResolvedValue({ id: 'u1', language: 'uz' }),
    find: jest.fn().mockResolvedValue([{ id: 'u1', language: 'uz' }]),
  };
  const queue = { add: jest.fn() };
  const fcm = { configured: false, sendToToken: jest.fn() };
  const svc = new NotificationsService(
    repo as never,
    prefRepo as never,
    deviceRepo as never,
    userRepo as never,
    queue as never,
    fcm as never,
    { record: jest.fn() } as never,
    { getLevels: jest.fn(async () => []) } as never,
    { findOne: jest.fn().mockResolvedValue(null) } as never,
  );
  return { svc, repo, prefRepo, userRepo };
}

describe('NotificationsService — global enabled toggle', () => {
  it("enabled=false bo'lsa sendToUser false qaytaradi va in-app yozmaydi", async () => {
    const { svc, repo, prefRepo } = build();
    prefRepo.findOne.mockResolvedValue({ enabled: false, disabledTypes: [] });
    const ok = await svc.sendToUser('u1', NotificationType.PROMO, { uz: 'a' }, { uz: 'b' });
    expect(ok).toBe(false);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it("getPreferences yozuv yo'q bo'lsa enabled:true qaytaradi", async () => {
    const { svc } = build();
    expect(await svc.getPreferences('u1')).toEqual({ enabled: true, disabledTypes: [] });
  });

  it("updatePreferences enabled'ni saqlaydi (qisman)", async () => {
    const { svc } = build();
    const res = await svc.updatePreferences('u1', { enabled: false });
    expect(res.enabled).toBe(false);
  });

  it('sendBatch enabled=false foydalanuvchilarni chiqaradi', async () => {
    const { svc, prefRepo } = build();
    prefRepo.find.mockResolvedValue([{ userId: 'u2', enabled: false, disabledTypes: [] }]);
    const sent = await svc.sendBatch(
      ['u1', 'u2'],
      NotificationType.PROMO,
      { uz: 'a' },
      { uz: 'b' },
    );
    expect(sent).toBe(1); // u2 bloklangan, u1 qoladi
  });

  it('bir nechta qurilmada bir xil fcmToken bo’lsa ham push faqat 1 marta yuboriladi (dedup)', async () => {
    const repo = { save: jest.fn(), create: jest.fn((x) => x), insert: jest.fn() };
    const prefRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    };
    const deviceRepo = {
      find: jest
        .fn()
        .mockResolvedValue([
          { fcmToken: 'token-1' },
          { fcmToken: 'token-1' },
          { fcmToken: 'token-1' },
        ]),
    };
    const userRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'u1', language: 'uz' }),
      find: jest.fn().mockResolvedValue([{ id: 'u1', language: 'uz' }]),
    };
    const queue = { add: jest.fn() };
    const fcm = { configured: true, sendToToken: jest.fn().mockResolvedValue('sent') };

    const svc = new NotificationsService(
      repo as never,
      prefRepo as never,
      deviceRepo as never,
      userRepo as never,
      queue as never,
      fcm as never,
      { record: jest.fn() } as never,
      { get: jest.fn(async () => null) } as never,
      { findOne: jest.fn().mockResolvedValue(null) } as never,
    );

    await svc.sendToUser('u1', NotificationType.PROMO, { uz: 'Sarlavha' }, { uz: 'Matn' });

    // 3 ta qurilmada bir xil token-1 bo'lsa ham fcm.sendToToken faqat 1 marta chaqirilishi kerak
    expect(fcm.sendToToken).toHaveBeenCalledTimes(1);
    expect(fcm.sendToToken).toHaveBeenCalledWith('token-1', 'Sarlavha', 'Matn', expect.any(Object));
  });
});
