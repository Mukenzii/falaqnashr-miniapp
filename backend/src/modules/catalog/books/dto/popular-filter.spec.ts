import { ArgumentMetadata, ValidationPipe } from '@nestjs/common';
import { PopularFilterDto } from './popular-filter.dto';
import { PopularPeriod } from '../book-sort.enum';

/**
 * `GET /books/popular` parametrlari **haqiqiy `ValidationPipe`**
 * orqali (saralash hisoboti 2026-11-06 §2–3).
 *
 * Nega soxta pipe emas: bu DTO uchta alohida `@Query('x')`
 * parametri o'rniga yozilgan va xulqning ikki muhim qismi aynan
 * pipe sozlamalaridan kelib chiqadi — `forbidNonWhitelisted`
 * (ro'yxatda yo'q parametr 400 beradi) va `@Transform` ning
 * `@IsEnum` dan oldin ishlashi. Ikkisini ham DTO'ning o'zini
 * `new` qilib tekshirib bo'lmaydi.
 *
 * Sozlamalar `app.module.ts` dagi global pipe bilan **bir xil**
 * bo'lishi shart, aks holda test boshqa narsani o'lchardi.
 */
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const meta: ArgumentMetadata = { type: 'query', metatype: PopularFilterDto };

const parse = (query: Record<string, unknown>): Promise<PopularFilterDto> =>
  pipe.transform(query, meta) as Promise<PopularFilterDto>;

describe('PopularFilterDto', () => {
  describe('`limit` — 400 emas, qirqiladi', () => {
    /**
     * Qiymat **admin sozlamasidan** kelishi mumkin:
     * `homeSections` JSON'idagi `limit` hech qayerda 50 ga
     * solishtirilmaydi. Admin 60 yozsa bosh sahifaning butun
     * "Eng ko'p tinglangan" javoni 400 bo'lib qolardi — klient
     * xatosi bo'lmasa ham. Ilgari bu parametr
     * `BooksController.parseLimit` orqali o'tardi va qirqilardi.
     */
    it.each([
      ['60', 50],
      ['100', 50],
      ['25', 25],
      ['0', 10],
      ['', 10],
      ['abc', 10],
      ['-5', 10],
      [undefined, 10],
    ])('limit=%s → %s', async (input, expected) => {
      const dto = await parse(input === undefined ? {} : { limit: input });

      expect(dto.effectiveLimit).toBe(expected);
    });
  });

  describe('`period` — eski nomlar ham ishlaydi', () => {
    it.each([
      ['week', PopularPeriod.WEEK],
      ['month', PopularPeriod.MONTH],
      ['quarter', PopularPeriod.QUARTER],
      ['7d', PopularPeriod.WEEK],
      ['all', PopularPeriod.ALL],
    ])('period=%s → %s', async (input, expected) => {
      const dto = await parse({ period: input });

      expect(dto.effectivePeriod).toBe(expected);
    });

    it('berilmasa standart — 30d', async () => {
      const dto = await parse({});

      expect(dto.effectivePeriod).toBe(PopularPeriod.MONTH);
    });

    /**
     * Tanimagan qiymat **400**, jimgina standart tartib emas:
     * aks holda xato yozilgan parametr ilovaga "ishlayapti" deb
     * ko'rinardi.
     */
    it('tanimagan qiymat 400 beradi', async () => {
      await expect(parse({ period: 'yesterday' })).rejects.toThrow();
    });
  });

  /**
   * **`?lang=` qabul qilinishi shart.** Til `QueryResolver(['lang'])`
   * orqali keladi va i18n qatlami o'qiydi, lekin
   * `forbidNonWhitelisted` tufayli DTO'da e'lon qilinmagan
   * parametr 400 beradi. Maydon bo'lmasa
   * `GET /books/popular?lang=ru` ishlamay qolardi — ilgari bu
   * endpoint har qanday qo'shimcha parametrni e'tiborsiz
   * qoldirardi.
   */
  it('`lang` 400 bermaydi', async () => {
    const dto = await parse({ lang: 'ru', limit: '5' });

    expect(dto.effectiveLimit).toBe(5);
  });

  it('ro‘yxatda yo‘q parametr esa 400 beradi', async () => {
    await expect(parse({ sortBy: 'price' })).rejects.toThrow();
  });

  it.each([
    ['categoryId', { categoryId: 'not-a-uuid' }],
    ['maxDurationSeconds', { maxDurationSeconds: '400000' }],
    ['format', { format: 'VIDEO' }],
  ])('%s xato bo‘lsa 400', async (_name, query) => {
    await expect(parse(query)).rejects.toThrow();
  });
});
