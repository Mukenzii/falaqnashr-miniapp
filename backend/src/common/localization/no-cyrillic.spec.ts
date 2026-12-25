import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateBookDto } from '@modules/catalog/books/dto/create-book.dto';
import { CONTENT_LOCALES } from './content-locale';
import { LocalizedTextDto } from './localized-text.dto';
import { LocalizedTextMax } from './localized-text-max';
import { hasCyrillic } from './no-cyrillic.validator';

/** Xato xabari kaliti shu nomdan quriladi: `validation.<nom>`. */
const CONSTRAINT = 'isLatinScript';

/**
 * `uz` maydonida kirill harfi bo'lmasligi (mobil javobi
 * 2026-11-07 §3; hisobot 2026-11-05 §1.3 — banner `subtitle.uz`
 * da kirill matn chiqqan).
 *
 * Tekshiruv **haqiqiy `ValidationPipe`** orqali: `LocalizedTextMax`
 * dekoratorlarni **dinamik** qo'llaydi, ya'ni ularning
 * biriktirilgani faqat validatsiya ishga tushganda bilinadi —
 * DTO'ni `new` qilib tekshirish buni ushlamaydi.
 */
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const check = (metatype: unknown, value: unknown): Promise<unknown> =>
  pipe.transform(value, { type: 'body', metatype: metatype as never });

describe('hasCyrillic', () => {
  it.each([
    ["O'tkan kunlar", false],
    ['Falaq Pro', false],
    ['iOS 18', false],
    ['', false],
    ['Ўткан кунлар', true],
    // Aralash yozuv ham ushlanadi: aynan shunday xatolar
    // kod izohlarida ham uchragan (`sharhли`).
    ["O'tkan кунлар", true],
    // O'zbek kirilliga xos harflar asosiy blokda.
    ['ҳқғў', true],
  ])('%s → %s', (value, expected) => {
    expect(hasCyrillic(value as string)).toBe(expected);
  });
});

describe('LocalizedTextDto', () => {
  it('lotin matn o‘tadi', async () => {
    await expect(check(LocalizedTextDto, { uz: "O'tkan kunlar" })).resolves.toBeDefined();
  });

  it('`uz` da kirill bo‘lsa 400', async () => {
    await expect(check(LocalizedTextDto, { uz: 'Ўткан кунлар' })).rejects.toThrow();
  });

  /**
   * **Teskari tekshiruv ataylab yo'q.** Kirill maydonida lotin
   * harfi bo'lishi xato emas: brend, nom yoki tirnoqqa olingan
   * atama kirill matnda ham lotin yozuvida qoladi.
   */
  it('`uz-Cyrl` da lotin bo‘lsa xato emas', async () => {
    await expect(
      check(LocalizedTextDto, { uz: 'Falaq Pro tarifi', 'uz-Cyrl': 'Falaq Pro тарифи' }),
    ).resolves.toBeDefined();
  });

  /**
   * `en` ham lotin yozuvida: inglizcha maydondagi kirill matn ham
   * o'qilmaydi (`LATIN_CONTENT_LOCALES`).
   */
  it('`en` da kirill bo‘lsa 400', async () => {
    await expect(check(LocalizedTextDto, { uz: 'Tarixiy', en: 'Исторический' })).rejects.toThrow();
  });

  it('`ru` kirill, albatta, o‘tadi', async () => {
    await expect(
      check(LocalizedTextDto, { uz: 'Gold tarifi', ru: 'Тариф Gold' }),
    ).resolves.toBeDefined();
  });
});

describe('LocalizedTextMax', () => {
  const Bounded = LocalizedTextMax(80);

  it('lotin matn o‘tadi', async () => {
    await expect(check(Bounded, { uz: 'Tarixiy' })).resolves.toBeDefined();
  });

  /**
   * Fabrika dekoratorlarni dinamik qo'llaydi — qoida unutilib
   * qolsa, banner va turkum nomlari (`LocalizedTextMax`)
   * tekshiruvsiz qolar, `LocalizedTextDto` esa tekshirilardi.
   * Ikki shakl bitta shartnomani ifodalaydi.
   */
  it('`uz` da kirill bo‘lsa 400', async () => {
    await expect(check(Bounded, { uz: 'Тарихий' })).rejects.toThrow();
  });

  it('`uz-Cyrl` da kirill — normal holat', async () => {
    await expect(check(Bounded, { uz: 'Tarixiy', 'uz-Cyrl': 'Тарихий' })).resolves.toBeDefined();
  });

  it('`en` da kirill bo‘lsa 400 (fabrika ham)', async () => {
    await expect(check(Bounded, { uz: 'Tarixiy', en: 'Исторический' })).rejects.toThrow();
  });

  /** Chegara tekshiruvi buzilmagan. */
  it('uzunlik chegarasi joyida qoladi', async () => {
    await expect(check(Bounded, { uz: 'a'.repeat(81) })).rejects.toThrow();
  });

  /** Bir xil chegara uchun bitta class keshlanadi (Swagger uchun). */
  it('bir xil chegara — bir xil class', () => {
    expect(LocalizedTextMax(80)).toBe(Bounded);
  });
});

/**
 * **Konstruktor nomi — yagona bog'lovchi.**
 * `i18nValidationExceptionFactory` xato kalitini aynan shu nomdan
 * quradi (`validation.<nom>`). Nomda harf xato bo'lsa bironta test
 * yiqilmaydi, lekin admin "script" haqida hech narsa aytmaydigan
 * umumiy "qiymati noto'g'ri" xabarini oladi — ya'ni to'rt tilga
 * yozilgan xabar jimgina ishlatilmay qoladi.
 */
describe('xato kaliti', () => {
  it('konstruktor nomi `isLatinScript`', async () => {
    const errors = await validate(plainToInstance(LocalizedTextDto, { uz: 'Ўткан' }));

    expect(errors).toHaveLength(1);
    expect(Object.keys(errors[0].constraints ?? {})).toContain(CONSTRAINT);
  });

  it.each(CONTENT_LOCALES)('`%s` tilida xabar bor', (locale) => {
    const file = join(__dirname, '..', '..', 'i18n', locale, 'validation.json');
    const dict = JSON.parse(readFileSync(file, 'utf-8')) as Record<string, string>;

    expect(dict[CONSTRAINT]).toBeDefined();
    // `{property}` — maydon nomi shu orqali qo'yiladi.
    expect(dict[CONSTRAINT]).toContain('{property}');
  });
});

/**
 * **Haqiqiy admin DTO orqali.** Qoidani modul darajasida
 * o'chiradigan yagona narsa — `@ValidateNested()` ni unutib
 * qoldirish; loyihada bu tuzoq allaqachon uchragan
 * (`banner-v2.spec.ts`). Shu test ichma-ich tekshiruv rostdan
 * tarqalishini va xato yo'li `title.uz` ekanini qotiradi.
 */
describe('CreateBookDto orqali', () => {
  it('`title.uz` da kirill bo‘lsa xato yo‘li to‘g‘ri chiqadi', async () => {
    const dto = plainToInstance(CreateBookDto, {
      title: { uz: 'Ўткан кунлар' },
      accessType: 'FREE',
    });

    const errors = await validate(dto);
    const title = errors.find((e) => e.property === 'title');
    expect(title).toBeDefined();
    expect(Object.keys(title!.children?.[0]?.constraints ?? {})).toContain(CONSTRAINT);
    expect(title!.children?.[0]?.property).toBe('uz');
  });

  it('lotin nom esa o‘tadi', async () => {
    const dto = plainToInstance(CreateBookDto, {
      title: { uz: "O'tkan kunlar" },
      accessType: 'FREE',
    });

    const errors = await validate(dto);
    expect(errors.find((e) => e.property === 'title')).toBeUndefined();
  });
});
