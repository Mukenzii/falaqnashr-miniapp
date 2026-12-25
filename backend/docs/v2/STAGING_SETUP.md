# Staging muhiti — tuzilishi va yangilash

> Integratsiya muhiti: **https://<STAGING_DOMEN>**
> Jamoalar uchun qo'llanmalar: [`STAGING_MOBILE.md`](STAGING_MOBILE.md),
> [`STAGING_ADMIN.md`](STAGING_ADMIN.md).
>
> Bu fayl — **operator uchun**: nima qayerda turibdi va yangilanish
> qanday qilinadi.

## 1. Nima qayerda

| | Prod | Staging |
|---|---|---|
| Katalog | `/var/www/falaq-backend` | `/var/www/falaq-staging` |
| Branch | `production` | `v2` |
| Port | `3000` | `3010` |
| PM2 | `falaq-api` | `falaq-staging-api` |
| PM2 konfigi | `ecosystem.config.js` | `ecosystem.staging.config.js` |
| Baza | `falaq` | `falaq_staging` |
| R2 bucketlar | prod'niki | `test` + `test-content` |
| Redis | `db 0` | **`db 1`** |
| nginx | `/etc/nginx/sites-available/falaq-api` | `…/falaq-staging` |
| `NODE_ENV` | `production` | `development` |

Ikkalasi **bitta serverda**, lekin hech narsani bo'lishmaydi: alohida
baza, alohida Redis mantiqiy bazasi, o'z JWT kalitlari va o'z
`CONTENT_MASTER_KEK` i.

## 2. Nega `NODE_ENV=development`

Joi `NODE_ENV` uchun faqat `development | production | test` ni qabul
qiladi — `staging` degan qiymat yo'q. `development` tanlangani
**ataylab**:

- haqiqiy Eskiz/Payme kalitlari talab qilinmaydi;
- `OTP_DEMO_MODE=true` ishlaydi (productionda Joi uni `false` ga
  majburlaydi);
- integratsiya uchun mock to'lov endpointlari ochiladi
  (`NonProductionGuard` faqat `development`/`test` da ruxsat beradi).

Shu sababli staging **repo'dagi `ecosystem.config.js` bilan ishga
tushirilmaydi**: u `NODE_ENV: 'production'` ni majburlaydi va yuqoridagi
hamma qulaylik yo'qoladi.

## 3. Yangilash (odatiy)

```bash
ssh root@<SERVER_IP>
cd /var/www/falaq-staging

git pull origin v2
npm ci                      # package-lock o'zgargan bo'lsa
npm run build
npm run migration:run       # yangi migratsiya bo'lsa
pm2 reload falaq-staging-api
pm2 logs falaq-staging-api --lines 30
```

`git pull` da token so'ralsa: remote **ataylab tokensiz** yozilgan
(token diskda qolmasin). Bir martalik:

```bash
git -c credential.helper='!f() { echo username=<user>; echo password=<token>; }; f' pull origin v2
```

## 4. Noldan qurish

```bash
createdb falaq_staging
git clone --branch v2 <repo> /var/www/falaq-staging
cd /var/www/falaq-staging && npm ci

# .env — prod'dan NUSXA OLMANG; quyidagilar albatta boshqa bo'lsin:
#   DB_NAME=falaq_staging, REDIS_DB=1, NODE_ENV=development
#   JWT_ACCESS_SECRET / JWT_REFRESH_SECRET — yangi (openssl rand -base64 48)
#   CONTENT_MASTER_KEK — yangi (openssl rand -base64 32)
#   ESKIZ_*, PAYME_*, FCM_SERVICE_ACCOUNT, TELEGRAM_* — BO'SH
#   R2_* — staging bucketlari (prod'niki EMAS). R2_PUBLIC_URL ommaviy
#     o'qish manzili bo'lsin (pub-xxx.r2.dev), S3 endpoint EMAS.
#   OTP_DEMO_MODE=true
#   SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD — adminka kirishi uchun
chmod 600 .env

npm run build
npm run schema:bootstrap    # toza bazada sxema + 53 migratsiya belgilanadi
npm run migration:run
npm run seed:settings       # sozlamalar katalogi (18 kalit)
npm run seed                # demo kitob/muallif/tarif
npm run seed:banners-v2     # v2 banner maqsadlari (PLAN/SUBSCRIPTION_PAGE/REWARDS/LEADERBOARD/BOOK_LISTEN)

cp deploy/ecosystem.staging.config.js ecosystem.staging.config.js
pm2 start ecosystem.staging.config.js && pm2 save

cp deploy/nginx/falaq-staging.conf /etc/nginx/sites-available/falaq-staging
ln -s /etc/nginx/sites-available/falaq-staging /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d <domen> --agree-tos --redirect
```

**Diqqat:** PM2 konfig faylining nomi `.config.js` bilan tugashi shart.
`ecosystem.staging.js` deb nomlansa PM2 uni konfig emas, oddiy **skript**
deb ishga tushiradi va ilova umuman ko'tarilmaydi.

## 5. Prodga tegib ketmaslik uchun qoidalar

- **R2 kalitlarini prod'dan ko'chirmang.** Staging admini `replaceImage`
  orqali prod faylini o'chirib yuborishi mumkin. Staging o'z bucketlarida:
  `test` (ommaviy rasmlar) va `test-content` (maxfiy kontent).
- **`CONTENT_MASTER_KEK` prod'niki bo'lmasin** — aks holda staging prod
  kontentini ocha oladi.
- **`REDIS_DB` ni o'zgartirmang.** `0` — prod. Bir xil bo'lsa keshlar
  (`cache:*`), OTP kalitlari va **BullMQ navbatlari** aralashadi: staging
  worker'i prod ishini olib bajarib yuborardi.
- **FCM bo'sh qolsin** — prod foydalanuvchilarining telefoniga push
  ketmasin.

## 6. Ataylab qilingan tanlovlar

Bular xato emas, qaror — bilib turib shunday qoldirilgan:

| Narsa | Holat | Sabab |
|---|---|---|
| Swagger (`/api/docs`) | **ochiq** (prodda `auth_basic` ortida) | Ikki jamoaning asosiy ish quroli. Ochadigani — API shakli; maxfiy ma'lumot emas. Yopish kerak bo'lsa nginx shablonidagi izohga qarang. |
| CORS | ochiq (`origin: true`) | `NODE_ENV=development` oqibati; integratsiyada brauzerdan chaqirishni osonlashtiradi. |
| `helmet` | o'chiq | Faqat productionda yoqiladi (`main.ts`). |
| Mock to'lov | ochiq | Jamoalar haqiqiy Payme'siz obuna/xarid oqimini sinashi uchun. Pul harakatlanmaydi, baza alohida. |
| OTP kodi javobda | ha | SMS yuborilmaydi. Prodda Joi buni `false` ga majburlaydi. |

Agar staging manzili keng tarqalsa (sertifikat shaffoflik jurnallaridan
ham topish mumkin), birinchi navbatda Swagger'ni yoping — qolgani
stagingda zarar keltirmaydi.

## 7. Tekshirish

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://<STAGING_DOMEN>/api/v1/settings
curl -s https://<STAGING_DOMEN>/api/v1/app-config | head -c 200
pm2 list
```

Redis ajratilganini tekshirish:

```bash
redis-cli -n 1 DBSIZE    # staging
redis-cli -n 0 DBSIZE    # prod
```

## 8. Adminka kirishi

```bash
grep SUPER_ADMIN /var/www/falaq-staging/.env
```
