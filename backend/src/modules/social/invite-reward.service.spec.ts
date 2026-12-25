import { InviteRewardService } from './invite-reward.service';
import { InviteStatus } from './invite.enum';
import { DEFAULT_REFERRAL_RULES } from './referral-settings';

describe('InviteRewardService', () => {
  let invites: any;
  let dataSource: any;
  let ledger: any;
  let celebrations: any;
  let settings: any;
  let service: InviteRewardService;
  let em: any;
  /** `query` javoblari: birinchisi — daqiqalar, ikkinchisi — qurilma mosligi. */
  let minutes: number;
  let sharedDevice: boolean;
  let rewardedThisMonth: number;
  /** Partiyaga tushadigan takliflar. */
  let pending: any[];
  /** Qulf ostida qayta o'qilgan qator. */
  let locked: any;

  const rule = {
    amount: 50,
    isActive: true,
    countsForLeaderboard: false,
    params: { inviteeMinMinutes: 10, monthlyCap: 10 },
  } as any;

  /** Partiyani va qulflangan nusxani birga o'rnatadi. */
  function setPending(rows: any[]) {
    pending = rows;
    locked = { ...rows[0], status: InviteStatus.QUALIFIED };
  }

  function invite(over: Record<string, unknown> = {}) {
    return {
      id: 'inv-1',
      inviterId: 'u-1',
      inviteeId: 'u-2',
      status: InviteStatus.JOINED,
      inviteeMinutes: 0,
      flags: [],
      createdAt: new Date('2026-10-01T00:00:00Z'),
      ...over,
    };
  }

  beforeEach(() => {
    minutes = 0;
    sharedDevice = false;
    rewardedThisMonth = 0;

    pending = [];
    em = {
      update: jest.fn(),
      // Mukofot berishdan oldin qator qulf ostida qayta o'qiladi.
      findOne: jest.fn(() => Promise.resolve(locked)),
    };
    invites = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      query: jest.fn((sql: string) =>
        sql.includes('activity_sessions')
          ? Promise.resolve([{ seconds: String(minutes * 60) }])
          : Promise.resolve(sharedDevice ? [1] : []),
      ),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn(() => Promise.resolve(pending)),
        getCount: jest.fn(() => Promise.resolve(rewardedThisMonth)),
      })),
    };
    dataSource = { transaction: jest.fn((run: any) => run(em)) };
    ledger = {
      awardByRule: jest.fn().mockResolvedValue({ awarded: true, amount: 50 }),
      award: jest.fn().mockResolvedValue({ awarded: true, amount: 25 }),
    };
    celebrations = { emit: jest.fn().mockResolvedValue(null) };
    settings = {
      getReferral: jest.fn().mockResolvedValue(DEFAULT_REFERRAL_RULES),
      getInviteRule: jest.fn().mockResolvedValue(rule),
    };
    service = new InviteRewardService(invites, dataSource, ledger, celebrations, settings);
  });

  it("daqiqa yetmasa holat o'zgarmaydi va mukofot berilmaydi", async () => {
    minutes = 4;
    setPending([invite()]);

    const result = await service.processPending();

    expect(result).toEqual({ qualified: 0, rewarded: 0 });
    expect(invites.update).toHaveBeenCalledWith({ id: 'inv-1' }, { inviteeMinutes: 4 });
    expect(ledger.awardByRule).not.toHaveBeenCalled();
  });

  it("shart bajarilsa QUALIFIED bo'ladi va mukofot beriladi", async () => {
    minutes = 12;
    setPending([invite()]);

    const result = await service.processPending();

    expect(result).toEqual({ qualified: 1, rewarded: 1 });
    expect(ledger.awardByRule).toHaveBeenCalledWith(
      rule,
      expect.objectContaining({ userId: 'u-1', idempotencyKey: 'INVITE:u-2' }),
      em,
    );
    expect(em.update).toHaveBeenCalledWith(
      expect.anything(),
      { id: 'inv-1' },
      expect.objectContaining({ status: InviteStatus.REWARDED, rewardAcorns: 50 }),
    );
  });

  it('bir qurilmadagi akkauntga mukofot berilmaydi', async () => {
    minutes = 12;
    sharedDevice = true;
    setPending([invite()]);

    const result = await service.processPending();

    expect(result).toEqual({ qualified: 1, rewarded: 0 });
    expect(ledger.awardByRule).not.toHaveBeenCalled();
    expect(invites.update).toHaveBeenCalledWith({ id: 'inv-1' }, { flags: ['SAME_DEVICE'] });
  });

  it("`sameDeviceBlocks: false` bo'lsa qurilma mosligi to'smaydi", async () => {
    minutes = 12;
    sharedDevice = true;
    settings.getReferral.mockResolvedValue({ ...DEFAULT_REFERRAL_RULES, sameDeviceBlocks: false });
    setPending([invite()]);

    expect((await service.processPending()).rewarded).toBe(1);
  });

  it("oylik limit to'lganda mukofot berilmaydi, signal qo'yiladi", async () => {
    minutes = 12;
    rewardedThisMonth = 10;
    setPending([invite({ status: InviteStatus.QUALIFIED })]);

    const result = await service.processPending();

    expect(result.rewarded).toBe(0);
    expect(invites.update).toHaveBeenCalledWith({ id: 'inv-1' }, { flags: ['MONTHLY_CAP'] });
  });

  it("qoida nofaol bo'lsa shart belgilanadi, lekin yong'oq berilmaydi", async () => {
    minutes = 12;
    settings.getInviteRule.mockResolvedValue({ ...rule, isActive: false });
    setPending([invite()]);

    const result = await service.processPending();

    expect(result).toEqual({ qualified: 1, rewarded: 0 });
    expect(ledger.awardByRule).not.toHaveBeenCalled();
  });

  it("do'st bonusi sozlangan bo'lsa unga ham yoziladi", async () => {
    minutes = 12;
    settings.getReferral.mockResolvedValue({ ...DEFAULT_REFERRAL_RULES, inviteeBonusAcorns: 25 });
    setPending([invite()]);

    await service.processPending();

    expect(ledger.award).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-2',
        amount: 25,
        idempotencyKey: 'INVITE_BONUS:u-2',
        countsForLeaderboard: false,
      }),
      em,
    );
  });

  it("bitta taklifdagi xato qolganlarini to'xtatmaydi", async () => {
    minutes = 12;
    setPending([invite({ id: 'inv-1' }), invite({ id: 'inv-2' })]);
    dataSource.transaction.mockImplementationOnce(() => Promise.reject(new Error('baza')));

    const result = await service.processPending();

    expect(result.rewarded).toBe(1);
  });

  it("orada admin rad etgan bo'lsa yong'oq berilmaydi", async () => {
    minutes = 12;
    setPending([invite({ status: InviteStatus.QUALIFIED })]);
    // Qulf ostida qayta o'qilganda holat allaqachon boshqa.
    locked = { ...locked, status: InviteStatus.REJECTED };

    const result = await service.processPending();

    expect(result.rewarded).toBe(0);
    expect(ledger.awardByRule).not.toHaveBeenCalled();
  });

  it("JOINED → QUALIFIED yangilanishi hech narsani o'zgartirmasa to'xtaydi", async () => {
    minutes = 12;
    setPending([invite()]);
    invites.update.mockResolvedValue({ affected: 0 });

    const result = await service.processPending();

    expect(result).toEqual({ qualified: 0, rewarded: 0 });
    expect(ledger.awardByRule).not.toHaveBeenCalled();
  });

  it('`monthlyCap: 0` cheksizga aylanmaydi — mukofot berilmaydi', async () => {
    minutes = 12;
    settings.getInviteRule.mockResolvedValue({
      ...rule,
      params: { ...rule.params, monthlyCap: 0 },
    });
    setPending([invite({ status: InviteStatus.QUALIFIED })]);

    expect((await service.processPending()).rewarded).toBe(0);
  });

  it('yaroqsiz `monthlyCap` standartga qaytadi, cheksizga emas', async () => {
    minutes = 12;
    rewardedThisMonth = 10;
    settings.getInviteRule.mockResolvedValue({
      ...rule,
      params: { ...rule.params, monthlyCap: -3 },
    });
    setPending([invite({ status: InviteStatus.QUALIFIED })]);

    expect((await service.processPending()).rewarded).toBe(0);
  });
});
