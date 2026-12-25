/**
 * `notificationTemplates` — turlar, avtomatik shablonlar va
 * cheklovlar (`commerce-notifications-support.md` §4).
 *
 * **Aralash kanal:** `types` dan `userConfigurable` bo'lganlari
 * `app-config.notifications.types` ga chiqadi (sozlamalar
 * ekrani), `templates` va `limits` esa faqat serverda qoladi —
 * ularda ichki havolalar va cheklovlar bor.
 *
 * Tarjimalar: **server o'zi yuboradigan** shablonlar to'rt tilda
 * (yutuqlar, eslatma, taklif) — ularning matni mahsulot qarori
 * emas, tizim xabari, va rus tilidagi foydalanuvchi o'zbekcha
 * push olishi xato bo'lardi. Nashriyot yozadigan matnlar
 * (`NEW_BOOK`, `PROMO`, `APP_UPDATE` kabi) faqat `uz` da qoladi va
 * qolgan tillarni admin to'ldiradi — bo'sh tarjima `localize`
 * orqali `uz` ga tushadi.
 */
export const NOTIFICATION_TEMPLATES_DEFAULT = {
  types: [
    {
      type: 'NEW_BOOK',
      name: { uz: 'Yangi kitoblar' },
      subtitle: null,
      params: {},
      iconKey: 'book',
      category: 'NEWS',
      defaultEnabled: true,
      userConfigurable: true,
      sortOrder: 0,
    },
    {
      type: 'REMINDER',
      name: { uz: "O'qish eslatmasi" },
      subtitle: { uz: 'Har kuni {time}' },
      params: {},
      iconKey: 'bell',
      category: 'ACHIEVEMENTS',
      defaultEnabled: true,
      userConfigurable: true,
      sortOrder: 1,
    },
    {
      type: 'ACHIEVEMENT',
      name: { uz: "Yutuqlar va sovg'alar" },
      subtitle: { uz: "Seriya, daraja, sovg'a qutisi" },
      params: {},
      iconKey: 'gift',
      category: 'ACHIEVEMENTS',
      defaultEnabled: true,
      userConfigurable: true,
      sortOrder: 2,
    },
    {
      type: 'PROMO',
      name: { uz: 'Aksiyalar' },
      subtitle: null,
      params: {},
      iconKey: 'tag',
      category: 'NEWS',
      // Reklama standart **o'chiq**: foydalanuvchi o'zi yoqadi.
      defaultEnabled: false,
      userConfigurable: true,
      sortOrder: 3,
    },
    {
      type: 'SUBSCRIPTION_EXPIRY',
      name: { uz: 'Obuna muddati' },
      subtitle: { uz: 'Tugashidan {days} kun oldin' },
      params: { days: 3 },
      iconKey: 'calendar',
      category: 'SYSTEM',
      defaultEnabled: true,
      userConfigurable: true,
      sortOrder: 4,
    },
    {
      type: 'REVIEW_REPLY',
      name: { uz: 'Sharhimga javob' },
      subtitle: null,
      params: {},
      iconKey: 'message',
      category: 'NEWS',
      defaultEnabled: true,
      userConfigurable: true,
      sortOrder: 5,
    },
    {
      type: 'SYSTEM',
      name: { uz: 'Ilovada yangilanish' },
      subtitle: null,
      params: {},
      iconKey: 'info',
      category: 'SYSTEM',
      defaultEnabled: true,
      // Yagona o'chirib bo'lmaydigan tur (§3.25).
      userConfigurable: false,
      sortOrder: 6,
    },
    {
      type: 'LICENSE_EXPIRY',
      name: { uz: 'Litsenziya tugashi' },
      subtitle: null,
      params: {},
      iconKey: 'calendar',
      category: 'SYSTEM',
      defaultEnabled: true,
      userConfigurable: true,
      sortOrder: 7,
    },
  ],
  templates: [
    {
      code: 'REMINDER_GOAL',
      type: 'REMINDER',
      isActive: true,
      title: {
        uz: 'Kunlik maqsadga {left} daqiqa qoldi',
        'uz-Cyrl': 'Кунлик мақсадга {left} дақиқа қолди',
        ru: 'До дневной цели осталось {left} мин',
        en: '{left} min left to your daily goal',
      },
      // Matn **kitobga bog'liq emas**: eslatma kitobi yo'q odamga
      // ham boradi, va topilmagan o'zgaruvchi matnda `{bookTitle}`
      // bo'lib qoqilib qolardi (`render` noma'lum kalitni o'z
      // holida qoldiradi). Kitob o'zgaruvchilari (`bookTitle`,
      // `chapter`, `bookId`) skanerdan **baribir uzatiladi** —
      // admin xohlasa matnga qo'sha oladi, lekin standart matn
      // ularga tayanmaydi.
      body: {
        uz: "Bugun {minutesToday} / {goalMinutes} daqiqa o'qildi. Bir bet ham hisoblanadi.",
        'uz-Cyrl': 'Бугун {minutesToday} / {goalMinutes} дақиқа ўқилди. Бир бет ҳам ҳисобланади.',
        ru: 'Сегодня прочитано {minutesToday} из {goalMinutes} мин. Даже одна страница считается.',
        en: 'You read {minutesToday} of {goalMinutes} min today. Even one page counts.',
      },
      eyebrow: null,
      // **Bo'sh** — ataylab. Ilova hozir faqat kitob havolasini
      // taniydi (§4.2: "ilova faqat `/book/<id>` ko'rinishini
      // taniydi"), ya'ni `falaq://goal` bosilganda hech narsa
      // bo'lmasdi. `falaq://book/{bookId}` ham yaramaydi: kitobi
      // yo'q odamda `{bookId}` o'rnida literal qoladi.
      //
      // Kitob bor bo'lsa shablon servisi `bookId` dan `refId` ni
      // o'zi to'ldiradi (`REMINDER` turida `bookRef: true`) va
      // bosilganda kitob ochiladi; bo'lmasa bildirishnomalar
      // ro'yxati ochiladi.
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: 1,
    },
    {
      code: 'GIFT_READY',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: "Sovg'a qutisi tayyor!",
        'uz-Cyrl': 'Совға қутиси тайёр!',
        ru: 'Подарок готов!',
        en: 'A gift box is waiting!',
      },
      // Matn **seriyaga tayanmaydi**: quti daraja ko'tarilganda
      // ham beriladi (`RewardSource.LEVEL_UP`), ya'ni eski
      // "{streak} kunlik seriya uchun" matni yarmida yolg'on
      // bo'lar, `{streak}` esa `payload` da yo'q — `render` uni
      // o'z holicha qoldirib, matnga literal "{streak}" chiqarardi.
      body: {
        uz: "«{title}» ochilishini kutmoqda — “Yutuqlar” bo'limiga o'ting.",
        'uz-Cyrl': '«{title}» очилишини кутмоқда — “Ютуқлар” бўлимига ўтинг.',
        ru: '«{title}» ждёт открытия — зайдите в раздел «Достижения».',
        en: '"{title}" is ready to open — go to the Achievements tab.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'NEW_AUDIO_EDITION',
      type: 'NEW_BOOK',
      isActive: true,
      title: { uz: '«{bookTitle}» endi audio formatda' },
      body: { uz: 'Kitoblarni audio formatini birin-ketin yuklashni boshladik' },
      eyebrow: { uz: 'YANGI AUDIOKITOB' },
      deepLink: 'falaq://book/{bookId}',
      imageSource: 'BOOK_COVER',
      imageUrl: '',
      actions: [
        { label: { uz: 'Tinglash' }, deepLink: 'falaq://book/{bookId}/listen' },
        { label: { uz: 'Kitob sahifasi' }, deepLink: 'falaq://book/{bookId}' },
      ],
      dailyLimit: null,
    },
    {
      code: 'NEW_BOOK',
      type: 'NEW_BOOK',
      isActive: true,
      title: { uz: 'Yangi audio kitob' },
      body: { uz: '«{bookTitle}» kitobining endi audio formati ilovada' },
      eyebrow: null,
      deepLink: 'falaq://book/{bookId}',
      imageSource: 'BOOK_COVER',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'APP_UPDATE',
      type: 'SYSTEM',
      isActive: true,
      title: { uz: 'Ilovada yangilanish' },
      body: { uz: 'Ilovadagi xatoliklar tuzatildi' },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'LEVEL_UP',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: 'Yangi daraja: {level}!',
        'uz-Cyrl': 'Янги даража: {level}!',
        ru: 'Новый уровень: {level}!',
        en: 'New level: {level}!',
      },
      // `{prev}` olib tashlandi: birinchi darajaga ko'tarilganda
      // oldingisi **yo'q** (`previousLevel: null`) va matnda
      // literal "{prev}dan" qolardi.
      body: {
        uz: "{acorns} yong'oq to'pladingiz — endi siz {level}!",
        'uz-Cyrl': '{acorns} ёнғоқ тўпладингиз — энди сиз {level}!',
        ru: 'Вы собрали {acorns} орехов — теперь вы {level}!',
        en: "You've collected {acorns} acorns — you are now {level}!",
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'BADGE',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: 'Yangi nishon: «{badge}»',
        'uz-Cyrl': 'Янги нишон: «{badge}»',
        ru: 'Новый значок: «{badge}»',
        en: 'New badge: "{badge}"',
      },
      body: {
        uz: "Tabriklaymiz! Nishonlaringizni “Yutuqlar” bo'limida ko'ring.",
        'uz-Cyrl': 'Табриклаймиз! Нишонларингизни “Ютуқлар” бўлимида кўринг.',
        ru: 'Поздравляем! Ваши значки — в разделе «Достижения».',
        en: 'Congratulations! Find your badges in the Achievements tab.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'BADGE_ICON',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'LEADERBOARD_WIN',
      type: 'ACHIEVEMENT',
      isActive: true,
      // "Oy g'olibi" emas: davr haftalik va yillik ham bo'ladi,
      // aniq davr matnda `{period}` orqali keladi.
      title: {
        uz: "Reyting g'olibi — siz!",
        'uz-Cyrl': 'Рейтинг ғолиби — сиз!',
        ru: 'Вы — победитель рейтинга!',
        en: 'You won the leaderboard!',
      },
      body: {
        uz: "{period} reytingida {rank}-o'rinni egalladingiz. Sovrinni oling!",
        'uz-Cyrl': '{period} рейтингида {rank}-ўринни эгалладингиз. Совринни олинг!',
        ru: '{period} рейтинг: вы заняли {rank}-е место. Получите приз!',
        en: '{period} leaderboard: you finished #{rank}. Claim your prize!',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'INVITE_QUALIFIED',
      type: 'ACHIEVEMENT',
      isActive: true,
      // Ruscha va inglizchada ism bilan **jinssiz** tuzilma:
      // "присоединился" erkak jinsni nazarda tutardi, ismdan esa
      // jinsni bilib bo'lmaydi.
      title: {
        uz: "{friend} qo'shildi — +{amount} yong'oq",
        'uz-Cyrl': '{friend} қўшилди — +{amount} ёнғоқ',
        ru: '{friend} — теперь с нами. +{amount} орехов',
        en: '{friend} joined — +{amount} acorns',
      },
      body: {
        uz: "Taklifingiz bilan qo'shilgan do'stingiz o'qishni boshladi. Yong'oqlar hisobingizga qo'shildi.",
        'uz-Cyrl':
          'Таклифингиз билан қўшилган дўстингиз ўқишни бошлади. Ёнғоқлар ҳисобингизга қўшилди.',
        ru: 'Ваш друг по приглашению начал читать. Орехи зачислены на счёт.',
        en: 'Your invited friend started reading. The acorns are in your balance.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'AVATAR',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'SUBSCRIPTION_EXPIRY',
      type: 'SUBSCRIPTION_EXPIRY',
      isActive: true,
      title: { uz: 'Obunangiz {days} kundan keyin tugaydi' },
      body: { uz: '{plan} obunasi {date} da tugaydi. Uzaytirib, kitoblardan uzilmang.' },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'SUBSCRIPTION_RENEW_SOON',
      // Tur `SUBSCRIPTION_EXPIRY`: foydalanuvchi obuna eslatmalarini
      // o'chirsa, buni ham o'chiradi — ikkisi bir xil toifadagi
      // eslatma.
      type: 'SUBSCRIPTION_EXPIRY',
      isActive: true,
      title: { uz: 'Obunangiz {days} kundan keyin yangilanadi' },
      body: {
        uz: "{plan} obunasi {date} da avtomatik yangilanadi, {amount} so'm yechiladi. Kerak bo'lmasa obunani bekor qiling.",
      },
      eyebrow: null,
      deepLink: 'falaq://subscription',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'SUBSCRIPTION_RENEWED',
      // Tur `SYSTEM` — **o'chirib bo'lmaydi**: kartadan pul
      // yechilgani haqidagi xabarni foydalanuvchi o'chirib
      // qo'ymasligi kerak.
      type: 'SYSTEM',
      isActive: true,
      title: { uz: 'Obuna yangilandi' },
      body: { uz: "{plan} obunasi {date} gacha uzaytirildi. Kartadan {amount} so'm yechildi." },
      eyebrow: null,
      deepLink: 'falaq://subscription',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'SUBSCRIPTION_RENEW_FAILED',
      // `SYSTEM`: kirish huquqi yo'qolishi haqidagi xabar.
      type: 'SYSTEM',
      isActive: true,
      title: { uz: 'Obuna yangilanmadi' },
      body: {
        uz: "{plan} obunasini yangilash uchun kartadan pul yechib bo'lmadi. Avtomatik yangilash o'chirildi — obunani qayta sotib olib, uni yana yoqishingiz mumkin.",
      },
      eyebrow: null,
      deepLink: 'falaq://payment-cards',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'REVIEW_REPLY',
      type: 'REVIEW_REPLY',
      isActive: true,
      title: { uz: 'Sharhingizga javob berildi' },
      body: { uz: 'Falaq Nashr «{bookTitle}» haqidagi sharhingizga javob yozdi' },
      eyebrow: null,
      deepLink: 'falaq://book/{bookId}',
      imageSource: 'BOOK_COVER',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'BOOK_REQUEST_FULFILLED',
      type: 'NEW_BOOK',
      isActive: true,
      title: { uz: "So'ragan kitobingiz chiqdi!" },
      body: { uz: "«{bookTitle}» endi ilovada — o'qishni boshlang" },
      eyebrow: null,
      deepLink: 'falaq://book/{bookId}',
      imageSource: 'BOOK_COVER',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    // --- Yutuq hodisalari (mobil feedback #9, #29.1, D9-6) ---
    // Bu beshtasi ilovada **oyna emas**: foydalanuvchi ularni
    // faqat `ack` qiladi va hech narsa ko'rmaydi, shuning uchun
    // yagona ko'rinadigan iz — bildirishnoma.
    {
      code: 'STREAK_MILESTONE',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: '{days} kunlik seriya!',
        'uz-Cyrl': '{days} кунлик серия!',
        ru: 'Серия {days} дней!',
        en: '{days}-day streak!',
      },
      body: {
        uz: "To'xtamang — +{acorns} yong'oq qo'shildi.",
        'uz-Cyrl': 'Тўхтаманг — +{acorns} ёнғоқ қўшилди.',
        ru: 'Не останавливайтесь — +{acorns} орехов.',
        en: 'Keep it up — +{acorns} acorns.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'REWARD_UNLOCKED',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: "Yangi sovg'a: «{title}»",
        'uz-Cyrl': 'Янги совға: «{title}»',
        ru: 'Новая награда: «{title}»',
        en: 'New reward: "{title}"',
      },
      body: {
        uz: "Sovg'angiz “Yutuqlar” bo'limida kutib turadi.",
        'uz-Cyrl': 'Совғангиз “Ютуқлар” бўлимида кутиб туради.',
        ru: 'Награда ждёт вас в разделе «Достижения».',
        en: 'Your reward is waiting in the Achievements tab.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'REVIEW_APPROVED',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: 'Sharhingiz tasdiqlandi',
        'uz-Cyrl': 'Шарҳингиз тасдиқланди',
        ru: 'Ваш отзыв одобрен',
        en: 'Your review was approved',
      },
      body: {
        uz: "Fikringiz uchun rahmat — +{acorns} yong'oq.",
        'uz-Cyrl': 'Фикрингиз учун раҳмат — +{acorns} ёнғоқ.',
        ru: 'Спасибо за отзыв — +{acorns} орехов.',
        en: 'Thanks for your review — +{acorns} acorns.',
      },
      eyebrow: null,
      // `ACHIEVEMENT` turida `refId` **bo'sh qoladi** (§3.25), ya'ni
      // kitobga o'tish faqat shu havola orqali. Ilova `/book/<id>`
      // ni taniydi, `bookId` esa hodisa `payload` ida doim bor.
      deepLink: 'falaq://book/{bookId}',
      imageSource: 'BOOK_COVER',
      imageUrl: '',
      actions: [],
      dailyLimit: null,
    },
    {
      code: 'STREAK_RESET',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: 'Seriya uzildi',
        'uz-Cyrl': 'Серия узилди',
        ru: 'Серия прервалась',
        en: 'Your streak ended',
      },
      body: {
        uz: "{previous} kunlik seriyangiz to'xtadi. Eng yaxshi natijangiz — {best} kun. Bugun yangisini boshlang.",
        'uz-Cyrl':
          '{previous} кунлик сериянгиз тўхтади. Энг яхши натижангиз — {best} кун. Бугун янгисини бошланг.',
        ru: 'Серия из {previous} дней прервалась. Ваш рекорд — {best} дней. Начните новую сегодня.',
        en: 'Your {previous}-day streak ended. Your best is {best} days. Start a new one today.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      // Kuniga bittadan ko'p bo'lishi mumkin emas, lekin chegara
      // ataylab: seriya tiklanib yana uzilsa, ikkinchi "uzildi"
      // xabari foydalanuvchini bezovta qilardi.
      dailyLimit: 1,
    },
    {
      code: 'FREEZE_USED',
      type: 'ACHIEVEMENT',
      isActive: true,
      title: {
        uz: 'Muzlatish ishlatildi',
        'uz-Cyrl': 'Музлатиш ишлатилди',
        ru: 'Использована заморозка',
        en: 'Freeze used',
      },
      body: {
        uz: "Kecha o'qimadingiz, lekin seriyangiz saqlandi — {streak} kun.",
        'uz-Cyrl': 'Кеча ўқимадингиз, лекин сериянгиз сақланди — {streak} кун.',
        ru: 'Вчера вы не читали, но серия сохранилась — {streak} дней.',
        en: "You didn't read yesterday, but your streak is safe — {streak} days.",
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'NONE',
      imageUrl: '',
      actions: [],
      dailyLimit: 1,
    },
    {
      code: 'INVITE_ACCEPTED',
      type: 'ACHIEVEMENT',
      isActive: true,
      // `{friend}` doim to'ldiriladi: ismi yo'q foydalanuvchida
      // chaqiruvchi `UNNAMED_FRIEND` ("Do'stingiz") ni uzatadi,
      // aks holda `render` kalitni o'z holicha qoldirib, sarlavha
      // "{friend} taklifingizni qabul qildi" bo'lib chiqardi.
      title: {
        uz: '{friend} taklifingizni qabul qildi',
        'uz-Cyrl': '{friend} таклифингизни қабул қилди',
        ru: 'Приглашение принято: {friend}',
        en: '{friend} accepted your invitation',
      },
      // Daqiqa soni yozilmaydi: u `earnRules[INVITE]` dagi
      // `inviteeMinMinutes` sozlamasi va admin uni o'zgartirsa
      // matn yolg'on bo'lib qolardi.
      body: {
        uz: "Do'stingiz o'qishni boshlagach, yong'oqlar hisobingizga qo'shiladi.",
        'uz-Cyrl': 'Дўстингиз ўқишни бошлагач, ёнғоқлар ҳисобингизга қўшилади.',
        ru: 'Как только друг начнёт читать, орехи поступят на ваш счёт.',
        en: 'Once your friend starts reading, the acorns land in your balance.',
      },
      eyebrow: null,
      deepLink: '',
      imageSource: 'AVATAR',
      imageUrl: '',
      actions: [],
      // Havolani ko'pchilikka ulashgan odam o'n xabardan keyin
      // to'xtaydi — qolgan takliflar baribir `INVITE_QUALIFIED`
      // da ko'rinadi.
      dailyLimit: 10,
    },
  ],
  limits: {
    gamificationPushMaxPerDay: 2,
    quietHours: { enabled: true, from: '22:30', to: '08:00' },
  },
};
