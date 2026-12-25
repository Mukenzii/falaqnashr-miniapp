import { envValidationSchema } from './env.validation';

/**
 * `OTP_LENGTH` — prodda **5 xona** (mahsulot qarori, 2026-11-05).
 *
 * Nega test: do'kondagi eski ilova versiyalari faqat 5 katak
 * chizadi. Prodda 6 ga o'tilsa, o'sha versiyadagi **hamma**
 * foydalanuvchi (12 000+) tizimga kira olmaydi — kodni to'liq
 * kiritishning iloji yo'q. Uzunlik majburiy yangilanish bilan
 * birga o'zgarsin, shuning uchun xato konfiguratsiya ilovani
 * ko'tarilishiga **yo'l qo'ymasin** (fail-fast, `OTP_DEMO_MODE`
 * bilan bir xil naqsh).
 */
describe('OTP_LENGTH', () => {
  const base = {
    DB_HOST: 'localhost',
    DB_USERNAME: 'postgres',
    DB_PASSWORD: 'x',
    DB_NAME: 'falaq',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
  };

  const prod = {
    ...base,
    NODE_ENV: 'production',
    ESKIZ_EMAIL: 'a@b.uz',
    ESKIZ_PASSWORD: 'x'.repeat(8),
    // Productionda majburiy bo'lgan qolgan kalitlar — testning
    // mavzusi `OTP_LENGTH`, boshqa talab yo'lni to'smasin.
    CONTENT_MASTER_KEK: Buffer.alloc(32, 7).toString('base64'),
  };

  it("berilmasa 5 bo'ladi", () => {
    const { error, value } = envValidationSchema.validate(base, { allowUnknown: true });
    expect(error).toBeUndefined();
    expect(value.OTP_LENGTH).toBe(5);
  });

  it('productionda 6 qabul qilinmaydi', () => {
    const { error } = envValidationSchema.validate(
      { ...prod, OTP_LENGTH: 6 },
      { allowUnknown: true, abortEarly: false },
    );
    expect(error?.message).toContain('OTP_LENGTH');
  });

  it('productionda 5 qabul qilinadi', () => {
    // Productionda boshqa kalitlar ham majburiy (Payme, R2, FCM…) —
    // testning mavzusi faqat `OTP_LENGTH`, shuning uchun xato
    // **shu kalit haqida emasligi** tekshiriladi.
    const { error } = envValidationSchema.validate(
      { ...prod, OTP_LENGTH: 5 },
      { allowUnknown: true, abortEarly: false },
    );
    expect(error?.message ?? '').not.toContain('OTP_LENGTH');
  });

  it('dev/stagingda 6 ham mumkin', () => {
    const { error, value } = envValidationSchema.validate(
      { ...base, NODE_ENV: 'development', OTP_LENGTH: 6 },
      { allowUnknown: true },
    );
    expect(error).toBeUndefined();
    expect(value.OTP_LENGTH).toBe(6);
  });
});
