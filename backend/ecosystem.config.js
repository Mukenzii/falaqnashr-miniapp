/**
 * PM2 process manager konfiguratsiyasi — production serverda ilovani boshqaradi.
 * Ishga tushirish:  pm2 start ecosystem.config.js --env production
 * Qayta yuklash:    pm2 reload falaq-api
 * Loglar:           pm2 logs falaq-api
 *
 * Eslatma: env qiymatlari asosan root'dagi `.env` faylidan o'qiladi (ConfigModule).
 * Bu yerda faqat PM2 va NODE_ENV uchun zarur minimal sozlama beriladi.
 */
module.exports = {
  apps: [
    {
      name: 'falaq-api',
      // Build natijasi (npm run build → dist/main.js). TS emas, kompilyatsiya qilingan JS.
      script: 'dist/main.js',
      cwd: __dirname,
      // Bitta instans yetarli (OTP/SMS, FCM). Yuk oshsa cluster'ga o'tish mumkin:
      // instances: 'max', exec_mode: 'cluster' — lekin avval stateless ekanini tekshiring.
      instances: 1,
      exec_mode: 'fork',
      // Xotira chegarasi — leak bo'lsa avtomatik restart (himoya).
      // 1G: Word → EPUB konvertatsiyasi faylni butunlay xotirada ishlaydi
      // (manba ≤50MB + docx + HTML + rasmlar + zip). 500M da katta hujjat
      // konvertatsiya o'rtasida restart keltirib chiqarardi — bu butun API'ni
      // uzardi, nafaqat o'sha ishni. Serverda ~2.8G bo'sh.
      max_memory_restart: '1G',
      // Crash bo'lsa qayta urinish, lekin loop'ga tushmasin.
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      // Loglar — vaqt belgisi bilan.
      time: true,
      merge_logs: true,
      // Default ham `production`: bu fayl faqat production serverida
      // ishlatiladi, va `--env production` unutilsa ilova dev rejimida
      // ko'tarilib ketardi. Dev rejimi esa mock to'lov provayderini yoqadi
      // (har qanday to'lov muvaffaqiyatli) — ya'ni bitta unutilgan bayroq
      // tekin obuna degani bo'lardi. Endi eng yomon holatda ilova Payme
      // kalitlari yo'qligidan **baland ovoz bilan** ishga tushmaydi.
      env: {
        NODE_ENV: 'production',
      },
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
