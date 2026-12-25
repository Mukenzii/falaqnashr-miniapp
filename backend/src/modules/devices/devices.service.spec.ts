import { DevicesService } from './devices.service';
import { Device } from './device.entity';

describe('DevicesService', () => {
  let service: DevicesService;
  let repo: any;
  let tokenService: any;

  beforeEach(() => {
    repo = {
      findOne: jest.fn(),
      create: jest.fn((dto) => ({ id: 'dev-1', ...dto })),
      save: jest.fn((entity) => Promise.resolve({ id: 'dev-1', ...entity })),
      find: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    tokenService = {
      revokeAll: jest.fn().mockResolvedValue(undefined),
      activeDeviceIds: jest.fn().mockResolvedValue(new Set(['dev-a'])),
    };
    service = new DevicesService(repo, tokenService);
  });

  it("yangi fcmToken ro'yxatdan o'tganda boshqa qurilmalardan token olib tashlanadi (ownership transfer)", async () => {
    repo.findOne.mockResolvedValue(null);

    await service.register('user-1', { deviceId: 'dev-id-1', fcmToken: 'token-abc' });

    expect(repo.save).toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith(expect.objectContaining({ fcmToken: 'token-abc' }), {
      fcmToken: null,
    });
  });

  it('B9: ro‘yxatda shu qurilma va faol sessiyali qurilmalar belgilanadi', async () => {
    repo.find.mockResolvedValue([
      { id: '1', deviceId: 'dev-a', model: 'iPhone 13' },
      { id: '2', deviceId: 'dev-b', model: null },
    ]);

    const list = await service.list('user-1', 'dev-b');

    expect(list.map((d) => [d.deviceId, d.current, d.signedIn, d.model])).toEqual([
      ['dev-a', false, true, 'iPhone 13'],
      ['dev-b', true, false, null],
    ]);
  });

  it("clearFcmToken chaqirilganda deviceId bo'yicha token null qilinadi", async () => {
    await service.clearFcmToken('user-1', 'dev-id-1');

    expect(repo.update).toHaveBeenCalledWith(
      { userId: 'user-1', deviceId: 'dev-id-1' },
      { fcmToken: null },
    );
  });
});
