import 'reflect-metadata';
import { plainToInstance, Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { parseQueryBool } from './query-bool';

/** `app.module.ts` dagi `ValidationPipe` bilan bir xil sozlama. */
const PIPE_OPTIONS = { enableImplicitConversion: true };

class SampleQueryDto {
  @IsOptional()
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  flag?: boolean;
}

/** Xato naqsh — regressiya uchun qoldirilgan. */
class BrokenQueryDto {
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  flag?: boolean;
}

describe('parseQueryBool', () => {
  it.each([
    ['true', true],
    [true, true],
    ['false', false],
    [false, false],
  ])('%p → %p', (raw, expected) => {
    expect(parseQueryBool(raw)).toBe(expected);
  });

  it.each(['hmm', '1', '0', '', null, undefined, 0, 1])("noma'lum qiymat %p → undefined", (raw) => {
    expect(parseQueryBool(raw)).toBeUndefined();
  });
});

describe('`enableImplicitConversion` bilan birga', () => {
  const parse = (raw: unknown) => plainToInstance(SampleQueryDto, { flag: raw }, PIPE_OPTIONS).flag;

  it("`'false'` → false", () => {
    expect(parse('false')).toBe(false);
  });

  it("`'true'` → true", () => {
    expect(parse('true')).toBe(true);
  });

  /**
   * Xatoning o'zi shu yerda mahkamlanadi: `value` ga qaraydigan
   * naqsh `'false'` ni **`true`** ga aylantiradi, chunki implicit
   * conversion e'lon qilingan `boolean` turi bo'yicha qiymatni
   * `@Transform` dan oldin o'giradi (`Boolean('false') === true`).
   * Shu sababli loyihada `obj[key]` naqshi ishlatiladi.
   */
  it('`value` ga qaraydigan naqsh haqiqatan buzuq (dalil)', () => {
    expect(plainToInstance(BrokenQueryDto, { flag: 'false' }, PIPE_OPTIONS).flag).toBe(true);
  });
});
