# Falaq Backend

Falaq nashriyoti — audio va elektron kitoblar platformasi backend (NestJS + TypeORM + PostgreSQL).

## Integratsiya hujjatlari

- 📋 **Texnik Topshiriq (TZ)** — loyiha talablari: [`docs/TZ.md`](docs/TZ.md)
- 🔐 **Kontent pipeline** — fayl yuklash, shifrlash, preview: [`docs/CONTENT_PIPELINE.md`](docs/CONTENT_PIPELINE.md)
- 🎫 **Kirish, to'lov, delivery** — xarid/obuna + litsenziya: [`docs/LICENSING_DELIVERY.md`](docs/LICENSING_DELIVERY.md)
- ⭐ **5-bosqich** — sharh/reyting, kutubxona, bildirishnoma, analitika: [`docs/STAGE5_FEATURES.md`](docs/STAGE5_FEATURES.md)
- 📱 **Mobil (Flutter)** — iste'molchi ilovasi: [`docs/MOBILE_FLUTTER.md`](docs/MOBILE_FLUTTER.md)
- 🖥️ **Frontend (React)** — admin panel: [`docs/FRONTEND_REACT.md`](docs/FRONTEND_REACT.md)
- 📖 **Swagger / OpenAPI** (eng aniq, interaktiv): `{BASE}/api/docs`

## Texnologiyalar

- **NestJS 11** (Node.js + TypeScript) — modular monolith
- **TypeORM** + **PostgreSQL**
- **JWT** (access + refresh, rotation bilan) + Passport
- **Redis** (ioredis) — OTP saqlash (TTL + urinish nazorati) + **BullMQ** navbat (kontent shifrlash)
- **Cloudflare R2** (S3-mos) — fayl saqlash; kontent **AES-256** bilan shifrlanadi (envelope encryption)
- **Swagger / OpenAPI** — `@nestjs/swagger` (`/api/docs`)
- **Telefon OTP** (Eskiz.uz SMS) + **Google / Apple** OAuth
- **nestjs-i18n** — uz (lotin) / uz-Cyrl (kirill) / ru / en (default: `uz`)
- **class-validator** — global validatsiya

## Ishga tushirish

```bash
# 1. Dependency'lar
npm install

# 2. Environment
cp .env.example .env   # qiymatlarni to'ldiring (DB, JWT secret'lar)

# 3. Dev rejim (hot-reload)
npm run start:dev

# 3a. (ixtiyoriy) Demo/mock ma'lumot — kitoblar (audio+ebook), mualliflar,
#     bannerlar, obuna tariflari + demo user (xarid/obuna/progress/sharh bilan).
#     Barcha API'lar to'la javob beradi. Qayta ishga tushsa — takrorlamaydi.
npm run seed

# 3b. (ixtiyoriy) Demo KONTENT — har chop etilgan kitob editioni uchun kichik
#     haqiqiy fayl (audio→WAV, e-kitob→PDF) yaratib, productionдagi aynan
#     crypto/storage bilan shifrlab R2 (maxfiy bucket)'ga yuklaydi va
#     EncryptedAsset (CONTENT+PREVIEW, READY) yozadi. Shundan keyin
#     GET /books/:id/preview va POST /books/:id/content to'liq ishlaydi.
#     Talab: R2_* sozlangan + CONTENT_MASTER_KEK (server bilan BIR XIL) +
#     avval `npm run seed`. Idempotent — tayyor asset'larни o'tkazib yuboradi.
npm run seed:content

# 4. Production build + run
npm run build
npm run start:prod
```

> **Demo user:** `+998900000000` — `OTP_DEMO_MODE=true` bo'lsa
> `POST /auth/otp/verify` uchun kod `otp/request` javobida keladi. Seed demo
> qurilmaning RSA **maxfiy kalitini** konsolga chiqaradi (delivery deshifrlash testi uchun).

API manzili: `http://localhost:3000/api/v1`
Swagger hujjatlar: `http://localhost:3000/api/docs`

## Loyiha tuzilishi

```
src/
├── common/                 # Umumiy infratuzilma (qayta ishlatiluvchi)
│   ├── decorators/         # @Public, @Roles, @CurrentUser, @ResponseMessage
│   ├── guards/             # JwtAuthGuard (global), RolesGuard (global)
│   ├── filters/            # AllExceptionsFilter — yagona xato formati + i18n
│   ├── interceptors/       # TransformInterceptor — yagona javob formati
│   ├── services/           # BaseService — generic CRUD (soft-delete, pagination)
│   ├── dto/                # PaginationDto, PaginatedResult
│   ├── localization/       # LocalizedText (JSONB), LocalizedTextDto, localize()
│   ├── enums/              # Role, AuthProvider, TokenType
│   └── interfaces/         # JwtPayload, AuthenticatedUser, ApiResponse
├── config/                 # ConfigModule, env validatsiya (Joi), TypeORM config
├── database/
│   └── entities/           # BaseEntity (uuid id, audit vaqtlar, soft-delete)
├── i18n/                   # uz, uz-Cyrl, ru, en tarjimalar
├── redis/                 # Global Redis moduli (ioredis) — OTP, kelajakda BullMQ
├── storage/               # Global StorageService — Cloudflare R2 (S3-mos) fayl yuklash
└── modules/
    ├── users/              # User entity, UsersService, /users/me, avatar yuklash
    ├── devices/            # Device registration (publicKey, platform, fcmToken)
    ├── auth/               # OTP, SMS (Eskiz), Google/Apple, token rotation
    │   ├── otp.service.ts  # Kod generatsiya/tekshirish (Redis, bcrypt hash)
    │   ├── sms/            # SmsProvider — EskizSmsService | LogSmsService (fallback)
    │   └── social/         # SocialAuthService — Google & Apple token verify
    └── catalog/            # Muallif, kategoriya, kolleksiya, kitob (Book)
        ├── authors/        # Author entity + service + controller + DTO
        ├── categories/     # Category (yassi ro'yxat) + ...
        ├── collections/    # Collection (kolleksiya) + ...
        └── books/          # Book + BookEdition (AUDIO/EBOOK) + M2M
```

## Ro'yxatdan o'tish / kirish oqimi (2-bosqich)

| Endpoint | Tavsif |
|---|---|
| `POST /auth/otp/request` | Telefon raqamga OTP yuboradi (ixtiyoriy `fullName` — ro'yxatdan o'tish). Demo rejimda kod javobda qaytadi. |
| `POST /auth/otp/verify` | OTP'ni tekshiradi → user yaratiladi/topiladi (ism qo'shiladi) → token beradi. |
| `POST /auth/google` | Google ID token bilan kirish/ro'yxatdan o'tish. |
| `POST /auth/apple` | Apple identity token bilan kirish/ro'yxatdan o'tish. |
| `POST /auth/refresh` | Refresh token rotation. |
| `POST /auth/logout` | Refresh tokenlarni bekor qiladi. |
| `GET /users/me` | Joriy profil. |
| `PATCH /users/me` | Profilni keyinchalik tahrirlash (ism, email). |

**OTP himoyasi:** kod Redis'da `bcrypt` hash bilan saqlanadi, `OTP_TTL` muddat,
`OTP_RESEND_TTL` qayta yuborish oralig'i, `OTP_MAX_ATTEMPTS` urinish chegarasi.

**SMS:** `ESKIZ_EMAIL`/`ESKIZ_PASSWORD` sozlangan bo'lsa real Eskiz.uz orqali
yuboriladi (token Redis'da keshlanadi), aks holda kod konsolga log qilinadi.

**OAuth:** klient (mobil/web) native SDK orqali token oladi, backend uni
`GOOGLE_CLIENT_IDS` / `APPLE_CLIENT_IDS` audience bo'yicha tekshiradi.

**Sessiya modeli:** Access token **stateless** — har so'rovda DB'ga borilmaydi,
faqat imzo+muddat tekshiriladi (qisqa muddat: 15m). Qurilmalar soni
`MAX_DEVICES_PER_ACCOUNT` bilan cheklanadi (default `1`). Limit oshsa, eng eski
sessiya bekor qilinadi — u qurilma access muddati tugagach (≤15m) chiqadi.
Masalan 2 qurilmaga ruxsat berish uchun: `MAX_DEVICES_PER_ACCOUNT=2`.

## Kontent lokalizatsiyasi (katalog)

Kitob nomi, tavsifi kabi tarjimalanadigan maydonlar **JSONB** sifatida
locale → matn ko'rinishida saqlanadi (`src/common/localization`):

```ts
@Column({ type: 'jsonb' })
title: LocalizedText; // { "uz": "Oʻtkan kunlar", "uz-Cyrl": "Ўтган кунлар" }
```

- **Kirish (admin):** `LocalizedTextDto` — `uz` (lotin) majburiy, `uz-Cyrl`
  admin panelda **avto-transliteratsiya** qilinib yuboriladi. `ru`/`en`
  kelajakda (kod o'zgaradi, DB migratsiyasi shart emas — JSONB).
- **Chiqish (app):** `localize(field, currentLang())` so'rov tiliga mos
  matnni beradi (fallback: so'ralgan til → uz → mavjud locale). Admin esa
  to'liq obyektni oladi.

## Katalog API (3-bosqich)

Muallif, kategoriya, kolleksiya — ommaviy o'qish/qidiruv + admin CRUD.
Tarjimalanadigan maydonlar (`name`, `bio`, `description`) JSONB lokalizatsiya
(`LocalizedText`) bilan. Book — keyingi bosqichda (formats + narx bilan).

| Endpoint | Kirish | Tavsif |
|---|---|---|
| `GET /authors`, `/categories`, `/collections` | ommaviy | Sahifalangan ro'yxat + `?search=` |
| `GET /authors/:id` (va h.k.) | ommaviy | Bitta yozuv |
| `GET /books` | ommaviy | Filtr: `categoryId`, `authorId`, `collectionId`, `format`, `accessType`, `search` |
| `GET /books/:id` | ommaviy | Bitta kitob (muallif/kategoriya/kolleksiya/format bilan) |
| `POST` / `PATCH /:id` / `DELETE /:id` | `ADMIN`,`SUPER_ADMIN` | Yaratish / yangilash / soft-delete |

**Book** — umumiy metadata + kirish modeli (`accessType`: `FREE`/`SUBSCRIPTION`/`PURCHASE`,
narx faqat `PURCHASE`da, UZS); formatlar (`AUDIO`,
`EBOOK`) alohida `BookEdition` yozuvlari (diktor, davomiylik, sahifa soni). Muallif/
kategoriya/kolleksiya — M2M. Yaratish/yangilash atomar (transaction); formatlar
takrorlanmasligi va bog'lanish ID'lari mavjudligi tekshiriladi.

- **Qidiruv:** `BaseService.searchPaginate` — JSONB maydonlar matnga o'girilib
  `ILIKE` bo'yicha (uz-lotin va uz-kirill matnini ham qamraydi).
- **Ommaviy ro'yxat** faqat `isActive=true` yozuvlarni qaytaradi; kategoriya/
  kolleksiya `sortOrder` bo'yicha tartiblanadi.

## Poydevor imkoniyatlari (1-bosqich)

| Komponent | Tavsif |
|---|---|
| **Global auth** | Barcha endpoint himoyalangan. `@Public()` bilan ochiq qilinadi. |
| **Rol nazorati** | `@Roles(Role.ADMIN)` + global `RolesGuard`. Rollar: `USER`, `ADMIN`, `SUPER_ADMIN`. |
| **Rate limiting** | Global `ThrottlerGuard` (IP bo'yicha, `THROTTLE_*`). OTP endpointlari 10/60s. |
| **Xavfsizlik sarlavhalari** | `helmet` (HSTS, noSniff, frameguard...). CORS — `CORS_ORIGINS` allowlist. |
| **Token generation** | Access (qisqa) + Refresh (uzoq, DB'da hashlangan). Rotation + revoke (logout). |
| **Yagona javob formati** | `{ success, statusCode, message, data, timestamp, path }`. |
| **Yagona xato formati** | `AllExceptionsFilter` — i18n kalitlarni avtomatik tarjima qiladi. |
| **i18n** | `Accept-Language` yoki `?lang=` yoki `x-lang` header orqali (uz, uz-Cyrl, ru, en). |
| **BaseService** | Generic CRUD: create, paginate, findById, update, soft-remove, restore. |

## Javob formati namunasi

**Muvaffaqiyatli:**
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Token yangilandi",
  "data": { "...": "..." },
  "timestamp": "2026-06-08T04:51:47.776Z",
  "path": "/api/v1/auth/refresh"
}
```

**Xato:**
```json
{
  "success": false,
  "statusCode": 401,
  "message": "Token yaroqsiz yoki muddati tugagan",
  "timestamp": "2026-06-08T04:51:47.776Z",
  "path": "/api/v1/auth/refresh"
}
```

## Migration (keyingi bosqich)

Hozir dev'da `DB_SYNCHRONIZE=true`. Production uchun:

```bash
npm run migration:generate -- src/database/migrations/InitialSchema
npm run migration:run
```

## Keyingi bosqichlar (TZ roadmap)

1. ✅ **Poydevor** — auth infratuzilma, error/guard/i18n/base-service
2. ✅ **Ro'yxatdan o'tish** — telefon OTP (Eskiz) + Google/Apple OAuth + Redis *(joriy)*
3. ✅ Catalog API — muallif, kategoriya, kolleksiya, kitob (Book + formatlar) *(joriy)*
4. ⬜ R2 storage + media-processing (shifrlash pipeline)
5. ⬜ Purchase + Octobank + Licensing (wrapped key)
```
