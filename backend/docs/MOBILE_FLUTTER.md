# Falaq API — Mobil (Flutter) Developer Hujjati

Iste'molchi ilovasi uchun backend API qo'llanmasi. Audio va elektron kitoblar
platformasi: ro'yxatdan o'tish/kirish, katalogni ko'rish, profil.

> To'liq interaktiv hujjat (Swagger): **`{BASE}/api/docs`**

> ### ⚠️ O'zgarishlar (TZ-moslik) — agar ilgari integratsiya qilgan bo'lsangiz
>
> - **`book.authors`** — mualliflar **massivi** (kitobда bir nechta muallif
>   bo'lishi mumkin; bo'sh `[]` ham bo'ladi). `authors.map((a) => a.name)`ни
>   vergul bilan ko'rsating — eski bitta `book.author` maydoni **olib tashlandi**.
> - **`book.isActive` → `book.status`** (`PUBLISHED`/`DRAFT`/`PROCESSING`).
>   Ommaviy ro'yxat baribir faqat `PUBLISHED` qaytaradi.
> - **Yangi:** login'dan keyin **qurilmani ro'yxatga olish** — `POST /devices`
>   (3.6-bo'lim). Offline shifrlash va push uchun zarur.
> - **Yangi:** `collection.isExclusive` — "Exclusive" to'plamlar uchun.

---

## 1. Asoslar

|              |                                                                 |
| ------------ | --------------------------------------------------------------- |
| **Base URL** | `https://<host>/api/v1` (masalan `https://api.falaq.uz/api/v1`) |
| **Versiya**  | URI'da: `/api/v1/...`                                           |
| **Format**   | JSON (yuklashdan tashqari — `multipart/form-data`)              |
| **Auth**     | `Authorization: Bearer <accessToken>`                           |
| **Til**      | `x-lang` header: `uz` (default) · `uz-Cyrl` · `ru` · `en`       |

### Javob o'rami (har doim bir xil)

**Muvaffaqiyat:**

```json
{
  "success": true,
  "statusCode": 200,
  "message": "OK",
  "data": {
    /* asosiy ma'lumot shu yerda */
  },
  "timestamp": "2026-06-09T10:00:00.000Z",
  "path": "/api/v1/books"
}
```

**Xato:**

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Tasdiqlash kodi noto'g'ri",
  "errors": ["phone must be a valid Uzbekistan number"],
  "timestamp": "2026-06-09T10:00:00.000Z",
  "path": "/api/v1/auth/otp/verify"
}
```

> Har doim `data` ichidagi ma'lumotni oling. `message` — i18n bilan tarjimalangan, foydalanuvchiga ko'rsatsa bo'ladi.

### Sahifalangan ro'yxat (`data` ichida)

```json
{
  "items": [
    /* ... */
  ],
  "meta": {
    "total": 42,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

---

## 2. Til (x-lang) va ko'p tilli kontent

- **Xabarlar tili**: har so'rovga `x-lang` header qo'shing (foydalanuvchi tanlovi).
  Yubormasangiz — `uz`. **Brauzer/qurilma tiliga ergashmaydi** — siz yuborasiz.
- **Kontent**: kitob/muallif nomi kabi maydonlar **to'liq obyekt** qaytadi —
  ilova kerakli skriptни o'zi tanlaydi (qayta so'rov shart emas):

```json
"title": { "uz": "Oʻtkan kunlar", "uz-Cyrl": "Ўтган кунлар" }
```

Dart yordamchisi:

```dart
String localize(Map<String, dynamic> field, String lang) {
  return field[lang] ?? field['uz'] ?? field.values.first;
}
// localize(book.title, 'uz-Cyrl') -> "Ўтган кунлар"
```

---

## 3. Autentifikatsiya (parolsiz — telefon OTP)

Parol yo'q. Oqim: **kod so'rash → kodni tasdiqlash → token olish**.

### Signup vs Login — farqi `fullName`da

| Yuborilgan           | Ma'no                                                |
| -------------------- | ---------------------------------------------------- |
| `phone` + `fullName` | **Ro'yxatdan o'tish** (yangi akkaunt)                |
| `phone` (faqat)      | **Kirish** — akkaunt bo'lishi shart, aks holda `404` |

### 3.1. Kod so'rash

```
POST /auth/otp/request
{ "phone": "+998901234567", "fullName": "Ali Valiyev" }   // login uchun fullName'siz
```

Javob `data`:

```json
{ "phone": "+998901234567", "expiresIn": 300, "code": "123456" }
```

> `code` faqat **demo rejimda** qaytadi (productionda yo'q — SMS orqali keladi).
> Login urinishida raqam ro'yxatdan o'tmagan bo'lsa → `404 "Bu raqam ro'yxatdan o'tmagan"`.

### 3.2. Kodni tasdiqlash (= token olish)

```
POST /auth/otp/verify
{ "phone": "+998901234567", "code": "123456", "deviceId": "<uuid>" }
```

Javob `data`:

```json
{
  "user": { "id": "...", "fullName": "Ali Valiyev", "phone": "+998901234567", "role": "USER" },
  "tokens": { "accessToken": "eyJ...", "refreshToken": "eyJ..." }
}
```

### 3.3. Google / Apple

```
POST /auth/google   { "idToken": "<google_id_token>", "deviceId": "<uuid>" }
POST /auth/apple    { "identityToken": "<apple_token>", "fullName": "Ali", "deviceId": "<uuid>" }
```

Javob — yuqoridagi kabi `{ user, tokens }`. (Tokenni native SDK oladi, backend faqat tekshiradi.)

### 3.4. Token yangilash

Access token **qisqa muddatli (~15 daqiqa)**. `401` olsangiz, refresh bilan yangilang:

```
POST /auth/refresh   { "refreshToken": "eyJ..." }
```

Javob `data`: `{ "accessToken": "eyJ...", "refreshToken": "eyJ..." }`

> **Rotation**: har refresh'da eski refresh token bekor bo'ladi — **yangisini saqlang**.

### 3.5. Chiqish

```
POST /auth/logout            (Authorization: Bearer <access>)
```

### 3.5a. Akkauntni o'chirish

```
DELETE /auth/account         (Authorization: Bearer <access>)
→ 200 (data: null)
```

- Akkaunt **soft-delete** qilinadi va **barcha sessiyalar darhol bekor** bo'ladi
  (mavjud access/refresh token ishlamaydi → login ekraniga qayting).
- O'sha **telefon/email keyin qayta ro'yxatdan o'tishда ishlatilsa bo'ladi**
  (conflict bermaydi) — boshqa odam ham o'sha raqamni olib signup qila oladi.
- Xarid/sharh tarixi (audit) saqlanadi, lekin akkaunt qaytarib bo'lmaydi.
  UI'da **tasdiqlash** (modal) ko'rsating — qaytarib bo'lmaydigan amal.

> ⚠️ **1 akkaunt = 1 qurilma** (default). Boshqa qurilmada kirish — eski
> qurilma sessiyasini bekor qiladi (uning refresh'i ishlamay qoladi).
>
> 📱 **`deviceId` shartnomasi:** har qurilma uchun **barqaror** (qayta o'rnatishda
> ham o'zgarmaydigan) identifikator. **Format majburiy emas** — har qanday
> **8–200 belgili** string bo'ladi (UUID v4 **tavsiya etiladi**, lekin shart
> emas; `device-abc-123` kabi qiymat ham qabul qilinadi). Eng muhimi: bu
> `deviceId` **login** (`/auth/otp/verify`, `/auth/google`, `/auth/apple`),
> **qurilma ro'yxati** (`POST /devices`) va **kontent delivery**
> (`/books/:id/content`)'da **bir xil** bo'lishi shart.

### 3.6. Qurilmani ro'yxatga olish (login'dan keyin)

Login bo'lgach qurilmani ro'yxatga oling — kelajakda **offline shifrlash**
(qurilma public key) va **push** (FCM token) shu yerga bog'lanadi:

```
POST /devices   (Bearer)
{ "deviceId": "<barqaror-uuid>", "platform": "ANDROID",
  "publicKey": "<device public key>", "fcmToken": "<fcm token>" }
```

- `userId + deviceId` bo'yicha **upsert** (qayta chaqirsa yangilanadi).
- `GET /devices` — qurilmalarim · `DELETE /devices/:id` — o'chirish.
- `deviceId` — login'dagi bilan **bir xil** barqaror identifikator bo'lsin.

### Dio interceptor namunasi (token + avto-refresh)

```dart
dio.interceptors.add(InterceptorsWrapper(
  onRequest: (options, handler) {
    final token = storage.accessToken;
    if (token != null) options.headers['Authorization'] = 'Bearer $token';
    options.headers['x-lang'] = storage.lang; // 'uz' | 'uz-Cyrl' | 'ru' | 'en'
    handler.next(options);
  },
  onError: (e, handler) async {
    if (e.response?.statusCode == 401 && storage.refreshToken != null) {
      final ok = await refreshTokens();         // POST /auth/refresh
      if (ok) return handler.resolve(await retry(e.requestOptions));
      await logoutLocally();                    // refresh ham yaroqsiz -> login ekraniga
    }
    handler.next(e);
  },
));
```

---

## 4. Profil (`Bearer` kerak)

| Metod    | Endpoint           | Tavsif                             |
| -------- | ------------------ | ---------------------------------- |
| `GET`    | `/users/me`        | Joriy profil                       |
| `PATCH`  | `/users/me`        | `{ fullName?, email?, language? }` |
| `POST`   | `/users/me/avatar` | Rasm yuklash (multipart `file`)    |
| `DELETE` | `/users/me/avatar` | Rasmni olib tashlash               |

> **`language` (afzal til):** push bildirishnomalar shu tilда keladi. Login'da
> `x-lang` header'дан boshlang'ich qiymat olinadi; foydalanuvchi ilovaда tilni
> o'zgartirsa — `PATCH /users/me { "language": "ru" }` bilan saqlang
> (`uz` | `uz-Cyrl` | `ru` | `en`). Push OS tomonidan ilovasiz ko'rsatilgani
> uchun til serverда saqlanishi shart — shuning uchun bu maydon muhim.

`UserDto`:

```json
{
  "id": "...",
  "phone": "+998901234567",
  "phoneVerifiedAt": "...",
  "email": null,
  "fullName": "Ali Valiyev",
  "avatarUrl": "https://.../avatars/...jpg",
  "authProvider": "PHONE",
  "role": "USER",
  "language": "uz",
  "isActive": true,
  "createdAt": "...",
  "updatedAt": "..."
}
```

### Avatar yuklash (Dart)

```dart
final form = FormData.fromMap({
  'file': await MultipartFile.fromFile(path, filename: 'avatar.jpg'),
});
await dio.post('/users/me/avatar', data: form); // JPEG/PNG/WebP, maks 5 MB
```

Xatolar: `400` (noto'g'ri tur / fayl yo'q) · `413` (5 MB dan katta).

---

## 5. Katalog (ochiq — token shart emas)

Ro'yxat endpointlari faqat **faol** yozuvlarni qaytaradi, sahifalangan.
Umumiy query: `?page=1&limit=20&search=...`

### Kitoblar

```
GET /books?page=1&limit=20&search=cholpon
        &categoryId=<uuid>&authorId=<uuid>&collectionId=<uuid>
        &format=AUDIO&accessType=FREE
```

`data` — sahifalangan `BookDto` ro'yxati:

```json
{
  "id": "...",
  "title": { "uz": "...", "uz-Cyrl": "..." },
  "description": { "uz": "..." },
  "coverUrl": "https://...",
  "accessType": "PURCHASE",
  "price": 25000,
  "publishedYear": 1925,
  "isbn": "...",
  "sortOrder": 0,
  "status": "PUBLISHED",
  "avgRating": "4.50",
  "reviewCount": 12,
  "authors": [{ "id": "...", "name": { "uz": "Abdulla Qodiriy" }, "photoUrl": null, "bio": null }],
  "categories": [{ "id": "...", "name": { "uz": "Badiiy" }, "iconUrl": null }],
  "collections": [{ "id": "...", "name": { "uz": "Tavsiya etamiz" }, "isExclusive": false }],
  "editions": [
    {
      "id": "...",
      "format": "AUDIO",
      "narrator": "Akmal Po'latov",
      "durationSeconds": 18540,
      "pageCount": null
    },
    { "id": "...", "format": "EBOOK", "narrator": null, "durationSeconds": null, "pageCount": 320 }
  ]
}
```

- **`authors`** — mualliflar **massivi** (bo'sh ham bo'lishi mumkin: `[]`). Kitob
  sahifasida `authors.map((a) => a.name)`ни vergul bilan ko'rsating.
- **`durationSeconds`** (audio) — backend audio faylдан **avtomat** aniqlaydi (sekund).
- **`pageCount`** (e-kitob) — EPUB reflowable bo'lgani uchun bu faqat **taxminiy**
  (bosma nashr jami beti). Haqiqiy joriy sahifa — reader ish vaqtida hisoblaydi
  (pastda "haqiqiy sahifa" ga qarang).
- **`status`** — `PUBLISHED` (ommaviy ro'yxatда faqat shu chiqadi).
- **`accessType`** — kirish modeli: `FREE` (bepul), `SUBSCRIPTION` (obuna bilan
  ochiladi, alohida sotilmaydi), `PURCHASE` (sotib olish kerak). Shunga qarab UI:
  `FREE` → "Bepul", `SUBSCRIPTION` → "Obuna bilan", `PURCHASE` → narx/«Sotib olish».
- **Narx**: faqat `PURCHASE`da `price` bo'ladi (UZS, **butun som**); `FREE`/`SUBSCRIPTION` → `price=null`.
- **Formatlar**: `editions` massividan. Audio → `durationSeconds` (sekund), e-kitob → `pageCount`.

```
GET /books/:id     // bitta kitob, barcha bog'lanishlar bilan
```

### Muallif / Kategoriya / Kolleksiya

```
GET /authors?page&limit&search        GET /authors/:id
GET /categories?page&limit&search     GET /categories/:id
GET /collections?page&limit&search    GET /collections/:id
```

- `Author`: `{ id, name, bio, photoUrl, isActive }`
- `Category`: `{ id, name, iconUrl, sortOrder, isActive }`
- `Collection`: `{ id, name, description, coverUrl, sortOrder, isExclusive, isActive }`
  — `isExclusive=true` → "Exclusive" promo to'plam (bosh ekranda ajratib ko'rsatish).

> **Kategoriya** = janr (Badiiy, Ilmiy...). **Kolleksiya** = tahririyat to'plami
> ("Tavsiya etamiz", "Yangi kitoblar") — bosh ekran qatorlari uchun.

### Bosh sahifa (Main)

```
GET /banners                 // promo bannerlar karuseli (faqat faol)
GET /books/new?limit=10      // "New" qatori
GET /books/recommended?limit=10   // "Recommended" qatori
```

Banner — qidiruv ostidagi promo karusel (rasm + sarlavha + "Explore"):

```json
{
  "id": "...",
  "title": { "uz": "Binafsha shulasi" },
  "subtitle": { "uz": "Exclusive, read or listen" },
  "imageUrl": "https://...",
  "targetType": "BOOK", // BOOK | COLLECTION | URL
  "targetBookId": "<uuid>",
  "targetCollectionId": null,
  "targetUrl": null,
  "sortOrder": 0
}
```

- **Tartib**: `sortOrder` bo'yicha (server allaqachon saralab beradi).
- **"Explore" navigatsiyasi** `targetType` bo'yicha: `BOOK` → kitob sahifasi
  (`targetBookId`), `COLLECTION` → kolleksiya (`targetCollectionId`), `URL` →
  brauzer/ichki webview (`targetUrl`).
- Faqat faol va aksiya oynasi (`startsAt`/`endsAt`) ichidagilari keladi.

---

## 5a. Performance (o'qish/eshitish tez ishlashi uchun)

Backend bu yo'lda **darvozabon** — kontent baytlari **hech qachon** server orqali
oqmaydi:

- **Audio/e-kitob baytlari** R2 (Cloudflare) signed URL bilan **to'g'ridan-to'g'ri**
  ilovaga oqadi. Server faqat ruxsat tekshiradi va o'ralgan kalit + URL beradi
  (millisekundlar). Demak tezlik **R2/CDN**ga bog'liq, backend yuki fayl
  hajmidan mustaqil. Prod'da R2 oldiga custom-domen/CDN tavsiya etiladi.
- **Audio pleer**: shifrlash **AES-256-CTR** — HTTP **Range** (surish/seek)
  ishlaydi, butun faylni kutmaydi. `just_audio` uchun decrypting stream source.
- **Progress** (`PUT /books/:id/progress`): **30–60 soniyada bir** yuboring (har
  soniyada emas) — bu yetarli va serverni ortiqcha yuklamaydi.
- **Bosh sahifa** (`/banners`, `/books/new`, `/books/recommended`) server
  tomonida **keshlangan** (30–60s) — millionlab so'rovda ham DB'ni urmaydi.
- **Sahifalash**: `page`/`limit` bilan; ro'yxatlar indekslangan, sayoz sahifalar
  (1–5) tez. Cheksiz skroll uchun sahifa-sahifa yuklang.

---

## 6. Qurilma ro'yxati va shifrlash kaliti (`Bearer`)

Login'dan keyin qurilmani ro'yxatdan o'tkazing. **To'liq (pullik) kontentni
ochish uchun qurilma RSA-2048 kalit-jufti yaratib, ochiq kalitini yuboradi.**
Maxfiy kalit qurilmada (Keychain/Keystore) qoladi — hech qachon yuborilmaydi.

| Metod    | Endpoint       | Tavsif                                                    |
| -------- | -------------- | --------------------------------------------------------- |
| `POST`   | `/devices`     | `{ deviceId, publicKey?, platform?, fcmToken? }` (upsert) |
| `GET`    | `/devices`     | Mening qurilmalarim                                       |
| `DELETE` | `/devices/:id` | Qurilmani o'chirish (sessiyasi bekor bo'ladi)             |

- `deviceId` — barqaror qurilma identifikatori.
- `publicKey` — RSA-2048 ochiq kaliti (PEM/SPKI). **Delivery uchun shart.**
- `fcmToken` — push bildirishnoma uchun.
- Javob `DeviceDto`: `{ id, deviceId, platform, hasPublicKey, lastSeenAt, ... }`.

---

## 7. Sotib olish va obuna (`Bearer`)

> To'lov Payme orqali amalga oshiriladi (Web Checkout usulida). Bu native in-app emas, balki foydalanuvchini Payme'ning web sahifasiga yo'naltirish orqali ishlaydi.

To'lov ketma-ketligi (Flow):
1. **Buyurtma yaratish:** Backend'ga xarid yoki obuna so'rovini yuborasiz (natijada `PENDING` holatdagi `orderId` olasiz).
2. **Checkout URL olish:** `POST /payments/payme/checkout` orqali to'lov havolasini olasiz.
3. **To'lash:** Olingan havolani WebView'da (yoki brauzerda) ochasiz.
4. **Holatni tekshirish:** To'lov jarayonida yoki sahifa yopilgach, buyurtma holatini polling (vaqti-vaqti bilan tekshirish) orqali bilib olasiz.

### Bir martalik xarid (`PURCHASE` kitoblar)

```
POST /purchases  { bookId }       → { id (bu orderId), bookId, amount, status:"PENDING", paidAt:null }
GET  /purchases/me                → [ PurchaseDto ]
```

### Obuna (`SUBSCRIPTION` kitoblar)

```
GET  /subscriptions/plans                 (ochiq) → [{ id, name, description, price, periodDays }]
POST /subscriptions/subscribe { planId }  → { id (bu orderId), planId, status:"PENDING", ... }
GET  /subscriptions/me
POST /subscriptions/cancel                (muddat oxirigacha amal qiladi)
```

### Payme to'lov havolasini olish va tekshirish (`Bearer`)

Qadam 1 da yaratilgan `PENDING` holatdagi xarid yoki obuna identifikatorini (`orderId`) yuboring.

```
POST /payments/payme/checkout { type: "book" | "subscription", orderId: "<uuid>" } 
→ { checkoutUrl: "https://checkout.paycom.uz/..." }

// Polling uchun (har 3-5 soniyada to'lov o'tganini tekshirish)
GET /payments/payme/orders/:type/:orderId/status
→ { status: "PENDING" | "PAID" | "ACTIVE", isPaid: true|false }
```

---

## 8. Kontentni o'qish / eshitish

### Bepul namuna (preview) — ochiq, token shart emas

```
GET /books/:bookId/preview?format=AUDIO|EBOOK
→ { url, key, iv, algo:"aes-256-ctr", mime, expiresIn }
```

`url`'dan shifrlangan namunani yuklab, `key` (base64 DEK) + `iv` (hex) bilan
**AES-256-CTR**'da ochib o'ynaysiz.

### To'liq kontent (pullik) — `Bearer` + kirish huquqi + qurilma kaliti

```
POST /books/:bookId/content  { deviceId, format }
→ {
    algo: "aes-256-ctr",
    expiresAt, urlExpiresIn,
    chapters: [                       // ★ DOIM massiv (order bo'yicha)
      { order, title, url, wrappedKey, iv, mime, durationSeconds },
      ...
    ],
    toc: [                            // ★ E-kitob mundarijasi (audio'da null)
      { title, anchor, percent },
      ...
    ]
  }
```

> ⚠️ **O'zgargan shartnoma:** javob endi **`chapters[]`** qaytaradi (ilgari yuqori
> darajadagi bitta `url/wrappedKey/iv`). **E-kitob va bir faylли audio** = **1
> elementli** massiv (`chapters[0]`). **Bob bo'lib yuklangan audiokitob** = ko'p
> element (har bob alohida fayl, `order` bo'yicha tartiblangan, `title` = bob nomi).

Ilova qadamlari (**har bob uchun**):

1. `chapter.url`'dan shifrlangan faylni yuklang (R2/CDN'dan **to'g'ridan-to'g'ri**).
2. `chapter.wrappedKey`'ni qurilma **RSA maxfiy kaliti** bilan oching (RSA-OAEP / SHA-256) → DEK.
3. DEK + `chapter.iv` bilan **AES-256-CTR**'da deshifrlang (HTTP **Range** → surish ishlaydi).
4. Deshifrlangan faylni **diskka yozmang** — oqim/xotirada oching.
5. `chapter.mime`'ga qarab to'g'ri komponentni tanlang:

| `mime`                                 | Komponent                                                                  |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `application/epub+zip`                 | **EPUB reflowable reader** — shrift/o'lcham/fon temasi/sahifa qayta oqishi |
| `application/pdf`                      | PDF viewer — faqat zoom (qotirilgan maket; shrift/tema yo'q)               |
| `audio/mpeg`, `audio/mp4`, `audio/wav` | audio player (Range bilan surish)                                          |

#### 📖 Falaq EPUB Profile v1 — reader shartnomasi

Reader — ilovaning **o'z native renderer'i** (DRM: baytlar faqat xotirada; TOC
`anchor`/`percent` toza matnga bog'langan). Buning evaziga backend kafolat
beradi: delivery'dagi **har bir** EPUB (`mime: application/epub+zip`) quyidagi
yopiq profilda keladi — admin Word yuklagan bo'ladimi, tayyor EPUB yuklagan
bo'ladimi (tayyor EPUB ham worker'da shu profilga qayta paketlanadi).

**Tuzilma kafolatlari:**

- Bob hujjatlari `OEBPS/ch-001.xhtml`, `ch-002.xhtml`, ... — spine tartibida.
  Har `h1`/`h2` **yangi fayldan** boshlanadi (bob chegarasi = fayl chegarasi).
- `nav.xhtml` (`epub:type="toc"`) — `h1`/`h2` asosiy daraja, `h3` ichki.
  Backend `toc[]` (delivery) shu nav'dan olinadi — reader nav'ni o'qishi shart emas.
- OPF'da `<meta property="falaq:profile">1</meta>` — profil versiyasi.
- **CSS'ga tayanmang** — semantika to'liq teglarda. `style.css` faqat boshqa
  (standart) reader'lar uchun; inline `style`, `<font>`, `<span>`, `<div>` yo'q.

**Body'da faqat shu teglar va atributlar** (boshqasi uchramaydi):

| Teg / class               | Atributlar            | Ko'rsatish                                                        |
| ------------------------- | --------------------- | ----------------------------------------------------------------- |
| `h1`                      | `id`                  | Qism sarlavhasi: katta, markazlangan, tepasida katta bo'shliq     |
| `h2`                      | `id`                  | Bob: katta, qalin, markazlangan, **yangi sahifadan**              |
| `h3`                      | `id`                  | Kichik sarlavha: o'rta, qalin, chapdan                            |
| `p`                       | —                     | Paragraf oralig'i **0**, birinchi qator xatboshisi ~1.5em, justify |
| `p.first`                 | `class="first"`       | Xatboshisiz (bob/bo'lim boshidagi birinchi paragraf)              |
| `p.scene-break`           | `class="scene-break"` | Markazlangan `* * *`, tepa-past ~1em                              |
| `blockquote`              | —                     | Ikki tomondan chekinish, kursiv (xat/iqtibos); ichida `p`         |
| `ul` / `ol` / `li`        | `li`: `id` (izohda)   | Ro'yxat; `li` ichida ichki `ul/ol` bo'lishi mumkin                |
| `table` / `tr` / `td`     | `td`: `colspan`, `rowspan` | Oddiy jadval (`thead`/`th` yo'q); `td` ichida `p`            |
| `em`, `strong`            | —                     | Kursiv, qalin (ichma-ich: `strong > em`)                          |
| `br`                      | —                     | Qator uzilishi                                                    |
| `img`                     | `src`, `alt`          | `src` = `images/img-N.ext` (EPUB ichida), kenglikka sig'dirish     |
| `sup > a`                 | `href`, `id`          | Izoh havolasi: `<sup><a href="#footnote-N" id="footnote-ref-N">[N]</a></sup>` |
| `section.footnotes > ol > li` | `class`, `epub:type`, `li#footnote-N` | Bob oxiridagi izohlar; `li` ichida `p` + `<a href="#footnote-ref-N">↑</a>` |

- `a` **faqat** izohlar uchun (tashqi havolalar matnga aylantirilgan). Izoh va
  uning havolasi doim **bitta fayl** ichida.
- Bo'sh paragraf bo'lmaydi (bo'shliq uchun `p.scene-break`).
- Profil o'zgarsa — versiya (`falaq:profile`) oshadi va oldindan kelishiladi.

> **CLEAN-TEXT SHARTNOMASI va `toc.anchor` o'zgarmaydi** (pastda) — profil
> EPUB'lari ham xuddi shu algoritm bilan toza matnga aylanadi.


> **Audiokitob mundarijasi:** `chapters` ro'yxati = pleerdagi **boblar/treklar**
> ro'yxati. Har bobning `title` (nomi) va `durationSeconds` (davomiyligi) bor.
> Foydalanuvchi bobni tanlab o'ynaydi; keyingi bobga avtomat o'tish ham shu
> ro'yxat asosida. E-kitob/PDF uchun `chapters[0]` — yagona fayl.

#### 📑 E-kitob mundarijasi (`toc`) — anchor bilan sakrash

Backend EPUB'dan mundarijani ajratadi (admin tekshiradi) va `toc` bilan beradi.
`toc` bo'sh/null bo'lsa — "Mundarija" tugmasi ko'rsatilmaydi (kitob oddiy o'qiladi).

Har element: `{ title, anchor, percent }`:

- **`anchor`** — bob boshidan **toza-matn** parchasi (~50 belgi). Bobga sakrash:
  `tozaMatn.indexOf(anchor)` → o'sha o'rin → sahifa. **Aniq** usul.
- **`percent`** — bob kitobning necha foizida (0–100). `anchor` topilmasa (matn
  biroz farq qilса) zaxira: `sahifa ≈ percent/100 × jami_sahifa`. Taxminiy, lekin
  doim ishlaydi.
- **Tavsiya:** avval `anchor`, topilmasa `percent` → 100% ishonchli.

> ⚠️ **CLEAN-TEXT SHARTNOMASI (muhim):** `anchor.indexOf` ishlashi uchun reader
> toza matnni backend bilan **AYNAN bir xil** hosil qilishi shart:
>
> 1. `<script>`/`<style>` bloklari **butunlay** olib tashlanadi
> 2. barcha teglar `<...>` → **bitta probel**
> 3. HTML entity'lar dekod (`&amp; &lt; &gt; &quot; &#39; &nbsp;` + `&#NNN;`/`&#xHH;`)
> 4. ketma-ket bo'shliq (probel/`\n`/`\t`) → **bitta probel**, bosh/oxir **trim**
> 5. spine hujjatlari **`\n`** bilan birlashtiriladi → butun kitob toza matni
>
> Backend xuddi shu algoritmni ishlatadi (`epub-toc.util.ts:cleanXhtml`). Farq
> bo'lsa `anchor` topilmaydi — lekin `percent` zaxira bo'lib qoladi.

> **E-kitoblar EPUB** (standart) — reader sozlamalari (skrinshotdagi shrift/fon/
> sahifalash) shu format bilan ishlaydi. Demo seed kontenti ham EPUB. PDF faqat
> maxsus nashrlarда uchraydi — UI'da shrift sozlamalarini PDF rejimida yashiring.

#### Sahifa raqami — "joriy / jami"

EPUB reflowable: sahifa soni **o'quvchining ekrani va shriftiga qarab** har xil.
Ikki xil ko'rsatish mumkin:

- **Reader hisoblagan sahifa** (default) — reader joriy shrift/ekranга qarab "12 / 248"
  ko'rsatadi. Bu raqam qurilmaga bog'liq, lekin har doim mavjud.
- **"Haqiqiy" (bosma) sahifa** — Falaq EPUB Profile **v1 da yo'q**: profil
  bosma sahifa markerlarini (`epub:type="pagebreak"`, `page-list`) saqlamaydi,
  shuning uchun doim reader hisoblagan sahifa ko'rsatiladi. Bosma sahifaga
  moslik kerak bo'lsa — profil v2 da `pagebreak` markeri qo'shiladi (oldindan
  kelishiladi).

Xatolar: `403` (sotib olinmagan/obuna yo'q) · `400` (qurilma `publicKey` yuborilmagan)
· `404` (kontent tayyor emas).

### Offline va litsenziya

- `expiresAt` (30 kun) ichida **internetsiz** ochiladi (kalit + fayl lokal saqlanadi).
- Muddat tugagach qayta `POST .../content` bilan yangilang.
- `GET /licenses/me` → faol litsenziyalar (kutubxona "Downloaded").

---

## 9. Kutubxona (`Bearer`)

```
GET    /library?tab=ALL|SAVED|PURCHASED|DOWNLOADED|NOW_READING&page&limit  → sahifalangan BookDto
GET    /library/continue            → { book, progress } | null   (davom ettirish vidjeti)
POST   /books/:bookId/save          → wishlist (idempotent)
DELETE /books/:bookId/save
PUT    /books/:bookId/progress  { format, position, percent }     → resume saqlash
GET    /books/:bookId/progress      → [{ format, position, percent, updatedAt }]
POST   /books/:bookId/bookmarks { format, position, note? }
GET    /books/:bookId/bookmarks
DELETE /bookmarks/:id
```

- `position`: audio — sekund; e-kitob — joylashuv. `percent`: 0–100.
- **Progress'ni 30–60 soniyada bir** yuboring (har soniyada emas).

---

## 10. Sharhlar va bildirishnomalar (`Bearer`)

### Sharhlar

```
GET    /books/:bookId/reviews?page&limit   (ochiq, lekin isMyReview uchun Bearer) → { id, bookId, bookTitle, userName, rating, text, createdAt, isMyReview }
PUT    /books/:bookId/reviews/my  { rating: 1..5, text? }
DELETE /books/:bookId/reviews/my
```

> ℹ️ `isMyReview` to'g'ri ishlashi uchun ommaviy API bo'lishiga qaramay tokenni yuborish kerak.
> (Kitobni tugatish bo'yicha 403 cheklovi vaqtincha olib tashlangan, xohlagan payt sharh yozish mumkin).

### Bildirishnomalar

```
GET   /notifications/me?page&limit          → { id, type, title, body, isRead, refId, createdAt }
GET   /notifications/me/unread-count        → { count }   (badge)
PATCH /notifications/:id/read
POST  /notifications/read-all
GET   /notifications/preferences            → { enabled, disabledTypes: [...] }
PUT   /notifications/preferences  { enabled?, disabledTypes?: ["PROMO", ...] }
```

- **`enabled`** — **global** yoqish/o'chirish. `false` bo'lsa foydalanuvchi
  **hech qanday** bildirishnoma olmaydi (push ham, in-app ham). Sozlamalar
  ekranидagi asosiy "Bildirishnomalar" toggle'i shu. `PUT { "enabled": false }`.
- **`disabledTypes`** — `enabled: true` bo'lganda **alohida turlarni** o'chirish.
- **Qisman yangilash:** faqat o'zgargan maydonni yuboring (`enabled` yoki
  `disabledTypes`) — ikkalasini birga yuborish shart emas.

Turlar: `NEW_BOOK` · `PROMO` · `REMINDER` · `LICENSE_EXPIRY`. Push — FCM
(qurilma `fcmToken`'iga). `refId` — bog'liq kitob id (chuqur havola uchun).

---

## 11. Xato kodlari

| Status | Ma'no                            | Ilova nima qiladi                |
| ------ | -------------------------------- | -------------------------------- |
| `400`  | Validatsiya / noto'g'ri ma'lumot | `errors`ни ko'rsating            |
| `401`  | Token yaroqsiz/muddati tugagan   | Refresh; bo'lmasa login ekraniga |
| `403`  | Ruxsat yo'q (rol)                | —                                |
| `404`  | Topilmadi / ro'yxatdan o'tmagan  | Signup'ga yo'naltiring           |
| `409`  | Konflikt (band telefon/email)    | `message`ни ko'rsating           |
| `413`  | Fayl juda katta                  | "5 MB dan oshmasin"              |
| `429`  | Juda ko'p so'rov (throttle)      | Biroz kuting                     |
| `503`  | Xizmat sozlanmagan (storage)     | Keyinroq urinish                 |

---

## 12. Tezkor checklist

- [ ] Har so'rovга `x-lang` va (kerak bo'lsa) `Authorization` header
- [ ] `access`/`refresh` tokenni xavfsiz saqlang (secure storage)
- [ ] `401`da avto-refresh; refresh rotation — yangi refresh'ni saqlang
- [ ] Barqaror `deviceId` (8–200 belgi; UUID tavsiya) generatsiya qilib saqlang —
      login, `POST /devices` va delivery'da **bir xil** ishlating
- [ ] Kontent maydonlarini `localize()` bilan ko'rsating
- [ ] `accessType`: `FREE` → "Bepul", `SUBSCRIPTION` → "Obuna bilan", `PURCHASE` → `price` so'm

Savollar bo'lsa — Swagger (`/api/docs`) eng aniq manba.
