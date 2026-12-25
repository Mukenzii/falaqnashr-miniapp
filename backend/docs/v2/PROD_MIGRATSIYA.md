# Prod v2 migratsiyasi — runbook

> Holat: **mashq qilingan** (2026-11-05, prod nusxasida). Pastdagi
> raqamlar o'lchangan, taxmin emas.
>
> **DIQQAT (2026-11-13):** mashq **56 migratsiya** bilan o'tkazilgan,
> hozir **68** ta. Chiqishdan oldin §9 bo'yicha mashqni takrorlang —
> yangi 12 tasi `payme_cards`/`payme_receipts` va `settings` ga
> tegadi, lekin o'lchanmagan.
>
> Operator uchun: ketma-ket bajariladigan buyruqlar, har qadamda
> nima kutilishi va qaysi holatda to'xtash.

## 1. Nima o'zgaradi

| | Hozir (prod) | Keyin |
|---|---|---|
| Migratsiyalar | 13 | **77** (64 tasi qo'shiladi) |
| Jadvallar | 26 | **62** (`payme_cards`, `payme_receipts` qo'shildi) |
| Sozlama kalitlari | 0 | **29** (`seed:settings`) |
| Baza hajmi | 75 MB | ~80 MB |
| Branch | `production` | `v2` |

Ma'lumot **yo'qolmaydi**: mashqda 12 586 foydalanuvchi, 10 051
qurilma, 398 sharh, 3 457 obuna va 117 438 bildirishnoma to'liq
qoldi.

## 2. Mashq natijalari (2026-11-05)

Prod `pg_dump` dan alohida bazaga tiklab, butun zanjir yurgizildi:

| O'lchov | Natija |
|---|---|
| `pg_dump` (75 MB baza) | **4 sekund**, 18 MB fayl |
| `pg_restore` | **4 sekund** |
| 56 migratsiya | **41 sekund**. Mashqdan keyin yana 6 tasi qo'shildi (ikki bo'sh jadval, ikki ustun, ikki sozlama yangilanishi) — ular bo'sh jadvalga va `settings` ga tegadi, ya'ni vaqtga sezilmas ta'sir qiladi. |
| `seed:settings` | ~2 sekund, 28 kalit yozildi |
| **Jami kutilayotgan downtime** | **~1 daqiqa** (zaxira bilan ~1,5 daqiqa) |

Tekshirilgan yakuniy holat (mashq 56 migratsiya bilan o'tkazilgan): 60 jadval,
69 migratsiya, 29 sozlama,
`moderationMode: PRE`, do'stlar reytingida `minMinutesToAppear: 0`,
3-darajada `refId: FRAME_GOLD`, **398 sharh `APPROVED`** va 19
kitobda reyting joyida.

## 3. O'chirish/buzish xavfi — o'lchangan

| Xavf | Tekshiruv natijasi |
|---|---|
| `CleanupDuplicateDevices` qurilma o'chiradi | **0 qator.** Prodda 10 051 qurilmaning **hammasida** litsenziya kaliti (`publicKey`) bor, uchala qadam ham ularni chetlab o'tadi. `CleanupDuplicateFcmTokens` allaqachon bajarilgan. |
| Bildirishnoma o'chirish (`AddNotificationV2Fields`) | Faqat `down()` da. `up()` xavfsiz. |
| `ClaimFinishedBooks` dagi `DELETE` | Faqat `down()` da. |
| `notifications` ga UNIQUE indeks | **Partial** (`WHERE send_id IS NOT NULL`) — mavjud 117 938 qator chetda, ziddiyat imkonsiz. |
| Sharhlar yo'qolishi (PRE moderatsiya) | **Yo'q.** `AddReviewModeration` eski 398 sharhni `APPROVED` qiladi (+15 yong'oq berilmaydi), keyin `ReviewPreModeration` reytinglarni qayta hisoblaydi. |
| Katta jadvalga `ALTER` | `notifications` (117 938 qator, 36 MB) ga 8 ta `ADD COLUMN` — PostgreSQL da metadata amali, bir zumda. |

## 3b. Do'kondagi eski ilova (v1) ishlashda davom etadimi

> Bu bo'lim **2026-11-13 da qo'shildi**. Runbook'ning birinchi
> tahririda u yo'q edi — migratsiya, env va ma'lumot yo'qolishi
> tekshirilgan, lekin "eski ilova buzilmaydimi" degan savol
> berilmagan. Prod rejasi uchun bu asosiy savol.

Backend do'kondagi ilovadan **oldin** yangilanadi, ya'ni deploydan
keyin bir necha hafta davomida v1 ilovasi yangi backendga so'rov
yuboradi. Butun `production..v2` farqi shu ko'z bilan ko'rib chiqildi.

**Xulosa: v1 ishlashda davom etadi.** Kirish, kitob ochish, o'qish
sessiyasi, kutubxona, to'lov — hammasi joyida. Hech bir endpoint
o'chirilmagan yoki qayta nomlanmagan; mobil so'rov DTO'larida
qattiqlashtirish yo'q (yangi parametrlarning hammasi ixtiyoriy);
`IsLatinScript` va `LocalizedTextMax` faqat admin DTO'larida.

| Nima | v1 ga ta'siri | Holati |
|---|---|---|
| **Sharh tugatish sharti** | Tugatmagan foydalanuvchi `403 REVIEW_NOT_ALLOWED` olardi; ko'p bobli audiokitobda **umuman** sharh qoldira olmasdi (`chapterIndex` yo'q) | **Sozlama ostiga olindi** — `reviewSettings.requireCompletion`, standart `false`. Yangi ilova chiqqanda yoqiladi (§8) |
| `409 DOWNGRADE_NOT_ALLOWED` | Faol obuna formatlarini qamrovchi arzonroq tarif tanlansa, checkout endi 409 beradi. v1 da bu kod uchun ishlov yo'q | **Deploydan oldin tekshiring:** prod tariflari orasida bir-birining formatlarini to'liq qamraydiganlari bormi |
| Sharh moderatsiyasi | Rejim `POST` — sharh darhol ko'rinadi, prodning avvalgi xulqi saqlanadi. Eski sharhlar migratsiyada `APPROVED` qilinadi, reytinglar tushmaydi | **Hal qilindi** (2026-11-13). `PRE` ga o'tilsa, navbatni kuzatadigan odam kerak |
| `GET /settings` oq ro'yxati | Endi faqat `contacts` va `support` qaytadi | **Deploydan oldin tekshiring:** `SELECT key FROM settings` — reyestrda yo'q kalit bo'lsa, u jimgina yo'qoladi |
| `edition.toc` ro'yxatlardan chiqdi | `GET /books`, `/library`, `/library/continue` da `toc` yo'q; `GET /books/:id` da qoladi | Ilova mundarijani kitob sahifasidan oladi — xavfsiz |
| Yangi `NotificationType` qiymatlari | `ACHIEVEMENT`, `SUBSCRIPTION_EXPIRY`, `SYSTEM` ro'yxatga tushadi | v1 enum'ni qat'iy dekodlasa element tashlanishi mumkin — kuzating |
| Tugatilgan kitob `continue` dan chiqadi | "Davom ettirish" da ko'rinmaydi (#27 tuzatishi) | Ataylab |
| Qidiruv kengaydi, bannerlar auditoriya bo'yicha | Ko'proq natija; metasiz eski bannerlar hammaga ko'rinadi | Xavfsiz |
| `POST /purchases/:id/confirm`, `/subscriptions/:id/confirm` | Prodda 404 (`NonProductionGuard`) | v1 ilova bu marshrutlarni chaqirmaydi (`payment_service.dart`) |

**Deploydan oldin bajariladigan uchta so'rov** (faqat o'qish):

```sql
-- 1. OTP uzunligi: productionda Joi faqat 5 ni qabul qiladi.
--    6 bo'lsa ilova UMUMAN ko'tarilmaydi (fail-fast).
--    (bu .env dan o'qiladi: grep '^OTP_LENGTH=' .env)

-- 2. Reyestrda yo'q sozlama kaliti bormi (GET /settings dan yo'qoladi)
SELECT key FROM settings ORDER BY key;

-- 3. Ichma-ich formatli tariflar bormi (409 DOWNGRADE_NOT_ALLOWED)
SELECT id, name->>'uz' AS nomi, formats, price, "isActive"
  FROM subscription_plans WHERE deleted_at IS NULL ORDER BY price;
```

## 4. Env — tekshirilgan

Prod `.env` da **66 Joi kalitidan majburiylarining hammasi bor**.
Yetishmaganlari faqat ixtiyoriylar: `TEST_PHONE`,
`LIBREOFFICE_PATH`, `PAYME_RETURN_URL`.

Kritik qiymatlar (tekshirilgan):

- `NODE_ENV=production`, `DB_SYNCHRONIZE=false` ✅
  (**`true` bo'lsa indekslarni tushirib yuboradi** — 6-bo'limga qarang)
- `REDIS_DB` berilmagan → `0` ✅ (staging `1`, aralashmaydi)
- `OTP_DEMO_MODE=false`, `OTP_LENGTH=5` ✅
- `CONTENT_MASTER_KEK` — 32 bayt ✅
- `R2_CONTENT_BUCKET=falaq-nashr-content` ✅
- `PAYMENT_PROVIDER` berilmagan ✅ — productionda mock **ataylab**
  o'chirilgan, haqiqiy to'lov Payme Merchant API orqali
- `FCM_SERVICE_ACCOUNT`, `TELEGRAM_BOT_TOKEN` — bor ✅

`LIBREOFFICE_PATH` yo'qligi: eski `.doc` yuklash ishlamaydi
(`.docx` va EPUB ishlaydi). Kerak bo'lsa LibreOffice o'rnatiladi.

### Payme Subscribe API uchun yangi env (2026-11-05)

Saqlangan karta bilan to'lov va avtomatik yangilash shu uchta kalitga
tayanadi. **Hech biri majburiy emas** — berilmasa karta to'lovlari
`503` beradi, checkout sahifasi va Merchant API webhook'i esa
avvalgidek ishlaydi.

```bash
# Subscribe API endpointi (standart qiymat shu, o'zgartirish shart emas)
PAYME_SUBSCRIBE_URL=https://checkout.paycom.uz/api
# Kassa kalit-paroli. Bo'sh bo'lsa PAYME_KEY ishlatiladi.
PAYME_SUBSCRIBE_KEY=
# Karta tokenini bazada shifrlash kaliti — base64, aniq 32 bayt:
#   openssl rand -base64 32
PAYME_CARD_KEK=
# Bitta to'lovning maksimal summasi (so'm) — SINOV TASMASI.
# PRODUCTIONDA BERILMAYDI.
PAYME_MAX_CHARGE_SOM=
```

**`PAYME_MAX_CHARGE_SOM` nega bor:** Payme bizning kassaga **test
kabinetini yoqmadi** (2026-11-06), ya'ni sinov haqiqiy kassada va
haqiqiy kartada bo'ladi. "Kichik summa bilan sinaymiz" degan kelishuv
umidga tayanadi — jadvalda esa 299 999 so'mlik tarif turadi. Chegara
qo'yilsa, server bunday buyurtmani **chek yaratilishidan oldin** rad
etadi (`400 PAYME_AMOUNT_OVER_TEST_LIMIT`) va Payme tomonida ham hech
narsa qolmaydi.

Uchala to'lov yo'li ham shu tekshiruvdan o'tadi: checkout sahifasi,
saqlangan karta bilan to'lov va avtomatik yangilash.

**Prodga chiqishda bu kalit berilmaydi** — aks holda haqiqiy xaridlar
rad etilardi.

**`PAYME_CARD_KEK` haqida uch narsa:**

1. **Prod va stagingda boshqa-boshqa** bo'lishi kerak.
2. Noto'g'ri uzunlikdagi kalit bilan ilova **ko'tarilmaydi** (Joi
   tekshiradi) — ataylab: kalit xato bo'lsa karta saqlash jimgina
   o'chib qolardi.
3. Kalit **almashtirilsa** saqlangan tokenlar ochilmaydi va avtomatik
   yangilash to'xtaydi. Foydalanuvchilar kartani qayta qo'shishi kerak
   bo'ladi, pul esa yo'qolmaydi.

Payme'dan so'rash kerak: kassada Subscribe API yoqilganmi va uning
kalit-paroli (rasmiy hujjat: kalitni texnik qo'llab-quvvatlashdan
so'rash kerak).

## 5. Bajarish tartibi

```bash
# — 0. Oldindan: ishga tushirish uchun yashil chiroq —
#   Payme webhooklari to'xtamaydi (nginx ishlab turadi), lekin
#   migratsiya paytida /api/v1 javob bermaydi. Kam trafikli vaqt.

ssh root@<SERVER_IP>

# — 1. Zaxira (majburiy) —
cd /var/www/falaq-backend
pg_dump -Fc --no-owner --no-acl \
  -f /root/backups/prod-v2-oldin-$(date +%F-%H%M).dump "$PROD_URL"
ls -lh /root/backups/prod-v2-oldin-*.dump   # ~18 MB kutiladi

# — 2. Kodni yangilash —
git fetch origin && git checkout v2 && git pull --ff-only
npm ci --omit=dev && npm run build            # ~1 daqiqa

# — 3. Migratsiyalar —
npm run migration:run                          # ~41 sekund
#   Kutiladi: "Migration RestoreBootstrapObjects1797500000000 ...
#   has been executed successfully." va xato yo'q.
#   `LevelUnlockRefIds` ogohlantirish berishi **normal**: sozlamalar
#   hali urug'lanmagan (keyingi qadam defaults bilan yozadi).

# — 4. Sozlamalar katalogi —
npm run seed:settings                          # 28-29 kalit
#   `GET /app-config` shundan keyin ishlaydi.

# — 4b. Marafon launch kunini yozish (MAJBURIY) —
#   `yearlyChallenge.startDate` = **bugungi sana** (launch kuni).
#   Usiz: oyna **har kuni bugundan** boshlanadi, ya'ni kutilgan
#   har doim 0 (hech kim ortda emas) va eski (v1) o'qishlar
#   marafonda **sanalmaydi** — reja ishlamaydi, lekin hech narsa
#   buzilmaydi. Yozilgandan keyin reja launch kunidan yuradi.
#   Admin paneldan: Sozlamalar → Yillik marafon → `startDate`.
#   Yoki:
#   PUT /api/v1/admin/settings/yearlyChallenge
#     { "value": { …mavjud qiymat…, "startDate": "YYYY-MM-DD" } }

# — 5. Qayta ishga tushirish —
pm2 reload falaq-api
pm2 logs falaq-api --lines 50 --nostream | grep -i error   # bo'sh bo'lsin
```

**Demo ma'lumot urug'latmang** (`npm run seed`,
`seed:banners-v2`, `seed:content`) — ular faqat staging/dev uchun.
`seed:banners-v2` productionda `--force` siz o'zi ishga tushmaydi.

## 6. Keyin darhol tekshirish (smoke)

```bash
API=https://api.falaqnashr.uz/api/v1     # prod manzili
curl -s -o /dev/null -w '%{http_code}\n' "$API/books?limit=1"
curl -s -D- -o /dev/null "$API/app-config" | grep -i etag    # W/"cfg-N"
curl -s "$API/settings" | head -c 120                        # contacts, support
curl -s "$API/banners" | head -c 120
```

Keyin baza tomondan:

```sql
SELECT COUNT(*) FROM migrations;                 -- 77
SELECT COUNT(*) FROM settings;                   -- 29
SELECT COUNT(*) FROM users;                      -- o'zgarmagan
SELECT COUNT(*) FROM reviews WHERE status='APPROVED';  -- 398
SELECT COUNT(*) FROM books WHERE "reviewCount" > 0;    -- 19
```

Ilovadan: telefon bilan kirish (5 xonali kod), kitob ochish,
o'qish sessiyasi, obuna sahifasi.

## 7. Orqaga qaytarish

Migratsiyalarning `down()` lari bor, lekin **zanjirni teskari
yurish tavsiya etilmaydi**: `ReviewPreModeration` va
`RestoreBootstrapObjects` ataylab qaytarilmaydi (birinchisi
tasdiqlanmagan sharhlarni chiqarib yuborardi, ikkinchisi
indekslarni qaytadan yo'qotardi).

**To'g'ri yo'l — zaxiradan tiklash:**

```bash
pm2 stop falaq-api
psql "$ADMIN_URL" -c 'ALTER DATABASE falaq RENAME TO falaq_yiqilgan'
psql "$ADMIN_URL" -c 'CREATE DATABASE falaq'
pg_restore --no-owner --no-acl -d "$PROD_URL" \
  /root/backups/prod-v2-oldin-<sana>.dump
cd /var/www/falaq-backend && git checkout production
npm ci --omit=dev && npm run build && pm2 start falaq-api
```

`falaq_yiqilgan` ni darhol o'chirmang — sabab tahlil qilinadi.

## 8. Bilib qo'yish kerak

- **Prod sxemasi stagingdan to'liqroq bo'ladi.** Mashq shuni
  ko'rsatdi: migratsiya zanjiri 8 indeks va 5 cheklov yaratadi,
  stagingda esa ular `DB_SYNCHRONIZE` tomonidan tushirib
  yuborilgandi. `RestoreBootstrapObjects1797500000000` stagingni
  tiklaydi va prodda no-op (idempotent). Shu sababli
  **`DB_SYNCHRONIZE` hech qachon `true` bo'lmasin** — TypeORM
  entity'da nom bilan e'lon qilinmagan obyektlarni o'chiradi.
- **Bepul namunalar prodda yo'q**, ya'ni "Tanishish" tugmasi
  ko'rinmaydi: `editions[].hasPreview` hammasida `false` bo'ladi.
  Kontent jamoasi namunalarni yuklaguncha shunday.
- **Sozlamalar urug'langandan keyin** admin panel hammasini
  tahrirlaydi; narxlar, matnlar va bayroqlar kod deployini
  talab qilmaydi.
- **Eski `autoRenew` bayroqlari tozalanadi.** Bazada avtomatik
  yangilash bayrog'i yoqilgan **1 qator** bor (2026-11-06 da
  o'lchangan): uni eski mock `confirm()` qo'yib ketgan, egasi hech
  narsa yoqmagan. `ClearLegacyAutoRenew1798200000000` uni `false`
  qiladi. Usiz o'sha odam deploydan keyingi kuni "obuna yangilanmadi,
  avtomatik yangilash o'chirildi" degan **yolg'on xabar** olardi.
  Guard `renewCardId IS NULL` — rostdan yoqilgan obunaga tegmaydi.
- **Avtomatik yangilash yoqilgan holda keladi** (`subscription.autoRenew.isEnabled: true`),
  lekin **hech kimdan pul yechilmaydi**: `autoRenew` har bir mavjud
  obunada `false` va uni foydalanuvchi o'zi yoqadi. Kunlik skaner soat
  10:00 (Toshkent) da ishga tushadi va yoqilgan obuna bo'lmaguncha
  hech narsa qilmaydi. `PAYME_CARD_KEK` berilmasa karta saqlash
  umuman ishlamaydi, ya'ni yangilash ham bo'lmaydi.
- **Sharh tugatish shartini qachon yoqish kerak.**
  `reviewSettings.requireCompletion` prodga `false` bo'lib tushadi.
  Yangi ilova do'konda chiqqandan **keyin** admin paneldan
  (Sozlamalar → Sharh sozlamalari) yoqiladi. Yoqilganda eski (v1)
  ilovada audiokitob tinglab tugatgan foydalanuvchilar baho
  qoldira olmaydi — ularning progressida `chapterIndex` ham,
  `finishedAt` ham yo'q (`BACKEND_API.md §3.24`). Kerak bo'lsa
  o'sha yozuvlarga `finishedAt` to'ldiradigan migratsiya alohida
  yoziladi.
- **Marafon qarori qabul qilindi** (2026-11-05): 2026 — mini-marafon
  **4 kitob**, "ortda" hisobi launch kunidan, eski (v1) o'qishlar
  sanaladi, "Yil kitobxoni" reytingi **2027 dan**. Migratsiya
  `1797600000000` sozlamalarni qo'yadi; `startDate` ni esa operator
  yozadi (4b qadami).

## 9. Mashqni qayta o'tkazish

Kod o'zgargandan keyin mashqni takrorlash:

```bash
cd /var/www/falaq-backend
pg_dump -Fc --no-owner --no-acl -f /root/backups/mashq.dump "$PROD_URL"
psql "$ADMIN_URL" -c 'DROP DATABASE IF EXISTS falaq_v2_mashq' \
                  -c 'CREATE DATABASE falaq_v2_mashq'
pg_restore --no-owner --no-acl -d "$MASHQ_URL" /root/backups/mashq.dump

cd /var/www/falaq-staging          # v2 kodi
DB_NAME=falaq_v2_mashq npm run migration:run
DB_NAME=falaq_v2_mashq npm run seed:settings

# sxemani staging bilan solishtirish (farq bo'lmasligi kerak)
# va oxirida:
psql "$ADMIN_URL" -c 'DROP DATABASE falaq_v2_mashq'
```

`DB_NAME=` env o'zgaruvchisi `.env` dagidan ustun turadi (dotenv
mavjud qiymatni almashtirmaydi) — shuning uchun staging kodi
mashq bazasiga ishlaydi. **Buyruqdan oldin
`DB_NAME=... node -e "require('dotenv').config(); console.log(process.env.DB_NAME)"`
bilan tekshirib oling.**
