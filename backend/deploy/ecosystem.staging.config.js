/**
 * PM2 — STAGING (integratsiya muhiti).
 *
 * Repo'dagi `ecosystem.config.js` dan **ataylab alohida**: u
 * `NODE_ENV: 'production'` ni majburlaydi (prodda bayroq unutilsa
 * mock to'lov yoqilib ketmasligi uchun). Staging esa aynan
 * `development` da ishlashi kerak — shunda haqiqiy Payme/Eskiz
 * kalitlari talab qilinmaydi va integratsiya uchun mock to'lov
 * endpointlari ochiladi.
 *
 * Fayl nomi **`.config.js` bilan tugashi shart**: aks holda PM2 uni
 * konfig emas, oddiy skript deb ishga tushiradi va ilova ko'tarilmaydi.
 *
 * Ishga tushirish:  pm2 start ecosystem.staging.config.js
 * Qayta yuklash:    pm2 reload falaq-staging-api
 */
module.exports = {
  apps: [
    {
      name: 'falaq-staging-api',
      script: 'dist/main.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      // Proddan kichikroq: bu muhitda og'ir konvertatsiya kutilmaydi.
      max_memory_restart: '512M',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      time: true,
      merge_logs: true,
      env: {
        NODE_ENV: 'development',
      },
    },
  ],
};
