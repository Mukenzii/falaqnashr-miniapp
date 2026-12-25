import { BadRequestException } from '@nestjs/common';
import { parseSurvey, selectableHeardFrom } from '@modules/settings/survey';
import { validateSetting } from '@modules/settings/settings-invariants';
import { SURVEY_DEFAULT } from '@modules/settings/defaults/survey.defaults';
import { SurveyService } from './survey.service';
import { ageGroupOf, currentYearTashkent, isPlausibleBirthYear } from './survey.rules';
import { Gender } from './gender.enum';

/** Ro'yxatdan keyingi so'rovnoma (B12, taqdimot 3.7). */
describe("So'rovnoma", () => {
  describe('qoidalar', () => {
    it('yil Toshkent bo‘yicha: 31-dekabr 19:00 UTC — yangi yil', () => {
      expect(currentYearTashkent(new Date('2026-12-31T18:59:00Z'))).toBe(2026);
      expect(currentYearTashkent(new Date('2026-12-31T19:00:00Z'))).toBe(2027);
    });

    it('tug‘ilgan yil 5–100 yosh oralig‘ida', () => {
      const now = new Date('2026-06-01T00:00:00Z');
      expect(isPlausibleBirthYear(1998, now)).toBe(true);
      expect(isPlausibleBirthYear(2022, now)).toBe(false);
      expect(isPlausibleBirthYear(1925, now)).toBe(false);
      expect(isPlausibleBirthYear(1998.5, now)).toBe(false);
    });

    it('yosh guruhlari chegaralari', () => {
      expect(ageGroupOf(2009, 2026)).toBe('under18');
      expect(ageGroupOf(2008, 2026)).toBe('18-24');
      expect(ageGroupOf(1992, 2026)).toBe('25-34');
      expect(ageGroupOf(1950, 2026)).toBe('55plus');
      expect(ageGroupOf(null, 2026)).toBe('unknown');
    });
  });

  describe('sozlama', () => {
    it('saqlanmagan yoki buzuq — standart ro‘yxat', () => {
      expect(parseSurvey(null).heardFromOptions).toHaveLength(
        SURVEY_DEFAULT.heardFromOptions.length,
      );
      expect(parseSurvey({ heardFromOptions: [{ code: 'X!' }] }).heardFromOptions).toHaveLength(
        SURVEY_DEFAULT.heardFromOptions.length,
      );
    });

    it('ilovaga faqat faol variantlar, tartib bilan', () => {
      const survey = parseSurvey({
        heardFromOptions: [
          { code: 'bb', label: { uz: 'B' }, sortOrder: 2 },
          { code: 'aa', label: { uz: 'A' }, sortOrder: 1 },
          { code: 'old', label: { uz: 'Eski' }, isActive: false },
        ],
      });
      expect(selectableHeardFrom(survey).map((o) => o.code)).toEqual(['aa', 'bb']);
    });

    it('saqlashda: kod shakli, nom, o‘chirishdan himoya', () => {
      const before = { heardFromOptions: [{ code: 'instagram', label: { uz: 'Instagram' } }] };

      expect(validateSetting('survey', before, before)).toEqual([]);
      expect(
        validateSetting('survey', before, {
          heardFromOptions: [{ code: 'Instagram', label: { uz: 'I' } }],
        }).join(' '),
      ).toContain('"code"');
      expect(
        validateSetting('survey', before, {
          heardFromOptions: [{ code: 'telegram', label: { uz: 'T' } }],
        }).join(' '),
      ).toContain('"instagram" kodi olib tashlangan');
      expect(
        validateSetting('survey', null, { heardFromOptions: [{ code: 'tg', label: {} }] }).join(
          ' ',
        ),
      ).toContain('label.uz');
    });

    it('birinchi saqlash standart variantlarni o‘chira olmaydi', () => {
      // Sozlama saqlanmagan paytda ilova standart kodlarni qabul qiladi —
      // javoblar shu kodlar bilan yozilgan bo'lishi mumkin.
      const onlyInstagram = {
        heardFromOptions: [{ code: 'instagram', label: { uz: 'Instagram' } }],
      };

      expect(validateSetting('survey', null, onlyInstagram).join(' ')).toContain(
        '"friends" kodi olib tashlangan',
      );
      expect(validateSetting('survey', null, SURVEY_DEFAULT)).toEqual([]);
    });
  });

  describe('javob yuborish', () => {
    function build(settings: unknown = null, stored: Record<string, unknown> = {}) {
      const update = jest.fn();
      const user = {
        id: 'u-1',
        regionCode: null,
        heardFrom: null,
        surveyCompletedAt: null,
        ...stored,
      };
      const service = new SurveyService(
        { update } as never,
        { get: async () => settings } as never,
        { findSelectable: async (code: string) => (code === 'UZ-TK' ? { code } : null) } as never,
        { findById: async () => ({ ...user }) } as never,
      );
      return { service, update };
    }

    it('javoblar va `surveyCompletedAt` yoziladi', async () => {
      const { service, update } = build();

      const user = await service.submit('u-1', {
        birthYear: 1998,
        gender: Gender.FEMALE,
        regionCode: 'UZ-TK',
        heardFrom: 'instagram',
      });

      expect(update).toHaveBeenCalledWith(
        { id: 'u-1' },
        expect.objectContaining({
          birthYear: 1998,
          gender: 'FEMALE',
          regionCode: 'UZ-TK',
          heardFrom: 'instagram',
          surveyCompletedAt: expect.any(Date),
        }),
      );
      expect(user.surveyCompletedAt).toBeInstanceOf(Date);
    });

    it('bo‘sh tana — o‘tkazib yuborish: faqat `surveyCompletedAt`', async () => {
      const { service, update } = build();

      await service.submit('u-1', {});

      expect(Object.keys(update.mock.calls[0][1])).toEqual(['surveyCompletedAt']);
    });

    it('ro‘yxatdan chiqarilgan variant — `400`', async () => {
      const { service, update } = build({
        heardFromOptions: [{ code: 'instagram', label: { uz: 'I' }, isActive: false }],
      });

      await expect(service.submit('u-1', { heardFrom: 'instagram' })).rejects.toThrow(
        'survey.unknown_heard_from',
      );
      expect(update).not.toHaveBeenCalled();
    });

    it('`null` — javob bermadi: yiqilmaydi va saqlangan javobni o‘chirmaydi', async () => {
      // Forma to'ldirilmagan savolni `null` bilan yuboradi.
      const { service, update } = build();

      await service.submit('u-1', {
        birthYear: 1998,
        gender: null,
        regionCode: null,
        heardFrom: null,
      });

      expect(update.mock.calls[0][1]).toEqual({
        birthYear: 1998,
        surveyCompletedAt: expect.any(Date),
      });
    });

    it('keyin yashirilgan variant — o‘zining saqlangan javobi qayta yuborilsa o‘tadi', async () => {
      const hidden = {
        heardFromOptions: [{ code: 'tiktok', label: { uz: 'T' }, isActive: false }],
      };
      const { service, update } = build(hidden, { heardFrom: 'tiktok' });

      await service.submit('u-1', { birthYear: 1990, heardFrom: 'tiktok' });

      expect(update).toHaveBeenCalled();
    });

    it('noma‘lum viloyat va mantiqsiz yil — `400`', async () => {
      const { service } = build();

      await expect(service.submit('u-1', { regionCode: 'UZ-XX' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.submit('u-1', { birthYear: 1800 })).rejects.toThrow(
        'survey.invalid_birth_year',
      );
    });
  });
});
