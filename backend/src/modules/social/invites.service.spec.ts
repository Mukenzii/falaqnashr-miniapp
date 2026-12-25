import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { InvitesService } from './invites.service';
import { DEFAULT_REFERRAL_RULES } from './referral-settings';

describe('InvitesService', () => {
  let codes: any;
  let invites: any;
  let users: any;
  let dataSource: any;
  let settings: any;
  let queue: any;
  let service: InvitesService;
  let em: any;
  /** Taklif qiluvchi va do'st bitta qurilmadami. */
  let sharedDevice: boolean;

  const rule = { amount: 50, isActive: true } as any;

  let referralSubscriptions: any;
  beforeEach(() => {
    codes = { findOne: jest.fn(), createQueryBuilder: jest.fn() };
    sharedDevice = false;
    invites = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      query: jest.fn(() => Promise.resolve(sharedDevice ? [1] : [])),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
      })),
    };
    users = { findOne: jest.fn().mockResolvedValue({ fullName: 'Ali', avatarUrl: null }) };
    em = {
      insert: jest.fn().mockResolvedValue({ identifiers: [{ id: 'inv-1' }] }),
      createQueryBuilder: jest.fn(() => ({
        insert: jest.fn().mockReturnThis(),
        into: jest.fn().mockReturnThis(),
        values: jest.fn().mockReturnThis(),
        orIgnore: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ raw: [] }),
      })),
    };
    dataSource = { transaction: jest.fn((run: any) => run(em)) };
    settings = {
      getReferral: jest.fn().mockResolvedValue(DEFAULT_REFERRAL_RULES),
      getInviteRule: jest.fn().mockResolvedValue(rule),
    };
    queue = { add: jest.fn().mockResolvedValue({ id: 'j-1' }) };
    referralSubscriptions = {
      grantInviteeTrial: jest.fn().mockResolvedValue(null),
      existingTrial: jest.fn().mockResolvedValue(null),
      progress: jest.fn().mockResolvedValue({ enabled: false, paidFriends: 0 }),
    };
    service = new InvitesService(
      codes,
      invites,
      users,
      dataSource,
      settings,
      queue,
      referralSubscriptions,
    );
  });

  it('mavjud kodni qayta yaratmaydi va ulashish matnini render qiladi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });

    const result = await service.myInvite('u-1');

    expect(result.code).toBe('ARJ7K2');
    expect(result.link).toBe('https://falaqnashr.uz/i/ARJ7K2');
    expect(result.shareText.uz).toContain('https://falaqnashr.uz/i/ARJ7K2');
    expect(result.rewardAcorns).toBe(50);
  });

  it("qoida nofaol bo'lsa mukofot miqdori 0 ko'rsatiladi", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    settings.getInviteRule.mockResolvedValue({ amount: 50, isActive: false });

    expect((await service.myInvite('u-1')).rewardAcorns).toBe(0);
  });

  it("noma'lum yoki shakli buzuq kod — 404", async () => {
    codes.findOne.mockResolvedValue(null);
    await expect(service.redeem('u-2', 'ARJ7K2')).rejects.toBeInstanceOf(NotFoundException);
    // Shakli buzuq kod bazaga umuman bormaydi.
    codes.findOne.mockClear();
    await expect(service.redeem('u-2', 'xx')).rejects.toBeInstanceOf(NotFoundException);
    expect(codes.findOne).not.toHaveBeenCalled();
  });

  it("o'z kodini qabul qilib bo'lmaydi", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    await expect(service.redeem('u-1', 'ARJ7K2')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('boshqa taklifni allaqachon qabul qilgan foydalanuvchi — 409', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    invites.findOne.mockResolvedValue({ inviterId: 'u-9' });

    await expect(service.redeem('u-2', 'ARJ7K2')).rejects.toBeInstanceOf(ConflictException);
  });

  it("o'sha kod qayta kiritilsa yangi taklif yaratilmaydi", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    invites.findOne.mockResolvedValue({ inviterId: 'u-1' });

    const result = await service.redeem('u-2', 'arj7k2');

    expect(result.friendshipCreated).toBe(false);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it("yangi taklif do'stlik bilan birga bitta tranzaksiyada yoziladi", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });

    const result = await service.redeem('u-2', 'ARJ7K2');

    expect(result.friendshipCreated).toBe(true);
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(em.insert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ inviterId: 'u-1', inviteeId: 'u-2', code: 'ARJ7K2' }),
    );
  });

  it('B11: sinov taklif bilan bir tranzaksiyada beriladi va javobda qaytadi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    const trial = { days: 3, expiresAt: new Date('2027-01-04') };
    referralSubscriptions.grantInviteeTrial.mockResolvedValue(trial);

    const result = await service.redeem('u-2', 'ARJ7K2');

    expect(referralSubscriptions.grantInviteeTrial).toHaveBeenCalledWith(em, 'inv-1', 'u-2', []);
    expect(result.trial).toEqual(trial);
  });

  it('B11: qayta yuborilgan redeem avval berilgan sinovni qaytaradi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    invites.findOne.mockResolvedValue({ inviterId: 'u-1', trialSubscriptionId: 's-trial' });
    const trial = { days: 3, expiresAt: new Date('2027-01-04') };
    referralSubscriptions.existingTrial.mockResolvedValue(trial);

    const result = await service.redeem('u-2', 'ARJ7K2');

    expect(referralSubscriptions.existingTrial).toHaveBeenCalledWith('s-trial');
    expect(result).toMatchObject({ friendshipCreated: false, trial });
  });

  it('B11: /me/invite da "2/5" hisoblagichi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    referralSubscriptions.progress.mockResolvedValue({ enabled: true, paidFriends: 2 });

    const result = await service.myInvite('u-1');

    expect(result.subscriptionProgram).toMatchObject({ enabled: true, paidFriends: 2 });
  });

  it('bir qurilmadagi akkaunt taklif paytida belgilanadi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    sharedDevice = true;

    await service.redeem('u-2', 'ARJ7K2');

    // Belgi **hozir** qo'yiladi: `devices` qatorini foydalanuvchi
    // o'zi o'chira oladi, keyin tekshirilsa blok yo'qolardi.
    expect(em.insert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ flags: ['SAME_DEVICE'] }),
    );
  });

  it("parallel ikkinchi so'rov 409 emas, o'sha natijani qaytaradi", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    dataSource.transaction.mockRejectedValue(Object.assign(new Error('dup'), { code: '23505' }));

    const result = await service.redeem('u-2', 'ARJ7K2');

    expect(result.friendshipCreated).toBe(false);
  });

  it('boshqa baza xatosi yutilmaydi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    dataSource.transaction.mockRejectedValue(new Error('baza uzildi'));

    await expect(service.redeem('u-2', 'ARJ7K2')).rejects.toThrow('baza uzildi');
  });

  it("taklif qiluvchiga xabar navbatga qo'yiladi, so'rov ichida yuborilmaydi (#29.1)", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });

    await service.redeem('u-2', 'ARJ7K2');

    expect(queue.add).toHaveBeenCalledWith('template-send', {
      code: 'INVITE_ACCEPTED',
      userId: 'u-1',
      vars: { friend: 'Ali' },
    });
  });

  it("ismsiz do'stda standart nom uzatiladi", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    users.findOne.mockResolvedValue({ fullName: '', avatarUrl: null });

    await service.redeem('u-2', 'ARJ7K2');

    expect(queue.add.mock.calls[0][1].vars.friend).toEqual(
      expect.objectContaining({ uz: "Do'stingiz" }),
    );
  });

  /**
   * Taklif qatori allaqachon commit qilingan: bu yerdan xato
   * ko'tarilsa klient 500 olar va qayta urinishi
   * `friendshipCreated: false` qaytarardi.
   */
  it('navbat ishlamasa ham redeem muvaffaqiyatli qoladi', async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    queue.add.mockRejectedValue(new Error('redis uzildi'));

    const result = await service.redeem('u-2', 'ARJ7K2');

    expect(result.friendshipCreated).toBe(true);
  });

  it("bir soatda ko'p taklif — BURST_SIGNUPS signali", async () => {
    codes.findOne.mockResolvedValue({ userId: 'u-1', code: 'ARJ7K2' });
    invites.createQueryBuilder.mockReturnValue({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(7),
    });

    await service.redeem('u-2', 'ARJ7K2');

    expect(em.insert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ flags: ['BURST_SIGNUPS'] }),
    );
  });
});
