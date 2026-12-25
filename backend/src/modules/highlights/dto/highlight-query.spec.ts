import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { BookHighlightsQueryDto, MyHighlightsQueryDto } from './highlight.dto';

/**
 * `app.module.ts` dagi `ValidationPipe` bilan **bir xil**
 * sozlamalar. Aynan shu yerda xato bo'lgan: `enableImplicitConversion`
 * yoqilgani uchun e'lon qilingan `boolean` turi `'false'` ni
 * `Boolean('false') === true` ga aylantirardi va `?hasNote=false`
 * filtrni **yoqib** yuborardi (jonli serverda topilgan).
 */
const PIPE_OPTIONS = { enableImplicitConversion: true };

type QueryDto = BookHighlightsQueryDto | MyHighlightsQueryDto;
type QueryDtoClass = new () => QueryDto;

const DTOS: readonly [string, QueryDtoClass][] = [
  ['BookHighlightsQueryDto', BookHighlightsQueryDto],
  ['MyHighlightsQueryDto', MyHighlightsQueryDto],
];

describe('iqtibos so‘rov DTO lari', () => {
  describe.each(DTOS)('%s', (_name, Dto) => {
    const parse = (value: unknown): boolean | undefined =>
      plainToInstance(Dto, { hasNote: value }, PIPE_OPTIONS).hasNote;

    it("`'true'` → true", () => {
      expect(parse('true')).toBe(true);
    });

    it("`'false'` → **false** (implicit conversion'ga qaramay)", () => {
      expect(parse('false')).toBe(false);
    });

    it('haqiqiy boolean qiymatlar o‘z holida', () => {
      expect(parse(true)).toBe(true);
      expect(parse(false)).toBe(false);
    });

    it("noma'lum qiymat — `undefined` (maydon berilmagan hisoblanadi)", () => {
      expect(parse('hmm')).toBeUndefined();
      expect(parse('1')).toBeUndefined();
    });

    it('berilmasa — `undefined`', () => {
      expect(plainToInstance(Dto, {}, PIPE_OPTIONS).hasNote).toBeUndefined();
    });
  });
});
