import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ChargeRequest, ChargeResult, PaymentProvider } from './payment-provider.interface';

/**
 * Productionda `PAYMENT_PROVIDER` o'rnini egallaydi va har qanday to'lovni rad
 * etadi.
 *
 * Sabab: yagona amaldagi implementatsiya `MockPaymentProvider` bo'lib, u har
 * doim muvaffaqiyat qaytaradi. U productionga ulangani uchun `charge()` ga
 * olib boradigan **har qanday** marshrut tekin obuna/kitob degani edi.
 * Marshrutlarning o'zi ham yopilgan (`NonProductionGuard`), bu esa ikkinchi
 * qatlam: kelajakda yangi chaqiruvchi qo'shilsa ham tekin o'tmaydi.
 *
 * Haqiqiy to'lov Payme Merchant API orqali ketadi va bu interfeysdan
 * foydalanmaydi (`payme-merchant.service.ts`). Octobank qo'shilganda uning
 * provayderi shu tokenga ulanadi va bu klass o'rnini bo'shatadi.
 */
@Injectable()
export class DisabledPaymentProvider implements PaymentProvider {
  private readonly logger = new Logger(DisabledPaymentProvider.name);

  charge(req: ChargeRequest): Promise<ChargeResult> {
    this.logger.error(
      `Productionda ichki to'lov provayderi chaqirildi va rad etildi: ` +
        `user=${req.userId} summa=${req.amount} (${req.description})`,
    );
    throw new ServiceUnavailableException('payment.provider_disabled');
  }
}
