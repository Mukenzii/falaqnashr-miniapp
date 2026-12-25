import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockPaymentProvider } from './mock-payment.provider';
import { DisabledPaymentProvider } from './disabled-payment.provider';
import { PAYMENT_PROVIDER, PaymentProvider } from './payment-provider.interface';

/** Mock to'lov ruxsat etilgan yagona muhitlar. Boshqa hamma narsa — o'chiq. */
const MOCK_ALLOWED_ENVS = ['development', 'test'];

/**
 * Muhitga qarab provayder tanlaydi. Alohida eksport — tanlov mantig'i
 * modul e'lonining ichida ko'milib qolmasin va test bilan qotirilsin.
 *
 * Shart "ruxsat berish" tomonidan yozilgan (`!== 'production'` emas): aks
 * holda `NODE_ENV` berilmasa yoki noto'g'ri bo'lsa prodda mock to'lov
 * jimgina yonib ketardi. Mock yoqilganda ogohlantirish loglanadi — agar u
 * haqiqiy serverda paydo bo'lsa, loglardan darhol ko'rinsin.
 */
export function createPaymentProvider(config: ConfigService): PaymentProvider {
  const env = config.get<string>('app.env') ?? '';
  if (!MOCK_ALLOWED_ENVS.includes(env)) {
    return new DisabledPaymentProvider();
  }
  new Logger('PaymentModule').warn(
    `Mock to'lov provayderi yoqildi (NODE_ENV=${env}) — har qanday to'lov ` +
      "muvaffaqiyatli hisoblanadi. Haqiqiy serverda bu xabar KO'RINMASLIGI kerak.",
  );
  return new MockPaymentProvider();
}

/**
 * To'lov provayderi. Purchase va subscription modullari `PAYMENT_PROVIDER`
 * tokeni orqali oladi.
 *
 * Productionda **ataylab o'chirilgan**: amaldagi implementatsiya mock bo'lib,
 * u har doim muvaffaqiyat qaytaradi — prodda ulanib tursa tekin obuna va
 * tekin kitob degani bo'lardi. Haqiqiy to'lov Payme Merchant API orqali
 * ketadi va bu interfeysdan foydalanmaydi. Octobank qo'shilganda uning
 * provayderi shu tokenga ulanadi.
 */
@Global()
@Module({
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService],
      useFactory: createPaymentProvider,
    },
  ],
  exports: [PAYMENT_PROVIDER],
})
export class PaymentModule {}
