import { Logger } from '@nestjs/common';
import { SettingsService } from '@modules/settings/settings.service';
import {
  DEFAULT_COMPLETION_PERCENT,
  DEFAULT_MAX_CLOCK_SKEW_MIN,
  ProgressRules,
} from './progress-rules';

describe('ProgressRules', () => {
  let warn: jest.SpyInstance;

  const rulesWith = (stored: Record<string, unknown>) =>
    new ProgressRules({
      get: async (key: string) => stored[key] ?? null,
    } as unknown as SettingsService);

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => warn.mockRestore());

  /** `earnRules` prodda **massiv** bo'lib saqlanadi (D1). */
  const earnRulesArray = (threshold: unknown) => [
    { code: 'DAILY_GOAL', params: { acorns: 10 } },
    { code: 'BOOK_FINISHED', params: { thresholdPercent: threshold } },
  ];

  describe('completionPercent', () => {
    // Code review (2026-10-24): bu map shaklida o'qilardi, ya'ni chegara
    // hech qachon sozlamadan olinmas, jimgina 95 bo'lib qolardi.
    it('massivdagi BOOK_FINISHED qoidasidan oladi (D1)', async () => {
      const rules = rulesWith({ earnRules: earnRulesArray(98) });

      expect(await rules.completionPercent()).toBe(98);
    });

    it('map shakli ham qabul qilinadi (zaxira)', async () => {
      const rules = rulesWith({
        earnRules: { BOOK_FINISHED: { params: { thresholdPercent: 90 } } },
      });

      expect(await rules.completionPercent()).toBe(90);
    });

    it("massivda BOOK_FINISHED bo'lmasa standart", async () => {
      const rules = rulesWith({ earnRules: [{ code: 'DAILY_GOAL', params: {} }] });

      expect(await rules.completionPercent()).toBe(DEFAULT_COMPLETION_PERCENT);
    });

    it("kalit saqlanmagan bo'lsa standart", async () => {
      expect(await rulesWith({}).completionPercent()).toBe(DEFAULT_COMPLETION_PERCENT);
    });

    // `finishedAt` tozalanmaydigan maydon — buzuq sozlama tufayli kitobni
    // xato "tugatildi" qilib qo'yish mumkin emas.
    it.each([
      ['nol', 0],
      ['manfiy', -10],
      ['100 dan katta', 150],
      ['matn', '95'],
      ['null', null],
    ])('yaroqsiz qiymat (%s) standartga qaytadi', async (_name, value) => {
      const rules = rulesWith({ earnRules: earnRulesArray(value) });

      expect(await rules.completionPercent()).toBe(DEFAULT_COMPLETION_PERCENT);
    });

    it('yaroqsiz qiymat haqida ogohlantiradi', async () => {
      await rulesWith({ earnRules: earnRulesArray(500) }).completionPercent();

      expect(warn).toHaveBeenCalled();
    });

    it('saqlanmagan kalit uchun ogohlantirilmaydi (bu normal holat)', async () => {
      await rulesWith({}).completionPercent();

      expect(warn).not.toHaveBeenCalled();
    });
  });

  describe('kesh', () => {
    // Progress yozuvi — eng tez-tez chaqiriladigan endpoint; har yozuvda
    // sozlama jadvaliga borish so'rovlar sonini ikki baravar oshirardi.
    it("takroriy chaqiruvda sozlama qayta o'qilmaydi", async () => {
      const get = jest.fn(async () => earnRulesArray(97));
      const rules = new ProgressRules({ get } as unknown as SettingsService);

      expect(await rules.completionPercent()).toBe(97);
      expect(await rules.completionPercent()).toBe(97);
      expect(get).toHaveBeenCalledTimes(1);
    });

    it('har kalit alohida keshlanadi', async () => {
      const get = jest.fn(async (key: string) =>
        key === 'earnRules' ? earnRulesArray(97) : { maxClientClockSkewMin: 11 },
      );
      const rules = new ProgressRules({ get } as unknown as SettingsService);

      expect(await rules.completionPercent()).toBe(97);
      expect(await rules.maxClockSkewMinutes()).toBe(11);
      expect(get).toHaveBeenCalledTimes(2);
    });
  });

  describe('maxClockSkewMinutes', () => {
    it('sozlamadagi qiymatni oladi', async () => {
      expect(
        await rulesWith({ antiCheat: { maxClientClockSkewMin: 15 } }).maxClockSkewMinutes(),
      ).toBe(15);
    });

    it('nol ruxsat etiladi (qurilma vaqtiga umuman ishonmaslik)', async () => {
      expect(
        await rulesWith({ antiCheat: { maxClientClockSkewMin: 0 } }).maxClockSkewMinutes(),
      ).toBe(0);
    });

    it('standart 5 daqiqa', async () => {
      expect(await rulesWith({}).maxClockSkewMinutes()).toBe(DEFAULT_MAX_CLOCK_SKEW_MIN);
    });

    it('60 dan katta qiymat rad etiladi', async () => {
      expect(
        await rulesWith({ antiCheat: { maxClientClockSkewMin: 600 } }).maxClockSkewMinutes(),
      ).toBe(DEFAULT_MAX_CLOCK_SKEW_MIN);
    });
  });
});
