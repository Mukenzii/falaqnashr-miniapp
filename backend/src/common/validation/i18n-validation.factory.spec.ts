import { BadRequestException } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { I18nContext } from 'nestjs-i18n';
import { i18nValidationExceptionFactory } from './i18n-validation.factory';

/** Soddalashtirilgan I18nContext — `validation.*` lug'atidan interpolatsiya. */
function mockI18n(dict: Record<string, string>) {
  return {
    t: (key: string, opts?: { args?: Record<string, string> }) => {
      const tmpl = dict[key];
      if (tmpl === undefined) return key; // topilmasa — kalitning o'zi (nestjs-i18n shunday)
      return tmpl.replace(/\{(\w+)\}/g, (_, k: string) => opts?.args?.[k] ?? '');
    },
  };
}

function messagesOf(ex: BadRequestException): string[] {
  return (ex.getResponse() as { message: string[] }).message;
}

describe('i18nValidationExceptionFactory', () => {
  afterEach(() => jest.restoreAllMocks());

  it('constraintni i18n orqali tarjima qiladi', () => {
    jest
      .spyOn(I18nContext, 'current')
      .mockReturnValue(
        mockI18n({ 'validation.isEmail': "{property} email bo'lishi kerak" }) as never,
      );
    const errors = [
      { property: 'email', constraints: { isEmail: 'email must be an email' } },
    ] as ValidationError[];
    expect(messagesOf(i18nValidationExceptionFactory(errors))).toEqual([
      "email email bo'lishi kerak",
    ]);
  });

  it("ichma-ich (nested) maydon yo'lini quradi", () => {
    jest
      .spyOn(I18nContext, 'current')
      .mockReturnValue(mockI18n({ 'validation.isEnum': '{property} xato' }) as never);
    const errors = [
      {
        property: 'editions',
        children: [
          {
            property: '0',
            children: [{ property: 'format', constraints: { isEnum: 'x' } }],
          },
        ],
      },
    ] as unknown as ValidationError[];
    expect(messagesOf(i18nValidationExceptionFactory(errors))).toEqual(['editions.0.format xato']);
  });

  it("xaritada yo'q constraint → validation.unknown", () => {
    jest
      .spyOn(I18nContext, 'current')
      .mockReturnValue(mockI18n({ 'validation.unknown': '{property} qiymati xato' }) as never);
    const errors = [{ property: 'foo', constraints: { someWeird: 'x' } }] as ValidationError[];
    expect(messagesOf(i18nValidationExceptionFactory(errors))).toEqual(['foo qiymati xato']);
  });

  it('whitelistValidation (ortiqcha maydon) ham tarjima qilinadi', () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(
      mockI18n({
        'validation.whitelistValidation': '{property} ruxsat etilmagan maydon',
      }) as never,
    );
    const errors = [
      { property: 'tab', constraints: { whitelistValidation: 'property tab should not exist' } },
    ] as ValidationError[];
    expect(messagesOf(i18nValidationExceptionFactory(errors))).toEqual([
      'tab ruxsat etilmagan maydon',
    ]);
  });

  it("i18n konteksti yo'q bo'lsa ham inglizcha emas (uz fallback)", () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined as never);
    const errors = [
      { property: 'foo', constraints: { isString: 'foo must be a string' } },
    ] as ValidationError[];
    expect(messagesOf(i18nValidationExceptionFactory(errors))).toEqual(["foo qiymati noto'g'ri"]);
  });
});
