import { randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ChargeRequest, ChargeResult, PaymentProvider } from './payment-provider.interface';

/**
 * Soxta to'lov provayderi — har doim muvaffaqiyat qaytaradi. To'lov zanjirini
 * (Purchase/Subscription PENDING → PAID/ACTIVE) uchma-uch sinash uchun. Real
 * Octobank integratsiyasi shu interfeysni almashtiradi.
 */
@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  private readonly logger = new Logger(MockPaymentProvider.name);

  charge(req: ChargeRequest): Promise<ChargeResult> {
    const txnId = `mock_${randomUUID()}`;
    this.logger.log(
      `MOCK to'lov: user=${req.userId} summa=${req.amount} (${req.description}) → ${txnId}`,
    );
    return Promise.resolve({ success: true, txnId });
  }
}
