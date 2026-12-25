import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminInvitesService } from './admin-invites.service';
import { InviteStatus } from './invite.enum';

describe('AdminInvitesService', () => {
  let invites: any;
  let dataSource: any;
  let ledger: any;
  let state: any;
  let audit: any;
  let service: AdminInvitesService;
  let em: any;

  function invite(over: Record<string, unknown> = {}) {
    return {
      id: 'inv-1',
      code: 'ARJ7K2',
      inviterId: 'u-1',
      inviteeId: 'u-2',
      status: InviteStatus.REWARDED,
      inviteeMinutes: 12,
      rewardAcorns: 50,
      inviteeBonusAcorns: null,
      flags: ['SAME_DEVICE'],
      reason: null,
      createdAt: new Date(),
      qualifiedAt: new Date(),
      rewardedAt: new Date(),
      rejectedAt: null,
      ...over,
    };
  }

  let subscriptions: any;
  beforeEach(() => {
    em = { update: jest.fn() };
    invites = { findOne: jest.fn(), createQueryBuilder: jest.fn() };
    dataSource = { transaction: jest.fn((run: any) => run(em)) };
    ledger = { award: jest.fn().mockResolvedValue({ awarded: true, amount: 0 }) };
    state = { lock: jest.fn().mockResolvedValue({ acornsTotal: 500 }) };
    audit = { record: jest.fn() };
    subscriptions = { revokeGiftedPlan: jest.fn() };
    service = new AdminInvitesService(invites, dataSource, ledger, state, audit, subscriptions);
  });

  it('topilmagan taklif — 404', async () => {
    invites.findOne.mockResolvedValue(null);
    await expect(service.reject('inv-1', 'adm', 'sabab')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allaqachon rad etilgan taklif — 400', async () => {
    invites.findOne.mockResolvedValue(invite({ status: InviteStatus.REJECTED }));
    await expect(service.reject('inv-1', 'adm', 'sabab')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("mukofot berilgan bo'lsa teskari yozuv yoziladi", async () => {
    invites.findOne.mockResolvedValue(invite());

    const result = await service.reject('inv-1', 'adm', "O'z-o'zini taklif qilish");

    expect(ledger.award).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-1',
        amount: -50,
        idempotencyKey: 'INVITE_REVERSAL:inv-1',
        countsForLeaderboard: false,
      }),
      em,
    );
    expect(result.status).toBe(InviteStatus.REJECTED);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'INVITE_REJECT', entityId: 'inv-1' }),
    );
  });

  it('balans yetmasa qolganigacha qaytariladi, manfiyga tushmaydi', async () => {
    invites.findOne.mockResolvedValue(invite());
    state.lock.mockResolvedValue({ acornsTotal: 20 });

    await service.reject('inv-1', 'adm', 'sabab');

    expect(ledger.award).toHaveBeenCalledWith(expect.objectContaining({ amount: -20 }), em);
  });

  it("balans nol bo'lsa umuman yozuv yozilmaydi", async () => {
    invites.findOne.mockResolvedValue(invite());
    state.lock.mockResolvedValue({ acornsTotal: 0 });

    await service.reject('inv-1', 'adm', 'sabab');

    expect(ledger.award).not.toHaveBeenCalled();
  });

  it('mukofot berilmagan taklifda ledgerga tegilmaydi', async () => {
    invites.findOne.mockResolvedValue(
      invite({ status: InviteStatus.QUALIFIED, rewardAcorns: null }),
    );

    await service.reject('inv-1', 'adm', 'sabab');

    expect(ledger.award).not.toHaveBeenCalled();
    expect(em.update).toHaveBeenCalled();
  });

  it("do'st bonusi ham qaytariladi", async () => {
    invites.findOne.mockResolvedValue(invite({ inviteeBonusAcorns: 25 }));

    await service.reject('inv-1', 'adm', 'sabab');

    expect(ledger.award).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u-2', amount: -25 }),
      em,
    );
  });

  it('B11: rad etilganda do‘stning referal sinovi ham to‘xtatiladi', async () => {
    invites.findOne.mockResolvedValue(invite({ trialSubscriptionId: 's-trial' } as never));

    await service.reject('inv-1', 'adm', 'soxta hisob');

    expect(subscriptions.revokeGiftedPlan).toHaveBeenCalledWith('s-trial', em);
  });

  it("signal nomi va darajasi qo'shiladi", async () => {
    invites.findOne.mockResolvedValue(invite({ status: InviteStatus.QUALIFIED }));

    const result = await service.reject('inv-1', 'adm', 'sabab');

    expect(result.flags).toEqual([
      {
        code: 'SAME_DEVICE',
        label: 'Taklif qiluvchi bilan bir qurilma',
        severity: 'HIGH',
        kind: 'SIGNAL',
      },
    ]);
  });
});
