# Staging — mobil ilova uchun integratsiya qo'llanmasi

> Bu hujjat **integratsiyani boshlash** uchun: ulanish, autentifikatsiya,
> javob shakli va staging muhitining o'ziga xosliklari. To'liq endpoint
> shartnomasi — [`BACKEND_API.md`](BACKEND_API.md), bo'limlar bo'yicha
> batafsil — [`v2-api/`](v2-api/).
>
> Quyidagi hamma misol **jonli stagingda bajarilib tekshirilgan**
> (2026-10-29).

## 1. Ulanish

| | |
|---|---|
| Asosiy URL | `https://<STAGING_DOMEN>` |
| API prefiksi | `/api/v1` (URI versioning, standart versiya `1`) |
| Swagger | `<asosiy URL>/api/docs` |
| Muhit | `NODE_ENV=development` |

> Quyidagi staging qulayliklari (OTP kodi javobda, mock to'lov, ochiq CORS)
> **`NODE_ENV=development`** ga bog'liq. Ruxsat etilgan qiymatlar —
> `development | production | test`; `staging` degan qiymat umuman qabul
> qilinmaydi.

Barcha yo'llar `/api/v1` bilan boshlanadi: `POST /api/v1/auth/otp/request`.

## 2. Javob konverti

**Har** javob bir xil shaklda o'raladi — ilova shu shaklga tayansin:

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Tasdiqlash kodi yuborildi",
  "data": { },
  "timestamp": "2026-10-29T14:38:42.109Z",
  "path": "/api/v1/auth/otp/request"
}
```

Xato ham shu shaklda, `success: false` va `message` bilan:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Viloyat ro'yxatdan tanlanishi kerak",
  "timestamp": "…",
  "path": "/api/v1/users/me"
}
```

**Validatsiya xatosida `message` massiv BO'LMAYDI.** U har doim satr
(`"Kiritilgan ma'lumotlar noto'g'ri"`), maydon xatolari esa alohida
**`errors`** massivida keladi — ilova foydalanuvchiga ko'rsatadigan
tafsilot aynan shu yerda:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Kiritilgan ma'lumotlar noto'g'ri",
  "errors": ["deviceId uzunligi noto‘g‘ri"],
  "timestamp": "…",
  "path": "/api/v1/auth/otp/verify"
}
```

Ba'zi xatolarda qo'shimcha **`code`** maydoni ham keladi (masalan
`SESSION_REPLACED` — qurilma limiti oshganda sessiya bekor qilingan).
Ilova shu kodni ko'rsa foydalanuvchini qaytadan kirishga olib chiqishi
kerak.

## 3. Til

`?lang=` yoki **`x-lang`** sarlavhasi: `uz` (standart), `uz-Cyrl`, `ru`, `en`.
`Accept-Language` **o'qilmaydi**.

```
x-lang: ru   →  "regionName": "Самарканд"
x-lang: uz   →  "regionName": "Samarqand"
```

## 4. Autentifikatsiya

### Ro'yxatdan o'tish va kirish — bitta endpoint, farqi `fullName` da

`POST /auth/otp/request`

- **`fullName` bilan** — ro'yxatdan o'tish (signup).
- **`fullName` siz** — kirish (login). Akkaunt bo'lmasa `404` va SMS
  yuborilmaydi.

```
POST /api/v1/auth/otp/request
{ "phone": "+998901112255", "fullName": "Mobil Sinov" }

→ { "data": { "phone": "+998901112255", "expiresIn": 300, "code": "607314" } }
```

> **Stagingda `code` javobda qaytadi** (`OTP_DEMO_MODE=true`) — haqiqiy SMS
> yuborilmaydi. Prodda `code` maydoni **bo'lmaydi**: `OTP_DEMO_MODE`
> productionda `false` ga majburlangan (Joi boshqa qiymatni umuman qabul
> qilmaydi, ya'ni tasodifan yoqib qo'yish mumkin emas). Shuning uchun ilova
> `data.code` ga bog'lanib qolmasligi kerak — faqat sinovda ishlatilsin.

### Kodni tasdiqlash

```
POST /api/v1/auth/otp/verify
{ "phone": "+998901112255", "code": "607314", "deviceId": "qurilma-id" }

→ { "data": {
      "user":   { "id": "…", "fullName": "…", "phone": "…", "role": "USER" },
      "tokens": { "accessToken": "…", "refreshToken": "…" } } }
```

Diqqat: tokenlar **`data.tokens`** ichida, `data` ning o'zida emas.

Keyingi so'rovlar: `Authorization: Bearer <accessToken>`.

`deviceId` — qurilmani ajratish uchun; minimal uzunlik bor, `"d1"` kabi
qisqa qiymat `400` beradi. `MAX_DEVICES_PER_ACCOUNT` oshsa eng eski sessiya
bekor qilinadi va o'sha qurilma keyingi so'rovda `SESSION_REPLACED` oladi.

### Token yangilash

`POST /auth/refresh` — refresh token DB'da (hashlangan holda) saqlanadi va
**rotation** bor: har yangilashda eskisi bekor bo'ladi.

Bitta nozik joy: **almashtirilgan** token 60 soniya davomida hamon qabul
qilinadi (kodda qat'iy yozilgan `REFRESH_GRACE_SECONDS`, env orqali
sozlanmaydi). Bu tarmoq uzilganda yoki ikkita so'rov bir vaqtda
yangilaganda foydalanuvchini tashqariga otib yubormaslik uchun.

Lekin bu **hamma holatga tegishli emas**: faqat `ROTATED` va `RELOGIN`
sabablarida. Chiqish (`logout`) yoki qurilma limiti bilan bekor qilingan
(`SESSION_REPLACED`) token **darhol** rad etiladi. Shuning uchun `401`
olganda ko'r-ko'rona qayta urinmang — `code` maydoniga qarang.

## 5. Konfiguratsiya: `GET /app-config`

Ochiq endpoint (token kerak emas), `ETag`/`304` bilan. Ilova ishga
tushganda va har soatda o'qiydi. Ichida: feature flaglar, gamifikatsiya
qoidalari, darajalar, nishonlar, sovg'alar, reytinglar, matnlar va
**viloyatlar**.

```
GET /api/v1/app-config
→ data.regions = [ { "code": "UZ-TK", "name": { "uz": "Toshkent shahri", … } }, … ]  // 14 ta
```

Viloyat: ilova ro'yxatni shu yerdan oladi va **faqat kodni** yuboradi.

```
PATCH /api/v1/users/me        { "regionCode": "UZ-SA" }
→ data.regionCode = "UZ-SA", data.regionName = "Samarqand"

noma'lum kod → 400 "Viloyat ro'yxatdan tanlanishi kerak"
```

`regionName` **saqlanmaydi** — har javobda joriy ro'yxatdan va so'rov tili
bo'yicha hisoblanadi.

## 6. Stagingdagi qulayliklar

| Narsa | Holat |
|---|---|
| OTP kodi | Javobda qaytadi, SMS yuborilmaydi |
| To'lov | **Mock**: `POST /purchases/:id/confirm` va `POST /subscriptions/:id/confirm` ochiq va har doim muvaffaqiyat. Prodda bu ikkisi `404`. |
| Push (FCM) | O'chiq — qurilmaga xabar kelmaydi, in-app bildirishnomalar ishlaydi |
| CORS | Ochiq |

Ya'ni obuna oqimini haqiqiy Payme'siz sinab ko'rish mumkin: obuna
yaratasiz → `confirm` → `ACTIVE`.

## 7. Hali ishlamaydigan yoki ulanmagan joylar

Bularga tayanib UI qurmang (birinchi band — allaqachon hal bo'lgan,
tarix uchun qoldirildi):

- ~~Fayl va kitob kontenti~~ — **ishlaydi** (2026-10-29). Muqova va rasmlar
  `https://pub-81d8e4eecc8b4a919b5397c265267a6b.r2.dev` dan beriladi, kitob
  kontenti esa alohida **maxfiy** bucketda va faqat vaqtinchalik (signed)
  havola orqali olinadi.
- **Promokod to'lovga ulanmagan.** `POST /promo-codes/validate` ishlaydi va
  chegirmani hisoblab beradi, lekin `subscribe`/`purchases` `promoCode` ni
  qabul **qilmaydi**. Diqqat: u jimgina e'tiborsiz qoldirilmaydi —
  `forbidNonWhitelisted` tufayli butun so'rov **`400`** bilan rad etiladi
  (`errors: ["promoCode ruxsat etilmagan maydon"]`, tekshirilgan). Ya'ni
  "har ehtimolga qarshi yuborib qo'yaman" degan yondashuv checkout'ni
  butunlay sindiradi. Hozircha promokod maydonini **ko'rsatmang**; ulash
  ilovaning keyingi versiyasi bilan birga bo'ladi.
- **`GET /payments/:id/receipt.pdf`** — ataylab qilinmaydi. Chekni ilova o'zi
  chizadi: ma'lumotni `GET /payments/:id` dan oladi.
- **Viloyat bo'yicha reyting** (`REGION_*` turlari) va reyting qatori
  ostidagi izohdagi `{region}` — hali yo'q. Qator maydonlari
  (`regionCode`/`regionName`) esa tayyor.
- **Statistika endpointlari** — yozilmagan.

## 8. Nimaga e'tibor berish kerak

- **Barcha endpoint default himoyalangan** (`JwtAuthGuard` global). Token
  bo'lmasa `401`. **Ochiq** (`@Public()`) marshrutlar esa anonim
  chaqiruvchiga ham ma'lumot qaytaradi:

  | Soha | Marshrutlar |
  |---|---|
  | Katalog | `GET /books`, `/books/new`, `/books/recommended`, `/books/:idOrSlug`, `/books/:idOrSlug/similar`, `/books/:idOrSlug/sync-map` |
  | Mualliflar, turkumlar | `GET /authors`, `/authors/:id`, `/categories`, `/categories/:id`, `/collections`, `/collections/:id` |
  | Bannerlar, qidiruv | `GET /banners`, `/search`, `/search/suggestions` |
  | Sharhlar | `GET /books/:bookId/reviews`, `/books/:bookId/reviews/summary` |
  | Kontent | `GET /books/:id/chapters`, `/books/:bookId/preview` |
  | Tariflar, konfiguratsiya | `GET /subscriptions/plans`, `/settings`, `/app-config` |
  | Auth | `POST auth/otp/request`, `auth/otp/verify`, `auth/admin/login`, `auth/google`, `auth/apple`, `auth/refresh` |
  | Payme webhook | `POST /payments/payme` — JWT emas, Payme kalitiga asoslangan o'z autentifikatsiyasi |

  Qolgan hammasi token talab qiladi — shu jumladan `POST auth/logout` va
  `auth/link/*` (Google/Apple/telefon ulash): ular `auth/` bilan boshlansa
  ham **ochiq emas**.
- **Noma'lum maydon `400` beradi.** Server `forbidNonWhitelisted` bilan
  ishlaydi: tanaga shartnomada yo'q maydon qo'shsangiz so'rov rad etiladi.
- **Sana formati** — ISO 8601, UTC. Kun chegarasi (seriya, kunlik maqsad)
  Toshkent vaqti bo'yicha **03:00** da almashadi.
- **Rate limit** — IP bo'yicha 100 so'rov/daqiqa; OTP va promokod
  tekshiruvida qattiqroq.
