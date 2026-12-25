import { api } from './api';
import { openExternal } from './telegram';

type OrderType = 'book' | 'subscription';

/**
 * Payme payment: opens the checkout page and polls the payment status.
 * Resolves `true` once paid, or `false` after ~5 minutes without payment.
 */
export async function payWithPayme(type: OrderType, orderId: string): Promise<boolean> {
  const { checkoutUrl } = await api<{ checkoutUrl: string }>('/payments/payme/checkout', {
    method: 'POST',
    body: { type, orderId },
  });
  openExternal(checkoutUrl);

  for (let attempt = 0; attempt < 100; attempt++) {
    await new Promise((r) => setTimeout(r, 3000));
    const status = await api<{ isPaid: boolean }>(
      `/payments/payme/orders/${type}/${orderId}/status`,
    ).catch(() => null);
    if (status?.isPaid) return true;
  }
  return false;
}
