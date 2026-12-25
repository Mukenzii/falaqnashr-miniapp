/**
 * `rewards` — sovg'alar katalogi, yo'l va seriya sovg'alari
 * (`docs/v2/v2-api/gamification-catalog.md` §5).
 *
 * **`PROMO_CODE` sovg'alari `isActive: false`** (§3.11,
 * 2026-10-20): ilova checkout'da to'liq tarif narxini
 * ko'rsatadi, Payme esa chegirmali summani yechadi. Ilova
 * `subscribe.amount` ni ko'rsatmaguncha ular berilmaydi —
 * ta'riflar esa oldindan yoziladi, chunki yo'ldagi 1 500
 * qadami "KEYINGI SOVG'A" kartasi sifatida ko'rinishi kerak.
 */
export const REWARDS_DEFAULT = {
  catalog: [
    {
      code: 'FREEZE_1',
      type: 'STREAK_FREEZE',
      title: { uz: 'Seriya muzlatgich × 1' },
      subtitle: { uz: "O'tkazib yuborilgan kunda avtomatik ishlaydi" },
      params: { count: 1 },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 1,
    },
    {
      code: 'AVATARS_KITOBXON',
      type: 'AVATAR_PACK',
      title: { uz: 'Kitobxon avatarlari' },
      subtitle: { uz: '2 ta yangi maskot avatari' },
      params: { avatarCodes: ['KITOBXON', 'BOGBON'] },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 2,
    },
    {
      code: 'GOLD_TRIAL_3D',
      type: 'SUBSCRIPTION_TRIAL',
      title: { uz: '3 kunlik Gold sinovi' },
      subtitle: { uz: "Audiokitoblarni bepul sinab ko'ring" },
      params: { tier: 'GOLD', days: 3, activateWithinDays: 30 },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 3,
    },
    {
      code: 'GOLD_TRIAL_7D',
      type: 'SUBSCRIPTION_TRIAL',
      title: { uz: '7 kunlik Gold sinovi' },
      subtitle: { uz: "«Mening sovg'alarim» bo'limidan faollashtiring" },
      params: { tier: 'GOLD', days: 7, activateWithinDays: 30 },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 4,
    },
    {
      code: 'GIFT_BOX_ROAD',
      type: 'GIFT_BOX',
      title: { uz: "Sovg'a qutisi" },
      subtitle: { uz: "Ichida tasodifiy sovg'a bor" },
      params: { boxCode: 'ROAD_BOX' },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 5,
    },
    {
      code: 'PROMO_10',
      type: 'PROMO_CODE',
      title: { uz: 'Obunaga 10% chegirma' },
      subtitle: { uz: 'Istalgan tarif uchun promokod' },
      params: { percent: 10, planIds: [], validDays: 30 },
      iconUrl: null,
      stockLimit: null,
      isActive: false,
      sortOrder: 6,
    },
    {
      code: 'GOLD_7D',
      type: 'SUBSCRIPTION_GRANT',
      title: { uz: '7 kun Gold bepul' },
      subtitle: { uz: 'Barcha audiokitoblar bir hafta' },
      params: { tier: 'GOLD', days: 7 },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 7,
    },
    {
      code: 'PRINTED_BOOK',
      type: 'PHYSICAL_ITEM',
      title: { uz: 'Falaq Nashr bosma kitobi' },
      subtitle: { uz: 'Tanlangan kitob uyingizga yetkaziladi' },
      params: { requiresAddress: true },
      iconUrl: null,
      // Jismoniy sovg'ada haqiqiy xarajat bor va xato qaytarib
      // bo'lmaydi: hujjatdagi `null` (cheksiz) o'rniga aniq son
      // (foydalanuvchi qarori, 2026-10-27).
      stockLimit: 50,
      isActive: true,
      sortOrder: 8,
    },
    {
      code: 'SIGNED_BOOK',
      type: 'PHYSICAL_ITEM',
      title: { uz: 'Muallif imzosi bilan kitob' },
      subtitle: { uz: 'Alloma darajasi sovgasi' },
      params: { requiresAddress: true },
      iconUrl: null,
      stockLimit: 10,
      isActive: true,
      sortOrder: 9,
    },
    {
      code: 'PROMO_50',
      type: 'PROMO_CODE',
      title: { uz: 'Obunaga 50% chegirma' },
      subtitle: { uz: 'Istalgan tarif uchun promokod' },
      params: { percent: 50, planIds: [], validDays: 30 },
      iconUrl: null,
      stockLimit: null,
      isActive: false,
      sortOrder: 10,
    },
    {
      code: 'GOLD_30D',
      type: 'SUBSCRIPTION_GRANT',
      title: { uz: '1 oy Gold' },
      subtitle: { uz: 'Bir oy davomida barcha audiokitoblar' },
      params: { tier: 'GOLD', days: 30 },
      iconUrl: null,
      stockLimit: null,
      isActive: true,
      sortOrder: 11,
    },
  ],
  road: [
    {
      atAcorns: 300,
      rewardCode: 'AVATARS_KITOBXON',
      title: { uz: 'Kitobxon avatarlari' },
      subtitle: { uz: '2 ta yangi maskot avatari' },
      isActive: true,
      sortOrder: 1,
    },
    {
      atAcorns: 700,
      rewardCode: 'GOLD_TRIAL_3D',
      title: { uz: '3 kunlik Gold sinovi' },
      subtitle: { uz: "Audiokitoblarni bepul sinab ko'ring" },
      isActive: true,
      sortOrder: 2,
    },
    {
      atAcorns: 1000,
      rewardCode: 'GIFT_BOX_ROAD',
      title: { uz: "Sovg'a qutisi" },
      subtitle: { uz: "Ichida tasodifiy sovg'a bor" },
      isActive: true,
      sortOrder: 3,
    },
    {
      atAcorns: 1500,
      rewardCode: 'PROMO_10',
      title: { uz: 'Obunaga 10% chegirma' },
      subtitle: { uz: 'Istalgan tarif uchun promokod' },
      isActive: true,
      sortOrder: 4,
    },
    {
      atAcorns: 2500,
      rewardCode: 'GOLD_7D',
      title: { uz: '7 kun Gold bepul' },
      subtitle: { uz: 'Barcha audiokitoblar bir hafta' },
      isActive: true,
      sortOrder: 5,
    },
    {
      atAcorns: 5000,
      rewardCode: 'PRINTED_BOOK',
      title: { uz: 'Falaq Nashr bosma kitobi' },
      subtitle: { uz: 'Tanlangan kitob uyingizga yetkaziladi' },
      isActive: true,
      sortOrder: 6,
    },
    {
      atAcorns: 15000,
      rewardCode: 'SIGNED_BOOK',
      title: { uz: 'Muallif imzosi bilan kitob' },
      subtitle: { uz: 'Alloma darajasi sovgasi' },
      isActive: true,
      sortOrder: 7,
    },
  ],
  streak: [
    {
      streakDays: 7,
      rewardCode: null,
      giftBoxCode: 'STREAK_7_BOX',
      title: { uz: 'Muzlatgich' },
      repeatable: true,
      isActive: true,
      sortOrder: 1,
    },
    {
      streakDays: 30,
      rewardCode: 'PROMO_50',
      giftBoxCode: null,
      title: { uz: '50% chegirma' },
      repeatable: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      streakDays: 100,
      rewardCode: 'GOLD_30D',
      giftBoxCode: null,
      title: { uz: '1 oy Gold' },
      repeatable: false,
      isActive: true,
      sortOrder: 3,
    },
  ],
  /**
   * Ilovadagi "Qoidalar" bo'limi (`GET /me/rewards.rules`).
   *
   * Matn **qiymatlarni sanab o'tmaydi** — ular yonidagi
   * ro'yxatlarda (`road`, `streakRewards`) ko'rinadi. Ilgari
   * ikkinchi qoida "7 kunlik quti" deb yozilgan, ro'yxatdagi
   * element esa "Muzlatgich" deb nomlangan va ikkisi bir-biriga
   * mos kelmasdi (mobil feedback #20); qolaversa admin narvonni
   * o'zgartirsa matn eskirib qolardi.
   */
  rules: [
    {
      uz: "Yong'oq hech qachon sarflanmaydi — jami yig'ilgani sari sovg'alar o'zi ochiladi.",
      'uz-Cyrl': 'Ёнғоқ ҳеч қачон сарфланмайди — жами йиғилгани сари совғалар ўзи очилади.',
      ru: 'Орешки не расходуются — награды открываются сами по мере их накопления.',
      en: 'Acorns are never spent — rewards unlock on their own as your total grows.',
    },
    {
      uz: "Seriya sovg'alari ketma-ket o'qilgan kunlar uchun beriladi; takrorlanadigan sovg'a har tsiklda qaytadi.",
      'uz-Cyrl':
        'Серия совғалари кетма-кет ўқилган кунлар учун берилади; такрорланадиган совға ҳар циклда қайтади.',
      ru: 'Награды за серию выдаются за дни чтения подряд; повторяющаяся награда возвращается в каждом цикле.',
      en: 'Streak rewards are granted for consecutive reading days; a repeatable reward returns each cycle.',
    },
    {
      uz: "Muzlatgich o'tkazib yuborilgan kunda avtomatik ishlaydi, ko'pi bilan 2 ta saqlanadi.",
      'uz-Cyrl': 'Музлатгич ўтказиб юборилган кунда автоматик ишлайди, кўпи билан 2 та сақланади.',
      ru: 'Заморозка срабатывает автоматически в пропущенный день; хранится не больше 2 штук.',
      en: 'A freeze applies automatically on a missed day; at most 2 are kept.',
    },
  ],
};

/**
 * `giftBoxes` — sovg'a qutilari (§6).
 *
 * Tarkib va og'irliklar **faqat serverda** qoladi: ilovaga
 * yuborilsa, foydalanuvchi ochishdan oldin ehtimolliklarni
 * bilib olardi (`app-config.projection.ts` ularni olib tashlaydi).
 */
export const GIFT_BOXES_DEFAULT = [
  {
    code: 'STREAK_7_BOX',
    title: { uz: "7 kunlik seriya sovg'asi" },
    eyebrow: { uz: '7 KUNLIK SERIYA' },
    trigger: 'STREAK_DAYS',
    triggerValue: 7,
    contents: [{ rewardCode: 'FREEZE_1', weight: 100 }],
    openWithinDays: null,
    resultMessage: {
      uz: "Bir kun o'qiy olmasangiz ham, seriyangiz saqlanib qoladi.",
    },
    iconUrl: null,
    isActive: true,
    sortOrder: 1,
  },
  {
    code: 'LEVEL_BOX',
    title: { uz: "Yangi daraja sovg'asi" },
    eyebrow: { uz: 'YANGI DARAJA' },
    trigger: 'LEVEL_UP',
    triggerValue: 3,
    contents: [{ rewardCode: 'GOLD_TRIAL_7D', weight: 100 }],
    openWithinDays: null,
    resultMessage: { uz: "«Mening sovg'alarim» bo'limidan istalgan vaqtda faollashtiring." },
    iconUrl: null,
    isActive: true,
    sortOrder: 2,
  },
  {
    code: 'ROAD_BOX',
    title: { uz: "Sovg'a qutisi" },
    eyebrow: { uz: "SOVG'ALAR YO'LI" },
    trigger: 'MANUAL',
    triggerValue: null,
    // `PROMO_10` arxivlangan — ochishda tarkibdan chiqariladi va
    // og'irliklar qolganlari bo'yicha qayta taqsimlanadi.
    contents: [
      { rewardCode: 'FREEZE_1', weight: 50 },
      { rewardCode: 'GOLD_TRIAL_3D', weight: 30 },
      { rewardCode: 'PROMO_10', weight: 20 },
    ],
    openWithinDays: null,
    resultMessage: null,
    iconUrl: null,
    isActive: true,
    sortOrder: 3,
  },
];
