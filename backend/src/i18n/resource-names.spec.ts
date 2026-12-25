import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * `common.resource.*` tarjimalari to'rtta tilda ham to'liq bo'lsin.
 *
 * `BaseService.notFoundMessage` tarjima topilmasa xom nomga
 * qaytadi — javob buzilmaydi, lekin aralash tilda chiqadi
 * (`"user: запись не найдена"`, mobil feedback #22). Bitta tilga
 * qo'shib, qolganini esdan chiqarish eng ehtimolli xato, shuning
 * uchun kalitlar to'plami solishtiriladi.
 */
describe('common.resource — tillar bo‘ylab to‘liqlik', () => {
  const I18N_DIR = join(__dirname);
  const langs = readdirSync(I18N_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  const resourcesOf = (lang: string): Record<string, string> =>
    JSON.parse(readFileSync(join(I18N_DIR, lang, 'common.json'), 'utf8')).resource ?? {};

  it('to‘rtta til topiladi', () => {
    expect(langs.sort()).toEqual(['en', 'ru', 'uz', 'uz-Cyrl']);
  });

  it('har bir tilda bir xil kalitlar bor', () => {
    const base = Object.keys(resourcesOf('uz')).sort();
    expect(base.length).toBeGreaterThan(0);

    for (const lang of langs) {
      expect(Object.keys(resourcesOf(lang)).sort()).toEqual(base);
    }
  });

  /**
   * `BaseService` konstruktoriga beriladigan nomlar. Yangi modul
   * qo'shilganda shu ro'yxat va to'rtta tarjima birga yangilanadi.
   */
  const RESOURCE_NAMES = [
    'author',
    'banner',
    'book',
    'category',
    'collection',
    'promo_code',
    'series',
    'subscription_plan',
    'user',
  ];

  it('`BaseService` ishlatadigan har bir nom tarjimalangan', () => {
    for (const lang of langs) {
      const resources = resourcesOf(lang);
      for (const name of RESOURCE_NAMES) {
        expect(typeof resources[name]).toBe('string');
        expect(resources[name]).not.toHaveLength(0);
      }
    }
  });
});
