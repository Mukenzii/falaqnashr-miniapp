/**
 * Tipizatsiyalangan konfiguratsiya. `ConfigService` orqali
 * `config.get('jwt.accessSecret')` ko'rinishida ishlatiladi.
 */
export default () => ({
  app: {
    env: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.APP_PORT ?? '3000', 10),
    name: process.env.APP_NAME ?? 'Falaq',
    apiPrefix: process.env.API_PREFIX ?? 'api',
    defaultLanguage: process.env.DEFAULT_LANGUAGE ?? 'uz',
    /**
     * Ommaviy sayt manzili — marketing havolalari shundan quriladi
     * (`/ochish?manba=...`). Standart qiymat prod domeni: havola
     * noto'g'ri bo'lsa adminka ishlamay qolmaydi, shunchaki boshqa
     * domen chiqadi.
     */
    siteUrl: process.env.PUBLIC_SITE_URL ?? 'https://falaqnashr.uz',
    /** Ruxsat etilgan CORS origin'lar; bo'sh bo'lsa — barchasi (dev). */
    corsOrigins: parseList(process.env.CORS_ORIGINS),
  },
  database: {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    name: process.env.DB_NAME,
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
    logging: process.env.DB_LOGGING === 'true',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
  },
  auth: {
    /** Bitta akkauntda bir vaqtda nechta qurilma faol bo'la oladi. */
    maxDevices: parseInt(process.env.MAX_DEVICES_PER_ACCOUNT ?? '2', 10),
    /**
     * Play Market / App Store tekshiruv (review) akkauntlari (vergul bilan ajratilgan).
     * Bu raqamlarga real SMS yuborilmaydi va kod doim `testCode`ga teng bo'ladi.
     */
    testPhones: parseList(process.env.TEST_PHONES || process.env.TEST_PHONE),
    testCode: process.env.TEST_CODE,
  },
  superAdmin: {
    /** Ilova ishga tushganda seed qilinadigan SUPER_ADMIN (bo'sh — seed o'tkaziladi). */
    email: process.env.SUPER_ADMIN_EMAIL,
    password: process.env.SUPER_ADMIN_PASSWORD,
  },
  throttle: {
    /** Oyna (sekund). */
    ttl: parseInt(process.env.THROTTLE_TTL ?? '60', 10),
    /** Oynadagi umumiy so'rov limiti (IP bo'yicha). */
    limit: parseInt(process.env.THROTTLE_LIMIT ?? '100', 10),
  },
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    /** Mantiqiy baza — muhitlarni ajratish uchun (0 — standart). */
    db: parseInt(process.env.REDIS_DB ?? '0', 10),
  },
  otp: {
    length: parseInt(process.env.OTP_LENGTH ?? '5', 10),
    /** Kod amal qilish muddati (sekund). */
    ttl: parseInt(process.env.OTP_TTL ?? '300', 10),
    /** Qayta yuborish uchun kutish (sekund). */
    resendTtl: parseInt(process.env.OTP_RESEND_TTL ?? '60', 10),
    /** Noto'g'ri urinishlar chegarasi. */
    maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS ?? '5', 10),
    /** Demo rejim: kod SMS o'rniga (ham) javobda qaytariladi (faqat dev/test). */
    demo: process.env.OTP_DEMO_MODE === 'true',
  },
  sms: {
    eskiz: {
      baseUrl: process.env.ESKIZ_BASE_URL ?? 'https://notify.eskiz.uz/api',
      email: process.env.ESKIZ_EMAIL,
      password: process.env.ESKIZ_PASSWORD,
      from: process.env.ESKIZ_FROM ?? '4546',
      // Qoldiq shu qiymatdan oshmasa Telegramga ogohlantirish ketadi.
      minBalance: Number(process.env.ESKIZ_MIN_BALANCE ?? 200),
    },
  },
  storage: {
    /** Cloudflare R2 (S3-mos). Endpoint account id'dan quriladi. */
    r2: {
      accountId: process.env.R2_ACCOUNT_ID,
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      /** Ommaviy bucket — rasmlar (public-read). */
      bucket: process.env.R2_BUCKET,
      /** Maxfiy bucket — kontent (raw/content/backup). Bo'sh bo'lsa bitta bucket. */
      contentBucket: process.env.R2_CONTENT_BUCKET,
      /** Fayllarni o'qish uchun ommaviy bazaviy URL (CDN yoki r2.dev). */
      publicUrl: process.env.R2_PUBLIC_URL,
    },
  },
  /** Server nosozliklari haqida Telegram guruhga ogohlantirish. */
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    chatId: process.env.TELEGRAM_CHAT_ID,
    /**
     * Forum guruhdagi mavzu (topic) identifikatori. Guruhda Topics yoqilgan
     * bo'lsa, ogohlantirishlar aynan shu mavzuga tushadi; berilmasa — "General"ga.
     */
    topicId: process.env.TELEGRAM_TOPIC_ID,
  },

  content: {
    /**
     * Kontent shifrlash uchun master KEK (Key-Encryption-Key), base64'da 32 bayt.
     * Har fayl o'z DEK'i bilan shifrlanadi, DEK esa shu KEK bilan o'raladi
     * (envelope encryption). Bo'sh bo'lsa shifrlash o'chiq (faqat dev/CI).
     */
    masterKek: process.env.CONTENT_MASTER_KEK,
    /** KEK versiyasi — rotatsiya uchun (har asset qaysi KEK bilan o'ralganini biladi). */
    kekId: process.env.CONTENT_KEK_ID ?? 'v1',
    /** Presigned yuklash URL amal qilish muddati (sekund). */
    uploadUrlTtl: parseInt(process.env.CONTENT_UPLOAD_URL_TTL ?? '3600', 10),
    /** Preview signed URL amal qilish muddati (sekund). */
    previewUrlTtl: parseInt(process.env.CONTENT_PREVIEW_URL_TTL ?? '600', 10),
    /** LibreOffice binari (.doc → .docx uchun); PATH'da bo'lsa `soffice` yetarli. */
    libreofficePath: process.env.LIBREOFFICE_PATH || 'soffice',
    /** Word → EPUB konvertatsiya uchun LibreOffice'ga beriladigan maksimal vaqt (ms). */
    convertTimeoutMs: parseInt(process.env.CONTENT_CONVERT_TIMEOUT_MS ?? '120000', 10),
    /**
     * Xom (shifrlanmagan) original faylni shifrlangach `backup/` prefiksida
     * saqlash (TZ §6.1 zaxira). Default false — xom fayl o'chiriladi.
     */
    keepOriginal: process.env.CONTENT_KEEP_ORIGINAL === 'true',
  },
  notifications: {
    /** FCM service account JSON (base64). Bo'sh bo'lsa push o'chiq (in-app ishlaydi). */
    fcmServiceAccount: process.env.FCM_SERVICE_ACCOUNT,
  },
  licensing: {
    /** Offline litsenziya muddati (kun). PURCHASE — har delivery'da yangilanadi. */
    licenseDays: parseInt(process.env.LICENSE_DAYS ?? '30', 10),
    /** To'liq kontent signed URL amal qilish muddati (sekund). */
    contentUrlTtl: parseInt(process.env.CONTENT_DELIVERY_URL_TTL ?? '3600', 10),
  },
  oauth: {
    /** Vergul bilan ajratilgan Google client_id (audience) ro'yxati. */
    google: {
      clientIds: parseList(process.env.GOOGLE_CLIENT_IDS),
    },
    /** Vergul bilan ajratilgan Apple client_id (bundle/service id) ro'yxati. */
    apple: {
      clientIds: parseList(process.env.APPLE_CLIENT_IDS),
    },
    /**
     * Telegram Mini App sign-in. The token belongs to the bot that opens the
     * Mini App (it may differ from the alert bot in `telegram.botToken`).
     */
    telegram: {
      botToken: process.env.TELEGRAM_MINIAPP_BOT_TOKEN || undefined,
      /** How many seconds `initData` stays valid (counted from `auth_date`). */
      authMaxAge: parseInt(process.env.TELEGRAM_MINIAPP_AUTH_MAX_AGE ?? '3600', 10),
      /** Address the bot's "open" button points to (the Mini App). */
      miniAppUrl: process.env.TELEGRAM_MINIAPP_URL || undefined,
      /**
       * Secret Telegram sends with every bot update (given to `setWebhook`).
       * Empty: the bot webhook endpoint is off.
       */
      webhookSecret: process.env.TELEGRAM_BOT_WEBHOOK_SECRET || undefined,
    },
  },
  payme: {
    /** Payme kassa (merchant) id'si — checkout URL uchun. */
    merchantId: process.env.PAYME_MERCHANT_ID,
    /** Merchant API kaliti (production). Webhook Basic auth shu bilan tekshiriladi. */
    key: process.env.PAYME_KEY,
    /** Test kassa kaliti (sandbox). Bo'sh bo'lmasa u ham qabul qilinadi. */
    testKey: process.env.PAYME_TEST_KEY,
    /** Checkout bazaviy URL (default Payme production checkout). */
    checkoutUrl: process.env.PAYME_CHECKOUT_URL ?? 'https://checkout.paycom.uz',
    /** To'lovdan keyin foydalanuvchi qaytadigan URL (ixtiyoriy). */
    returnUrl: process.env.PAYME_RETURN_URL,
    /**
     * Subscribe API (saqlangan karta bilan ilova ichida to'lov va
     * avto-yangilash) — Merchant API'dan **alohida protokol**.
     */
    subscribe: {
      /** JSON-RPC endpointi (test: `checkout.test.paycom.uz/api`). */
      apiUrl: process.env.PAYME_SUBSCRIBE_URL ?? 'https://checkout.paycom.uz/api',
      /**
       * Kassa kalit-paroli (`X-Auth: {id}:{key}`). Berilmasa Merchant API
       * kaliti (`PAYME_KEY`) ishlatiladi — ko'p kassada u bir xil.
       */
      key: process.env.PAYME_SUBSCRIBE_KEY,
      /**
       * Karta tokenini bazada shifrlash kaliti — base64, aniq 32 bayt.
       * Berilmasa karta saqlash o'chiq qoladi (503).
       */
      cardKek: process.env.PAYME_CARD_KEK,
      /**
       * **Sinov tasmasi:** bitta to'lovning maksimal summasi (so'm).
       * Berilmasa chegara yo'q (production shunday ishlaydi).
       */
      maxChargeSom: process.env.PAYME_MAX_CHARGE_SOM
        ? parseInt(process.env.PAYME_MAX_CHARGE_SOM, 10)
        : undefined,
    },
    /**
     * Fiskalizatsiya (soliq cheki) uchun global default qiymatlar. Kitob/tarifda
     * alohida qiymat berilmasa shular ishlatiladi. MXIK va package_code
     * ikkalasi ham bo'lsa `CheckPerformTransaction` javobiga `detail` qo'shiladi.
     */
    fiscal: {
      mxik: process.env.PAYME_FISCAL_MXIK,
      packageCode: process.env.PAYME_FISCAL_PACKAGE_CODE,
      vatPercent: parseInt(process.env.PAYME_FISCAL_VAT_PERCENT ?? '0', 10),
    },
  },
});

/** "a,b, c" → ['a','b','c']; bo'sh bo'lsa []. */
function parseList(raw?: string): string[] {
  return (raw ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}
