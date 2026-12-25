import { Job } from 'bullmq';
import { TelegramAlertService } from '@common/telegram';
import { SmsProvider } from './sms.provider';
import { SmsProcessor } from './sms.processor';
import { SmsBalanceService } from './sms-balance.service';
import { SmsSendError } from './sms-send.error';
import { SEND_SMS_JOB, SMS_BALANCE_JOB, SmsJobData } from './sms.constants';

describe('SmsProcessor — nosozlik ogohlantirishi', () => {
  const alert = jest.fn();
  const telegram = { alert } as unknown as TelegramAlertService;
  const check = jest.fn();
  const processor = new SmsProcessor({ send: jest.fn() } as unknown as SmsProvider, telegram, {
    check,
  } as unknown as SmsBalanceService);

  const job = (attemptsMade: number, attempts = 4, name: string = SEND_SMS_JOB) =>
    ({
      name,
      data: { phone: '+998901234567', message: 'kod' } as SmsJobData,
      opts: { attempts },
      attemptsMade,
    }) as unknown as Job<SmsJobData>;

  const linesOf = () => (alert.mock.calls[0][2] as string[]).join(' ');

  beforeEach(() => jest.clearAllMocks());

  it('oraliq urinishda xabar yubormaydi', () => {
    processor.onFailed(job(1), new SmsSendError('Please, fill the balance', 400));
    processor.onFailed(job(3), new SmsSendError('Please, fill the balance', 400));

    expect(alert).not.toHaveBeenCalled();
  });

  it('barcha urinishlar tugagach provayder sababi bilan xabar yuboradi', () => {
    processor.onFailed(job(4), new SmsSendError('Please, fill the balance', 400));

    expect(alert).toHaveBeenCalledTimes(1);
    const [key, title] = alert.mock.calls[0];
    expect(key).toBe('sms-failed');
    expect(title).toContain('SMS');
    expect(linesOf()).toContain('+998901234567');
    expect(linesOf()).toContain('Please, fill the balance');
  });

  it("sabab bo'lmasa xato matnini ko'rsatadi", () => {
    processor.onFailed(job(4), new Error('auth.sms_send_failed'));

    expect(linesOf()).toContain('auth.sms_send_failed');
  });

  it('kod-span buzadigan belgilarni tozalaydi (Markdown yiqilmasin)', () => {
    processor.onFailed(job(4), new SmsSendError('<html>\r\n<title>502 `Bad` Gateway'));

    const lines = linesOf();
    expect(lines).toContain('<html> <title>502 Bad Gateway');
    expect(lines).not.toMatch(/[\r\n\t]/);
    // Sababning o'zi bitta kod-span ichida: ochilish + yopilish = 2 ta.
    expect(lines.match(/`/g)).toHaveLength(4); // + "EskizSms" izohidagi span
  });

  it('uzun raqamlarni maskalaydi (OTP kodi guruhga tushmasin)', () => {
    processor.onFailed(job(4), new SmsSendError('message: Falaq kodingiz: 48213'));

    const lines = linesOf();
    expect(lines).toContain('Falaq kodingiz: ****');
    expect(lines).not.toContain('48213');
    // Telefon raqami alohida qatorda — u maskalanmaydi.
    expect(lines).toContain('+998901234567');
  });

  it('sababni 200 belgiga kesadi (Telegram chegarasi)', () => {
    processor.onFailed(job(4), new SmsSendError('x'.repeat(500)));

    expect(linesOf()).toContain(`*Sabab:* \`${'x'.repeat(200)}\``);
  });

  it("sabab bo'm-bo'sh bo'lsa ham bo'sh kod-span qolmaydi", () => {
    processor.onFailed(job(4), new Error(''));

    expect(linesOf()).toContain('sabab aytilmadi');
  });

  it('balans ishi butunlay yiqilsa alohida ogohlantiradi', () => {
    processor.onFailed(job(2, 2, SMS_BALANCE_JOB), new Error('get-limit 403'));

    expect(alert).toHaveBeenCalledTimes(1);
    const [key, , lines] = alert.mock.calls[0];
    expect(key).toBe('sms-balance-check-failed');
    expect((lines as string[]).join(' ')).toContain('get-limit 403');
  });

  it('balans ishining oraliq urinishida xabar yubormaydi', () => {
    processor.onFailed(job(1, 2, SMS_BALANCE_JOB), new Error('get-limit 403'));

    expect(alert).not.toHaveBeenCalled();
  });

  it("noma'lum ish uchun xabar yubormaydi", () => {
    processor.onFailed(job(1, 1, 'boshqa-ish'), new Error('x'));

    expect(alert).not.toHaveBeenCalled();
  });

  it("job bo'lmasa yiqilmaydi", () => {
    expect(() => processor.onFailed(undefined, new Error('x'))).not.toThrow();
    expect(alert).not.toHaveBeenCalled();
  });
});
