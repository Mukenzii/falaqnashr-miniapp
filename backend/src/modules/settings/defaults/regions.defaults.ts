/**
 * Viloyatlar ro'yxati (Qaror Q6, foydalanuvchi qarori 2026-10-29).
 *
 * Kod — **ISO 3166-2:UZ**, nom esa ko'p tilli. Panel va ilova
 * faqat **kodni** yuboradi, backend esa yozuvga o'sha paytdagi
 * nomni snapshot qilib saqlaydi: ro'yxatdagi nom keyin
 * o'zgartirilsa, eski manzil va eski g'olib yozuvi o'zgarmasligi
 * kerak.
 *
 * Kodlar **o'zgarmaydi**: foydalanuvchi profili
 * (`users.region_code`) va yetkazib berish yozuvlari shu kod
 * orqali bog'lanadi (loyihadagi naqsh — `acorn_ledger.code`,
 * `user_badges.badgeCode`). Ro'yxatdan chiqarish uchun
 * `isActive: false` ishlatiladi.
 */
export interface RegionDefinition {
  readonly code: string;
  readonly name: { uz: string; 'uz-Cyrl': string; ru: string; en: string };
  readonly sortOrder: number;
  readonly isActive: boolean;
}

/**
 * 14 ta hudud: Toshkent shahri, Toshkent viloyati,
 * Qoraqalpog'iston Respublikasi va 11 viloyat.
 *
 * Tartib foydalanuvchi bergan ro'yxat bo'yicha: avval Toshkent va
 * Qoraqalpog'iston, keyin viloyatlar alifbo tartibida.
 */
export const REGIONS_DEFAULT: RegionDefinition[] = [
  {
    code: 'UZ-TK',
    name: {
      uz: 'Toshkent shahri',
      'uz-Cyrl': 'Тошкент шаҳри',
      ru: 'Город Ташкент',
      en: 'Tashkent City',
    },
    sortOrder: 1,
    isActive: true,
  },
  {
    code: 'UZ-TO',
    name: {
      uz: 'Toshkent viloyati',
      'uz-Cyrl': 'Тошкент вилояти',
      ru: 'Ташкентская область',
      en: 'Tashkent Region',
    },
    sortOrder: 2,
    isActive: true,
  },
  {
    code: 'UZ-QR',
    name: {
      uz: "Qoraqalpog'iston Respublikasi",
      'uz-Cyrl': 'Қорақалпоғистон Республикаси',
      ru: 'Республика Каракалпакстан',
      en: 'Republic of Karakalpakstan',
    },
    sortOrder: 3,
    isActive: true,
  },
  {
    code: 'UZ-AN',
    name: { uz: 'Andijon', 'uz-Cyrl': 'Андижон', ru: 'Андижан', en: 'Andijan' },
    sortOrder: 4,
    isActive: true,
  },
  {
    code: 'UZ-BU',
    name: { uz: 'Buxoro', 'uz-Cyrl': 'Бухоро', ru: 'Бухара', en: 'Bukhara' },
    sortOrder: 5,
    isActive: true,
  },
  {
    code: 'UZ-FA',
    name: { uz: "Farg'ona", 'uz-Cyrl': 'Фарғона', ru: 'Фергана', en: 'Fergana' },
    sortOrder: 6,
    isActive: true,
  },
  {
    code: 'UZ-JI',
    name: { uz: 'Jizzax', 'uz-Cyrl': 'Жиззах', ru: 'Джизак', en: 'Jizzakh' },
    sortOrder: 7,
    isActive: true,
  },
  {
    code: 'UZ-NG',
    name: { uz: 'Namangan', 'uz-Cyrl': 'Наманган', ru: 'Наманган', en: 'Namangan' },
    sortOrder: 8,
    isActive: true,
  },
  {
    code: 'UZ-NW',
    name: { uz: 'Navoiy', 'uz-Cyrl': 'Навоий', ru: 'Навои', en: 'Navoiy' },
    sortOrder: 9,
    isActive: true,
  },
  {
    code: 'UZ-QA',
    name: { uz: 'Qashqadaryo', 'uz-Cyrl': 'Қашқадарё', ru: 'Кашкадарья', en: 'Kashkadarya' },
    sortOrder: 10,
    isActive: true,
  },
  {
    code: 'UZ-SA',
    name: { uz: 'Samarqand', 'uz-Cyrl': 'Самарқанд', ru: 'Самарканд', en: 'Samarkand' },
    sortOrder: 11,
    isActive: true,
  },
  {
    code: 'UZ-SI',
    name: { uz: 'Sirdaryo', 'uz-Cyrl': 'Сирдарё', ru: 'Сырдарья', en: 'Syrdarya' },
    sortOrder: 12,
    isActive: true,
  },
  {
    code: 'UZ-SU',
    name: { uz: 'Surxondaryo', 'uz-Cyrl': 'Сурхондарё', ru: 'Сурхандарья', en: 'Surkhandarya' },
    sortOrder: 13,
    isActive: true,
  },
  {
    code: 'UZ-XO',
    name: { uz: 'Xorazm', 'uz-Cyrl': 'Хоразм', ru: 'Хорезм', en: 'Khorezm' },
    sortOrder: 14,
    isActive: true,
  },
];
