import { LocalizedText } from '@common/localization';

/**
 * Obuna ekrani va tarif darajalari
 * (`commerce-notifications-support.md` §5).
 *
 * `app-config.subscription` ga **o'zgarmasdan** tushadi.
 * `GET /subscriptions/plans` esa har tarifga uning `tier` i
 * bo'yicha `tierName`, `tagline` va `comparison` ni shu yerdan
 * qo'shadi.
 *
 * `goldUpsellText` — asosiy sahifadagi "Gold obunaga o'ting"
 * kartasi matnining **yagona manbai** (D3). `{price}` ni ilova
 * Gold 1 oylik tarif narxi bilan almashtiradi, app-config'da
 * shablon holida qoladi.
 *
 * `perks` matnlari tariflarga **umumiy** — shuning uchun
 * "Audiokitoblar" qatorining izohi "Gold tarifida" deb aniq
 * aytadi. Har tarifning o'z afzalliklari `subscription_plans.features`
 * da (tarif maydoni), bu yerda emas.
 */

interface Perk {
  readonly title: LocalizedText;
  readonly subtitle: LocalizedText | null;
}

interface Tier {
  readonly code: 'SILVER' | 'GOLD';
  readonly name: LocalizedText;
  readonly tagline: LocalizedText;
  readonly iconUrl: string;
  readonly ringColor: string;
}

interface ComparisonRow {
  readonly code: string;
  readonly title: LocalizedText;
  readonly silver: boolean;
  readonly gold: boolean;
}

/**
 * Avtomatik yangilash (Payme Subscribe API, saqlangan karta).
 *
 * Qaror 2026-11-05: v2 da avto-yangilash **bor** (ilgari Q12 bo'yicha
 * yo'q edi). Foydalanuvchi o'zi yoqadi va `POST /subscriptions/cancel`
 * bilan o'chiradi.
 */
interface AutoRenewSettings {
  /** Butun mexanizmni o'chirish rubilnigi (admin). */
  readonly isEnabled: boolean;
  /** Muddat tugashidan necha kun oldin "yangilanadi" deb eslatiladi. */
  readonly reminderDays: number;
  /**
   * Ketma-ket necha marta urinilsa. Chegaraga yetganda `autoRenew`
   * o'chiriladi va foydalanuvchiga xabar beriladi — kundan kunga
   * cheksiz urinib, kartani bloklab qo'ymaslik uchun.
   */
  readonly maxAttempts: number;
}

export interface SubscriptionSettings {
  readonly screenTitle: LocalizedText;
  readonly screenSubtitle: LocalizedText | null;
  readonly perks: readonly Perk[];
  readonly goldUpsellText: LocalizedText;
  readonly tiers: readonly Tier[];
  readonly comparison: readonly ComparisonRow[];
  readonly renewalAddsToCurrent: boolean;
  readonly autoRenew: AutoRenewSettings;
  readonly upgradeCarryOverRule: 'CONVERT_BY_VALUE' | 'ADD_REMAINING_DAYS';
}

export const SUBSCRIPTION_DEFAULT: SubscriptionSettings = {
  screenTitle: {
    uz: 'Falaq Obuna',
    'uz-Cyrl': 'Falaq Обуна',
    ru: 'Falaq Подписка',
    en: 'Falaq Subscription',
  },
  screenSubtitle: {
    uz: 'Kutubxonadagi barcha kitoblar — bitta obunada.',
    'uz-Cyrl': 'Кутубхонадаги барча китоблар — битта обунада.',
    ru: 'Все книги библиотеки — в одной подписке.',
    en: 'Every book in the library — in one subscription.',
  },

  perks: [
    {
      title: {
        uz: 'Cheksiz kitoblar',
        'uz-Cyrl': 'Чексиз китоблар',
        ru: 'Неограниченные книги',
        en: 'Unlimited books',
      },
      subtitle: {
        uz: 'Barcha e-kitoblar',
        'uz-Cyrl': 'Барча э-китоблар',
        ru: 'Все электронные книги',
        en: 'All e-books',
      },
    },
    {
      title: {
        uz: 'Audiokitoblar',
        'uz-Cyrl': 'Аудиокитоблар',
        ru: 'Аудиокниги',
        en: 'Audiobooks',
      },
      // Silver faqat e-kitob beradi — izoh shuni ochiq aytadi.
      subtitle: {
        uz: 'Gold tarifida',
        'uz-Cyrl': 'Gold тарифида',
        ru: 'В тарифе Gold',
        en: 'On the Gold plan',
      },
    },
    {
      title: { uz: 'Reklamasiz', 'uz-Cyrl': 'Рекламасиз', ru: 'Без рекламы', en: 'Ad-free' },
      subtitle: { uz: 'Oflayn ham', 'uz-Cyrl': 'Офлайн ҳам', ru: 'И офлайн', en: 'Offline too' },
    },
  ],

  goldUpsellText: {
    uz: "Audiokitoblar ham qo'shiladi — oyiga {price} so'm",
    'uz-Cyrl': 'Аудиокитоблар ҳам қўшилади — ойига {price} сўм',
    ru: 'Добавятся и аудиокниги — {price} сум в месяц',
    en: 'Audiobooks included too — {price} UZS per month',
  },

  tiers: [
    {
      code: 'SILVER',
      name: { uz: 'Silver', 'uz-Cyrl': 'Silver', ru: 'Silver', en: 'Silver' },
      tagline: {
        uz: "E-kitoblarga to'liq kirish",
        'uz-Cyrl': 'Э-китобларга тўлиқ кириш',
        ru: 'Полный доступ к электронным книгам',
        en: 'Full access to e-books',
      },
      iconUrl: '',
      ringColor: '',
    },
    {
      code: 'GOLD',
      name: { uz: 'Gold', 'uz-Cyrl': 'Gold', ru: 'Gold', en: 'Gold' },
      tagline: {
        uz: "E-kitoblar va audiokitoblarga to'liq kirish",
        'uz-Cyrl': 'Э-китоблар ва аудиокитобларга тўлиқ кириш',
        ru: 'Полный доступ к книгам и аудиокнигам',
        en: 'Full access to e-books and audiobooks',
      },
      iconUrl: '',
      ringColor: '#FBC539',
    },
  ],

  comparison: [
    {
      code: 'EBOOKS',
      title: {
        uz: 'Barcha e-kitoblar',
        'uz-Cyrl': 'Барча э-китоблар',
        ru: 'Все электронные книги',
        en: 'All e-books',
      },
      silver: true,
      gold: true,
    },
    {
      code: 'AUDIOBOOKS',
      title: {
        uz: 'Audiokitoblar',
        'uz-Cyrl': 'Аудиокитоблар',
        ru: 'Аудиокниги',
        en: 'Audiobooks',
      },
      silver: false,
      gold: true,
    },
    {
      code: 'OFFLINE',
      title: {
        uz: 'Oflayn yuklab olish',
        'uz-Cyrl': 'Офлайн юклаб олиш',
        ru: 'Офлайн-загрузка',
        en: 'Offline downloads',
      },
      silver: true,
      gold: true,
    },
    {
      code: 'EARLY_ACCESS',
      title: {
        uz: 'Yangi kitoblarga erta kirish',
        'uz-Cyrl': 'Янги китобларга эрта кириш',
        ru: 'Ранний доступ к новинкам',
        en: 'Early access to new books',
      },
      silver: true,
      gold: true,
    },
  ],

  renewalAddsToCurrent: true,

  autoRenew: {
    isEnabled: true,
    // Uch kun — `SUBSCRIPTION_EXPIRY` eslatmasi bilan bir xil muddat,
    // ya'ni foydalanuvchi ikki xil ogohlantirishni turli kunlarda
    // olmaydi.
    reminderDays: 3,
    // Muddat kuni + ikki kun. Uchdan keyin ham bo'lmasa, sabab
    // vaqtinchalik emas (karta muddati o'tgan, blok) — kundan kunga
    // urinishdan foyda yo'q.
    maxAttempts: 3,
  },

  // Q11: qolgan Silver kunlari pul qiymati bo'yicha Gold kunlariga
  // o'tadi (pastga yaxlitlab).
  upgradeCarryOverRule: 'CONVERT_BY_VALUE',
};
