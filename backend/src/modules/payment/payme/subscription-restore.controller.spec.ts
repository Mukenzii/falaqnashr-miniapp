import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { SubscriptionRestoreController } from './subscription-restore.controller';
import { PaymeReconcileService } from './payme-reconcile.service';

describe('SubscriptionRestoreController', () => {
  const restoreUserOrders = jest.fn();
  const listMine = jest.fn();
  let controller: SubscriptionRestoreController;

  beforeEach(() => {
    jest.resetAllMocks();
    controller = new SubscriptionRestoreController(
      { restoreUserOrders } as unknown as PaymeReconcileService,
      { listMine } as unknown as SubscriptionsService,
    );
  });

  it('javob { items, restoredCount } shaklida', async () => {
    restoreUserOrders.mockResolvedValue(1);
    listMine.mockResolvedValue([{ id: 's-1' }]);

    expect(await controller.restore('u1')).toEqual({
      items: [{ id: 's-1' }],
      restoredCount: 1,
    });
    expect(restoreUserOrders).toHaveBeenCalledWith('u1');
    expect(listMine).toHaveBeenCalledWith('u1');
  });

  it("obunalar tiklashdan KEYIN o'qiladi", async () => {
    const order: string[] = [];
    restoreUserOrders.mockImplementation(async () => {
      order.push('restore');
      return 1;
    });
    listMine.mockImplementation(async () => {
      order.push('list');
      return [];
    });

    await controller.restore('u1');

    // Teskari tartibda faollashgan obuna javobga tushmay qolardi.
    expect(order).toEqual(['restore', 'list']);
  });

  it("tiklanadigan narsa bo'lmasa restoredCount 0, ro'yxat baribir qaytadi", async () => {
    restoreUserOrders.mockResolvedValue(0);
    listMine.mockResolvedValue([]);

    expect(await controller.restore('u1')).toEqual({ items: [], restoredCount: 0 });
  });
});
