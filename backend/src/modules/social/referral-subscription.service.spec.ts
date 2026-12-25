import { ReferralSubscriptionService } from './referral-subscription.service';
import { DEFAULT_REFERRAL_RULES, parseReferralRules } from './referral-settings';
import { InviteFlag } from './invite.enum';

/** Obunaga bog'langan referal dasturi (B11, taqdimot 3.5). */
describe('Referal: 3 kun sinov / 5 do‘st → 90 kun', () => {
  const program = (over = {}) => ({
    ...DEFAULT_REFERRAL_RULES,
    subscriptionProgram: { ...DEFAULT_REFERRAL_RULES.subscriptionProgram, enabled: true, ...over },
  });

  function build(opts: {
    enabled?: boolean;
    accountAgeDays?: number;
    hadSubscription?: boolean;
    deviceHadTrial?: boolean;
    paidFriends?: number;
    rewardsDone?: number;
    noActivePlan?: boolean;
  }) {
    const em = {
      findOne: jest.fn().mockResolvedValue({
        id: 'friend',
        createdAt: new Date(Date.now() - (opts.accountAgeDays ?? 0) * 86_400_000),
      }),
      query: jest.fn(async (sql: string) => {
        if (sql.includes('pg_advisory_xact_lock')) return [];
        if (sql.includes('COUNT(DISTINCT')) return [{ paid: opts.paidFriends ?? 0 }];
        if (sql.includes('FROM devices')) return opts.deviceHadTrial ? [{}] : [];
        if (sql.includes('FROM user_subscriptions')) return opts.hadSubscription ? [{}] : [];
        return [];
      }),
      update: jest.fn(),
      insert: jest.fn(),
      count: jest.fn().mockResolvedValue(opts.rewardsDone ?? 0),
    };
    const dataSource = {
      manager: em,
      query: jest.fn().mockResolvedValue([{ inviterId: 'inviter' }]),
      transaction: jest.fn((fn: (m: unknown) => unknown) => fn(em)),
    };
    const settings = {
      getReferral: jest
        .fn()
        .mockResolvedValue(opts.enabled === false ? DEFAULT_REFERRAL_RULES : program()),
    };
    const subscriptions = {
      hasActivePlan: jest.fn().mockResolvedValue(opts.noActivePlan ? false : true),
      grantReferralDays: jest.fn().mockResolvedValue({
        id: 's-1',
        expiresAt: new Date('2027-01-04'),
      }),
    };
    const notifications = { sendToUser: jest.fn() };
    const service = new ReferralSubscriptionService(
      dataSource as never,
      settings as never,
      subscriptions as never,
      notifications as never,
    );
    return { service, em, subscriptions, notifications };
  }

  describe('do‘stga sinov', () => {
    it('yangi hisob — 3 kunlik TRIAL, taklif qatoriga yoziladi', async () => {
      const { service, em, subscriptions } = build({ accountAgeDays: 1 });

      await expect(service.grantInviteeTrial(em as never, 'inv-1', 'friend', [])).resolves.toEqual({
        days: 3,
        expiresAt: new Date('2027-01-04'),
      });
      expect(subscriptions.grantReferralDays).toHaveBeenCalledWith(
        'friend',
        3,
        'TRIAL',
        'referral_trial',
        em,
      );
      expect(em.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 'inv-1' },
        { trialSubscriptionId: 's-1' },
      );
    });

    it.each([
      ['dastur o‘chiq', { enabled: false }, []],
      ['hisob eski', { accountAgeDays: 30 }, []],
      ['obunasi bo‘lgan', { hadSubscription: true }, []],
      ['qurilmada boshqa hisob sinov olgan', { deviceHadTrial: true }, []],
      ['taklif qilgan bilan bir qurilma', {}, [InviteFlag.SAME_DEVICE]],
      ['qisqa vaqtda ko‘p hisob', {}, [InviteFlag.BURST_SIGNUPS]],
      ['faol tarif yo‘q (taklif baribir qabul qilinadi)', { noActivePlan: true }, []],
    ])('%s — sinov yo‘q', async (_n, opts, flags) => {
      const { service, em, subscriptions } = build(opts);

      await expect(
        service.grantInviteeTrial(em as never, 'inv-1', 'friend', flags as InviteFlag[]),
      ).resolves.toBeNull();
      expect(subscriptions.grantReferralDays).not.toHaveBeenCalled();
    });
  });

  describe('taklif qilganga mukofot', () => {
    it('5 ta pulli do‘st — bitta 90 kunlik REWARD va xabar', async () => {
      const { service, em, subscriptions, notifications } = build({ paidFriends: 5 });

      await expect(service.processDue()).resolves.toBe(1);

      expect(subscriptions.grantReferralDays).toHaveBeenCalledWith(
        'inviter',
        90,
        'REWARD',
        'referral_reward',
        em,
      );
      expect(em.insert).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ inviterId: 'inviter', milestone: 1, paidFriends: 5, days: 90 }),
      );
      expect(notifications.sendToUser).toHaveBeenCalledTimes(1);
    });

    it('10 ta do‘st bir yurishda — baribir bitta mukofot', async () => {
      const { service, em } = build({ paidFriends: 10 });

      await expect(service.processDue()).resolves.toBe(1);
      expect(em.insert).toHaveBeenCalledTimes(1);
    });

    it('mukofot olingan — 11 ta do‘stda ham ikkinchisi yo‘q', async () => {
      const { service, subscriptions } = build({ paidFriends: 11, rewardsDone: 1 });

      await expect(service.processDue()).resolves.toBe(0);
      expect(subscriptions.grantReferralDays).not.toHaveBeenCalled();
    });

    it('bosqich berib bo‘lingan — hech narsa', async () => {
      const { service, subscriptions, notifications } = build({ paidFriends: 9, rewardsDone: 1 });

      await expect(service.processDue()).resolves.toBe(0);
      expect(subscriptions.grantReferralDays).not.toHaveBeenCalled();
      expect(notifications.sendToUser).not.toHaveBeenCalled();
    });

    it('dastur o‘chiq — skaner so‘rov ham yubormaydi', async () => {
      const { service, subscriptions } = build({ enabled: false, paidFriends: 50 });

      await expect(service.processDue()).resolves.toBe(0);
      expect(subscriptions.grantReferralDays).not.toHaveBeenCalled();
    });

    it('hisoblagich: 3 do‘st — 3/5, yakunlanmagan', async () => {
      const { service } = build({ paidFriends: 3 });

      await expect(service.progress('inviter')).resolves.toMatchObject({
        paidFriends: 3,
        progress: 3,
        friendsPerReward: 5,
        rewardsEarned: 0,
        completed: false,
      });
    });

    it('mukofot olingan — 5/5 va `completed`, keyingi do‘stlar sanalmaydi', async () => {
      const { service } = build({ paidFriends: 7, rewardsDone: 1 });

      await expect(service.progress('inviter')).resolves.toMatchObject({
        progress: 5,
        rewardsEarned: 1,
        completed: true,
      });
    });
  });

  describe('sozlama', () => {
    it('standart — o‘chiq, 3 / 7 / 90 / 5', () => {
      expect(parseReferralRules(undefined).subscriptionProgram).toEqual({
        enabled: false,
        inviteeTrialDays: 3,
        inviteeMaxAccountAgeDays: 7,
        inviterRewardDays: 90,
        friendsPerReward: 5,
      });
    });

    it('faqat aniq `true` yoqadi, chegaradan tashqari qiymat standartga tushadi', () => {
      const parsed = parseReferralRules({
        subscriptionProgram: { enabled: 'true', inviterRewardDays: 9999, friendsPerReward: 3 },
      }).subscriptionProgram;

      expect(parsed.enabled).toBe(false);
      expect(parsed.inviterRewardDays).toBe(90);
      expect(parsed.friendsPerReward).toBe(3);
    });
  });
});
