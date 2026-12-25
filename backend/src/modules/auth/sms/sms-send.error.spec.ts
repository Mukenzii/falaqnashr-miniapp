import { SmsSendError, errorReason } from './sms-send.error';

describe('errorReason', () => {
  it('provayder sababini oladi, i18n kalitini emas', () => {
    const error = new SmsSendError('Please, fill the balance', 400);

    expect(error.message).toBe('auth.sms_send_failed');
    expect(errorReason(error)).toBe('Please, fill the balance');
  });

  it("sabab bo'lmasa xato matniga tushadi", () => {
    expect(errorReason(new Error('timeout'))).toBe('timeout');
  });

  it('undici `fetch failed` ichidagi haqiqiy sababni chiqaradi', () => {
    // `fetch` ulanish xatosida aynan shunday beradi: sabab `cause` da.
    const error = new TypeError('fetch failed', {
      cause: Object.assign(new Error('connect ECONNREFUSED 1.2.3.4:443'), {
        code: 'ECONNREFUSED',
      }),
    });

    expect(errorReason(error)).toBe('fetch failed: ECONNREFUSED');
  });

  it("`code` bo'lmasa `cause` matnini oladi", () => {
    const error = new Error('fetch failed', { cause: new Error('other side closed') });

    expect(errorReason(error)).toBe('fetch failed: other side closed');
  });

  it("`cause` allaqachon xabarda bo'lsa takrorlanmaydi", () => {
    const error = new Error('ENOTFOUND notify.eskiz.uz', { cause: { code: 'ENOTFOUND' } });

    expect(errorReason(error)).toBe('ENOTFOUND notify.eskiz.uz');
  });

  it("bo'sh sabab hisobga olinmaydi", () => {
    expect(errorReason(new SmsSendError('   '))).toBe('auth.sms_send_failed');
  });

  it("xato bo'lmagan qiymatni ham ko'taradi", () => {
    expect(errorReason('yiqildi')).toBe('yiqildi');
    expect(errorReason(undefined)).toBe('sabab aytilmadi');
    expect(errorReason(new Error(''))).toBe('sabab aytilmadi');
  });
});
