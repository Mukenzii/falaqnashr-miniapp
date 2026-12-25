import { PaginationDto } from '@common/dto';
import { FriendsService } from './friends.service';

describe('FriendsService', () => {
  let friendships: any;
  let settings: any;
  let service: FriendsService;
  let rows: any[];
  let total: number;

  beforeEach(() => {
    rows = [];
    total = 0;
    friendships = {
      // Birinchi `query` — hisob, ikkinchisi — qatorlar.
      query: jest.fn((sql: string) =>
        sql.includes('count(*)')
          ? Promise.resolve([{ total: String(total) }])
          : Promise.resolve(rows),
      ),
      delete: jest.fn(),
    };
    settings = {
      getLevels: jest.fn().mockResolvedValue([
        { code: 'HAVASKOR', number: 1 },
        { code: 'BILIMDON', number: 3 },
      ]),
    };
    service = new FriendsService(friendships, settings);
  });

  it("do'st bo'lmasa qatorlar so'ralmaydi", async () => {
    total = 0;

    const result = await service.list('u-1', new PaginationDto());

    expect(result.items).toEqual([]);
    // Faqat hisob so'rovi ketdi.
    expect(friendships.query).toHaveBeenCalledTimes(1);
  });

  it("hisob ham o'chirilgan akkauntni chiqarib tashlaydi", async () => {
    total = 0;

    await service.list('u-1', new PaginationDto());

    expect(friendships.query.mock.calls[0][0]).toContain('u.deleted_at IS NULL');
  });

  it('daraja kodi raqamga aylanadi, nomaʼlum kod 1 ga tushadi', async () => {
    total = 2;
    rows = [
      {
        user_id: 'u-2',
        full_name: 'Madina',
        avatar_url: null,
        level_code: 'BILIMDON',
        streak_current: 12,
        since: new Date(),
      },
      {
        user_id: 'u-3',
        full_name: null,
        avatar_url: null,
        level_code: null,
        streak_current: null,
        since: new Date(),
      },
    ];

    const result = await service.list('u-1', new PaginationDto());

    expect(result.items[0]).toMatchObject({ level: 3, streak: 12 });
    expect(result.items[1]).toMatchObject({ level: 1, streak: 0 });
    expect(result.meta.total).toBe(2);
  });

  it("do'stlik ikki tomondan uziladi", async () => {
    await service.remove('u-1', 'u-2');

    expect(friendships.delete).toHaveBeenCalledWith([
      { userId: 'u-1', friendId: 'u-2' },
      { userId: 'u-2', friendId: 'u-1' },
    ]);
  });
});
