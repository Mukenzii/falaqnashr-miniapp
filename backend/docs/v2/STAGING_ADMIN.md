# Staging — admin panel uchun integratsiya qo'llanmasi

> Bu hujjat **integratsiyani boshlash** uchun: ulanish, kirish, sozlamalar
> mexanizmi va stagingning o'ziga xosliklari. To'liq endpoint ro'yxati —
> [`ADMIN_API.md`](ADMIN_API.md), ekran bo'yicha batafsil —
> [`ADMIN_PANEL.md`](ADMIN_PANEL.md), bo'limlar —
> [`v2-api/`](v2-api/).
>
> Quyidagi hamma misol **jonli stagingda bajarilib tekshirilgan**
> (2026-10-29).

## 1. Ulanish

| | |
|---|---|
| Asosiy URL | `https://<STAGING_DOMEN>` |
| API prefiksi | `/api/v1` |
| Swagger | `<asosiy URL>/api/docs` — hamma endpoint, sxema va misollar |
| Muhit | `NODE_ENV=development` (ruxsat etilgan qiymatlar: `development \| production \| test`) |

## 2. Kirish

```
POST /api/v1/auth/admin/login
{ "email": "admin@staging.falaqnashr.uz", "password": "<parol>" }

→ { "data": {
      "user":   { "id": "…", "fullName": "…", "role": "SUPER_ADMIN" },
      "tokens": { "accessToken": "…", "refreshToken": "…" } } }
```

Tokenlar **`data.tokens`** ichida. Keyingi so'rovlar:
`Authorization: Bearer <accessToken>`.

Staging parolini serverdan oling (chatga yozilmagan):

```bash
grep SUPER_ADMIN /var/www/falaq-staging/.env
```

Email: `admin@staging.falaqnashr.uz` (domen nomi — shunchaki yorliq,
pochta emas).

Faqat `ADMIN` va `SUPER_ADMIN` kira oladi. Brute-force himoyasi: daqiqada
5 urinish.

## 3. Javob konverti va til

Javob shakli, xato formati va til sarlavhasi mobil bilan bir xil —
[`STAGING_MOBILE.md` §2–3](STAGING_MOBILE.md) ga qaraydi. Qisqasi:
`{ success, statusCode, message, data, timestamp, path }`; til `?lang=`
yoki `x-lang` (`uz` | `uz-Cyrl` | `ru` | `en`).

**Adminka ko'p tilli maydonni to'liq obyekt sifatida oladi** (ommaviy API
bitta tilga yassilaydi):

```json
{ "name": { "uz": "Samarqand", "uz-Cyrl": "Самарқанд", "ru": "Самарканд", "en": "Samarkand" } }
```

Yuborishda `uz` **majburiy**, qolgan tillar ixtiyoriy.

## 4. Sozlamalar — markaziy mexanizm

v2 ning katta qismi alohida jadval emas, **sozlama hujjatlari**:

```
GET /api/v1/admin/settings/:key   → { "key": "regions", "value": … }
PUT /api/v1/admin/settings/:key   ← { "value": … }        // to'liq almashtirish
```

Qoidalar:

- **To'liq almashtirish**, patch emas. Butun hujjatni yuborasiz.
- **Saqlangan zahoti jonli** — draft/publish yo'q. Ba'zi kalitlar xotirada
  60 soniya keshlanadi (`search`, `regions`, gamifikatsiya qoidalari);
  `search` va `regions` saqlangan zahoti tozalanadi, qolganlari TTL
  tugashini kutadi. PM2 cluster'da tozalash faqat so'rovni qabul qilgan
  worker'da bo'ladi.
- Server `value` ni **aynan kelganidek** saqlaydi: noma'lum maydonlarni
  tashlamaydi va qayta tartiblamaydi (panel ilova hali o'qimaydigan
  maydonlarni ham yozishi mumkin).
- Hech qachon saqlanmagan kalit uchun `200 { key, value: null }` qaytadi
  (`404` emas) — panel shunda standart qiymatlarni ko'rsatadi.
- Validatsiya **butun hujjat** bo'yicha: xato bo'lsa `400` va **hech narsa
  saqlanmaydi**. Diqqat: invariantlar **hamma kalit uchun emas** — ular
  `settings-invariants.ts` da ro'yxatga olingan kalitlarga tegishli
  (`earnRules`, `badges`, `rewards`, `avatars`, `quoteCategories`,
  `giftBoxes`, `reviewTags`, `regions` …). Ro'yxatda yo'q kalit uchun
  faqat JSON shakli tekshiriladi.
- Har o'zgarish audit jurnaliga tushadi.

Stagingda allaqachon seed qilingan 18 kalit:

```
antiCheat, avatars, badges, dailyGoal, earnRules, gamification, giftBoxes,
leaderboards, levels, notificationTemplates, prizes, referral, regions,
reviewModeration, rewards, streak, wrapped, yearlyChallenge
```

Qolgan kalitlar (`featureFlags`, `support`, `homeSections`, `search`,
`subscription`, `paymentMethods`, `celebrations`, `quoteCategories`,
`reviewTags`, `reviewSettings`, `contacts`) hali yozilmagan — ular uchun
`value: null` qaytadi, panel standartni ko'rsatadi.

## 5. Yangi bo'limlar (bu bosqichda qo'shilgan)

### Viloyatlar — `regions` kaliti

Kod **ISO 3166-2:UZ**, nom ko'p tilli, 14 ta hudud:

```json
[ { "code": "UZ-SA",
    "name": { "uz": "Samarqand", "uz-Cyrl": "Самарқанд", "ru": "Самарканд", "en": "Samarkand" },
    "sortOrder": 11, "isActive": true } ]
```

- Panel va ilova **faqat kodni** yuboradi.
- `isActive: false` — ro'yxatdan chiqarish (o'chirish emas): eski
  yozuvlardagi nom joyida qoladi. Saqlangan kodni **butunlay o'chirish
  taqiqlangan** (`400`): `users.region_code` va yetkazib berish yozuvlari
  unga tayanadi.
- Saqlashda tekshiriladi: `code` ISO 3166-2 shaklida, `name.uz` majburiy,
  `sortOrder` son, kodlar takrorlanmaydi. Xato bo'lsa `400` va hech narsa
  saqlanmaydi. Kod **normallashtiriladi** (`uz-sa` → `UZ-SA`), shuning
  uchun panel uni katta harfga keltirishi shart emas.
- `isActive` **mantiqiy** qiymat bo'lishi kerak: `"false"` satri rad
  etiladi. Aks holda viloyat faol qolaverar, admin esa uni ro'yxatdan
  chiqardim deb o'ylardi.
- O'chirishdan himoya faqat **saqlangan** hujjatga nisbatan. Sozlama hali
  yozilmagan bo'lsa birinchi `PUT` erkin — istalgan ro'yxatni yuborasiz.
  Keyingi saqlashlarda esa mavjud kodni olib tashlab bo'lmaydi.
  (Stagingda `regions` allaqachon seed qilingan, ya'ni himoya ishlayapti.)
- Hujjat **aynan kelganidek** saqlanadi, shuning uchun
  `GET /admin/settings/regions` siz yuborgan registrda qaytaradi;
  normallashtirish faqat o'qishda (`app-config`, tekshiruvlar) qo'llanadi.
- Yetkazib berish formasi `shipping.regionCode` yuboradi, jadvalda
  `regionName` ko'rsatiladi. Yetkazib berish yozuvida nom **snapshot**
  bo'lib saqlanadi (pochta yorlig'i chop etilgan bo'lishi mumkin); profil,
  g'olib va reyting qatorlarida esa joriy nom qaytadi.

### Promokodlar

```
GET    /api/v1/admin/promo-codes?page&limit&search&source&isActive
POST   /api/v1/admin/promo-codes
GET    /api/v1/admin/promo-codes/:id
PATCH  /api/v1/admin/promo-codes/:id
DELETE /api/v1/admin/promo-codes/:id              // soft-delete
POST   /api/v1/admin/promo-codes/generate         // ommaviy generatsiya
GET    /api/v1/admin/promo-codes/:id/redemptions  // foydalanishlar tarixi
```

Diqqat qiladigan joylar:

- `generate` tanasida **`code` yuborilmaydi** — server o'zi yaratadi.
  Yuborilsa `400` (tekshirildi). Qolgan maydonlar yaratishdagi bilan bir
  xil. Muvaffaqiyatli javob — **`201`**, `data`: `{ count, codes[] }`.
  Tasodifiy qism alifbosida `0`/`O` va `1`/`I` yo'q: kod og'zaki
  aytilganda yoki qo'lda yozilganda adashmaslik uchun.
- `code` registrsiz unikal, katta harfda saqlanadi. Takror → `409`.
- **Foydalanilgan kod qiymatini o'zgartirib bo'lmaydi** (`400`); o'sha
  kodni qaytarib yuborish xato emas.
- `redemptionsCount` va `totalDiscountAmount` — **faqat o'qish**, `PAID`
  yozuvlardan hisoblanadi.
- **Foydalanishlar ro'yxati hozir bo'sh qaytadi** — bu kutilgan holat:
  to'lov oqimi hali promokod yubormaydi (quyida §8).
- `status` maydoni panel chipi uchun hisoblanadi:
  `DISABLED | EXPIRED | EXHAUSTED | SCHEDULED | ACTIVE`.

## 6. Fayl saqlash (R2)

Ikkita bucket, ikki xil maqsad:

| Bucket | Nima | Kirish |
|---|---|---|
| `test` | Rasmlar: muqova, avatar, banner, ikonka | Ommaviy o'qish |
| `test-content` | Kitob fayllari: xom, shifrlangan EPUB/audio, zaxira | **Maxfiy** |

Kitob kontenti ommaviy manzildan **ochilmaydi** (tekshirildi: `404`) — u
faqat litsenziya orqali, vaqtinchalik (signed) havola bilan beriladi.
Staging bucketlari prod'nikidan alohida va shifrlash kaliti ham boshqa.

### 6.1. Ikki xil yuklash yo'li — chalkashtirmang

| | `POST /admin/uploads` | Entity rasm endpointlari |
|---|---|---|
| Nima uchun | Sozlamalarga qo'yiladigan rasm (nishon, daraja, sovg'a ikonkasi) | Muqova, avatar, muallif rasmi, banner, tarif ikonkasi |
| Misol | `POST /admin/uploads` | `POST /admin/books/:id/cover`, `POST /subscription-plans/:id/icon` |
| Hajm chegarasi | **2 MB** | **5 MB** |
| SVG | papkaga qarab qabul qilinadi | **umuman qabul qilinmaydi** |
| Eskisini o'chiradimi | **Yo'q** | Ha (`replaceImage`) |

Shuning uchun: panelda sozlama rasmini qayta yuklasangiz, eski fayl R2 da
**qolib ketadi**. Bu bilib turib shunday — sozlama hujjatida eski URL
hali ishlatilayotgan bo'lishi mumkin.

### 6.2. `POST /admin/uploads`

Javob **to'liq manzil** qaytaradi, panel uni o'zgartirmasdan saqlasin:

```json
{ "url": "https://pub-81d8e4eecc8b4a919b5397c265267a6b.r2.dev/v2/badges/<uuid>.webp",
  "name": "nishon.png", "size": 10240, "mimeType": "image/webp" }
```

- Rastr rasm avtomatik **webp** ga o'giriladi (kalit `.webp`). SVG esa
  o'girilmaydi — kalit `.svg` bo'lib qoladi.
- Maksimal **2 MB** (`MAX_UPLOAD_BYTES`). Kattasi → `413`.
- `folder` ixtiyoriy; berilmasa `gamification`. Noma'lum papka → `400`.

**Ruxsat etilgan formatlar papkaga bog'liq:**

| Papka | JPEG | PNG | WebP | SVG |
|---|:--:|:--:|:--:|:--:|
| `avatars` | — | ✓ | ✓ | — |
| `badges`, `frames` | — | ✓ | ✓ | ✓ |
| `gamification`, `levels`, `rewards`, `gift-boxes`, `notifications`, `payments`, `subscription` | ✓ | ✓ | ✓ | ✓ |

`avatars` kvadrat va ≥ 256 px kutadi; `badges`/`frames` da shaffof fon
kutiladi.

### 6.3. Tur qanday aniqlanadi

- **Saqlanadigan** fayl turini mazmun hal qiladi: rastr `sharp` bilan
  qayta kodlanadi, SVG esa parser bilan tozalanadi (ildizi `<svg>`
  bo'lmasa `400`, `on*` atributlari va tashqi havolalar olib tashlanadi).
- **Papka bo'yicha format cheklovi** esa siz yuborgan `Content-Type` ga
  qaraydi. Ya'ni noto'g'ri `Content-Type` bilan cheklovni aylanib o'tish
  mumkin, lekin natija baribir xavfsiz (qayta kodlanadi yoki tozalanadi).
  Panel to'g'ri `Content-Type` yuborsin.

## 7. Audit jurnali

`GET /api/v1/admin/audit-logs` — filtrlar bilan; yozuvda kim, qachon,
nimani (`before`/`after`).

**Diqqat: jurnal global emas.** Yozuvni umumiy interceptor emas, har bir
servis o'zi qo'shadi. Hozir qamrab olinganlari: sozlamalar, promokodlar,
tariflar v2, seriya, kitob v2 meta, banner v2, bob xaritasi, sharh
moderatsiyasi, gamifikatsiya tuzatishlari, reyting g'oliblari, yetkazib
berish, taklif moderatsiyasi, yil yakunini qayta hisoblash.

Qamrab **olinmaganlari** (o'zgarish iz qoldirmaydi): turkumlar,
kolleksiyalar, mualliflar, fayl yuklash va v1 kitob/tarif marshrutlari.
Panelda "kim o'zgartirdi" ko'rsatadigan joy qurayotgan bo'lsangiz buni
hisobga oling.

Promokodlarda ommaviy generatsiya **bitta** yozuv qoldiradi (1000 kodga
1000 qator yozilmasligi uchun).

## 8. Hali ishlamaydigan yoki ulanmagan joylar

- ~~Fayl yuklash ishlamaydi~~ — **ishlaydi** (2026-10-29).
  `POST /admin/uploads` to'liq manzil qaytaradi (rasm avtomatik `webp` ga
  o'giriladi), muqova va kontent yuklash hamda DOCX → EPUB
  konvertatsiyasini sinab ko'rish mumkin.
- **Promokod to'lovga ulanmagan** — adminka to'liq ishlaydi, lekin
  `subscribe`/`purchases` `promoCode` maydonini qabul **qilmaydi**. U
  jimgina e'tiborsiz qoldirilmaydi: `forbidNonWhitelisted` tufayli butun
  so'rov **`400`** bilan rad etiladi (`errors: ["promoCode ruxsat etilmagan
  maydon"]`). Shu sababli sovg'adagi `PROMO_CODE` mukofotlari ham
  `isActive: false` turadi.
- **Statistika endpointlari** (§2.18) — yozilmagan, shakli hal qilinmagan.
- ~~**Anti-cheat signal qoidalari yozilmagan**~~ — **bajarildi
  2026-11-17**: `antiCheat.autoFlagRules` dagi to'qqizta qoida ham
  ishlaydi va navbatni (`reviewStatus: OPEN`) endi **faqat signal**
  ochadi — hisob sabablari (`BACKGROUND`, `ALREADY_COUNTED` va h.k.)
  bayroq sifatida ko'rinadi, lekin operator ishi yaratmaydi
  (`moderation.md` §3.7, §3.7.1).
- **Anti-cheat navbati shovqinli** — `flags[]` da shubha signallari
  (`kind: SIGNAL`) va oddiy hisob sabablari (`kind: REASON`) birga keladi,
  server esa **har qanday** bayroqda sessiyani `reviewStatus: OPEN` ga
  qo'yadi. Amalda navbatning katta qismi `BACKGROUND` va `NO_PAGE_TURNS`
  kabi normal hodisalardan iborat bo'ladi. Panel navbatni `kind` bo'yicha
  filtrlasin (`moderation.md` §3.7); serverda ajratish rejada.
- **G'olib e'loni ham shu sababdan bloklanadi** — `kind: REASON` bo'lgan
  bayroq ham g'olibni "signalli" qiladi: tasdiqlashda izoh majburiy
  bo'ladi va `PENDING` signalli nomzod bor ekan, butun davr e'lon
  qilinmaydi (`social.md` §8.4–8.5).
- **Davr muddati eslatmasi** (`social.md` §8.6) — `reviewDeadline` ustuni
  to'ldiriladi (panel qizil "Muddati o'tgan" chizishi uchun), lekin
  kunlik eslatma yuboradigan ish **yozilmagan**.
- ~~**Foydalanuvchi kartasida `leaderboardRanks`, `antiCheat`,
  `badges[].source`, `totals.friendsCount`, `totals.rewardsReady`**~~ —
  **bajarildi 2026-11-17**, `badges[].isHidden` ham qo'shildi
  (`moderation.md` §2.1).
- **Viloyat bo'yicha reyting** (`REGION_*`) — yo'q.
- **Push bildirishnomalar** — FCM o'chiq: `POST /admin/notifications/send`
  in-app yozuvni yaratadi, lekin qurilmaga xabar ketmaydi. Bu ataylab:
  staging prod foydalanuvchilarining telefoniga xabar yubormasligi kerak.

## 9. Nimaga e'tibor berish kerak

- **Bayroqlar shakli o'zgardi (2026-11-15).** Sessiya ro'yxatidagi `flags`
  va anti-cheat foydalanuvchilaridagi `topFlags` endi xom kod satri emas,
  `{ code, label, severity, kind }` obyekti (`moderation.md` §3.7). Panel
  bu maydonlarni matn sifatida chizayotgan bo'lsa `flag.label` ga
  o'tkazsin.

- **Noma'lum maydon `400` beradi** (`forbidNonWhitelisted`). Shartnomada
  yo'q maydon yuborilsa so'rov butunlay rad etiladi — panel faqat
  hujjatdagi maydonlarni yuborsin.
- **Barcha endpoint default himoyalangan**; admin marshrutlari qo'shimcha
  `ADMIN`/`SUPER_ADMIN` roli talab qiladi (`403` aks holda).
- **`409`** beradi: promokod `code` takrorlansa, faol tarif
  `tier + periodMonths` takrorlansa, va **seriyada kitob bor bo'lsa**
  (`DELETE /admin/series/:id`). Kolleksiya o'chirishda bunday tekshiruv
  **yo'q** — u oddiy soft-delete.
- **Sahifalash** hamma ro'yxatda bir xil:
  `{ items, meta: { total, page, limit, totalPages, hasNextPage, hasPrevPage } }`.
- **Stagingda ma'lumot demo** (`npm run seed` natijasi) — prod ma'lumoti
  **yo'q** va bo'lmasligi kerak. Bu muhit prodga ulanmagan: alohida baza,
  alohida Redis, o'z shifrlash kaliti.
