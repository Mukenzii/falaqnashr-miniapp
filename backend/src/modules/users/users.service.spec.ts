import { UsersService } from './users.service';

/** `regions` sozlamasi: `UZ-SA` faol, boshqasi yo'q. */
function regionsStub() {
  return {
    findSelectable: jest.fn(async (code: string) =>
      code === 'UZ-SA' ? { code, name: { uz: 'Samarqand' }, sortOrder: 1, isActive: true } : null,
    ),
  };
}

describe('UsersService.softDeleteAccount', () => {
  it('isActive=false qilib soft-delete qiladi (PII saqlanadi)', async () => {
    const user = { id: 'u1', isActive: true, phone: '+998901234567' };
    const repo = {
      findOne: jest.fn().mockResolvedValue(user),
      save: jest.fn(async (u) => u),
      softDelete: jest.fn(),
    };
    const gamification = { query: jest.fn() };
    const storage = {};
    const svc = new UsersService(
      repo as never,
      gamification as never,
      storage as never,
      regionsStub() as never,
    );

    await svc.softDeleteAccount('u1');

    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ isActive: false }));
    expect(repo.softDelete).toHaveBeenCalledWith('u1');
    // phone null QILINMAYDI — soft-delete uchun saqlanadi.
    expect(user.phone).toBe('+998901234567');
  });
});

describe('UsersService.setLeaderboardVisibility', () => {
  it("qator bo'lmasa ham yoziladi (upsert)", async () => {
    const gamification = { query: jest.fn() };
    const svc = new UsersService(
      {} as never,
      gamification as never,
      {} as never,
      regionsStub() as never,
    );

    await svc.setLeaderboardVisibility('u1', 'ANONYMOUS');

    expect(gamification.query).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (user_id)'),
      ['u1', 'ANONYMOUS'],
    );
  });
});

describe('UsersService.updateProfile', () => {
  function make(regions = regionsStub()) {
    const repo = {
      findOne: jest.fn(async () => ({ id: 'u1' })),
      save: jest.fn(async (u) => u),
    };
    const svc = new UsersService(repo as never, {} as never, {} as never, regions as never);
    return { svc, repo, regions };
  }

  it("ro'yxatdagi viloyat kodini saqlaydi", async () => {
    const { svc, repo } = make();

    await svc.updateProfile('u1', { regionCode: 'UZ-SA' });

    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ regionCode: 'UZ-SA' }));
  });

  it("noma'lum kodni rad etadi", async () => {
    const { svc, repo } = make();

    // Aks holda profilga ko'rsatib bo'lmaydigan kod yozilib,
    // reytingda viloyat jimgina yo'qolardi.
    await expect(svc.updateProfile('u1', { regionCode: 'UZ-ZZ' })).rejects.toThrow(
      /auth.unknown_region/,
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('`null` viloyatni tozalaydi — tekshirilmaydi', async () => {
    const { svc, repo, regions } = make();

    await svc.updateProfile('u1', { regionCode: null });

    expect(regions.findSelectable).not.toHaveBeenCalled();
    expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ regionCode: null }));
  });

  it('viloyat berilmasa tekshiruv ham bo‘lmaydi', async () => {
    const { svc, regions } = make();

    await svc.updateProfile('u1', { fullName: 'Yangi ism' });

    expect(regions.findSelectable).not.toHaveBeenCalled();
  });
});

describe('UsersService.registerFromTelegramContact', () => {
  type Row = Record<string, unknown>;

  function make(rows: Row[] = []) {
    const repo = {
      findOne: jest.fn(async ({ where }: { where: Row }) => {
        const [key, value] = Object.entries(where)[0];
        return rows.find((row) => row[key] === value) ?? null;
      }),
      create: jest.fn((data: Row) => ({ ...data })),
      save: jest.fn(async (row: Row) => ({ id: row.id ?? 'new', ...row })),
    };
    const svc = new UsersService(repo as never, {} as never, {} as never, regionsStub() as never);
    return { svc, repo };
  }

  it('creates an account with the phone, the Telegram name and the Telegram link', async () => {
    const { svc, repo } = make();

    const result = await svc.registerFromTelegramContact('+998901234567', '777', 'Ali Valiyev');

    expect(result.isNew).toBe(true);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        phone: '+998901234567',
        fullName: 'Ali Valiyev',
        telegramId: '777',
        authProvider: 'TELEGRAM',
        phoneVerifiedAt: expect.any(Date),
      }),
    );
  });

  it('links Telegram to the existing mobile-app account with that phone', async () => {
    const existing = { id: 'u1', role: 'USER', phone: '+998901234567', fullName: 'Old Name' };
    const { svc, repo } = make([existing]);

    const result = await svc.registerFromTelegramContact('+998901234567', '777', 'Ali Valiyev');

    expect(result).toEqual({ user: expect.objectContaining({ id: 'u1' }), isNew: false });
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u1', telegramId: '777', fullName: 'Old Name' }),
    );
  });

  it('changes nothing when this Telegram account is already linked', async () => {
    const { svc, repo } = make([{ id: 'u1', role: 'USER', telegramId: '777' }]);

    const result = await svc.registerFromTelegramContact('+998901234567', '777', 'Ali');

    expect(result).toEqual({ user: expect.objectContaining({ id: 'u1' }), isNew: false });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('never links Telegram to an admin account', async () => {
    const { svc, repo } = make([{ id: 'a1', role: 'ADMIN', phone: '+998901234567' }]);

    await expect(svc.registerFromTelegramContact('+998901234567', '777', 'Ali')).rejects.toThrow(
      'auth.social_admin_email',
    );
    expect(repo.save).not.toHaveBeenCalled();
  });
});
