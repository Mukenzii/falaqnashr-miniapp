import * as Joi from 'joi';

/**
 * Ilova ishga tushganda environment o'zgaruvchilari shu sxema bo'yicha
 * tekshiriladi. Noto'g'ri/yetishmayotgan qiymat bo'lsa, ilova ishga
 * tushmaydi (fail-fast).
 */
export const envValidationSchema = Joi.object({
  // App
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  APP_PORT: Joi.number().default(3000),
  APP_NAME: Joi.string().default('Falaq'),
  API_PREFIX: Joi.string().default('api'),
  DEFAULT_LANGUAGE: Joi.string().valid('uz', 'uz-Cyrl', 'ru', 'en').default('uz'),
  // Marketing havolalari shundan quriladi (`/ochish?manba=...`).
  PUBLIC_SITE_URL: Joi.string().uri().default('https://falaqnashr.uz'),

  // Database
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().allow('').required(),
  DB_NAME: Joi.string().required(),
  DB_SYNCHRONIZE: Joi.boolean().default(false),
  DB_LOGGING: Joi.boolean().default(false),

  // JWT
  JWT_ACCESS_SECRET: Joi.string().min(16).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('30d'),

  // Sessiya — bitta akkauntdagi maksimal faol qurilmalar soni
  MAX_DEVICES_PER_ACCOUNT: Joi.number().min(1).default(2),

  // Play/AppStore review akkaunti — bu raqamga SMS yuborilmaydi, kod fixed.
  // Ikkalasi ham berilsa faollashadi. Ixtiyoriy (productionda ham bo'lishi mumkin).
  // TEST_CODE bo'sh bo'lmasa kamida 5 belgi — doimiy "backdoor" kod zaif bo'lmasin.
  TEST_PHONE: Joi.string().allow('').optional(),
  TEST_CODE: Joi.string().min(5).allow('').optional(),

  // SUPER_ADMIN seed (admin panel kirishi). Ikkalasi ham berilsa ishga tushishda
  // yaratiladi (mavjud bo'lsa o'tkazib yuboriladi). Parol kamida 8 belgi.
  SUPER_ADMIN_EMAIL: Joi.string().email().allow('').optional(),
  SUPER_ADMIN_PASSWORD: Joi.string().min(8).allow('').optional(),

  // Rate limiting (so'rovlar chegarasi, IP bo'yicha)
  THROTTLE_TTL: Joi.number().default(60), // oyna (sekund)
  THROTTLE_LIMIT: Joi.number().default(100), // oynadagi umumiy limit

  // CORS — vergul bilan ajratilgan ruxsat etilgan origin'lar; bo'sh bo'lsa
  // barchasi ochiq (faqat dev uchun qulay).
  CORS_ORIGINS: Joi.string().allow('').optional(),

  // Redis
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),
  /**
   * Redis mantiqiy bazasi (0–15).
   *
   * Bitta Redis serverida bir nechta muhit ishlasa **majburiy**:
   * keshlar (`cache:*`), OTP kalitlari va BullMQ navbatlari bir xil
   * nomda bo'ladi, ya'ni staging prod keshiga yozib, prod navbatidagi
   * ishni o'g'irlab ketardi.
   */
  REDIS_DB: Joi.number().integer().min(0).max(15).default(0),

  // OTP
  // Prodda **5 xona** (mahsulot qarori, 2026-11-05): do'kondagi eski
  // ilova versiyalari faqat 5 katak chizadi, 6 ga o'tilsa o'sha
  // versiyadagi hamma foydalanuvchi kira olmaydi (prodda 12 000+).
  // Yangi v2 ilovasi uzunlikni serverdan biladi, ya'ni 5 ham, 6 ham
  // ishlaydi — demak cheklov faqat eski versiyalar uchun.
  // Uzunlikni o'zgartirish **majburiy yangilanish** bilan birga
  // chiqarilsin; shu sababli productionda Joi 5 dan boshqasini
  // qabul qilmaydi (fail-fast, OTP_DEMO_MODE bilan bir xil naqsh).
  OTP_LENGTH: Joi.number()
    .min(4)
    .max(8)
    .default(5)
    .when('NODE_ENV', { is: 'production', then: Joi.valid(5) }),
  OTP_TTL: Joi.number().default(300),
  OTP_RESEND_TTL: Joi.number().default(60),
  OTP_MAX_ATTEMPTS: Joi.number().default(5),
  // Xavfsiz default: false. Productionda demo rejim (kodni javobda qaytarish)
  // butunlay taqiqlanadi — aks holda ilova ishga tushmaydi (fail-fast).
  OTP_DEMO_MODE: Joi.boolean()
    .default(false)
    .when('NODE_ENV', { is: 'production', then: Joi.valid(false) }),

  // SMS (Eskiz.uz) — yagona provayder. Productionda email/parol majburiy
  // (aks holda ilova ishga tushmaydi — fail-fast). Dev/test'da ixtiyoriy:
  // creds bo'lmasa SMS xato beradi, lekin demo rejim yoki test akkaunt ishlaydi.
  ESKIZ_BASE_URL: Joi.string().uri().default('https://notify.eskiz.uz/api'),
  ESKIZ_EMAIL: Joi.string()
    .allow('')
    .optional()
    .when('NODE_ENV', { is: 'production', then: Joi.string().required().disallow('') }),
  ESKIZ_PASSWORD: Joi.string()
    .allow('')
    .optional()
    .when('NODE_ENV', { is: 'production', then: Joi.string().required().disallow('') }),
  ESKIZ_FROM: Joi.string().default('4546'),
  // Qoldiq nazorati chegarasi: shu qiymatdan oshmasa Telegramga xabar ketadi.
  ESKIZ_MIN_BALANCE: Joi.number().integer().min(0).default(200),

  // OAuth (Google / Apple) — vergul bilan ajratilgan client_id'lar
  GOOGLE_CLIENT_IDS: Joi.string().allow('').optional(),
  APPLE_CLIENT_IDS: Joi.string().allow('').optional(),
  // Telegram Mini App sign-in; when empty, `POST /auth/telegram` returns 503.
  TELEGRAM_MINIAPP_BOT_TOKEN: Joi.string().allow('').optional(),
  TELEGRAM_MINIAPP_AUTH_MAX_AGE: Joi.number().integer().min(60).default(3600),
  // Mini App bot chat (phone registration): the button's address and the
  // webhook secret (1-256 chars of A-Z a-z 0-9 _ -); empty turns the chat off.
  TELEGRAM_MINIAPP_URL: Joi.string().uri({ scheme: 'https' }).allow('').optional(),
  TELEGRAM_BOT_WEBHOOK_SECRET: Joi.string()
    .pattern(/^[A-Za-z0-9_-]{16,256}$/)
    .allow('')
    .optional(),

  // Fayl saqlash — Cloudflare R2 (S3-mos). Bo'sh bo'lsa fayl yuklash o'chiq
  // (so'rovда aniq xato qaytadi), ilova baribir ishga tushadi.
  R2_ACCOUNT_ID: Joi.string().allow('').optional(),
  R2_ACCESS_KEY_ID: Joi.string().allow('').optional(),
  R2_SECRET_ACCESS_KEY: Joi.string().allow('').optional(),
  R2_BUCKET: Joi.string().allow('').optional(),
  R2_CONTENT_BUCKET: Joi.string().allow('').optional(),
  R2_PUBLIC_URL: Joi.string().uri().allow('').optional(),

  // Kontent shifrlash (envelope encryption). CONTENT_MASTER_KEK — base64'da
  // aniq 32 bayt (AES-256). Bo'sh bo'lsa shifrlash o'chiq, lekin productionда
  // majburiy — aks holda kontent pipeline ishlamaydi (fail-fast).
  // Telegram ogohlantirishlari (ixtiyoriy — berilmasa xabar yuborilmaydi).
  TELEGRAM_BOT_TOKEN: Joi.string().allow('').optional(),
  TELEGRAM_CHAT_ID: Joi.string().allow('').optional(),
  // Forum guruhdagi mavzu id'si (ixtiyoriy). Topics yoqilmagan guruhda kerak emas.
  TELEGRAM_TOPIC_ID: Joi.number().integer().positive().optional(),

  CONTENT_MASTER_KEK: Joi.string()
    .base64()
    .allow('')
    .optional()
    // Productionда bo'sh bo'lmagan base64 majburiy (shifrlash o'chiq qolmasin).
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().base64().min(44).required().disallow(''),
    }),
  CONTENT_KEK_ID: Joi.string().default('v1'),
  CONTENT_UPLOAD_URL_TTL: Joi.number().default(3600),
  CONTENT_PREVIEW_URL_TTL: Joi.number().default(600),
  CONTENT_KEEP_ORIGINAL: Joi.boolean().default(false),
  LIBREOFFICE_PATH: Joi.string().allow('').optional(),
  CONTENT_CONVERT_TIMEOUT_MS: Joi.number().default(120000),

  // Litsenziya / to'liq kontent delivery
  LICENSE_DAYS: Joi.number().default(30),
  CONTENT_DELIVERY_URL_TTL: Joi.number().default(3600),

  // FCM push (service account JSON, base64). Bo'sh — push o'chiq, in-app ishlaydi.
  FCM_SERVICE_ACCOUNT: Joi.string().allow('').optional(),

  // Payme Merchant API. Bo'sh bo'lsa to'lov o'chiq (checkout 503, webhook -32504).
  // Productionда merchant_id va key majburiy (aks holda real to'lov ishlamaydi).
  PAYME_MERCHANT_ID: Joi.string()
    .allow('')
    .optional()
    .when('NODE_ENV', { is: 'production', then: Joi.string().required().disallow('') }),
  PAYME_KEY: Joi.string()
    .allow('')
    .optional()
    .when('NODE_ENV', { is: 'production', then: Joi.string().required().disallow('') }),
  PAYME_TEST_KEY: Joi.string().allow('').optional(),
  PAYME_CHECKOUT_URL: Joi.string().uri().default('https://checkout.paycom.uz'),
  PAYME_RETURN_URL: Joi.string().uri().allow('').optional(),

  // ── Payme Subscribe API (saqlangan karta, avto-yangilash) ──────────
  PAYME_SUBSCRIBE_URL: Joi.string().uri().default('https://checkout.paycom.uz/api'),
  /** Berilmasa `PAYME_KEY` ishlatiladi. */
  PAYME_SUBSCRIBE_KEY: Joi.string().allow('').optional(),
  /**
   * Karta tokeni shifrlash kaliti: `openssl rand -base64 32`.
   *
   * Uzunlik **shu yerda** tekshiriladi, chunki keyin bilinmaydi: noto'g'ri
   * kalit bilan ilova muammosiz ko'tariladi va faqat karta qo'shishga
   * urinilganda 503 beradi — sababi esa sozlamada bo'lib, javobda
   * ko'rinmaydi. `base64()` o'zi alifboni tekshiradi, baytni emas.
   */
  PAYME_CARD_KEK: Joi.string()
    .base64()
    .custom((value: string, helpers) => {
      const bytes = Buffer.from(value, 'base64').length;
      return bytes === 32 ? value : helpers.error('any.invalid');
    })
    .messages({
      'any.invalid': "PAYME_CARD_KEK base64 dekodlangandan keyin aniq 32 bayt bo'lishi kerak",
    })
    .allow('')
    .optional(),

  /**
   * Bitta to'lovning maksimal summasi — so'mda, **xavfsizlik tasmasi**.
   *
   * Payme test kabineti yo'q muhitlarda sinov **haqiqiy kassada** va
   * haqiqiy kartada bo'ladi. Chegara qo'yilsa, tasodifan 299 999
   * so'mlik tarifni to'lab yuborish mumkin emas: server chekni
   * yaratishdan **oldin** rad etadi.
   *
   * Productionda **berilmaydi** (chegara yo'q).
   */
  PAYME_MAX_CHARGE_SOM: Joi.number().integer().positive().optional(),
  // Fiskalizatsiya (soliq cheki) global default. Kitob/tarifда alohida berilsa
  // ustuvor. MXIK + package_code ikkalasi bo'lsa chekka detail qo'shiladi.
  PAYME_FISCAL_MXIK: Joi.string().allow('').optional(),
  PAYME_FISCAL_PACKAGE_CODE: Joi.string().allow('').optional(),
  PAYME_FISCAL_VAT_PERCENT: Joi.number().min(0).max(100).default(0),
});
