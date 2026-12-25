import { findRegion, parseRegions, selectableRegions } from './regions';
import { REGIONS_DEFAULT } from './defaults/regions.defaults';

describe('regions sozlamasi', () => {
  it('standart ro‘yxatda 14 ta hudud va kodlar noyob', () => {
    expect(REGIONS_DEFAULT).toHaveLength(14);
    expect(new Set(REGIONS_DEFAULT.map((region) => region.code)).size).toBe(14);
  });

  it('standart kodlar ISO 3166-2:UZ shaklida', () => {
    for (const region of REGIONS_DEFAULT) {
      expect(region.code).toMatch(/^UZ-[A-Z]{2}$/);
    }
  });

  it('standart nomlar to‘rtta tilda to‘liq', () => {
    for (const region of REGIONS_DEFAULT) {
      for (const locale of ['uz', 'uz-Cyrl', 'ru', 'en'] as const) {
        expect(region.name[locale]).toBeTruthy();
      }
    }
  });

  it('massiv bo‘lmasa standartga qaytadi', () => {
    // Sozlama buzuq bo'lsa manzil kiritish butunlay to'xtamasligi kerak.
    expect(parseRegions(null)).toHaveLength(14);
    expect(parseRegions({})).toHaveLength(14);
    expect(parseRegions('UZ-SA')).toHaveLength(14);
  });

  it('hammasi buzuq bo‘lsa ham standartga qaytadi', () => {
    expect(parseRegions([{ code: 'xx' }, null, 42])).toHaveLength(14);
  });

  it('buzuq yozuvni tashlab, qolganini oladi', () => {
    const regions = parseRegions([
      { code: 'UZ-SA', name: { uz: 'Samarqand' }, sortOrder: 2 },
      { code: 'yaroqsiz', name: { uz: 'Hech qayer' } },
      { code: 'UZ-TK', name: { uz: 'Toshkent' }, sortOrder: 1 },
      { code: 'UZ-BU' },
    ]);

    expect(regions.map((region) => region.code)).toEqual(['UZ-SA', 'UZ-TK']);
  });

  it('kodni katta harfga keltiradi', () => {
    const [region] = parseRegions([{ code: ' uz-sa ', name: { uz: 'Samarqand' } }]);
    expect(region.code).toBe('UZ-SA');
  });

  it('takroriy kodda birinchisi qoladi', () => {
    // Aks holda bir xil kod uchun ikki xil nom snapshot bo'lardi.
    const regions = parseRegions([
      { code: 'UZ-SA', name: { uz: 'Birinchi' } },
      { code: 'UZ-SA', name: { uz: 'Ikkinchi' } },
    ]);

    expect(regions).toHaveLength(1);
    expect(regions[0].name.uz).toBe('Birinchi');
  });

  it('`uz` siz nom qabul qilinmaydi', () => {
    expect(parseRegions([{ code: 'UZ-SA', name: { ru: 'Самарканд' } }])).toHaveLength(14);
  });

  it('satr nom ham qabul qilinadi', () => {
    const [region] = parseRegions([{ code: 'UZ-SA', name: 'Samarqand' }]);
    expect(region.name.uz).toBe('Samarqand');
  });

  it('`sortOrder` bo‘lmasa tartib joyida qoladi', () => {
    const regions = parseRegions([
      { code: 'UZ-SA', name: { uz: 'Samarqand' } },
      { code: 'UZ-TK', name: { uz: 'Toshkent' } },
    ]);
    expect(regions.map((region) => region.sortOrder)).toEqual([0, 1]);
  });

  it('tanlash uchun faqat faol, `sortOrder` bo‘yicha', () => {
    const regions = parseRegions([
      { code: 'UZ-SA', name: { uz: 'Samarqand' }, sortOrder: 2 },
      { code: 'UZ-TK', name: { uz: 'Toshkent' }, sortOrder: 1 },
      { code: 'UZ-BU', name: { uz: 'Buxoro' }, sortOrder: 0, isActive: false },
    ]);

    expect(selectableRegions(regions).map((region) => region.code)).toEqual(['UZ-TK', 'UZ-SA']);
  });

  it('faol bo‘lmagan kod ham topiladi — eski yozuv uchun', () => {
    const regions = parseRegions([{ code: 'UZ-BU', name: { uz: 'Buxoro' }, isActive: false }]);

    expect(findRegion(regions, 'UZ-BU')?.code).toBe('UZ-BU');
    expect(findRegion(regions, 'uz-bu')?.code).toBe('UZ-BU');
    expect(findRegion(regions, 'UZ-ZZ')).toBeNull();
    expect(findRegion(regions, null)).toBeNull();
  });
});
