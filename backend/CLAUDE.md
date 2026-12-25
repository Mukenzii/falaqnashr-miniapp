# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Loyiha haqida

Falaq nashriyoti — audio va elektron kitoblar platformasi backend'i. **NestJS 11 + TypeORM + PostgreSQL + Redis (BullMQ) + Cloudflare R2**. Modular monolith. Kod izohlari, commit'lar va hujjatlar **o'zbek tilida** yoziladi.

Batafsil domen hujjatlari `docs/` da: `TZ.md` (talablar), `CONTENT_PIPELINE.md` (shifrlash), `LICENSING_DELIVERY.md` (kirish/litsenziya), `SUBSCRIPTION_DESIGN.md`, `STAGE5_FEATURES.md`. Yangi funksiya qo'shishdan oldin tegishli hujjatni o'qing.

## Buyruqlar

```bash
npm run start:dev          # nodemon + ts-node (hot-reload), .env dan o'qiydi
npm run build              # nest build + tsc-alias (path alias'larni dist'da hal qiladi)
npm run start:prod         # node dist/main
npm run lint               # eslint --fix
npm run format             # prettier

npm test                   # jest, faqat src/**/*.spec.ts
npx jest src/modules/access/access.service.spec.ts   # bitta test fayli
npx jest -t "nomi"         # nom bo'yicha filtrlash
# test:e2e skripti test/jest-e2e.json ga ishora qiladi, lekin test/ katalogi mavjud emas

npm run smoke:boot           # DI grafi: ilova ko'tariladimi (baza + Redis kerak)

npm run schema:bootstrap     # TOZA bazada sxemani noldan quradi (yangi muhit, zaxiradan tiklash)
npm run schema:check         # baseline migratsiyalardan ajralib ketmaganini tekshiradi (baza kerak emas)
npm run migration:generate -- src/database/migrations/NomiShu   # entity o'zgarishidan migratsiya
npm run migration:run
npm run migration:revert
npm run seed               # demo kitoblar/mualliflar/user (idempotent)
npm run seed:content       # demo fayllarni shifrlab R2 ga yuklaydi (R2 + CONTENT_MASTER_KEK kerak)
npm run seed:banners-v2    # v2 banner maqsadlari uchun demo bannerlar (staging/dev)
```

- Swagger: `http://localhost:3000/api/docs`. API prefiksi `/api/v1` (URI versioning, default `1`).
- Path alias'lar (`@common`, `@config/*`, `@modules/*`, `@database/*`, `@redis`, `@storage`) `tsconfig.json`, `jest.config.js` (moduleNameMapper) va build'da `tsc-alias` orqali ishlaydi — yangi alias qo'shsangiz uchalasini ham yangilang.
- Dev'da `DB_SYNCHRONIZE=true` bo'lishi mumkin; production'da migratsiyalar (`src/database/migrations/`). Migratsiya CLI `src/config/data-source.ts` ni ishlatadi (`.env` dan `DB_*`), runtime esa `src/config/typeorm.config.ts` (`autoLoadEntities`).
- **Toza bazani migratsiyalar bilan qurib bo'lmaydi.** Loyiha bazasi `DB_SYNCHRONIZE` bilan
  qurilgan va jadvallarni yaratadigan migratsiya yozilmagan, shuning uchun birinchi migratsiya
  (`AddBookSlug`) `relation "books" does not exist` bilan yiqiladi. Yangi muhit tartibi:

  ```bash
  createdb falaq_staging
  npm run schema:bootstrap   # butun sxema + 53 migratsiyani "bajarilgan" deb belgilaydi
  npm run migration:run      # baseline'dan keyin yozilganlari
  npm run seed:settings      # sozlamalar katalogi
  npm run seed               # ixtiyoriy, demo ma'lumot
  ```

  `schema:bootstrap` **mavjud bazaga tegmaydi** (jadvallar bor bo'lsa chiqadi), shuning uchun
  prodda ishga tushirish xavfsiz. Sxema `src/database/baseline-schema.ts` da va u
  `migration:generate` bilan bo'sh bazaga qarshi generatsiya qilingan — entity'larga aniq mos.
  Baseline **migratsiya emas**: TypeORM bajariladigan ro'yxatni yurish boshida bir marta
  o'qiydi, shuning uchun migratsiya sifatida yozilsa, o'sha yurishdagi qolgan migratsiyalar
  baribir ishga tushib "ustun allaqachon bor" bilan yiqilardi.

  **Diqqat:** baseline entity metadata'sidan generatsiya qilingan, ya'ni migratsiyalarda
  **xom SQL** bilan yaratilgan obyektlarni (`CREATE EXTENSION`, entity'da e'lon qilinmagan
  indekslar, partial unique cheklovlar) o'z ichiga olmaydi — `migration:generate` ularni
  ko'rmaydi, demak **farq ham ko'rsatmaydi**. Ular `baseline-schema.ts` dagi
  `applyRawSqlObjects` da qo'lda takrorlangan va `npm run schema:check` har bir
  migratsiyadagi indeks, cheklov (FK/UNIQUE/CHECK/PK, `ON DELETE` harakati bilan) va
  kengaytma baseline'da borligini **nom bo'yicha emas, jadval + ustunlar bo'yicha**
  tekshiradi, **nomlar tengligini** ham talab qiladi. Entity'da relation e'lon qilinmagan
  FK'lar ham shu toifaga kiradi.

  Baseline obyektlari **migratsiyalardagi** nom bilan yozilgan (production shu nomlarni
  oladi), TypeORM bergan hash nomlar bilan emas — aks holda keyingi migratsiyaning
  `DROP INDEX "IDX_..."` i prodda ishlab, bootstrap qilingan muhitda yiqilardi va
  `migration:revert` ham ishlamasdi. Buning narxi: `migration:generate` bootstrap
  qilingan bazaga qarshi shu obyektlarni "qayta nomlash" farqini ko'rsatadi — bu
  kutilgan, baseline'ni tekshirish uchun `schema:check` ishlatiladi. Baseline'ni
  yangilaganda `schema:check` ni ishlatish shart; `BASELINE_MIGRATIONS` ro'yxati va DDL
  birga yangilanadi.
- Production PM2 bilan: `pm2 start ecosystem.config.js --env production` (`falaq-api`). Nginx konfigi `deploy/nginx/`.

## Arxitektura

### Global so'rov pipeline'i (`src/app.module.ts`)

Har so'rov quyidagi tartibda o'tadi — yangi endpoint yozganda buni nazarda tuting:

1. `ThrottlerGuard` (IP bo'yicha rate limit) → 2. `JwtAuthGuard` (**barcha endpoint default himoyalangan**, ochish uchun `@Public()`) → 3. `RolesGuard` (`@Roles(Role.ADMIN)`; rollar `USER`/`ADMIN`/`SUPER_ADMIN`) → 4. `ValidationPipe` (`whitelist + forbidNonWhitelisted + transform`, xatolar i18n orqali) → handler → 5. `TransformInterceptor` (javob `{ success, statusCode, message, data, timestamp, path }` ga o'raladi; `@ResponseMessage('i18n.kalit')`) → 6. `AllExceptionsFilter` (xatolarni bir xil formatda, i18n kalitlarni tarjima qilib qaytaradi).

Til `?lang=` yoki `x-lang` header orqali (`uz` default, `uz-Cyrl`, `ru`, `en`); `Accept-Language` **ishlatilmaydi**. Tarjimalar `src/i18n/<til>/*.json` — yangi xabar qo'shsangiz to'rtta tilga ham qo'shing.

### Umumiy infratuzilma (`src/common`)

- `BaseService<T>` — generic CRUD (`create/paginate/searchPaginate/findById/update/softRemove/restore`). Modul service'lari undan voris oladi va `super(repo, 'resourceName')` bilan i18n "topilmadi" xabarini oladi. `searchPaginate` JSONB ustunlarni matnga o'girib `ILIKE` qidiradi.
- `BaseEntity` (`src/database/entities`) — uuid `id`, `created_at/updated_at/deleted_at` (snake_case ustunlar, soft-delete). Barcha entity'lar undan voris oladi.
- **Lokalizatsiya** (`src/common/localization`): tarjimalanadigan maydonlar `LocalizedText` JSONB (`{ uz, "uz-Cyrl", ru, en }`). Kirishda `LocalizedTextDto` (`uz` majburiy), chiqishda `localize(field, lang)` (fallback: so'ralgan til → uz → mavjud). Admin to'liq obyektni oladi, ommaviy API bitta tilni.

### Global modullar

**Bitta Redis serverida bir nechta muhit:** `REDIS_DB` (0–15) ularni ajratadi.
Kalit berilmasa hammasi `db 0` ga tushadi va keshlar (`cache:*`), OTP kalitlari
hamda BullMQ navbatlari **aralashadi** — staging prod keshiga yozib, prod
navbatidagi ishni olib bajarib yuborardi. `RedisModule` ham, `QueueModule` ham
shu qiymatni oladi.

Ishlab turgan muhitda raqamni o'zgartirish eski bazadagi kechiktirilgan
ishlarni va amaldagi OTP kodlarini **jimgina tashlab ketadi** (xato
berilmaydi) — faqat navbat bo'shatilganda o'zgartiring. Redis standalone
bo'lishi kerak: cluster'da faqat `db 0` bor va ilova ko'tarilib, har bir
Redis buyrug'i yiqilib turardi.

`RedisModule` (ioredis — OTP, Eskiz token keshi), `StorageModule` (R2/S3 — ikki bucket: `R2_BUCKET` ommaviy rasmlar, `R2_CONTENT_BUCKET` maxfiy kontent, faqat signed URL), `QueueModule` (BullMQ ildiz ulanishi; modullar faqat `BullModule.registerQueue`), `PaymentModule` (`PAYMENT_PROVIDER` tokeni).

### Domen oqimi: kontent → kirish → litsenziya

Bu uchta modul bir-biriga bog'liq, o'zgartirishda birgalikda ko'ring:

- **`content`** — admin fayl yuklaydi (`raw/`), `content.processor.ts` (BullMQ worker) faylni shifrlab `content/` ga yozadi, `EncryptedAsset` (`kind`: CONTENT/PREVIEW, `status`) yaratadi, audio davomiylik/EPUB TOC metadata'sini oladi. Word (DOC/DOCX) yuklansa worker avval `content/docx/docx-convert.service.ts` bilan EPUB'ga o'giradi (`mammoth` + nashriyot uslub xaritasi `docx-style-map.ts`, admin `content.docxStyleMap` sozlamasi bilan kengaytiradi; eski `.doc` uchun LibreOffice, `LIBREOFFICE_PATH`), natija `asset.conversion`da. Tayyor yuklangan EPUB esa `docx/epub-normalizer.ts` bilan **Falaq EPUB Profile v1** ga (mobil reader chizadigan yopiq teglar to'plami, `docx/falaq-profile.ts`) qayta paketlanadi — profilni o'zgartirish mobil bilan kelishiladi. **Envelope encryption** (`crypto/crypto.service.ts`): har fayl o'z DEK'i bilan AES-256-**CTR** (HTTP Range/seek uchun), DEK esa `CONTENT_MASTER_KEK` bilan AES-256-**GCM** o'raladi; bazada faqat o'ralgan DEK + `kekId`. KEK bazaga hech qachon tushmaydi.
- **`access`** — `AccessService.resolveAccess(userId, book)` yagona "kirish qoidasi": `Book.accessType` (FREE / PURCHASE / SUBSCRIPTION) + `PurchaseService` + `SubscriptionsService` + `TEST_PHONE` istisnosi. Kitob `PUBLISHED` bo'lmasa kirish yo'q.
- **`licensing`** — server "darvozabon": kirishni `AccessService` orqali tekshiradi, DEK'ni qurilma (`devices` moduli, RSA `publicKey`) kaliti bilan o'rab beradi va signed URL qaytaradi. Kontent server orqali oqmaydi (R2 to'g'ridan). Litsenziya muddati `LICENSE_DAYS` yoki obuna tugashi.

### To'lov

`PaymentProvider` interfeysi (`payment/payment-provider.interface.ts`) — hozir `MockPaymentProvider`. Real to'lov **Payme Merchant API** (`payment/payme`): JSON-RPC webhook (`payme.controller.ts` → `payme-merchant.service.ts`, holat o'zgarishlari `pessimistic_write` qulf ostida, idempotent), `payme-order.service.ts` Purchase/Subscription domenlariga ko'prik (fulfillment/revoke, fiskalizatsiya MXIK). Payme xatolari `PaymeError` orqali JSON-RPC error kodiga aylanadi — oddiy `HttpException` tashlamang.

### Auth

Telefon OTP (Redis'da bcrypt hash, TTL/urinish limiti, SMS yagona provayder orqali — Eskiz.uz; nosozlik va qoldiq nazorati `docs/SMS_ESKIZ.md`), Google/Apple ID token tekshiruvi (`auth/social`), JWT access (stateless, qisqa) + refresh (DB'da hashlangan, rotation). `MAX_DEVICES_PER_ACCOUNT` oshsa eng eski sessiya bekor qilinadi. `OTP_DEMO_MODE=true` bo'lsa kod javobda qaytadi.

## Konvensiyalar

- Modul tuzilmasi: `<modul>.module.ts`, `.controller.ts`, `.service.ts`, `<nom>.entity.ts`, `dto/`, enum'lar `<nom>.enum.ts`. Service'lar `BaseService` dan voris oladi.
- Env o'zgaruvchilari `src/config/env.validation.ts` (Joi) da tekshiriladi va `src/config/configuration.ts` orqali `config.get('bo'lim.kalit')` shaklida o'qiladi — yangi env qo'shsangiz ikkalasini va `.env.example` ni yangilang.
- Prettier: single quote, `printWidth: 100`, trailing comma. ESLint'da `no-explicit-any` o'chiq.
- Testlar service'lar yonida `*.spec.ts` (mock repository'lar bilan unit test), `src/` ichida.
- **Modul `imports` ini unit testlar tekshirmaydi**: ular service'ni qo'lda `new` qiladi,
  Nest konteyneri esa ishga tushmaydi. Yangi servis inject qilganda yoki yangi modul
  qo'shganda `npm run smoke:boot` ishlatilsin — aks holda "Nest can't resolve
  dependencies" faqat deploydan keyin bilinadi.

### TypeORM tuzog'i: `ORDER BY` da xom ifoda

`skip`/`take` **va** relation `join` birga bo'lganda TypeORM DISTINCT
pastki so'rov quradi va har bir `ORDER BY` kalitini nuqtagacha bo'lgan
qismi bo'yicha taxallus deb izlaydi. Shuning uchun `orderBy()` ga
nuqtali xom ifoda (`CASE WHEN book.title ...`) yoki join taxallusining
ustuni (`f.createdAt`) berilsa, so'rov ishlashda yiqiladi:
`alias was not found` yoki `column distinctAlias.f_created_at does not exist`.

Yechim — ifodani taxallus bilan `select` ga qo'shib, **taxallus
bo'yicha** tartiblash:

```ts
qb.addSelect(`CASE WHEN ... END`, 'title_rank').orderBy('title_rank', 'ASC');
```

Mock'li unit test buni ushlamaydi (QueryBuilder soxta) — jonli bazada
`?search=...&categoryId=...` kabi kombinatsiyani sinab ko'ring.
Loyihada bu naqsh `homeFeedQuery`, `listSimilar`, `applySearch`,
`applyPopularOrder` va `followedAuthors` da qo'llangan.
