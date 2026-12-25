# Kontent — admin API (v2): iqtibos turkumlari, qidiruv, asosiy sahifa, banner, kitob, muallif

> Auditoriya: backend dasturchi. Holat: 2026-10-20. Avval umumiy hujjatni o'qing: [`../ADMIN_API.md`](../ADMIN_API.md).
> Talablar: `falaq_nashr/docs/v2/ADMIN_PANEL.md` §2.21–2.23, §2.28–2.30, §3, §4; `BACKEND_API.md` §3.17, §3.19, §3.21–3.23, §3.26, §5 (Q13, Q14, Q19).
> Admin kodi: `src/features/content/` (sahifalar, `types.ts`, `defaults.ts`, `model.ts`, `api.ts`, `mock.ts`), `src/features/books/BookV2Panel.tsx`, `ChapterMapEditor.tsx`, `SeriesManager.tsx`, `src/features/banners/BannerV2Section.tsx`, `src/features/authors/AuthorV2Section.tsx`.
> Quyidagi standart JSON'lar `defaults.ts` dan generatsiya qilingan (qisqalik uchun faqat `uz`; admin “Standart qiymatlar” to'rt tilni ham to'ldiradi).

---

## 0. Muhim: mavjud (v1) endpointlar o'zgarmaydi

Admin panel backend yangilanishidan **oldin** deploy qilinadi. Shuning uchun:

- `POST/PATCH /books`, `/authors`, `/banners` (va `/books/admin`, `/banners/admin` ro'yxatlari) tanasiga **hech qanday yangi maydon yuborilmaydi**. Barcha v2 maydonlari **alohida** endpointlarda (`…/v2-meta`, `…/chapter-map`, `…/stats`) saqlanadi.
- Yangi endpoint hali yo'q bo'lsa (`404 / 405 / 501`) admin sahifa “backend tayyor bo'lgach ishlaydi” ko'rsatadi; v1 yaratish/tahrirlash oqimi buzilmaydi.
- v1 **javoblariga** yangi maydon qo'shish xavfsiz (admin e'tiborsiz qoldiradi).

## 1. Umumiy shartnoma

`gamification-core.md` §1 bilan bir xil (envelope, auth, `400 + errors[]`, audit, `configVersion++` → `GET /app-config` ETag). Farqlari / aniqliklar:

| | |
|---|---|
| Sozlama hujjatlari | `GET /admin/settings/:key` → `{ key, value }` (hali saqlanmagan — `200` + `value: null`); `PUT` ← `{ value }` — butun qiymat almashadi. Hujjat so'zma-so'z saqlanadi (D4, `ADMIN_API.md` §1.6). |
| Entity v2 endpointlari | `GET` — saqlanmagan bo'lsa **`200`, `data: null`** (404 emas!). `404` faqat entity yo'q yoki endpoint yo'q holatida. `PUT` — butun obyekt almashadi; javob — saqlangan obyekt. |
| Entity PUT tanasi | Admin **faqat shu hujjatdagi maydonlarni** yuboradi (GET javobidagi `id`, `updatedAt` va h.k. qaytarib yuborilmaydi) — `…/v2-meta`, `…/chapter-map`, `/admin/series` uchun oddiy DTO, `whitelist + forbidNonWhitelisted` bo'lishi mumkin. |
| Noma'lum maydonlar | Settings kalitlarida (`quoteCategories`, `search`, `homeSections`) backend noma'lum maydonni **olib tashlamaydi va rad etmaydi** (D4). Admin bu uch kalitda o'zi to'liq ma'lum shaklni yozadi (o'zi bilmagan maydonni qayta yubormaydi) — sxemani kengaytirish admin bilan birga. |
| Ko'p tilli matn | `{ "uz", "uz-Cyrl"?, "ru"?, "en"? }` — v2 da faqat `uz` majburiy; bo'sh tarjimalar yuborilmaydi; bo'sh ixtiyoriy matn — `null`. |
| Rang | `"#RRGGBB"` (admin katta harf bilan yuboradi). |
| Audit | Har PUT/POST/PATCH/DELETE — audit jurnaliga (`before`/`after`, ADMIN_PANEL §2.32). `entityLabel` — kitob nomi (`BOOK_V2_META`, `CHAPTER_MAP`) yoki banner sarlavhasi (`BANNER_V2_META`), o'zbekchasi; tarjimasi bo'sh bo'lsa ID. |
| Rol (Tavsiya) | `content_editor` yoki `super_admin`. |

| Key | Admin sahifa | Ilovaga | `app-config` yo'li |
|---|---|---|---|
| `quoteCategories` | Katalog → Iqtibos turkumlari | ochiq | `highlightCategories` |
| `search` | Katalog → Qidiruv sozlamalari | **aralash**: `genres`, `popularAuthors.limit` — ochiq; qolgani faqat server | `search` |
| `homeSections` | Ilova → Asosiy sahifa bo'limlari | ochiq | `home` |

| Yangi REST endpoint | Bo'lim |
|---|---|
| `GET/PUT /admin/banners/:id/v2-meta` | §5 |
| `GET/PUT /admin/books/:id/v2-meta` | §6 |
| `GET/PUT /admin/books/:id/chapter-map` | §7 |
| `GET/POST /admin/series`, `GET/PATCH/DELETE /admin/series/:id` | §8 |
| `GET /admin/authors/:id/stats` | §9 |
| `GET /admin/search/queries` | §10 |

---

## 2. `quoteCategories` — iqtibos turkumlari (ochiq)

ADMIN_PANEL §2.21, BACKEND_API §3.26. Ilova iqtibosni **turkum indeksi** bilan saqlaydi (`ReaderHighlight.colorIndex`, `lib/features/ebook_reader/domain/highlight_category.dart` — hozir hard-code, app-config'ga o'tadi). Shu sababli saqlangan turkum **o'chirilmaydi** va **indeksi/kodi o'zgarmaydi**; arxivlash — `isActive: false`.

```json
{
  "categories": [
    { "code": "IMPORTANT", "index": 0, "name": { "uz": "Muhim" },   "bg": "#FFE07A", "fg": "#5C4300", "iconKey": "flag",     "sortOrder": 0, "isActive": true },
    { "code": "IDEA",      "index": 1, "name": { "uz": "G'oya" },   "bg": "#9FD8A8", "fg": "#14532D", "iconKey": "bulb",     "sortOrder": 1, "isActive": true },
    { "code": "QUESTION",  "index": 2, "name": { "uz": "Savol" },   "bg": "#8EC2F5", "fg": "#0B3A6B", "iconKey": "question", "sortOrder": 2, "isActive": true },
    { "code": "FAVORITE",  "index": 3, "name": { "uz": "Sevimli" }, "bg": "#F5A3C0", "fg": "#6B1235", "iconKey": "heart",    "sortOrder": 3, "isActive": true },
    { "code": "MEMORIZE",  "index": 4, "name": { "uz": "Yodlash" }, "bg": "#C3ABE8", "fg": "#3B1E6E", "iconKey": "repeat",   "sortOrder": 4, "isActive": true }
  ]
}
```

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `code` | string | `^[A-Z][A-Z0-9_]{1,31}$`, unique | barqaror kod; highlights API `categoryCode` |
| `index` | int ≥ 0 | unique | ilovadagi `colorIndex`; yangi turkum = `max(index)+1` (admin o'zi beradi) |
| `name` | i18n | `uz` majburiy, har til ≤ 20 | — |
| `bg` / `fg` | hex | `#RRGGBB` | turkum rangi (matn ostida 35%) / ustidagi matn-ikonka. Nomlar app-config bilan bir xil (D2). Eski `bgColor`/`fgColor` bilan saqlangan hujjatni admin o'qiy oladi va keyingi saqlashda `bg`/`fg` ga o'tkazadi |
| `iconKey` | string | `flag \| bulb \| question \| heart \| repeat \| star \| bookmark \| check \| quote \| pin` | noma'lum kalit — ilova `flag` chizadi |
| `sortOrder` | int | admin ro'yxat o'rnidan beradi (0..) | tanlash panelidagi tartib (indeksdan mustaqil) |
| `isActive` | bool | kamida 1 ta `true` | `false` — yangi iqtibosda tanlanmaydi, eski iqtiboslar o'z rangida qoladi |

**Server validatsiyasi:** 5–12 element; oldin saqlangan har bir `(code, index)` juftligi yangi qiymatda **o'sha indeks bilan** bo'lishi shart (o'chirish/qayta raqamlash → `400`); 5 ta ichki kod (`IMPORTANT…MEMORIZE`, indeks 0–4) doim bor.

**`app-config.highlightCategories`** = `value.categories` **o'zgarmasdan** (maydon nomlari bir xil — `bg`/`fg`), **arxivdagilar ham** (eski iqtiboslarni chizish uchun). ADMIN_PANEL §3 namunasidagi `bgColor`/`fgColor` — eskirgan (D2):

```json
"highlightCategories": [
  { "code": "IMPORTANT", "index": 0, "name": { "uz": "Muhim" }, "bg": "#FFE07A", "fg": "#5C4300", "iconKey": "flag", "sortOrder": 0, "isActive": true }
]
```

Ilova: tanlash panelida faqat `isActive`, `sortOrder` bo'yicha; saqlangan iqtibosni `index` bo'yicha topadi. `POST /books/:id/highlights` (BACKEND_API §3.26) da `categoryCode` shu ro'yxatdagi kod bo'lsin (arxivdagi — eski iqtibosni PATCH qilish uchun ruxsat).

---

## 3. `search` — qidiruv (aralash)

ADMIN_PANEL §2.30, BACKEND_API §3.22.

```json
{
  "genres": { "mode": "AUTO", "categoryIds": [], "limit": 6, "showCounts": true },
  "popularAuthors": { "pinnedAuthorIds": [], "autoFill": true, "limit": 8 },
  "suggestions": {
    "maxItems": 3,
    "fallback": [
      { "type": "QUERY", "label": { "uz": "Psixologiya" }, "categoryId": null },
      { "type": "QUERY", "label": { "uz": "Ruhiy salomatlik" }, "categoryId": null },
      { "type": "QUERY", "label": { "uz": "Oila" }, "categoryId": null }
    ],
    "rules": []
  },
  "synonyms": [],
  "normalization": {
    "latinCyrillic": true,
    "pairs": [ { "from": "ʻ", "to": "'" }, { "from": "’", "to": "'" }, { "from": "‘", "to": "'" }, { "from": "ʼ", "to": "'" }, { "from": "`", "to": "'" } ]
  }
}
```

Qoida namunasi (`rules[]`) va sinonim guruhi:

```json
{ "triggers": ["ruhiyat", "ruhiy"], "isActive": true,
  "suggestions": [ { "type": "CATEGORY", "label": null, "categoryId": "cat-psy" },
                   { "type": "QUERY", "label": { "uz": "Ruhiy salomatlik" }, "categoryId": null } ] }

{ "terms": ["hadis", "xadis"] }
```

| Maydon | Kim o'qiydi | Validatsiya | Ishlatilishi |
|---|---|---|---|
| `genres.mode` | ilova | `AUTO \| MANUAL` | AUTO — kitoblari ko'p janrlar (`bookCount` desc) |
| `genres.categoryIds` | ilova | MANUAL da ≥ 1, mavjud kategoriyalar | MANUAL — shu tartibda; AUTO da e'tiborsiz |
| `genres.limit` | ilova | 1–30 | "Janrlar" blokidagi soni (V2SearchRecent) |
| `genres.showCounts` | ilova | bool | "128 ta" — `GET /categories?withCounts=true` |
| `popularAuthors.pinnedAuthorIds` | server | ≤ 20, mavjud mualliflar | "Ommabop mualliflar"da doim birinchi, shu tartibda |
| `popularAuthors.autoFill` | server | bool | qolgan o'rinlar `readersCount` desc bilan to'ldiriladi; `false` — faqat pinlar |
| `popularAuthors.limit` | ilova | 1–30 | ilova `GET /authors?sort=popular&limit={limit}` |
| `suggestions.maxItems` | server | 1–10 | `GET /search/suggestions` javobidagi maksimum |
| `suggestions.fallback[]` | server | element: QUERY → `label.uz` ≤ 40; CATEGORY → mavjud `categoryId` | hech bir qoida mos kelmasa |
| `suggestions.rules[]` | server | `triggers` ≥ 1 (har biri ≤ 50), `suggestions` ≥ 1 | — |
| `synonyms[].terms` | server | ≥ 2 so'z | `GET /search` so'rovni kengaytiradi (OR) |
| `normalization.latinCyrillic` | server | bool | so'rov lotin va kirillda qidiriladi |
| `normalization.pairs[]` | server | `from` 1–12 belgi, `from ≠ to` | so'rov va indekslangan matnga oldin qo'llanadi |
| *(sozlanmaydi)* | — | — | juftliklardan **keyin** o'zgarmas fold: apostrof o'chadi, `ҳ→х` `қ→к` `ғ→г` `ў→у`, `x→h` `q→k` (`BACKEND_API.md §3.22`) |

**Server mantig'i:**
- `GET /search?q=` — `q` → `pairs` almashtiriladi → kichik harf → (latinCyrillic) ikkala yozuv → sinonim guruhidagi so'z uchrasa guruhning boshqa so'zlari ham qo'shiladi. Kitob `title`/`description` indeksiga ham xuddi shu normalizatsiya.
- `GET /search/suggestions?q=` — faol qoidalar tartibda: normalizatsiyalangan `q` ichida trigger (normalizatsiyalangan) uchrasa — uning `suggestions` lari; keyin `fallback`; takrorlar olib tashlanadi; `maxItems` ta. Javob (BACKEND_API §3.22): `{ "suggestions": [ { "type": "CATEGORY", "id": "…", "label": {…kategoriya nomi} }, { "type": "QUERY", "label": {…} } ] }`. O'chirilgan/nofaol kategoriya — tashlanadi.
- `GET /authors?sort=popular&limit=N` — pinlar (faqat faol mualliflar) + `autoFill` bo'lsa qolgani.

**`app-config.search`** (faqat ochiq qism):

```json
"search": { "genres": { "categoryIds": [], "limit": 6, "showCounts": true }, "popularAuthors": { "limit": 8 } }
```
`genres.categoryIds: []` — AUTO (MANUAL bo'lsa tanlanganlar). Ilova `GET /categories?withCounts=true` dan sanoqni olib, shu tartib/limit bo'yicha ko'rsatadi.

---

## 4. `homeSections` — asosiy sahifa bo'limlari (ochiq)

ADMIN_PANEL §2.23, BACKEND_API §3.21. Ikki sahifa: `books` (V2Home) va `audio` (V2HomeAudio). **Massiv tartibi — ekrandagi tartib.**

```json
{
  "audioMaxDurationFilterSec": 3600,
  "books": [
    { "code": "BANNERS", "enabled": true, "title": { "uz": "Aksiyalar" } },
    { "code": "DAILY_GOAL", "enabled": true, "title": { "uz": "Kunlik maqsad" } },
    { "code": "CONTINUE", "enabled": true, "title": { "uz": "Davom ettiring" } },
    { "code": "NEW", "enabled": true, "title": { "uz": "Yangi" }, "source": "AUTO", "collectionId": null, "categoryId": null, "limit": 10, "seeAllDescription": null },
    { "code": "RECOMMENDED", "enabled": true, "title": { "uz": "Tavsiya etilgan" }, "source": "AUTO", "collectionId": null, "categoryId": null, "limit": 10,
      "seeAllDescription": { "uz": "Muharrirlar tanlovi va kitobxonlar eng yuqori baholagan asarlar." } },
    { "code": "SUBSCRIPTION", "enabled": true, "title": { "uz": "Obunada" }, "source": "AUTO", "collectionId": null, "categoryId": null, "limit": 10, "seeAllDescription": null },
    { "code": "GOLD_UPSELL", "enabled": true, "title": { "uz": "Gold obunaga o'ting" }, "ctaLabel": { "uz": "Ko'rish" } },
    { "code": "FOR_YOU", "enabled": true, "title": { "uz": "Sizga yoqishi mumkin" }, "source": "AUTO", "collectionId": null, "categoryId": null, "limit": 6,
      "seeAllDescription": null, "chipCategoryIds": [], "showFormatChip": true }
  ],
  "audio": [
    { "code": "CONTINUE_LISTENING", "enabled": true, "title": { "uz": "Tinglashda davom eting" } },
    { "code": "NEW_AUDIO", "enabled": true, "title": { "uz": "Yangi audiokitoblar" }, "source": "AUTO", "collectionId": null, "categoryId": null, "limit": 10, "seeAllDescription": null },
    { "code": "TOP_LISTENED", "enabled": true, "title": { "uz": "Eng ko'p tinglangan" }, "source": "AUTO", "collectionId": null, "categoryId": null, "limit": 10,
      "seeAllDescription": null, "chipCategoryIds": [], "showDurationChip": true, "durationChipLabel": { "uz": "1 soatgacha" }, "periodDays": 30 }
  ]
}
```

| `code` | Sahifa | Tur | `source` | AUTO manbai / izoh |
|---|---|---|---|---|
| `BANNERS` | books | blok | — | `GET /banners`; banner yo'q bo'lsa ko'rinmaydi; sarlavha — faqat a11y (majburiy emas) |
| `DAILY_GOAL` | books | blok | — | faqat login; `featureFlags["gamification.dailyGoal"]` ham kerak |
| `CONTINUE` | books | blok | — | `GET /library/continue` |
| `NEW` | books | javon | AUTO/COLLECTION/CATEGORY | `GET /books/new` |
| `RECOMMENDED` | books | javon | AUTO/COLLECTION/CATEGORY | `GET /books/recommended` |
| `SUBSCRIPTION` | books | javon | AUTO/COLLECTION/CATEGORY | `GET /books?accessType=SUBSCRIPTION` |
| `GOLD_UPSELL` | books | blok | — | Gold obunasi yo'qlarga. Bu yerda faqat `title`, `ctaLabel`, `enabled` va tartib; karta **matni** — yagona manba `subscription.goldUpsellText` (`{price}` — Gold 1 oylik narxi, `GET /subscriptions/plans`) |
| `FOR_YOU` | books | javon + chiplar | AUTO | `GET /books/recommended?categoryId=…`; `showFormatChip` — "Audio kitoblar" chipi (Audio sahifaga o'tadi) |
| `CONTINUE_LISTENING` | audio | blok | — | `GET /library/continue?format=AUDIO` |
| `NEW_AUDIO` | audio | javon | AUTO/COLLECTION/CATEGORY | `GET /books/new?format=AUDIO` |
| `TOP_LISTENED` | audio | reyting + chiplar | AUTO | `GET /books/popular?format=AUDIO&period={periodDays}d&limit={limit}`; janr va "1 soatgacha" chiplari — **shu endpointga** `&categoryId=`/`&maxDurationSeconds={audioMaxDurationFilterSec}` qo’shiladi (`/books?sort=popular` mezoni boshqa: sharh soni, tinglash daqiqalari emas) |

**Javon manbalari:** `COLLECTION` → `GET /books?collectionId={collectionId}&limit={limit}` (format sahifaga qarab, audio sahifada `format=AUDIO`), “Barchasi” — o'sha kolleksiya; `seeAllDescription: null` bo'lsa kolleksiyaning `description` i. `CATEGORY` → `GET /books?categoryId={categoryId}`.

**Validatsiya:** `books`/`audio` — shu sahifa kodlari, takrorlanmaydi; `title.uz` majburiy (`BANNERS` dan tashqari), har til ≤ 40; `source` faqat jadvaldagi qiymatlar; `COLLECTION` → mavjud `collectionId`, `CATEGORY` → mavjud `categoryId`; `limit` 1–30; `seeAllDescription` ≤ 160; `chipCategoryIds` — mavjud kategoriyalar; `periodDays` 1–365; `durationChipLabel.uz` ≤ 20; `ctaLabel` ≤ 16; `audioMaxDurationFilterSec` 300–36000; kamida bitta bo'lim yoqilgan.

**`app-config.home`** = saqlangan qiymat (o'zgarmasdan; `enabled: false` bo'limlarni tashlab yuborish mumkin). Bu ADMIN_PANEL §3 dagi `"home": { "audioMaxDurationFilterSec": 3600 }` ni kengaytiradi.
Ilova qoidasi: tartib — massiv tartibi; `enabled: false` va **noma'lum `code`** — o'tkazib yuboriladi (oldinga moslik); `home.books` yo'q bo'lsa — ilovadagi zaxira tartib.

> **Gold taklifi matni — bitta manba (D3):** `subscription.goldUpsellText` (Savdo → Obuna tariflari → «Obuna ekrani va darajalar», `commerce-notifications-support.md` §5) → `app-config.subscription.goldUpsellText`. `homeSections` da `GOLD_UPSELL.text` maydoni **yo'q** (admin panel Asosiy sahifa formasida shu sahifaga havola ko'rsatadi). Eski hujjatda `text` qolgan bo'lsa admin uni keyingi saqlashda tashlab yuboradi; backend ham uni e'tiborsiz qoldirsin.

---

## 5. Banner v2 — `GET/PUT /admin/banners/:id/v2-meta`

ADMIN_PANEL §2.22, BACKEND_API §3.21. Mavjud banner DTO (`title, subtitle, targetType: BOOK|COLLECTION|URL, …`) o'zgarmaydi.

```
GET /admin/banners/b-2/v2-meta     → 200 data: null (hali saqlanmagan) | data: {…}
PUT /admin/banners/b-2/v2-meta
{
  "variant": "PLAN_PROMO",
  "eyebrow": { "uz": "GOLD · 1 YIL" },
  "ctaLabel": null,
  "backgroundColor": "#13264F",
  "audience": "NON_GOLD",
  "targetType": "PLAN",
  "targetPlanId": "plan-gold-12",
  "autoTitle": true,
  "titleTemplate": null
}
→ 200 data: { …saqlangan qiymat, "bannerId": "b-2", "updatedAt": "…" }
```

Standart (saqlanmagan) — v1 xulqi: `{ "variant": "IMAGE", "eyebrow": null, "ctaLabel": null, "backgroundColor": null, "audience": "ALL", "targetType": null, "targetPlanId": null, "autoTitle": false, "titleTemplate": null }`.

| Maydon | Tur | Validatsiya |
|---|---|---|
| `variant` | `IMAGE \| BOOK_COVER \| PLAN_PROMO` | majburiy |
| `eyebrow` | i18n? | har til ≤ 24; admin katta harfga o'tkazib yuboradi |
| `ctaLabel` | i18n? | ≤ 16 |
| `backgroundColor` | hex? | `#RRGGBB` |
| `audience` | `ALL \| NON_SUBSCRIBER \| NON_GOLD \| SUBSCRIBER` | majburiy |
| `targetType` | `PLAN \| SUBSCRIPTION_PAGE \| REWARDS \| LEADERBOARD \| BOOK_LISTEN` \| null | null — v1 maqsadi; `BOOK_LISTEN` — bannerning v1 `targetType` i `BOOK` bo'lishi shart (`targetBookId` ishlatiladi) |
| `targetPlanId` | uuid? | `targetType=PLAN` da majburiy, mavjud tarif; aks holda `null` |
| `autoTitle` | bool | faqat `variant=PLAN_PROMO` va `targetType=PLAN` da `true` bo'la oladi |
| `titleTemplate` | i18n? | faqat `{percent}`; ≤ 60; `null` — server standarti (`uz: "{percent}% tejang"`, `ru: "Экономия {percent}%"`, `en: "Save {percent}%"`) |

Saqlash: `banner_v2_meta(banner_id PK/FK, …)` jadvali yoki `banners.v2 jsonb`. Banner o'chirilsa — meta ham.

**Ommaviy `GET /banners`** (ilova) har elementga qo'shadi: `variant, eyebrow, ctaLabel, backgroundColor, audience, targetPlanId`; `targetType = meta.targetType ?? v1.targetType`; `autoTitle` bo'lsa `title` = shablon(`plan.discountPercent`) (narx o'zgarsa banner eskirmaydi). `audience` bo'yicha filtr (token ixtiyoriy: tokensiz — `ALL`, `NON_SUBSCRIBER`, `NON_GOLD`). Ixtiyoriy: `GET /banners/admin` ham `v2` maydonlarini qaytarsin.
**Eski ilova:** noma'lum `targetType` ni e'tiborsiz qoldiradi (`main_page.dart _onBannerTap → default: break`) — banner bosilmaydi, lekin buzilmaydi. Tavsiya: v2 bo'lmagan klientga v1 `targetType` ni qaytarish (ilova versiyasi header'i yoki `?v=2`).

---

## 6. Kitob v2 — `GET/PUT /admin/books/:id/v2-meta`

ADMIN_PANEL §2.28, BACKEND_API §3.17. Admin: kitob tahriri → «v2 ma'lumotlar» tabi.

```
PUT /admin/books/bk-1/v2-meta
{
  "language": "uz",
  "publisherLine": { "uz": "Tarjima · Falaq Nashr, 2024" },
  "includedInTiers": ["SILVER", "GOLD"],
  "editions": {
    "EBOOK": { "status": "AVAILABLE", "estimatedReadingMinutes": 360 },
    "AUDIO": { "status": "COMING_SOON" }
  },
  "seriesId": "ser-1",
  "seriesIndex": 2,
  "similarBookIds": ["bk-7", "bk-9"]
}
```

Standart (saqlanmagan): `{ "language": "uz", "publisherLine": null, "includedInTiers": ["SILVER","GOLD"], "editions": { "EBOOK": { "status": "AVAILABLE", "estimatedReadingMinutes": null }, "AUDIO": { "status": "AVAILABLE" } }, "seriesId": null, "seriesIndex": null, "similarBookIds": [] }`.

| Maydon | Tur | Validatsiya | Ilovada (BookDto) |
|---|---|---|---|
| `language` | string? | `uz \| uz-Cyrl \| ru \| en \| ar \| tr` | `language` — "O'zbek til" |
| `publisherLine` | i18n? | ≤ 80 | `publisherLine` — V2ReaderFirst "Tarjima · Falaq Nashr, 2024" |
| `includedInTiers` | `("SILVER"\|"GOLD")[]` | bo'sh emas, `GOLD` doim bor (`["SILVER","GOLD"]` yoki `["GOLD"]`) | `includedInTiers` — "✓ Obunada mavjud" / "Gold obunada"; faqat `accessType=SUBSCRIPTION` da ma'noli |
| `editions.EBOOK.status`, `editions.AUDIO.status` | `AVAILABLE \| COMING_SOON` | — | `editions[].status` — "Audio · Tez orada" |
| `editions.EBOOK.estimatedReadingMinutes` | int? | 1–20000 | `editions[EBOOK].estimatedReadingMinutes` — "6 soat o'qish" (admin: sahifa × 1,15 daq tugmasi; server so'zlar sonidan ham hisoblashi mumkin) |
| `seriesId` | uuid? | mavjud turkum | `series: { id, name, index, bookCount }` |
| `seriesIndex` | int? | `seriesId` bo'lsa majburiy, ≥ 1; (seriesId, seriesIndex) unique — Tavsiya (`409`) | `series.index` |
| `similarBookIds` | uuid[] | ≤ 12, mavjud, o'zi emas | `GET /books/:id/similar` — avval shular (faqat PUBLISHED), bo'sh bo'lsa avtomatik |

- `COMING_SOON` va o'sha format nashri **yo'q** bo'lsa: BookDto `editions[]` ga stub — `{ "id": null, "format": "AUDIO", "status": "COMING_SOON" }` (ilova `EditionModel.status` ni allaqachon o'qiydi). Nashr bor + `COMING_SOON` — ilova ochmaydi.
- `editions[].chapterCount` ("18 bob") — server hisoblaydi (admin maydoni yo'q).
- `editions[].hasPreview` (bool) — server hisoblaydi (admin maydoni yo'q): tayyor `PREVIEW` asset bor, `r2Key` bor va `previewLocked: false`. `GET /books/:id/preview` 200 beradigan holat bilan aynan bir xil, shuning uchun ilova "Tanishish" tugmasini probe so'rovisiz chizadi (§4).
- Qilinmagan (qarorlar): teglar — mavjud kategoriyalar (Q19); obuna kitobini alohida sotish — yo'q (Q13); diktor — mavjud `editions[].narrator`.

---

## 7. Bob ↔ bet ↔ audio moslik — `GET/PUT /admin/books/:id/chapter-map`

ADMIN_PANEL §2.28 ("jadval muharriri"), BACKEND_API §3.17, §3.19, Q14 (bob darajasida). Qatorlar — e-kitob mundarijasi (`GET /editions/:id/toc`) bo'yicha; audio boblar — audio nashr assetlari (`kind=CONTENT`, `order`).

```
PUT /admin/books/bk-1/chapter-map
{
  "rows": [
    { "tocIndex": 0, "title": "Muqaddima",       "anchor": "Muqaddima Bu kitob…",   "printPage": 1,  "audioChapterOrder": 0, "audioOffsetSec": 0 },
    { "tocIndex": 1, "title": "Uzoq yo'l boshi", "anchor": "Uzoq yo'l boshi Erta…", "printPage": 14, "audioChapterOrder": 1, "audioOffsetSec": 0 },
    { "tocIndex": 2, "title": "Bog'dagi suhbat", "anchor": "Bog'dagi suhbat …",     "printPage": 31, "audioChapterOrder": null, "audioOffsetSec": null }
  ]
}
GET → 200 data: null | { "rows": [...], "updatedAt": "…" }
```

| Maydon | Validatsiya |
|---|---|
| `tocIndex` | int ≥ 0, unique (mundarijadagi o'rin) |
| `title`, `anchor` | string — mundarijadan nusxa (mundarija o'zgarsa admin anchor bo'yicha qayta moslaydi) |
| `printPage` | int ≥ 1 \| null |
| `audioChapterOrder` | mavjud audio CONTENT asset `order` (0 dan) \| null |
| `audioOffsetSec` | `audioChapterOrder` bo'lsa int ≥ 0 va ≤ o'sha bob davomiyligi; aks holda `null` |

Ilovaga:
- `GET /books/:id/chapters?format=EBOOK` → `items[].printPage` shu jadvaldan ("14-bet", V2BookDual).
- `GET /books/:id/sync-map` → `points[]`: `audioChapter = audioChapterOrder + 1` (BACKEND_API namunasi 1 dan), `audioSeconds = audioOffsetSec`, `ebookAnchor = anchor`, `ebookPercent` = mundarijadagi `percent`, `printPage`. Audio moslik yo'q bo'lsa — bo'sh/404 → ilova «Sinxron» blokini yashiradi (`featureFlags["book.formatSync"]` ham).

---

## 8. Turkumlar (series) — `/admin/series`

ADMIN_PANEL §2.28 ("yangi kichik CRUD"). Admin: Kitoblar → «Turkumlar» tugmasi (va kitob v2 tabidan). Kitobning turkumi va tartib raqami — kitob v2 meta'sida (§6).

```
GET    /admin/series?page=1&limit=20&search=   → { "items": [Series], "meta": { total, page, limit, totalPages, hasNextPage, hasPrevPage } }
GET    /admin/series/:id                       → Series
POST   /admin/series   { "name": { "uz": "Binafsha shu'lasi" }, "description": null, "isActive": true }
PATCH  /admin/series/:id   (qisman)
DELETE /admin/series/:id   → turkumda kitob bo'lsa 409 ("avval kitoblardan olib tashlang") — yoki isActive=false
Series = { "id", "name": i18n, "description": i18n|null, "isActive": bool, "bookCount": int, "createdAt", "updatedAt" }
```
Validatsiya: `name.uz` majburiy, ≤ 80; `description` ≤ 500.
Ilovaga: BookDto `series: { id, name, index, bookCount }`; `GET /search` muallif kartasida `series: { name, bookCount }` (V2SearchResults "«Binafsha shu'lasi» turkumi · 2 ta kitob").

---

## 9. Muallif statistikasi — `GET /admin/authors/:id/stats`

ADMIN_PANEL §2.29, BACKEND_API §3.23. Faqat o'qish (admin muallif tahririda ko'rsatadi).

```
GET /admin/authors/au-1/stats
→ { "bookCount": 3, "audioBookCount": 2, "avgRating": 4.6, "readersCount": 2400, "followersCount": 1100 }
```
- `bookCount` / `audioBookCount` — PUBLISHED kitoblar / audio nashri borlari; `avgRating` — kitoblari bahosining o'rtachasi (yo'q — `null`); `readersCount` — kamida 1 sessiya ochgan unikal foydalanuvchilar; `followersCount` — `POST /authors/:id/follow`.
- Ilovaga: `GET /authors/:id` (va ro'yxat) — xuddi shu maydonlar + `isFollowedByMe` ("4.6 o'rtacha baho · 2.4k o'quvchi · 1.1k kuzatuvchi").
- Bio majburiy emas; bo'sh bo'lsa admin ogohlantiradi (backend o'zgarishi yo'q).
- "Ommabop mualliflar"ga pin — `search.popularAuthors.pinnedAuthorIds` (§3), muallif DTO'siga emas.

---

## 10. Qidiruv hisoboti — `GET /admin/search/queries` (Tavsiya)

ADMIN_PANEL §2.30 ("mashhur so'rovlar va natija topilmagan so'rovlar"). Admin: Qidiruv sozlamalari sahifasi pastida.

```
GET /admin/search/queries?type=POPULAR|NO_RESULTS&days=7|30|90&limit=50
→ { "items": [ { "query": "ruhiyat ilmi kitobi", "count": 37, "uniqueUsers": 29, "lastSearchedAt": "2026-10-18T21:04:00Z" } ] }
```
`GET /search` har chaqiruvini yozish kerak: normalizatsiyalangan `query`, `resultCount`, `userId?`, `createdAt` (shaxsiy ma'lumot — faqat agregat ko'rsatiladi). `NO_RESULTS` — `resultCount = 0` bo'lganlar; `count` desc.

---

## 11. Mobil ilova nimani oladi (xulosa)

| Admin | Ommaviy manba / maydon | BACKEND_API | Ilova ekrani |
|---|---|---|---|
| `quoteCategories` | `app-config.highlightCategories` | §3.26 | ReaderSelect, V2Quotes, ReaderToc |
| `search.genres`, `popularAuthors.limit` | `app-config.search` + `GET /categories?withCounts=true` | §3.22 | V2SearchRecent |
| `search.popularAuthors` (pin) | `GET /authors?sort=popular` | §3.22 | V2SearchRecent |
| `search.suggestions` | `GET /search/suggestions` | §3.22 | V2SearchEmpty |
| `search.synonyms`, `normalization` | `GET /search` | §3.22 | V2SearchResults |
| `homeSections` | `app-config.home` | §3.21 | V2Home, V2HomeAudio, V2SeeAll |
| Banner v2 meta | `GET /banners` (`variant, eyebrow, ctaLabel, backgroundColor, audience, targetType, targetPlanId`) | §3.21 | V2Banner |
| Kitob v2 meta | `GET /books/:id` (`language, publisherLine, includedInTiers, editions[].status, editions[].estimatedReadingMinutes, series`), `GET /books/:id/similar` | §3.17 | V2BookEbook/Audio/Dual, V2BookLocked, V2ReaderFirst, V2SearchResults |
| Chapter map | `GET /books/:id/chapters?format=EBOOK` (`printPage`), `GET /books/:id/sync-map` | §3.17, §3.19 | V2BookDual, V2BookAudio, V2ContinueSheet |
| Turkumlar | BookDto `series`, `GET /search` `authors[].series` | §3.17, §3.22 | kitob sahifasi, qidiruv |
| Muallif statistikasi | `GET /authors/:id` | §3.23 | V2Author |

## 12. Admin tomonda ataylab qilinmaganlar

- Asosiy sahifaga **yangi (custom) javon** qo'shish — yo'q: faqat ichki kodlar (tartib, yoqish, sarlavha, manba). Kerak bo'lsa keyin `SHELF_*` kodi bilan.
- Banner telefon maketida oldindan ko'rish — taxminiy (admin formasidagi karta), ilova renderi emas.
- Kitob uchun alohida "teglar" va obuna kitobi narxi — qarorlar Q19 / Q13 bo'yicha yo'q.
