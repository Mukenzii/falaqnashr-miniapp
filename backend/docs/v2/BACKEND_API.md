# Falaq Nashr v2 — Backend API talablari

> Auditoriya: backend dasturchilar. Hujjat tili — o'zbekcha (lotin), endpoint/maydon nomlari inglizcha.
> Holat: 2026-10-20, branch `ali-feature/version2-mobile` (2026-10-20 gacha `feature/v2-redesign` deb atalgan). Admin panel talablari alohida: [`ADMIN_PANEL.md`](./ADMIN_PANEL.md); admin endpointlari shartnomasi — `ADMIN_API.md` (alohida yetkaziladi; admin panel repo'si, branch `ali-feature/version2-admin`).
>
> **Bog'liq fayllar (hand-off paketiga kiritilgan, repo ildizida):** `MOBILE_FLUTTER.md` — **majburiy**: §1–2 (javob o'rami, sahifalash, `x-lang`, ko'p tilli maydonlar) bu hujjatda takrorlanmaydi, qolgan bo'limlari mavjud endpointlar ma'lumotnomasi; `PUSH-DUPLICATE-FIX.md` — §5.1–5.4 (FCM token dedup, §4.7); `CONTENT_PIPELINE.md` — audio bob `order` (§3.18); `QR-DEEPLINK-SPEC.md` — deep link / AASA (§3.13, §3.29); `TZ.md` — dastlabki texnik topshiriq, faqat ma'lumot uchun (§3.2 admin ro'yxati, §7 xavflari).

### O'zgarishlar (2026-10-19/20)

- **Konfiguratsiya saqlanishi:** har v2 bo'limi — mavjud settings key-value store'dagi bitta hujjat (`PUT /admin/settings/:key`, saqlangan zahoti jonli, audit). Ilova ochiq kalitlarni `GET /settings` va/yoki ulardan yig'ilgan `GET /app-config` orqali oladi; faqat-server kalitlar (`antiCheat`, `reviewModeration` …) chiqmaydi; rasmlar — `POST /admin/uploads` (§3.1, §4.8, §6.3).
- **Qarorlarga moslash:** Donishmand **3 000** (§3.6, §3.10), "kitob tugatildi" **95%** — yagona `earnRules[BOOK_FINISHED].params.thresholdPercent` (§4.3), faqat **Payme**, avto-yangilash **bor** (2026-11-05, Q12 bekor qilindi — §3.30–§3.32), maqsad o'zgarishi **har doim ertadan** (§3.3), Q18 backfill yo'q — `BOOK_FINISHED` faqat chegara kesib o'tilganda (§4.3, §5).
- **Ilova kodi bilan moslik (QA):** seriya kalendari/tarixi yagona shartnoma (§3.4), statistika davrlari (§3.8), nishonlar to'liq `/me/badges` dan (§3.7), reyting (kichik harfli enum, `limit`, `trend`, `prizeBanner.eyebrow`, `nextTarget.userName`) (§3.14), sovrinlar/award/claim (§3.15), inventar `activate` (§3.11), heartbeat sessiya yig'indisi va `BOOK_FINISHED` vaqti (§4.2), sessiya timeout, bob raqami (0 dan), progress maydonlari ma'nosi (§3.18), xatcho'plar (§3.27), iqtiboslar DTO (§3.26).
- **Katalog:** mavjud javob shakllari o'zgarmasligi (`/library/continue`, `/banners`, `/books/new|recommended`, `/subscriptions/me` massiv, `formats`, `SUBSCRIPTION_FORMAT_NOT_COVERED`, `isMyReview`), bepul namuna shartnomasi, `pageCount` to'ldirish, EBOOK `toc` allaqachon ochiq, `COMING_SOON` editionlar, qidiruvni mavjud `/books?search=` da kuchaytirish (§3.17, §3.21–§3.24).
- **To'lov:** jonli Payme endpointlari hujjatlashtirildi (`/payments/payme/checkout`, `/payments/payme/orders/:type/:orderId/status`), `GET /payments/me` maydonlari, `restore`, promokod oqimi (§3.31, §3.32).
- **Bildirishnomalar:** DTO matnlari oddiy satr, `refId` faqat kitob, FCM payload formati, token bo'yicha dedup (§3.25, §4.7).
- **§2 ustuvorliklari** §6.1/§6.4 ga moslandi; §6 dagi bo'lim havolalari tuzatildi, §6.1 ga "Ilova tayyormi" ustuni qo'shildi.
- **2026-10-20 — sarlavha:** branch nomi `ali-feature/version2-mobile`; "Bog'liq fayllar" izohi (`MOBILE_FLUTTER.md` §1–2 majburiy va b.).
- **2026-10-20 — `earnRules` massiv (D1):** kalit ham, `app-config.gamification.earnRules` ham barqaror `code` li qoidalar **massivi**; havolalar `earnRules[BOOK_FINISHED].params.thresholdPercent` ko'rinishida ("shu `code` li element") — map ko'rinishidagi `earnRules.X` havolalari almashtirildi (§3.5).
- **2026-10-20 — settings (D4):** hujjat o'zgartirilmasdan (noma'lum maydonlarni tashlamasdan) saqlanadi; hech qachon saqlanmagan kalit uchun `GET /admin/settings/:key` → `200 { key, value: null }` (§3.1).
- **2026-10-20 — `configVersion` (D7):** §3.1 namunasi va matnida `version` → `configVersion`.
- **2026-10-20 — ustuvorlik:** §2 #1 (`GET /app-config`) va #2 (faollik sessiyalari) — **P1 (ilova yangilanishi bilan)**; konfiguratsiyadan P0 faqat `GET /settings` + `support` (§2, §3.1).
- **2026-10-20 — celebration tartibi (D6):** ilova tartibi `GOAL_REACHED → BADGE_UNLOCKED → LEVEL_UP → LEADERBOARD_WIN`, `BOOK_FINISHED` alohida — `ADMIN_PANEL.md §2.19` ham shunga moslandi (§3.10).
- **2026-10-20 — sovg'a promokodi:** `PROMO_CODE` sovg'alari ilova `subscribe.amount` ni ko'rsatmaguncha **berilmaydi** (`isActive=false`) — ilova vazifasi (§3.11, §3.31).
- **2026-10-20 — reyting (D8):** do'stlar·hafta avtomatik sovrini — `prizes` dagi `autoAward { minParticipants, minPoints }` (§3.15, `ADMIN_PANEL.md §2.15.1`).
- **2026-10-20 — audio progress:** ilova `chapterIndex` ni backend uni qabul qila boshlagandan keyin yuboradi (§3.18).
- **2026-10-20 — eslatma:** `GET /notifications/preferences` dagi `reminderTime` — faqat o'qish uchun; manba `PUT /me/goal` (§6.1 #10).
- **2026-10-20 — xatcho'p `locator`:** iqtiboslar bilan bir xil `{ blockStart, offStart }` (§3.27).
- **2026-10-20 — ochiq savollar (D9, egasi hal qiladi):** Q18 yillik marafon / yillik reyting standarti (ADMIN seed'lari `true`, bu yerdagi tavsiya `false` — backend flag'ni o'qiydi); Gold faol paytda Silver (standart `409 DOWNGRADE_NOT_ALLOWED`); viloyatlar — P2, kelajakdagi ochiq `regions` kaliti (§3.14, §3.30, §5).

---

## 1. Qisqacha

**v2 nima.** Falaq Nashr ilovasining to'liq qayta dizayni (Claude Design): yangi pastki navigatsiya (Asosiy · Kutubxona · **Davom et** · **Yutuqlar** · Profil), yangilangan kitob/reader/pleyer ekranlari va yangi **gamification qatlami**: "yong'oq" (acorn) ochkolari, kunlik maqsad, seriya (streak) va muzlatgich, darajalar, nishonlar, statistika, yillik marafon, yil yakuni (Wrapped), sovg'alar yo'li va sovg'a qutisi, do'stlar va global reytinglar, sovrinlar.

- Dizayn artefakti: **https://claude.ai/artifact/4RkPwti1Fe64FJHDvDWrTJ**
- Lokal nusxa: `D:\Projects\devline\falaq_v2_design\` (`PLAN.md` + `project/*.dc.html`). Yakuniy variant — **2-sahifa**, ya'ni `V2*.dc.html` fayllar. Ko'p `V2*` fayl 1-sahifadagi komponentni `dc-import` qiladi (masalan `V2Home` → `Home.dc.html`). Gamification konsepsiyasi (qoidalar, qiymatlar) — `Gamification.dc.html`.
- `PLAN.md` "Ochiq savollar": *"Gamification backendi YO'Q (yong'oq/streak/daraja/nishon/reyting/sovg'a) — qaror kerak."* Shu hujjat o'sha qaror uchun asos.

### 1.1. Dalillarni qanday o'qish kerak

| Yozuv | Ma'nosi |
|---|---|
| `V2Achievements → Achievements.dc.html: "1 240 / 1 500 yong'oq"` | `V2Achievements.dc.html` ekrani `Achievements.dc.html` komponentini import qiladi; qo'shtirnoq ichida dizayndagi aynan matn yoki `renderVals()` qiymati |
| `Gamification.dc.html: earn[] "+15"` | Konsepsiya taxtasidagi `renderVals()` ichidagi massiv elementi |
| `MOBILE_FLUTTER.md §9` | Joriy backend hujjatining bo'limi (repo ildizida) |
| `lib/.../x.dart:34` | Ilovaning joriy kodi, fayl:qator |

### 1.2. Belgilar

| Belgi | Ma'nosi |
|---|---|
| **A** | Endpoint allaqachon bor — shunchaki qayta ishlatiladi |
| **B** | Endpoint bor, lekin yangi maydon/parametr/xatti-harakat kerak |
| **C** | Butunlay yangi |
| **P0** | v2 asosiy ekranlarini chiqarish uchun shart (gamificationsiz ham kerak) |
| **P1** | Gamification yadrosi (yong'oq, maqsad, seriya, daraja, nishon, statistika, sovg'a) |
| **P2** | Ijtimoiy qism (do'stlar, reytinglar, sovrinlar, Wrapped) |
| **Tavsiya** | Dizaynda bevosita yo'q, lekin xavfsizlik/ishonchlilik uchun biz taklif qilamiz |
| **Ziddiyat** | Dizaynning o'zida ikki xil qiymat bor — qaror kerak (5-bo'limga ham kiritilgan) |

### 1.3. Asosiy tamoyillar (backend uchun)

1. **Server — yagona haqiqat manbai.** Yong'oq, seriya, daraja, nishon, reyting faqat serverda hisoblanadi. Ilova faqat xom faollikni (sessiya, sahifa o'tishi, audio ijro) yuboradi. Ilovaga ishonilmaydi.
2. **Hech qanday gamification konstantasi ilovada hard-code qilinmaydi.** Barcha qiymatlar (yong'oq miqdorlari, daraja chegaralari, maqsad variantlari, nishon shartlari, sovrinlar, matnlar) admin paneldan boshqariladi: har bo'lim — mavjud settings store'dagi bitta kalit hujjati (`featureFlags`, `gamification`, `earnRules`, `dailyGoal`, `streak`, `levels`, `badges`, …). Ilova ochiq kalitlarni `GET /app-config` (backend shu kalitlardan yig'adi) va/yoki `GET /settings` orqali oladi (3.1, `ADMIN_PANEL.md` §3, `ADMIN_API.md`).
3. **Yong'oq sarflanmaydi.** `Gamification.dc.html`: *"Acorns are never spent — the total is your reading record and drives your rank, so one number appears everywhere."* Ya'ni "Sovg'alar" — do'kon emas, balki yig'ilgan yong'oq chegaralari bo'yicha ochiladigan **sovg'alar yo'li**. Hisob — faqat qo'shiladigan ledger.
4. **Vaqt mintaqasi `Asia/Tashkent` (UTC+5).** "O'qish kuni" soat **03:00** da tugaydi (`Gamification.dc.html: rules[0]` *"The day ends at 03:00 local time, so night readers keep their streak."*).
5. Javob o'rami, sahifalash, `x-lang`, ko'p tilli maydonlar (`{ "uz": ..., "uz-Cyrl": ... }`) — `MOBILE_FLUTTER.md §1–2` dagidek o'zgarishsiz. Quyidagi misollarda faqat `data` qismi ko'rsatilgan.

---

> **Qarorlar:** dizayndagi ziddiyatlar va ochiq savollar hal qilingan — [§5 Qabul qilingan qarorlar](#5-qabul-qilingan-qarorlar).

## 2. Umumiy jadval

> Ustuvorlik bo'yicha yakuniy manba — §6.1 (P0) va §6.4 (P2); ilova tayyorligi — §6.1 "Ilova tayyormi" ustuni. Quyidagi jadval 2026-10-19 da shularga moslandi.

| # | Funksiya | Holat | Endpointlar | Prioritet |
|---|---|---|---|---|
| 1 | Ilova konfiguratsiyasi (gamification konstantalari, flaglar) | **C** (`GET /app-config` — settings kalitlaridan yig'iladi) + **A/B** (`GET /settings` — ochiq kalitlar) | `GET /app-config`, `GET /settings`; saqlash — settings kalitlari (`PUT /admin/settings/:key`, `ADMIN_API.md`) | `GET /settings` + `support` — **P0** (§6.1 #1); `GET /app-config` — **P1 (ilova yangilanishi bilan)**: ilova uni hali o'qimaydi |
| 2 | Faollikni yuborish (o'qish/tinglash sessiyasi, heartbeat) | **C** | `POST /activity/sessions`, `POST /activity/sessions/:id/heartbeat`, `POST /activity/sessions/:id/end`, `POST /activity/sessions/batch` | **P1 (ilova yangilanishi bilan)** — §6.2 #11; ilova hozir yubormaydi (gamification mock) |
| 3 | Gamification xulosasi (yong'oq, daraja, seriya, bugungi maqsad) | **C** | `GET /me/gamification` | P1 |
| 4 | Kunlik maqsad + eslatma | **C** | `PUT /me/goal` | P1 |
| 5 | Seriya + muzlatgich | **C** | `GET /me/gamification` ichida; `GET /me/streak/calendar`, `GET /me/streak/history` | P1 |
| 6 | Yong'oq tarixi (ledger) | **C** | `GET /me/acorns/ledger` | P1 |
| 7 | Darajalar | **C** | `GET /app-config` (ta'riflar) + `GET /me/gamification` | P1 |
| 8 | Nishonlar (12 + reyting nishonlari) | **C** | `GET /me/badges` | P1 |
| 9 | Statistika (hafta/oy/yil) | **C** | `GET /me/stats` | P1 |
| 10 | Yillik marafon | **C** | `GET /me/challenges/yearly` (`PUT` kerak emas — Q10) | P1 |
| 11 | Celebration (bayram oynalari) navbati | **C** | sessiya javoblarida `celebrations[]` + `GET /me/celebrations`, `POST /me/celebrations/ack` | P1 |
| 12 | Sovg'alar yo'li, seriya sovg'alari, inventar, sovg'a qutisi | **C** | `GET /me/rewards`, `POST /me/gifts/:id/open`, `POST /me/rewards/:id/activate`, `POST /me/rewards/:id/claim` | P1 |
| 13 | Avatarlar (darajaga bog'liq) + profil ramkasi | **B** (`/users/me`) + **C** | `PATCH /users/me {avatarId, frameId}`, katalog `GET /app-config` | P1 |
| 14 | Yil yakuni (Wrapped) | **C** | `GET /me/wrapped?year=2026` | P2 |
| 15 | Do'stlar + taklif (+50) | **C** | `GET /me/friends`, `POST /me/invites`, `POST /invites/redeem`, `DELETE /me/friends/:userId` | P2 |
| 16 | Reytinglar (do'stlar/global × hafta/oy/yil) | **C** | `GET /leaderboards` | P2 |
| 17 | Sovrinlar va qoidalar, g'olib oynasi, sovg'ani olish | **C** | `GET /leaderboards/prizes`, `GET /me/leaderboard-awards`, `POST /me/leaderboard-awards/:id/claim` | P2 |
| 18 | Reytingda ismni yashirish | **B** | `PATCH /users/me {leaderboardVisibility}` | P2 |
| 19 | Kitob sahifasi (teglar, til, o'qish vaqti, "Tez orada", tarif belgisi, boblar ro'yxati, o'xshash) | **B** + **C** | P0: `GET /books/:id` (mavjud maydonlar; `editions[].status`, `pageCount`, `narrator` to'ldirilgan) va `GET /books/:id/chapters` (§6.1 #7 — ilova yangilanishi bilan); `GET /books/:id/similar` — P2 (§6.4) | P0 (+P2) |
| 20 | Davom et / format tanlash (ikki format progressi) | **B** | `GET /library/continue` (javob shakli o'zgarmaydi, yangi maydonlar qo'shiladi — §3.18), `GET/PUT /books/:id/progress` | P0 |
| 21 | Audio↔matn sinxron joy ("54-bet = audio 2-bob 08:12") | **C** | `GET /books/:id/sync-map` | P1 (Q14: bob darajasida) |
| 22 | Kutubxona (tab sonlari, AUDIO/FINISHED tablari, saralash, progress) | **B** | `GET /library`, `GET /library/counts` | P0 |
| 23 | Asosiy: bannerlar (eyebrow, CTA, tarif banneri) | **A** (mavjud maydonlar, §3.21); `variant` / `eyebrow` / `ctaLabel` / `audience` / `targetPlanId` — **B**, ilova o'qimaydi | `GET /banners` | P0 (A) / P2 (yangi maydonlar) |
| 24 | Asosiy: yangi/tavsiya/"sizga yoqishi mumkin" ("Obunada" — alohida javon emas, kartadagi belgi) | **A** | `GET /books/new`, `GET /books/recommended`, `GET /books?categoryId=` | P0 |
| 25 | Audio tab: eng ko'p tinglangan, "1 soatgacha" filtri | **A** (2026-11-03) | `GET /books/popular?format=AUDIO&period=30d`, `GET /books?format=AUDIO&maxDurationSeconds=3600` | P0 |
| 26 | "Barchasi" (see all): saralash, format filtri, son | **A** (`format` filtri ishlaydi, saralash qurilmada); `sort` — **B** | `GET /books/new?format=&limit=50`, `GET /books/recommended?format=&limit=50` | P0 (A) / P2 (`sort`) |
| 27 | Qidiruv (natija tablari+sonlar, mualliflar, tavsifdagi moslik, takliflar) | **B** (mavjud `GET /books?search=` ni kuchaytirish, §3.22) + **C** | P0: `GET /books?search=`, `GET /authors?search=`; `GET /search`, `GET /search/suggestions` — P2 | P0 / P2 |
| 28 | Janrlar soni, ommabop mualliflar | **B** | P0: `GET /categories` elementlarida parametrsiz `bookCount`; "Ommabop mualliflar" tartibi — §3.22 | P0 |
| 29 | "Kitob so'rash" | **C** | `POST /book-requests` | **P2 (ilovada yo'q)** |
| 30 | Muallif sahifasi + kuzatish | **A** (`/authors/:id` + `/books?authorId=`); statistika va follow — **B + C** | `GET /authors/:id`, `POST/DELETE /authors/:id/follow` | P0 (A) / P2 |
| 31 | Sharhlar: taqsimot, saralash, "Foydali", teglar, moderatsiya, +15 | **B** + **C** | P0: mavjud `GET /books/:id/reviews` (`isMyReview`, o'z sharhi 1-sahifada) va `GET /books/:id/reviews/summary` (§6.1 #9 — ilova yangilanishi bilan); `PUT /books/:id/reviews/my`; "Foydali", teglar, saralash — P2 | P0 (+15 — P1; qolgani P2) |
| 32 | Iqtiboslar (turkum, izoh) — serverga sinxron | **A** (2026-11-02 da yozildi) | `GET/POST /books/:id/highlights`, `PATCH/DELETE /highlights/:id`, `GET /me/highlights` | P1 |
| 33 | Xatcho'plar (izoh bilan) | **A** | `POST/GET /books/:id/bookmarks`, `DELETE /bookmarks/:id` | P0 |
| 34 | Reader sessiya yakuni kartasi, "Kitob tugatildi" + baho | **C** (2-band javobi) + **A** (sharh) | `POST /activity/sessions/:id/end` | P1 |
| 35 | Bildirishnomalar: yangi turlar, kategoriya filtri, boy detal, eslatma vaqti | **B** | `GET /notifications/me`, `GET/PUT /notifications/preferences` | P0 |
| 36 | Obuna: 6 tarif (Silver/Gold × 1/3/12 oy) | **B** | `GET /subscriptions/plans` | P0 |
| 37 | To'lov: Payme (yagona provayder, Octobank keyin), promokod, tiklash, **saqlangan karta va avtomatik yangilash** (Subscribe API, 2026-11-05) | **A** (Payme) + **B** + **C** | `POST /subscriptions/subscribe`, `POST /purchases`, `POST /payments/payme/checkout`, `GET /payments/payme/orders/:type/:orderId/status` (A, jonli), `POST /promo-codes/validate`, `POST /subscriptions/restore`, `GET/POST /payments/payme/cards`, `PATCH /payments/payme/cards/:id/default`, `DELETE /payments/payme/cards/:id`, `GET /payments/payme/cards/config`, `POST /payments/payme/pay` (`autoRenew?` — 2026-11-07), `PATCH /subscriptions/me/auto-renew` | P0 |
| 38 | Xaridlar tarixi (obuna + kitob, FAILED holati) + chek + PDF | **B** + **C** | `GET /payments/me`, `GET /payments/:id`, `GET /payments/:id/receipt.pdf` | P0 |
| 39 | Profil, til, chiqish, hisobni o'chirish | **A** + **B** (`linkedAccounts`) | `GET/PATCH /users/me`, `POST /auth/logout`, `DELETE /auth/account` | P0 |
| 40 | Telefon/Google bog'lash | **A** + **B** (`GET /users/me.linkedAccounts`, §3.33) | `/auth/link/*` | P0 |
| 41 | Oflayn: taraqqiyotni keyin sinxronlash | **B** | `PUT /books/:id/progress` (`clientUpdatedAt`), `POST /activity/sessions/batch` | P0 |
| 42 | Pleyer (tezlik, taymer, boblar yuklab olish) | **A** (kontent) / faqat ilova | `POST /books/:id/content` | P0 |

---

## 3. Batafsil: yangi va o'zgaradigan sohalar

### 3.1. Ilova konfiguratsiyasi — `GET /app-config` (C, P1 — ilova yangilanishi bilan)

> **Ustuvorlik (2026-10-20):** v2 ilovasi (1.2.x) `GET /app-config` ni hali o'qimaydi — endpoint P1, ilova yangilanishi bilan ulanadi. Konfiguratsiyadan **P0 faqat** ochiq `GET /settings` ga `support` bloki (§6.3). Settings kalitlarini saqlash (admin panel) hozirdan ishlaydi.

Ilova ishga tushganda (va har 1 soatda / `ETag` bilan) oladi. Ochiq endpoint: token talab qilinmaydi va **hisobga olinmaydi** (v2 da foydalanuvchiga xos/segment flaglar, draft va `effectiveFrom` yo'q). To'liq JSON sxemasi va har maydonning admin ekrani — `ADMIN_PANEL.md §3`; blok ↔ settings kaliti mosligi — `ADMIN_PANEL.md §3.1`.

**Saqlash (2026-10-19 qarori):** alohida konfiguratsiya jadvallari yo'q. Har v2 bo'limi — mavjud settings key-value store'dagi **bitta hujjat** (bugungi `contacts` bilan bir xil mexanizm): `GET /admin/settings/:key → { key, value }`, `PUT /admin/settings/:key ← { value }` — to'liq almashtirish, **saqlangan zahoti jonli**, har o'zgarish audit log'ga yoziladi; draft→publish v2 da yo'q. Kalitlar (camelCase): `featureFlags, gamification, antiCheat (faqat server), earnRules, dailyGoal, streak, levels, badges, rewards, giftBoxes, avatars, yearlyChallenge, wrapped, celebrations, leaderboards, prizes, referral, reviewTags, quoteCategories, homeSections, search, paymentMethods, notificationTemplates, support` (+ admin panelda: `subscription`, `reviewSettings`, `reviewModeration` — faqat server). Aniq admin shartnomasi — `ADMIN_API.md`.
- Backend `GET /app-config` ni shu ochiq kalitlardan yig'adi; `configVersion` (monoton) + ETag/304; i18n maydonlar to'liq `{ uz, uz-Cyrl, ru, en }` obyekt sifatida.
- Faqat-server kalitlar (`antiCheat`, `reviewModeration`) chiqmaydi. Ochiq kalitlardan faqat oq ro'yxatdagi maydonlar proyeksiya qilinadi — masalan `gamification.lateEventStreakWindowHours`, `dailyGoal.removedOptionMigration`, `giftBoxes[].contents`, `wrapped.minActivityMinutes`, `wrapped.maxTopPercent`, `leaderboards.types[].minMinutesToAppear`, `referral.sameDeviceBlocks`, `support.faqHidden` chiqmaydi; `search` dan faqat `genres` va `popularAuthors.limit` chiqadi; `antiCheat` dan `app-config.gamification.antiCheat` ga faqat `heartbeatIntervalSec`, `ebookPageTurnWindowSec`, `minSecondsPerPage` nusxalanadi. Ro'yxat — `ADMIN_PANEL.md §3.1` "Ko'rinish" ustuni va `ADMIN_API.md`.
- **Ochiq `GET /settings`** faqat oq ro'yxatdagi kalitlarni qaytaradi (hozir `contacts` va `support`); yangi kalit avtomatik ochiq bo'lmaydi; lokalizatsiyalangan matnni `x-lang` bo'yicha satrga yassilaydi (§6.3).
- **Hujjat o'zgartirilmasdan saqlanadi (D4):** backend `value` ni aynan kelganidek saqlaydi — noma'lum maydonlarni tashlamaydi va qayta tartiblamaydi (admin panel ilova hali o'qimaydigan maydonlarni ham yozadi). Hech qachon saqlanmagan kalit uchun `GET /admin/settings/:key` → `200 { key, value: null }` (404 emas); admin panel shunda standart qiymatlarni ko'rsatadi.
- **`earnRules` — massiv (D1):** kalitda ham, `app-config.gamification.earnRules` da ham barqaror `code` li qoida obyektlari **massivi** (map emas). Hujjatdagi `earnRules[BOOK_FINISHED].params.thresholdPercent` yozuvi "massivdagi `code = BOOK_FINISHED` elementining `params.thresholdPercent` i" degani.
- PUT da server butun hujjatni validatsiya qiladi (o'zgarmas `code`lar, o'suvchi chegaralar, bitta `isDefault` …) — xato bo'lsa `400`, hech narsa saqlanmaydi (`ADMIN_PANEL.md §1`).
- Konfiguratsiyadagi rasm URL'lari `POST /admin/uploads` dan (multipart `file`, ixtiyoriy `folder` → `{ url }`; CDN/R2).

```
GET /app-config
Headers: If-None-Match: "cfg-2026-10-14-07"
→ 200 { data: { configVersion, featureFlags, gamification: {...}, goal: {...}, levels: [...], badges: [...], avatars: [...], ... } }
→ 304 (o'zgarmagan bo'lsa)
```

- Hozir `GET /settings` bor (faqat `contacts`, `lib/features/settings/data/datasources/settings_remote_datasource.dart:18`; jonli: `x-lang` bo'yicha yassilangan, weak ETag). `GET /app-config` hozir 404 — yangi (C). Ikkalasi ham shu settings kalitlaridan o'qiydi.
- Javobda `configVersion` (monoton; har `PUT /admin/settings/:key` dan keyin oshadi; `version` nomi ishlatilmaydi) bo'lsin; ilova eski versiyani keshlab oflayn ishlatadi.

---

### 3.2. Gamification xulosasi — `GET /me/gamification` (C, P1)

Bitta so'rov bilan: Asosiy (kunlik maqsad vidjeti), Profil (daraja kartasi), Yutuqlar sarlavhasi, Hisobni o'chirish ekrani.

**Dalillar:**
- `V2Home → Home.dc.html`: `"12 /20 daq"`, `"Kunlik maqsad"`, `"Yana 8 daqiqa qoldi"`, `"Bajarsangiz +10 yong'oq"`, `"7 kun"`, `"60%"`, hafta nuqtalari `week: Se…Ya done, Du today`.
- `V2Profile → Profile.dc.html`: `"2-daraja · Kitobxon"`, `"1 240 / 1 500 yong'oq"`, `"Bilimdon'gacha 260"`, `"7 kun seriya"`, `"12 kitob o'qildi"`, `"41 soat jami"`, menyu `"6 nishon · Kitobxon"`, `"1 ta sovg'a ochishga tayyor"`.
- `V2Achievements → Achievements.dc.html`: `"2-DARAJA"`, `"Kitobxon"`, `"1 240"`, `"/ 1 500 yong'oq"`, `"Bilimdon darajasiga 260 qoldi"`, `"7 kun"`, `"ketma-ket · eng uzuni 21"`, `"1 ta muzlatgich bor"`, `"12 / 20 daq"`.
- `V2Delete`: `"1 240 yong'oq va 2-daraja"`, `"7 kunlik seriya va 6 nishon"`.
- `V2Logout`: `"Yong'oqlar va taraqqiyot hisobingizda saqlanadi."` → hammasi serverda saqlanadi.

**Javob:**

```json
{
  "acorns": { "total": 1240 },
  "level": {
    "number": 2, "code": "KITOBXON", "name": { "uz": "Kitobxon" },
    "minAcorns": 300, "nextLevel": { "number": 3, "name": { "uz": "Bilimdon" }, "minAcorns": 1500 },
    "acornsToNext": 260, "progress": 0.83
  },
  "today": {
    "dayKey": "2026-10-14", "minutes": 12, "goalMinutes": 20, "goalReached": false,
    "remainingMinutes": 8, "goalRewardAcorns": 10, "progress": 0.6
  },
  "streak": {
    "current": 7, "best": 21, "freezesAvailable": 1, "freezesMax": 2,
    "last7Days": [
      { "dayKey": "2026-10-08", "weekday": "Se", "state": "DONE" },
      { "dayKey": "2026-10-09", "weekday": "Ch", "state": "DONE" },
      { "dayKey": "2026-10-10", "weekday": "Pa", "state": "DONE" },
      { "dayKey": "2026-10-11", "weekday": "Ju", "state": "FROZEN" },
      { "dayKey": "2026-10-12", "weekday": "Sh", "state": "DONE" },
      { "dayKey": "2026-10-13", "weekday": "Ya", "state": "DONE" },
      { "dayKey": "2026-10-14", "weekday": "Du", "state": "TODAY" }
    ]
  },
  "totals": { "booksFinished": 12, "listenedAndReadHours": 41, "badgesUnlocked": 6, "badgesTotal": 12 },
  "rewards": { "readyToOpen": 1, "nextReward": { "title": { "uz": "Obunaga 10% chegirma" }, "atAcorns": 1500 } },
  "goalSettings": { "minutes": 20, "pendingMinutes": null, "pendingFrom": null, "reminderEnabled": true, "reminderTime": "21:00" },
  "pendingCelebrations": 0
}
```

- `last7Days[].state`: `DONE | FROZEN | MISSED | TODAY | FUTURE`. Hafta — **so'nggi 7 o'qish kuni (sirpanuvchi)**: dizaynda bugungi kun har doim oxirida (`Home.dc.html: week[6] = { n: 'Du', today: true }`; `Achievements.dc.html: "So'nggi 7 kun · o'qish va tinglash"`).
- `FROZEN` holati — dizaynda alohida ko'rinish yo'q, lekin muzlatgich ishlatilgan kunni ajratish kerak (**Tavsiya**).

---

### 3.3. Kunlik maqsad va eslatma — `PUT /me/goal` (C, P1)

**Dalillar:**
- `V2Goal → GoalSheet.dc.html`: variantlar `{ m: 5, name: 'Yengil', desc: '~35 sahifa haftasiga' }`, `{ m: 10, 'Muntazam', '~70 sahifa haftasiga' }`, `{ m: 20, 'Jiddiy', '~140 sahifa haftasiga' }`, `{ m: 30, 'Ishtiyoqli', '~210 sahifa haftasiga' }`; standart tanlov `picked: 20`; `"Eslatma"`, `"Har kuni 21:00 · maqsad bajarilsa yuborilmaydi"`; `"Yangi maqsad ertadan boshlanadi — bugungi seriya buzilmaydi."`
- `Gamification.dc.html: rules[2]` *"Goal change — any time from the Home widget; the new goal applies from tomorrow so today never 'breaks'."*; `rules[3]` *"Reminder — optional, one per day at the chosen time; skipped if the goal is already done."*
- `V2Profile → Profile.dc.html`: `"Sozlamalar · Eslatmalar, kunlik maqsad, yuklab olish"`.

```
PUT /me/goal
{ "minutes": 30, "reminderEnabled": true, "reminderTime": "21:00" }
→ { "minutes": 20, "pendingMinutes": 30, "pendingFrom": "2026-10-15", "reminderEnabled": true, "reminderTime": "21:00" }
```

**Qoidalar:**
- `minutes` faqat `app-config.goal.options[].minutes` ichidan bo'lishi kerak (aks holda `400`). (`app-config.goal` ← settings kaliti `dailyGoal`.)
- Maqsad o'zgarishi (`dailyGoal` kaliti → `app-config.goal.changeAppliesFrom`, standart va v2 qarori `NEXT_DAY`). Yangi foydalanuvchining bugungi maqsadi — `isDefault` varianti (20); "maqsad hali yo'q" holati bo'lmaydi.

  **2026-11-02 aniqligi (mobil feedback #1).** Qoida: o'zgarish bugungi kunni **qiyinlashtirmaydi va arzonlashtirmaydi** — ilovadagi va'da bilan bir xil (`"Yangi maqsad ertadan boshlanadi — bugungi seriya buzilmaydi."`). Ikki shox:

  | Holat | Natija |
  |---|---|
  | **Pasaytirish** (`minutes ≤ bugungi`) va bugun hali faollik yo'q | **darhol** — `pendingMinutes: null` |
  | **Pasaytirish**, lekin bugun faollik bor | ertadan (`pendingMinutes`, `pendingFrom`) |
  | **Ko'tarish** (`minutes > bugungi`) | **har doim** ertadan |

  Ya'ni ilova "ertadan boshlanadi" matnini **pasaytirishda, bugun hech narsa o'qilmagan bo'lsa** ko'rsatmasligi kerak — javobda `pendingMinutes: null` keladi va yangi qiymat `minutes` da turadi.

  Nega shunday: ilgari kechiktirish har doim ishlardi, shu sababli hech qachon maqsad qo'ymagan odam 10 daqiqa tanlab, ilovada "20 daqiqa, ertadan 10" ni ko'rardi. Ko'tarish esa ertadan qoldirildi — 50 kunlik seriyasi bor odam kechqurun maqsadni 5 dan 30 ga ko'tarib, 10 daqiqa o'qib, kunni yo'qotib qo'ymasin (kun `goal_minutes_snapshot` bilan suratga olinadi, zarar qaytarib bo'lmaydi). Avvalgi "birinchi marta — darhol" qoidasi (2026-10-19 da olib tashlangan) bilan bir xil emas: bu yerda shart faollik va yo'nalish, "birinchilik" emas.
- `minutes` bugungi `goalMinutes` ga teng bo'lsa, kutilayotgan o'zgarish bekor qilinadi (`pendingMinutes = null`, `pendingFrom = null`). `pendingMinutes` ga teng bo'lsa — hech narsa o'zgarmaydi. Kun ichida bir necha marta o'zgarsa, oxirgisi kuchda.
- **2026-11-02 o'zgarishi (mobil feedback #18):** `reminderEnabled` va `reminderTime` endi **ixtiyoriy**. Berilmasa saqlangan qiymat o'zgarmaydi, hech qachon sozlanmagan bo'lsa `app-config.goal.reminder` standarti amal qiladi. Ilgari uchalasi majburiy bo'lgani uchun ilova faqat maqsadni o'zgartirganda ham eslatma qiymatlarini o'zidan to'qib yuborishga majbur bo'lar va uning lokal standarti serverdagi sozlama bilan ajralib ketardi. `reminderEnabled=false` bo'lsa ham `reminderTime` saqlanadi.
- Javob va `GET /me/gamification.goalSettings` maydon nomlari bir xil: `minutes, pendingMinutes, pendingFrom, reminderEnabled, reminderTime` (ilova `goalSettings.pendingMinutes` ni o'qiydi; `goalMinutes`/`pendingGoalMinutes` nomlari ishlatilmaydi).
- `reminderTime` — `HH:mm` (24 soat), v2 da `Asia/Tashkent` vaqti bo'yicha talqin qilinadi. Taklif: ixtiyoriy `timeZone` (qurilmaning IANA zonasi) kelsa, eslatma shu zonada yuboriladi; kun chegarasi baribir Toshkent 03:00. Push matni namunasi: `Notifications.dc.html: "Kunlik maqsadga 8 daqiqa qoldi"` / `"Binafsha shu'lasi 1 — 4-bobdan davom eting"` (oxirgi o'qilgan kitob va bob bilan shablon).
- **Eslatmaning yagona manbai** — `user_gamification.reminderEnabled` + `reminderTime` (faqat `PUT /me/goal` yozadi). Push yuboriladi, agar: `preferences.enabled && REMINDER ∉ disabledTypes && reminderEnabled && !goalReached`; kuniga ko'pi bilan `dailyGoal.reminder.maxPerDay` ta (standart va qaror **1**), `skipIfGoalDone` standart `true` (3.25, 4.7). Limit foydalanuvchi bo'yicha, qurilma bo'yicha emas.

  **2026-11-02 — ishga tushirildi (mobil feedback #30).** Ilgari bu qiymatlar saqlanar, lekin ularni **hech kim o'qimasdi**: mavjud `REMINDER_JOB` boshqa narsa — v1 ning "anchadan beri o'qimadingiz" skaneri. Endi `goal-reminder.service.ts` har daqiqada ishlaydi va shu daqiqaga to'g'ri keladigan eslatmalarni yuboradi.

  | Nima | Qanday |
  |---|---|
  | Vaqt | Toshkent **devor soati** (`toTashkentHhMm`), `reminderTime` bilan solishtiriladi. Kun chegarasi (03:00) bu yerda qo'llanmaydi: `21:00` deganda odam Toshkentda 21:00 bo'lishini kutadi |
  | Sozlanmagan foydalanuvchi | `COALESCE` bilan `app-config.goal.reminder` standartiga tushadi — ustunlar nullable va qator `ensure()` dan tashqari yo'l bilan ham yaratilishi mumkin |
  | Maqsad bajarilgan | `skipIfGoalDone: true` (standart) bo'lsa yuborilmaydi. O'lchov — kun yozuvining `goal_met` i, qayta hisoblash emas: kun o'sha suratga qarab yopiladi |
  | Matn va havola | `notificationTemplates` dagi `REMINDER_GOAL` shabloni — admin matnni o'zgartirsa server kodiga tegilmaydi |
  | Takror yuborish | **ikki chegara**: so'rovning o'zi `dailyGoal.reminder.maxPerDay` (standart `1`) dan oshganlarni chiqarib tashlaydi, shablonning `dailyLimit` i esa ikkinchi to'siq. Ikkisi ham Toshkent kalendar kuni bo'yicha; amalda **qattiqrog'i** ishlaydi |
  | Kechikish | ish aniq daqiqada ishga tushishi kafolatlanmagan (deploy, Redis uzilishi), shuning uchun skaner oxirgi **5 daqiqa** slotlarini ham qabul qiladi — aks holda `21:00` ga qo'ygan odam (standart qiymat, ya'ni deyarli hamma) o'sha kuni eslatmasiz qolardi |
  | Katta partiya | standart slot amalda **butun bazani** qamraydi (ustunlar nullable → `COALESCE` standartga tushadi). Yurish bir martada `500` ta bilan cheklangan, lekin so'rov allaqachon eslatma olganlarni chiqarib tashlaydi, ya'ni qolganlari **keyingi daqiqada davom etadi** — hech kim tashlab ketilmaydi |
  | O'chirilgan akkaunt | `users.isActive = true AND deleted_at IS NULL` filtri bor: o'chirilgan foydalanuvchining `user_gamification` qatori ham, qurilmalari ham joyida qoladi |
  | O'zgaruvchilar | `left`, `goalMinutes`, `minutesToday` har doim; `bookTitle`, `chapter`, `bookId` — oxirgi o'qilgan **tugatilmagan** kitob bo'lsa |

  Standart shablon matni **kitobga tayanmaydi**: eslatma kitobi yo'q odamga ham boradi, va topilmagan o'zgaruvchi matnda `{bookTitle}` bo'lib qoqilib qolardi. Kitob o'zgaruvchilari baribir uzatiladi — admin xohlasa matnga qo'shadi.

---

### 3.4. Seriya (streak) va muzlatgich (C, P1)

**Dalillar:**
- `Gamification.dc.html: rules` — *"A day counts when the daily goal is met. The day ends at 03:00 local time"*; *"Streak freeze — one is granted every Monday, max 2 stored, used automatically on a missed day."*
- `Gamification.dc.html: principles[1]` *"Forgiving, not punishing — One automatic streak freeze per week. Losing a streak shows your best streak"*; mascot holati `"Xush kelibsiz" — "Return after a lost streak"`.
- `V2Achievements → Achievements.dc.html`: `"7 kun"`, `"ketma-ket · eng uzuni 21"`, `"1 ta muzlatgich bor"`.
- `V2Rewards → Rewards.dc.html`: `"Seriya muzlatgich × 2"`, `"O'tkazib yuborilgan kunda avtomatik ishlaydi"`; seriya sovg'asi `{ n: '7', t: 'Muzlatgich', st: 'Tayyor!' }`.
- `V2Gift → GiftOpen.dc.html`: `"SIZ YUTDINGIZ"`, `"Seriya muzlatgich × 1"`, `"Bir kun o'qiy olmasangiz ham, 8 kunlik seriyangiz saqlanib qoladi."`
- `V2Celebration → Celebration.dc.html`: `"Seriyangiz 8 kunga yetdi"`, `"8 kun"`.

**Hisoblash qoidalari (server):**
1. `dayKey = date( toTashkent(occurredAt) − 03:00 )`. Ya'ni 14-oktabr 02:30 dagi o'qish 13-oktabr kuniga yoziladi.
2. Kun "bajarilgan" — o'sha kundagi `validMinutes ≥ goalMinutesSnapshot` (o'sha kun uchun amal qilgan maqsad).
3. Kun yopilganda (03:00 da cron yoki keyingi faollikda dangasa hisoblash) bajarilmagan bo'lsa: `freezesAvailable > 0` → muzlatgich avtomatik ishlatiladi, kun `FROZEN`, seriya saqlanadi; aks holda `current = 0`, `best` o'zgarmaydi.
4. Muzlatgich berish: har **dushanba** 03:00 da `+1`, `freezesMax = 2` dan oshmaydi. Sovg'a qutisidan kelgan muzlatgich ham shu hisobga qo'shiladi (**Qaror Q8:** ha, sovg'adan kelganlar ham `max 2` ga bo'ysunadi; `Rewards.dc.html` dagi `"Seriya muzlatgich × 2"` chegaraga teng).
5. Har 7-chi ketma-ket kun (7, 14, 21 …) — `STREAK_7` qoidasi bo'yicha `+30` yong'oq (`Gamification.dc.html: earn[3]` *"Every 7th consecutive goal day" "+30"*). Muzlatilgan kun seriyani uzaytirmaydi, faqat saqlaydi (**Tavsiya** — tasdiqlash kerak).
6. Kechikkan oflayn ma'lumot (4.6) o'tgan kunni "bajarilgan"ga aylantirishi mumkin — faqat `lateEventStreakWindowHours` (standart 72 soat, admin sozlaydi) ichida (**Tavsiya**).
7. Seriya uzilib, foydalanuvchi qaytganda — `STREAK_RESET` celebration (`display: BANNER`) `bestStreak` bilan (3.10).

**Seriya kalendari (P1, ilovada `V2StreakCalendar` ekrani bor — Tavsiya emas):**

```
GET /me/streak/calendar?month=2026-10
→ { "month": "2026-10", "firstMonth": "2025-11",
    "days": [ { "date": "2026-10-01", "status": "GOAL_MET", "minutes": 22 }, { "date": "2026-10-02", "status": "READ", "minutes": 8 } ],
    "current": 7, "longest": 21, "totalReadDays": 214, "freezes": 1 }
```
- `month` — so'ralgan oy (`YYYY-MM`). `firstMonth` — **HAR DOIM** yuboriladi (yo'q bo'lsa ilova cheksiz orqaga o'tkazadi): `max(foydalanuvchining birinchi faol oyi, joriy oy − (streak.calendarMonthsBack − 1))`, `calendarMonthsBack` standart 12 (`ADMIN_PANEL.md` §2.6, §5 #3). Yangi foydalanuvchida — joriy oy. `month < firstMonth` so'ralsa — bo'sh `days`.
- `days[]` — faqat o'tgan kunlar va bugun (kelajak yo'q). `date` = o'qish kuni `dayKey` (03:00 chegarasi). `status`: `GOAL_MET | FREEZE | READ | MISSED` — `last7Days.state` dan ALOHIDA enum (moslik: `GOAL_MET`↔`DONE`, `FREEZE`↔`FROZEN`, `MISSED`↔`MISSED`); `READ` = o'qildi, lekin maqsad bajarilmadi. Faollik bo'lmagan kun `MISSED` bo'lib kelishi yoki tushirib qoldirilishi mumkin (ilova ikkalasini bir xil chizadi).
- `current`, `longest` — joriy va eng uzun seriya (butun tarix). `totalReadDays` — butun tarix bo'yicha `GOAL_MET + READ` kunlar soni (`FREEZE` kirmaydi). `freezes` — hozir bor muzlatgichlar.
- Avvalgi `from/to`, `dayKey`, `state`, `goalMinutes` li shakl olib tashlandi; §6.2 #14 shu bo'limga havola qiladi. Javobda biror maydon yo'q yoki boshqa shakl bo'lsa ilova ekrani xato beradi (`lib/features/gamification/domain/streak_calendar.dart:36-83`).

**Oldingi seriyalar:**

```
GET /me/streak/history?limit=5
→ [ { "startDate": "2026-08-01", "endDate": "2026-08-21", "days": 21, "isLongest": true } ]
```
- Faqat **TUGAGAN** seriyalar (joriy seriya kirmaydi), `days ≥ 2`, `days` bo'yicha kamayish tartibida; `limit` standart 5.
- `startDate`/`endDate` — dayKey. Oraliqqa muzlatilgan kunlar kiradi; `days` — seriyaning yakuniy qiymati (muzlatilgan kun qo'shilmaydi, `frozenDayExtendsStreak=false`).
- `isLongest = true` faqat `days == streak.best` bo'lgan bitta yozuvda.

---

### 3.5. Yong'oq qoidalari va ledger (C, P1)

**Dalillar (`Gamification.dc.html: earn[]`):**

| Kod (taklif) | Dizayndagi nom | Qoida (dizayndan) | Miqdor |
|---|---|---|---|
| `ACTIVE_MINUTE` | O'qish yoki tinglash | *"Per active minute · up to 60 a day"* | +1 (kuniga ≤ 60) |
| `CHAPTER_FINISHED` | Bobni tugatish | *"Chapter finished (e-book or audio)"* | +5 |
| `DAILY_GOAL` | Kunlik maqsad | *"Daily goal reached (5 / 10 / 20 / 30 min)"* | +10 |
| `STREAK_7` | Har 7 kunlik seriya | *"Every 7th consecutive goal day"* | +30 |
| `BOOK_FINISHED` | Kitobni tugatish | *"Book finished (≥ 90% read or heard)"* → **Qaror: ≥ 95%** (hozirgi backend sharh sharti bilan bir xil, Q3) | +50 |
| `REVIEW` | Sharh yozish | *"First review per book, ≥ 20 characters"* | +15 |
| `HIGHLIGHT` | Iqtibos saqlash | *"Highlight saved · up to 10 a day"* | +2 (kuniga ≤ 10 ta) |
| `INVITE` | Do'st taklif qilish | *"Friend joins and reads 10 min"* | +50 |

**v2 ekranlardagi qo'shimcha manbalar (konsepsiya jadvalida yo'q):**

| Kod (taklif) | Dalil | Miqdor |
|---|---|---|
| `BADGE_UNLOCKED` | `V2Badge: "YANGI NISHON" … "+20 yong'oq"` | +20 (nishon ta'rifida sozlanadi) |
| `SUBSCRIPTION_PURCHASED` | `V2PaySuccess: "+100 yong'oq bonus"` | +100 |
| `LEADERBOARD_PRIZE` | `V2LeaderPrizes: "4–10 · 1 000 bonus yong'oq"` | +1 000 |
| `ADMIN_ADJUSTMENT` | Admin qo'lda tuzatishi (**Tavsiya**) — sabab majburiy; reytingga **hech qachon** kirmaydi (Q4) | ± |
| `GIFT_ACORN_BONUS` | Sovg'a qutisi yoki sovg'alar yo'lidagi `ACORN_BONUS` (3.11) | `params.amount` |
| `SESSION_REVERSAL` | Admin anti-cheat'da sessiyani bekor qilganda (`ADMIN_PANEL.md §2.18`) — o'sha sessiyadan kelgan har ledger yozuvi teskari yozuv bilan qaytariladi (`amount = −asl`, `reversesId`) | − |

`ADMIN_ADJUSTMENT`, `GIFT_ACORN_BONUS`, `SESSION_REVERSAL` — **tizim ledger kodlari**: `earnRules` kalitiga (tahrirlanadigan qoidalar) qo'shilmaydi, `countsForLeaderboard` qiymati qat'iy (3.14). Sovrin bonusi — mavjud `LEADERBOARD_PRIZE`. Avvalgi `REWARD_BONUS` / `ANTI_CHEAT_REVOKE` nomlari ishlatilmaydi (o'rniga `GIFT_ACORN_BONUS` / `SESSION_REVERSAL`; `SESSION_REVERSAL` `countsForLeaderboard` ni asl yozuvdan nusxalaydi).

Ekrandagi ko'rinishlar: `Home: "Bajarsangiz +10 yong'oq"`, `Celebration: "+10 yong'oq"`, `V2ReaderEnd: "+5 yong'oq"`, `V2RateBook: "+50 yong'oq"`, `"Sharh yozish · +15"`, `V2ReviewWrite: "+15 yong'oq sharh uchun — moderatsiyadan so'ng"`, `BookDetail.dc.html: "Sharh qoldiring va +15 yong'oq oling"`, `Achievements: "Do'stni taklif qilish · +50"`.

**Anti-farming (dizayndan):** `Gamification.dc.html`: *"a minute counts only with a page turn in the last 3 min (e-book) or audio actually playing; pages flipped faster than 6 s don't count."* va `V2LeaderPrizes: "Faqat haqiqiy o'qish vaqti hisoblanadi — fonda ochiq qoldirilgan kitob yong'oq bermaydi."` — tafsilot 4.4 da.

**Ledger modeli (`acorn_ledger`):**

| Maydon | Tur | Izoh |
|---|---|---|
| `id` | uuid | |
| `userId` | uuid | |
| `ruleCode` | enum/string | yuqoridagi kodlar |
| `amount` | int | manfiy faqat `ADMIN_ADJUSTMENT` va `SESSION_REVERSAL` da |
| `dayKey` | date | Toshkent o'qish kuni |
| `refType`, `refId` | string | `SESSION`, `BOOK`, `REVIEW`, `HIGHLIGHT`, `INVITE`, `BADGE`, `PAYMENT`, `PRIZE`, `GIFT`, `REWARD` |
| `countsForLeaderboard` | bool | qoida sozlamasidan nusxa (3.14); `SESSION_REVERSAL` — asl yozuvnikidek; `ADMIN_ADJUSTMENT`, `GIFT_ACORN_BONUS` — doim `false` (so'rovdagi qiymat e'tiborsiz) |
| `reversesId` | uuid? | faqat `SESSION_REVERSAL` da — qaytarilgan asl yozuv |
| `idempotencyKey` | string, **unique** | masalan `REVIEW:{userId}:{bookId}` — ikki marta berilmasin |
| `adminId`, `reason` | uuid?, string? | qo'lda tuzatishda majburiy |
| `createdAt` | timestamptz | |

`user_gamification.acornsTotal` — ledger yig'indisi (denormalizatsiya, tranzaksiya ichida yangilanadi).

```
GET /me/acorns/ledger?page=1&limit=20
→ { "items": [ { "id": "…", "ruleCode": "DAILY_GOAL", "title": { "uz": "Kunlik maqsad" }, "amount": 10, "dayKey": "2026-10-14", "createdAt": "…" } ], "meta": { … } }
```
(Ledger ekrani dizaynda yo'q — **Tavsiya**: shaffoflik va support uchun; ilovada keyin qo'shilishi mumkin.)

---

### 3.6. Darajalar (C, P1)

**Dalillar (`Gamification.dc.html: ranks[]`):**

| № | Nom | Chegara (yong'oq) — **yakuniy (Q1)** | Ochiladi (dizayndan) |
|---|---|---|---|
| 1 | Havaskor | 0 | *"Start · squirrel avatar"* |
| 2 | Kitobxon | 300 | *"+2 mascot avatars"* |
| 3 | Bilimdon | 1 500 | *"Profile frame colours"* |
| 4 | Donishmand | **3 000** (Q1; konsepsiyada 5 000 edi) | *"Gold frame · early-access badge"* |
| 5 | Alloma | 15 000 | *"Special pose avatar · yearly card"* |

- Izoh (konsepsiya): *"At ~20 min/day (≈ 30 acorns) a reader reaches Bilimdon in ~7 weeks, Donishmand in ~6 months, Alloma in ~1.5 years."* (yakuniy dizaynda Donishmand ~3 oyda). Barcha namunalar va seed'da faqat Q1 qiymatlari: 0 · 300 · 1 500 · 3 000 · 15 000.
- `V2LevelUp`: `"YANGI DARAJA"`, `"Bilimdon"`, `"1 500 yong'oq to'pladingiz. Kitobxondan Bilimdonga ko'tarildingiz!"`, `"OCHILDI"`, `"Profil uchun oltin ramka"`, `"Yangi sovg'a qutisi tayyor"`, **`"Keyingisi: Donishmand · 3 000"`**.
- **Ziddiyat:** Donishmand chegarasi konsepsiyada **5 000**, `V2LevelUp` da **3 000**. Shuningdek "oltin ramka" konsepsiyada 4-daraja (Donishmand), `V2LevelUp` da 3-daraja (Bilimdon), `V2Rewards` da esa 1 000 yong'oqdagi sovg'a (`"Oltin profil ramkasi"`). Hammasi admin'da sozlanadigan bo'lgani uchun kod o'zgarmaydi.
- **Qaror (Q1):** yakuniy dizayn (2-sahifa) ustun — Donishmand **3 000**, oltin ramka **Bilimdon** darajasida ochiladi (`V2LevelUp`). `V2Rewards` dagi 1 000-qadam sovg'asi sovg'a qutisiga almashtiriladi.

**Qoidalar:** daraja = `max(level where minAcorns ≤ acornsTotal)`. Daraja hech qachon pasaymaydi (yong'oq sarflanmaydi; admin manfiy tuzatsa ham **Tavsiya**: darajani qaytarmaslik). Daraja oshganda — `LEVEL_UP` celebration + `unlocks[]` (avatarlar, ramka, sovg'a qutisi) foydalanuvchiga beriladi.

---

### 3.7. Nishonlar (C, P1)

**Dalillar (`Gamification.dc.html: badges[]`, "12 at launch · locked ones show progress"):**

| Kod (taklif) | Nom | Shart (dizayndan) | Shart turi (`conditionType`, `ADMIN_PANEL.md §2.8`) / maqsad |
|---|---|---|---|
| `FIRST_STEP` | Ilk qadam | *Open your first book* | `BOOKS_OPENED ≥ 1` |
| `FIRST_BOOK` | Birinchi kitob | *Finish a book* | `BOOKS_FINISHED ≥ 1` |
| `STREAK_7` | 7 kun | *7-day streak* | `STREAK_DAYS ≥ 7` |
| `NIGHT_READER` | **Tungi kitobxon** (Q2) | *5 sessions after 22:00* (V2Badge: *"Soat 22:00 dan keyin 5 kecha o'qidingiz"*) | `SESSIONS_AFTER_TIME {time: "22:00", distinctNights: true} ≥ 5` |
| `QUOTE_LOVER` | Iqtibosshunos | *25 highlights* | `HIGHLIGHTS_COUNT ≥ 25` |
| `REVIEWER` | Sharhchi | *5 reviews* | `REVIEWS_APPROVED ≥ 5` |
| `LISTENER` | Tinglovchi | *5 audiobooks · 3/5* | `AUDIOBOOKS_FINISHED ≥ 5` |
| `STREAK_30` | 30 kun | *30-day streak · 7/30* | `STREAK_DAYS ≥ 30` |
| `BOOKS_5` | 5 kitob | *Finish 5 books · 3/5* | `BOOKS_FINISHED ≥ 5` |
| `EARLY_BIRD` | Tong yulduzi | *5 sessions before 07:00* | `SESSIONS_BEFORE_TIME {time: "07:00"} ≥ 5` |
| `STREAK_100` | 100 kun | *100-day streak* | `STREAK_DAYS ≥ 100` |
| `MARATHONER` | Marafonchi | *Yearly challenge done* | `YEARLY_CHALLENGE_DONE` |

Reyting nishonlari (`V2LeaderFriends`, `V2LeaderPrizes`): «Do'stlar chempioni» (hafta g'olibi), «Oy kumushi», «Oy bronzasi», «Top 10» (ramka), «Alloma 2026» (nishon + ramka). Bular `MANUAL/PRIZE` turidagi nishonlar — reyting yakunida beriladi.

- `V2Achievements → Achievements.dc.html`: `"Nishonlar"`, `"6 / 12"`, `"Barchasi"`, qulfli nishonlar progress bilan: `'Tinglovchi · 3/5' prog '60%'`, `'30 kun · 7/30' prog '23%'`, `'5 kitob · 3/5' prog '60%'`.
- `V2Badge`: `"Tun qushi"`, `"O'quvchilarning atigi 12% ida bor."`, `"+20 yong'oq"`, `"Ulashish"`.
- **Qaror (Q2):** nom — **"Tungi kitobxon"** (Achievements, Components va konsepsiyada shunday; `V2Badge` dagi "Tun qushi" ham shu nomga keltiriladi). Shart — 5 **alohida kecha** (22:00–03:00 oralig'ida kamida 1 hisoblangan sessiya; bir kechadagi 3 sessiya = 1).

```
GET /me/badges
→ {
  "unlocked": 6, "total": 12,
  "items": [
    { "code": "STREAK_7", "name": { "uz": "7 kun" }, "description": { "uz": "7 kunlik seriya" },
      "iconUrl": "https://cdn…/badges/flame.svg", "style": "GOLD",
      "unlockedAt": "2026-10-11T18:20:00+05:00", "progress": { "current": 7, "target": 7 },
      "rarityPercent": 31, "rewardAcorns": 20 },
    { "code": "LISTENER", "name": { "uz": "Tinglovchi" }, "description": { "uz": "5 ta audiokitob tinglang" },
      "iconUrl": "https://cdn…/b/headphones.svg", "icon": "headphones", "style": "GOLD",
      "unlockedAt": null, "progress": { "current": 3, "target": 5 }, "rarityPercent": 9, "rewardAcorns": 20 }
  ]
}
```

- `rarityPercent` — nishonga ega faol foydalanuvchilar ulushi (kunlik cron bilan hisoblanadi; `V2Badge: "atigi 12% ida bor"`).
- Nishon ochilishi faqat server hodisalarida tekshiriladi (sessiya yakuni, kitob tugashi, sharh tasdiqlanishi, iqtibos, seriya yangilanishi, marafon). Ochilganda: `BADGE_UNLOCKED` celebration + `rewardAcorns` ledgerga.
- ~~Ilova nishonlar ro'yxatini `app-config.badges` dan oladi~~ → **2026-10-19 aniqlashtirildi:** `GET /me/badges.items[]` **TO'LIQ** element qaytaradi; ilova katalogni `app-config.badges` bilan birlashtirmaydi (`gamification_feed.dart:165-184`). Maydonlar: `code, name, description, iconUrl, icon, style, progress{current,target}, unlockedAt, rarityPercent, rewardAcorns`; qulfli nishonda ham `name` va `description` majburiy (bo'sh bo'lsa ilova bo'sh matn chizadi, "Barcha nishonlar" sahifasi shart matnini `description` dan ko'rsatadi).
- `style` faqat `GOLD | BLUE` (qulflanganini ilova `unlockedAt == null` dan biladi; `LOCKED` qiymati yo'q).
- `iconUrl` — **bir rangli SVG** (ilova o'zi bo'yaydi: `SvgPicture.network` + `BlendMode.srcIn`). U bo'lmasa `icon` ishlatiladi — ilovadagi ikonka kaliti: `book | check | flame | moon | quote | star | headphones | spark | trophy`.

---

### 3.8. Statistika (C, P1)

**Dalillar:**
- `V2Achievements → Achievements.dc.html`: `"Statistika"`, tablar `"Hafta | Oy | Yil"`, `"2 soat 42 daq"`, `"So'nggi 7 kun · o'qish va tinglash"`, maqsad chizig'i `"20 daq"`, ustunlar `[['Se', 22], ['Ch', 25], ['Pa', 20], ['Ju', 31], ['Sh', 24], ['Ya', 28], ['Du', 12]]` (yig'indisi 162 = `"162 daqiqa"`), `"214 sahifa"`, `"1 kitob"`. Bugungi (maqsadga yetmagan) ustun `primaryMuted` rangda.
- `Gamification.dc.html: rules[4]` *"Stats — week / month / year: minutes, pages, books. Bars meet the goal line in primary, under it in primaryMuted."*
- `V2Profile`: `"41 soat jami"`, `"12 kitob o'qildi"`.

```
GET /me/stats?period=week            (week | month | year; ixtiyoriy ?anchor=2026-10-14)
→ {
  "period": "week", "from": "2026-10-08", "to": "2026-10-14",
  "goalMinutes": 20,
  "totals": { "minutes": 162, "readingMinutes": 120, "listeningMinutes": 42, "pages": 214, "booksFinished": 1 },
  "buckets": [
    { "key": "2026-10-08", "label": "Se", "minutes": 22, "goalMet": true },
    { "key": "2026-10-14", "label": "Du", "minutes": 12, "goalMet": false }
  ]
}
```
- ~~`month` → kunlik 28–31 ustun; `year` → 12 oylik ustun (`goalMet` o'rniga `avgMinutesPerDay`).~~ **2026-10-19 aniqlashtirildi (ilova kodi bilan):**
  - `week` — so'nggi 7 o'qish kuni (bugun oxirida, 7 ustun). `month` — **SO'NGGI 30 KUN** (bugun oxirida, 30 ustun; kalendar oyi emas). `year` — **SO'NGGI 12 OY** (joriy oy oxirida, 12 ustun).
  - Ustun `key`: kun uchun `YYYY-MM-DD` (dayKey), oy uchun `YYYY-MM` (boshqa format ilovada xato beradi).
  - `year` ustuni: `{ "key": "2026-10", "avgMinutesPerDay": 19, "goalMet": false }`. `minutes` maydoni yuborilmaydi (oylik jami emas — ilova `minutes` ni kunlik deb maqsad chizig'iga solishtiradi); `goalMet = avgMinutesPerDay ≥ goalMinutes`. `goalMet` hamma davrlarda **majburiy** (ustun rangi shundan).
  - `totals` — butun oraliq bo'yicha. `period` qiymati kichik harf (`week | month | year`, 3.14).
- **Sahifa hisoblash (Tavsiya, muhim):** EPUB reflowable — reader sahifasi qurilmaga bog'liq (`MOBILE_FLUTTER.md §8 "Sahifa raqami"`). Statistikada **normallashtirilgan** sahifa: `Δpercent × edition.pageCount` (bosma nashr betlari). Shunda turli telefonlarda bir xil natija va farming qiyinlashadi. **Fallback:** hozir prod'dagi barcha EBOOK'larda `pageCount = null` (3.17) — `pageCount` bo'lmasa statistika, sessiya xulosasi va Wrapped'dagi `pages` heartbeat'dagi qabul qilingan varaqlashlardan (`pagesValid`) olinadi.
- Audio daqiqalari `minutes` ga kiradi, `pages` ga kirmaydi.

---

### 3.9. Yillik marafon (C, P1)

**Dalillar:** `V2Achievements → Achievements.dc.html`: `"2026 marafoni · 24 kitob"`, `"Rejadan 2 kitob oldindasiz"`, `"21"` (tugatilgan kitoblar); `Gamification.dc.html: badges[11]` *"Marafonchi — Yearly challenge done"*; `V2RateBook`: `"Bu yil tugatgan 7-kitobingiz."`

```
GET /me/challenges/yearly?year=2026
→ { "year": 2026, "targetBooks": 24, "finishedBooks": 21, "expectedByToday": 19, "aheadBy": 2, "completed": false, "isCustomTarget": false }

```
- `expectedByToday = floor(targetBooks × dayOfYear / daysInYear)`; `aheadBy = finishedBooks − expectedByToday` (manfiy → "ortda").
- Standart maqsad (24) admin'da (`ADMIN_PANEL.md`). `finishedBooks ≥ targetBooks` → `MARATHONER` nishoni.
- **Qaror Q10:** maqsad hammaga bir xil (24), faqat admin o'zgartiradi — `PUT /me/challenges/yearly` kerak emas.

---

### 3.10. Celebration (bayram) hodisalari (C, P1)

**Dalillar:**
- `Gamification.dc.html: principles[2]` *"Big celebrations only for goal, level and badge."*; mascot holatlari: `Xursand — Daily goal reached`, `Bayram — Level up · badge unlocked`, `Xush kelibsiz — Return after a lost streak`.
- `V2Celebration → Celebration.dc.html`: `"Kunlik maqsad bajarildi!"`, `"Bugun 20 daqiqa o'qidingiz. Seriyangiz 8 kunga yetdi — ofarin, Ali!"`, `"+10 yong'oq"`, `"Davom etish"`, `"Ulashish"`.
- `V2LevelUp`, `V2Badge`, `V2RateBook` (`"KITOB TUGATILDI"`, `"+50 yong'oq"`), `V2Gift`, `V2LeaderWin` (`"Oy g'olibi — siz!"`).
- Prototip: `Prototype2.dc.html: H(44, 580, 302, 56, '~badge', 'Davom etish → yangi nishon')` — maqsad oynasidan keyin nishon oynasi ketma-ket chiqadi.

**Model (`celebrations`):** `id, userId, type, payload(jsonb), display (MODAL|BANNER|TOAST), priority, createdAt, ackedAt`.

| `type` | `display` | Qachon | `payload` asosiy maydonlari |
|---|---|---|---|
| `GOAL_REACHED` | MODAL | kun maqsadi birinchi marta bajarilganda | `minutesToday, goalMinutes, streakDays, acorns, last7Days[]` |
| `STREAK_MILESTONE` | TOAST | har 7-kun (+30) | `streakDays, acorns` |
| `LEVEL_UP` | MODAL | daraja oshganda | `level{number,name}, previousLevel, acornsTotal, unlocks[], nextLevel{name,minAcorns}` |
| `BADGE_UNLOCKED` | MODAL | nishon ochilganda | `badge{code,name,description,iconUrl}, rarityPercent, acorns` |
| `BOOK_FINISHED` | MODAL (to'liq ekran) | kitob ≥ 95% (Q3) | `bookId, title, pages, days, finishedThisYearIndex, acorns, reviewRewardAcorns, nextBook{}` (`pages` — `pageCount` bo'lmasa `null`; `nextBook` — quyida) |
| `GIFT_READY` | BANNER | sovg'a qutisi berilganda | `giftId, title, source` |
| `REWARD_UNLOCKED` | TOAST | sovg'alar yo'li chegarasi | `rewardId, rewardCode, title, type` (`atAcorns` yo'q: sovg'a seriya, daraja va reyting sovrinidan ham keladi, ya'ni bitta yong'oq chegarasi bo'lmaydi) |
| `REVIEW_APPROVED` | TOAST | sharh moderatsiyadan o'tib +15 | `bookId, acorns` |
| `INVITE_QUALIFIED` | TOAST | do'st 10 daqiqa o'qidi, +50 | `friendName, friendAvatarUrl, acorns` (ism hodisa paytida yoziladi — skaner keyin ishga tushadi va do'st ismini o'zgartirishi mumkin) |
| `LEADERBOARD_WIN` | MODAL | admin g'oliblarni tasdiqlagach (do'stlar·hafta — avtomatik, 3.15) | `GET /me/leaderboard-awards` dagi award obyektining **aynan o'zi**: `id, scope, period, periodKey, periodLabel, rank, points, participants, status, rewards[]` (avvalgi `prizes[]` → `rewards[]`) |
| `STREAK_RESET` | BANNER | seriya uzilib, keyin birinchi kirish | `bestStreak, previousStreak` |
| `FREEZE_USED` | TOAST | muzlatgich avtomatik ishlaganda (**Tavsiya**) | `dayKey, streakKept` |

```
GET  /me/celebrations?status=pending        → { "items": [ { "id": "c1", "type": "LEVEL_UP", "display": "MODAL", "payload": {…}, "createdAt": "…" } ] }
POST /me/celebrations/ack  { "ids": ["c1", "c2"] }   → 204
```

**Hodisadan bildirishnoma (mobil feedback #9, D9-6).** `MODAL` bo'lmagan
hodisalar ilovada ko'rinmaydi — foydalanuvchi ularni faqat `ack` qiladi.
Shuning uchun har bir hodisa `notificationTemplates` dagi shablon bo'yicha
**bildirishnoma ham** yasaydi (`type: ACHIEVEMENT`, `category: ACHIEVEMENTS`):

| `celebrations.type` | Shablon `code` |
|---|---|
| `BADGE_UNLOCKED` | `BADGE` |
| `LEVEL_UP` | `LEVEL_UP` |
| `LEADERBOARD_WIN` | `LEADERBOARD_WIN` |
| `GIFT_READY` | `GIFT_READY` |
| `REWARD_UNLOCKED` | `REWARD_UNLOCKED` |
| `REVIEW_APPROVED` | `REVIEW_APPROVED` |
| `INVITE_QUALIFIED` | `INVITE_QUALIFIED` |
| `STREAK_MILESTONE` | `STREAK_MILESTONE` |
| `STREAK_RESET` | `STREAK_RESET` |
| `FREEZE_USED` | `FREEZE_USED` |
| `GOAL_REACHED`, `BOOK_FINISHED` | **yo'q** — ular to'laqonli oyna bo'lib chiqadi, ustiga push ortiqcha |

Matn o'zgaruvchilari hodisaning `payload` idan olinadi (yuqoridagi jadval).
Yuborish **hodisa yozilgandan keyin**, alohida davriy ish orqali (ko'pi bilan
bir daqiqa kechikish): hodisa tranzaksiya ichida yoziladi, push esa o'sha
tranzaksiyani kutib turmasligi kerak. Takror yuborilmaydi — hodisaning
`idempotencyKey` i bir marta yozilishini, `celebrations.notified_at` esa
bir marta yuborilishini kafolatlaydi.

Shablon sozlamada bo'lmasa yoki `isActive: false` bo'lsa, hodisa **yo'qolmaydi**:
navbatda qoladi va shablon qaytganda yuboriladi (24 soatgacha). Foydalanuvchi
turni o'zi o'chirgan yoki kunlik chegara to'lgan bo'lsa esa — qayta urinilmaydi.

Push cheklovlari o'zgarmaydi: jim soatlar va `limits.gamificationPushMaxPerDay`
(standart 2) amal qiladi, ya'ni bir kunda o'nta yutuq ochilsa ham ro'yxatga
o'ntasi tushadi, push esa ikkitasi bo'ladi. 24 soatdan oshgan hodisa
yuborilmaydi (ishchi uzoq turmay qolsa, qaytganda eski yutuqlar birdan
push bo'lib ketmasin).

**Taklif qabul qilinganda** (`#29.1`) hodisa **yozilmaydi** — bu yutuq emas,
oddiy xabar: `POST /me/invites/redeem` dan keyin taklif qiluvchiga
`INVITE_ACCEPTED` shabloni bo'yicha bildirishnoma boradi ("{friend}
taklifingizni qabul qildi"). Mukofot bildirishnomasi (`INVITE_QUALIFIED`)
esa do'st o'qish shartini bajargandan keyin, kunlar o'tib keladi.
Yuborish navbat orqali (`template-send`), ya'ni `redeem` javobi FCM
chaqiruvini kutib turmaydi va bildirishnoma yuborilmasa ham kod qabul
qilinganligi o'z kuchida qoladi.

- Sessiya endpointlari (4-bo'lim) javobida ham shu `celebrations[]` qaytadi — ilova darhol ko'rsatadi va `ack` qiladi. Ilova o'chib qolsa — keyingi ochilishda `GET /me/celebrations` dan oladi.
- ~~`priority`: `BOOK_FINISHED > LEVEL_UP > BADGE_UNLOCKED > GOAL_REACHED > LEADERBOARD_WIN`~~ → **2026-10-19 (prototip va ilova bilan moslandi):** bir vaqtda bir nechta MODAL bo'lsa, ular ketma-ket shu tartibda ko'rsatiladi (`priority` o'sish bo'yicha): `GOAL_REACHED → BADGE_UNLOCKED → LEVEL_UP → LEADERBOARD_WIN` (`ebook_reader_page.dart:334-338`: maqsad, keyin daraja). `BOOK_FINISHED` (V2RateBook) reader ichida alohida, qolganlaridan oldin ko'rsatiladi. Tartib `celebrations` kalitida `modalOrder` bilan sozlanadi (standart — shu tartib: `["GOAL_REACHED", "BADGE_UNLOCKED", "LEVEL_UP", "LEADERBOARD_WIN"]`; `BOOK_FINISHED` `modalOrder` ga kirmaydi). Yagona manba — ilova tartibi; `ADMIN_PANEL.md §2.19` va §3 namunasi 2026-10-20 da shunga moslandi (avvalgi `BOOK_FINISHED, LEVEL_UP, GOAL_REACHED, …` tartibi bekor).
- Ack qilingan celebration `end` javobida ham, `GET /me/celebrations` da ham qayta kelmaydi (4.2).
- Celebration matn shablonlari (`app-config.texts.celebrations` ← `celebrations` kaliti) **barcha** yuqoridagi `type` lar uchun bo'ladi (`ADMIN_PANEL.md §2.19`).

**`BOOK_FINISHED.payload.nextBook`:** `{ bookId, title (i18n), coverUrl, authorName, formats: ["EBOOK","AUDIO"], reason: SAME_AUTHOR | SAME_SERIES | SAME_CATEGORY } | null`. `reason` karta yorlig'i ("Shu muallifdan" va h.k.) uchun. Foydalanuvchi hali boshlamagan va tugatmagan kitob tanlanadi.

**`LEVEL_UP` misoli (V2LevelUp matnidan):**
```json
{ "id": "c-91", "type": "LEVEL_UP", "display": "MODAL",
  "payload": {
    "level": { "number": 3, "name": { "uz": "Bilimdon" } },
    "previousLevel": { "number": 2, "name": { "uz": "Kitobxon" } },
    "acornsTotal": 1500,
    "unlocks": [
      { "type": "FRAME", "title": { "uz": "Profil uchun oltin ramka" } },
      { "type": "GIFT_BOX", "giftId": "g-77", "title": { "uz": "Yangi sovg'a qutisi tayyor" } }
    ],
    "nextLevel": { "name": { "uz": "Donishmand" }, "minAcorns": 3000 }
  } }
```
`unlocks[].type` — admin'dagi kabi `FRAME` (ilova `PROFILE_FRAME` ni ham qabul qiladi); `nextLevel.minAcorns` — Q1 qiymatlari.

---

### 3.11. Sovg'alar: yo'l, seriya sovg'alari, inventar, sovg'a qutisi (C, P1)

**Dalillar:**
- `V2Rewards → Rewards.dc.html`:
  - Sarlavha: `"KEYINGI SOVG'A"`, `"Obunaga 10% chegirma"`, `"1 240"`, `"/ 1 500 · yana 260 yong'oq"`.
  - `"OLISHGA TAYYOR"`, `"7 kunlik seriya sovg'asi"`, `"Ichida nima borligini oching"`, `"Ochish"`.
  - **Sovg'alar yo'li** (`"yong'oq yig'ilgani sari"`): `300 — Kitobxon avatarlari (2 ta yangi maskot avatari) · Olindi`; `700 — 3 kunlik Gold sinovi (Audiokitoblarni bepul sinab ko'ring) · Olindi`; `1 000 — Oltin profil ramkasi · Olindi` (Q1: sovg'a qutisiga almashtirilgan — "Sovg'a qutisi · Ichida tasodifiy sovg'a bor"); `1 500 — Obunaga 10% chegirma (Istalgan tarif uchun promokod) · Keyingi · 83%`; `2 500 — 7 kun Gold bepul`; `5 000 — Falaq Nashr bosma kitobi (Tanlangan kitob uyingizga yetkaziladi)`; `15 000 — Muallif imzosi bilan kitob (Alloma darajasi sovg'asi)`.
  - **Seriya sovg'alari**: `7 — Muzlatgich — Tayyor!`; `30 — 50% chegirma — 7 / 30 kun`; `100 — 1 oy Gold — 7 / 100 kun`.
  - **Mening sovg'alarim**: `"Seriya muzlatgich × 2"`; `"3 kunlik Gold sinovi"`, `"31.10.2026 gacha faollashtiring"`, `"Faollashtirish"`.
- `V2Gift → GiftOpen.dc.html`: `"7 KUNLIK SERIYA"`, `"Sizga sovg'a bor"`, `"Qutini bosing — ichida nima bor?"`, `"SIZ YUTDINGIZ"`, `"Seriya muzlatgich × 1"`, `"Tabriklaymiz, Ali!"`.
- `V2Profile → Profile.dc.html`: `"Sovg'alar · 1 ta sovg'a ochishga tayyor"`; `Notifications.dc.html`: `"Sovg'a qutisi tayyor!"`, `"7 kunlik seriya uchun sovg'angizni oching"`.
- `V2Payment`: promokod `"FALAQ10"`, `"Promokod (−10%)"` — chegirma sovg'asi promokod sifatida beriladi.

**Sovg'a turlari (`rewardType`):**

| Tur | Parametrlar | Berilganda nima bo'ladi |
|---|---|---|
| `STREAK_FREEZE` | `count` | `freezesAvailable += count` (max qoidasi) |
| `SUBSCRIPTION_TRIAL` | `tier` (SILVER/GOLD), `days`, `activateWithinDays` | inventarga `READY` (`activateBefore` — server hisoblaydigan sana); foydalanuvchi "Faollashtirish" bosganda obuna/trial yaratiladi |
| `SUBSCRIPTION_GRANT` | `tier`, `days` | obuna kunlari darhol qo'shiladi (Q11) |
| `PROMO_CODE` | `percent`, `planIds?`, `validDays` | shaxsiy bir martalik promokod generatsiya qilinadi |
| `AVATAR_PACK` | `avatarCodes[]` | avatarlar ochiladi |
| `PROFILE_FRAME` | `frameCode` | ramka ochiladi |
| `PHYSICAL_ITEM` | `title`, `requiresAddress` | `PENDING_FULFILLMENT` → operator bog'lanadi → admin yetkazib berish navbati (quyida) |
| `ACORN_BONUS` | `amount` | ledger'ga `GIFT_ACORN_BONUS` kodi bilan yoziladi (reytingga kirmaydi, 3.5) |
| `BADGE` | `badgeCode` | nishon beriladi |
| `GIFT_BOX` | `boxCode` | yopiq quti inventarga; ochilganda ichidagi sovg'a aniqlanadi |

Parametr nomlari admin panel kodidagi `rewards` / `giftBoxes` kalitlari bilan bir xil (`ADMIN_PANEL.md §2.9.1`).

**Endpointlar:**

```
GET /me/rewards
→ {
  "acornsTotal": 1240,
  "next": { "rewardId": "r-1500", "title": { "uz": "Obunaga 10% chegirma" }, "atAcorns": 1500, "remaining": 260, "progress": 0.83 },
  "readyGifts": [ { "giftId": "g-12", "boxCode": "STREAK_7_BOX", "title": { "uz": "7 kunlik seriya sovg'asi" }, "eyebrow": { "uz": "7 KUNLIK SERIYA" }, "source": "STREAK_7" } ],
  "road": [
    { "rewardId": "r-300",  "atAcorns": 300,  "title": { "uz": "Kitobxon avatarlari" }, "subtitle": { "uz": "2 ta yangi maskot avatari" }, "status": "CLAIMED" },
    { "rewardId": "r-1500", "atAcorns": 1500, "title": { "uz": "Obunaga 10% chegirma" }, "subtitle": { "uz": "Istalgan tarif uchun promokod" }, "status": "NEXT", "progress": 0.83 },
    { "rewardId": "r-5000", "atAcorns": 5000, "title": { "uz": "Falaq Nashr bosma kitobi" }, "subtitle": { "uz": "Tanlangan kitob uyingizga yetkaziladi" }, "status": "LOCKED" }
  ],
  "streakRewards": [
    { "rewardId": "s-7",   "streakDays": 7,   "title": { "uz": "Muzlatgich" },    "status": "READY",  "current": 7 },
    { "rewardId": "s-30",  "streakDays": 30,  "title": { "uz": "50% chegirma" },  "status": "LOCKED", "current": 7 },
    { "rewardId": "s-100", "streakDays": 100, "title": { "uz": "1 oy Gold" },     "status": "LOCKED", "current": 7 }
  ],
  "inventory": [
    { "id": "inv-1", "type": "STREAK_FREEZE", "title": { "uz": "Seriya muzlatgich" }, "count": 2, "status": "ACTIVE" },
    { "id": "inv-2", "type": "SUBSCRIPTION_TRIAL", "title": { "uz": "3 kunlik Gold sinovi" }, "status": "READY", "activateBefore": "2026-10-31T23:59:59+05:00" }
  ]
}

POST /me/gifts/g-12/open
→ { "giftId": "g-12", "result": { "type": "STREAK_FREEZE", "count": 1, "title": { "uz": "Seriya muzlatgich × 1" },
     "message": { "uz": "Bir kun o'qiy olmasangiz ham, 8 kunlik seriyangiz saqlanib qoladi." } } }

POST /me/rewards/inv-2/activate
→ { "subscription": { "tier": "GOLD", "status": "ACTIVE", "expiresAt": "2026-10-17T14:00:00+05:00", "source": "REWARD" } }

POST /me/rewards/inv-9/claim   { "fullName": "Ali Valiyev", "phone": "+998901234567", "regionCode": "UZ-TK", "address": "…" }
→ { "status": "PENDING_FULFILLMENT" }
```

**Qoidalar:**
- `readyGifts[].eyebrow` ni server quti ta'rifidan (`giftBoxes[].eyebrow`) qo'yadi — ilova giftBoxes katalogini alohida o'qimaydi (sovg'a ekrani sarlavhasi shu; bo'lmasa `title`).
- Inventar elementi: `{ id, type, title, status, count?, activateBefore?, code?, percent? }`.
- `POST /me/rewards/:id/activate` **barcha `READY` turlar** uchun ishlaydi (ilova `STREAK_FREEZE` dan boshqa har `READY` element uchun "Faollashtirish" tugmasini chiqaradi — `rewards_page.dart:629-698`):
  - `SUBSCRIPTION_TRIAL` / `SUBSCRIPTION_GRANT` → obuna (Q11).
  - `PROMO_CODE` → kod foydalanuvchiga biriktiriladi va keyingi `POST /subscriptions/subscribe` da **avtomatik** qo'llanadi (ilovada promokod maydoni yashirin); javob `{ "code", "percent", "expiresAt" }`. `subscribe` javobidagi `amount` chegirmali bo'ladi — ilova checkout'da shu summani ko'rsatishi kerak (hozir tarif narxini ko'rsatadi — ilova yangilanishi), aks holda ekrandagi va Payme'dagi summa farq qiladi.
  - **2026-10-20 — `PROMO_CODE` sovg'alari hozircha berilmaydi:** ilova checkout'da to'liq tarif narxini ko'rsatadi, Payme esa chegirmali `amount` ni yechadi. Ilova `subscribe.amount` ni ko'rsatmaguncha `PROMO_CODE` turidagi sovg'alar (sovg'alar yo'lidagi 1 500 — `PROMO_10`, 30 kunlik seriya — `PROMO_50`, qutilardagi `PROMO_10`) seed'da va tavsiya sifatida `isActive=false`; server ularni bermaydi (qutida bo'lsa — qolgan tarkib og'irliklari bo'yicha). **Ilova vazifasi:** checkout'da `subscribe.amount` ni ko'rsatish; shundan keyin admin sovg'alarni yoqadi.
  - `PHYSICAL_ITEM` → `PENDING_FULFILLMENT` (operator bog'lanadi — akkaunt telefoni, bo'lmasa email; alohida `claim` shart emas, `claim` + manzil ixtiyoriy qoladi).
- Avtomatik beriladigan turlar (`AVATAR_PACK`, `PROFILE_FRAME`, `ACORN_BONUS`, `BADGE`) inventarga `CLAIMED` holatda tushadi — ularda tugma chiqmaydi.
- Yo'l sovg'alari yig'ilgan `acornsTotal` chegarasidan oshganda **avtomatik** beriladi (yong'oq kamaymaydi). `status`: `LOCKED | NEXT | READY | CLAIMED | EXPIRED`.
- Seriya sovg'alari `streak.current` chegaraga yetganda bir marta beriladi (**Qaror Q8:** 7 kunlik quti har 7 kunda — 7, 14, 21… — va seriya uzilib qayta 7 ga yetganda ham beriladi; 30 va 100 kunlik — bir seriyada bir marta).
- Sovg'a qutisi tarkibi: dizaynda faqat bitta natija ko'rsatilgan (`"Seriya muzlatgich × 1"`). **Qaror Q9:** quti tarkibini admin "pul" (pool) sifatida og'irliklar bilan sozlaydi; natija **qutini ochish paytida serverda** aniqlanadi va saqlanadi (qayta ochishda o'zgarmaydi).
- Obuna trial/1 oy Gold sovg'asi — faol obuna bo'lsa, sovg'a kunlari Q11 qoidasi bo'yicha qo'shiladi (shu tarif — muddat oxiriga; yuqoriroq tarif — darhol, qolgani aylantiriladi).
- Barcha `open/activate/claim` — **idempotent** (`Idempotency-Key` header, **Tavsiya**).

---

### 3.12. Avatarlar va profil ramkalari (B + C, P1)

**Dalillar:**
- `V2Avatar → AvatarSheet.dc.html`: `"Avatar tanlang"`, `"Yangi darajalarda yangi avatarlar ochiladi."`, ochiq: `'Olmaxon'` (tanlangan), `'Kitobxon'`, `'Bog'bon'`; qulfli: `'3-daraja'` ×2, `'4-daraja'` ×2, `'5-daraja'`; `"Bilimdon darajasiga 260 yong'oq qoldi"`, `"Saqlash"`.
- `V2EditProfile → EditProfile.dc.html`: avatarlar `'Olmaxon'`, `'Xursand'`, `"O'ychan"`, `'Hayratda — 3-darajada ochiladi'`.
- `V2Reviews`: sharh mualliflarida maskot avatarlar (`revs[].av`).
- Ramkalar: `V2LevelUp "Profil uchun oltin ramka"`, `V2Rewards "Oltin profil ramkasi"`, `V2LeaderPrizes "«Top 10» profil ramkasi"`, `"«Alloma 2026» nishoni va ramka"`.

**Hozirgi holat:** faqat rasm yuklash bor — `POST/DELETE /users/me/avatar` (`MOBILE_FLUTTER.md §4`). v2 da avatar — **tayyor maskot avatarlari katalogi**.

**O'zgarishlar:**
```
PATCH /users/me { "avatarId": "av-olmaxon", "frameId": "fr-gold" }
→ 403 AVATAR_LOCKED  (daraja yetmasa)
```
`UserDto` ga qo'shiladi: `avatarId`, `avatarUrl` (preset bo'lsa uning URL'i), `frameId`, `frameUrl`, `level { number, name }`.
Katalog (`id, name, imageUrl, unlockLevel | unlockRewardId, sortOrder`) — `app-config.avatars` va `app-config.frames`.
**Qaror Q15:** shaxsiy rasm yuklash ham qoladi (mavjud endpoint), maskot avatarlar qo'shimcha.

---

### 3.13. Do'stlar va taklif (C, P2)

**Dalillar:**
- `V2Achievements → Achievements.dc.html`: `"Do'stlar · bu hafta"`, `friends: [{ n: 1, 'Madina', '312' }, { n: 2, 'Ali (siz)', '268' }, { n: 3, 'Jasur', '241' }]`, `"Do'stni taklif qilish · +50"`.
- `V2LeaderFriends`: `"Do'st taklif qiling · +50"`, `"Taklif"`.
- `Gamification.dc.html: earn[7]` *"Do'st taklif qilish — Friend joins and reads 10 min — +50"*.

```
POST /me/invites
→ { "code": "ALI7K2", "link": "https://falaqnashr.uz/i/ALI7K2", "shareText": { "uz": "Falaq Nashr'da birga o'qiylik! …" }, "rewardAcorns": 50 }

POST /invites/redeem  { "code": "ALI7K2" }      // yangi foydalanuvchi signup'dan keyin (yoki /auth/otp/verify ga "inviteCode")
→ { "inviter": { "fullName": "Ali", "avatarUrl": "…" }, "friendshipCreated": true }

GET    /me/friends?page=1&limit=50  → { "items": [ { "userId": "…", "fullName": "Madina", "avatarUrl": "…", "level": 3, "streak": 12, "since": "…" } ] }
DELETE /me/friends/:userId          → 204
GET    /me/invites                  → { "items": [ { "inviteeName": "Jasur", "status": "QUALIFIED", "rewardAcorns": 50 } ] }   // Tavsiya
```

**Qoidalar:**
- Taklif qabul qilinganda ikki tomonlama do'stlik yaratiladi (`source = INVITE`).
- `+50` — taklif qilinuvchi **10 daqiqa haqiqiy o'qish/tinglash**ni bajargandan keyin (sessiya validatsiyasidan o'tgan), bir marta, ledger `idempotencyKey = INVITE:{inviteeId}`.
- **Tavsiya (anti-abuse):** bir qurilmadan (deviceId) ko'p akkaunt → mukofot berilmaydi; oyiga maksimal mukofotli takliflar soni (admin).
- **Qaror Q7:** v2 da do'st faqat taklif havolasi/kodi orqali qo'shiladi.
- Deep link `https://falaqnashr.uz/i/<code>` — AASA/App Links'ga yo'l qo'shish kerak (`QR-DEEPLINK-SPEC.md` uslubida).

**Obunaga bog'langan dastur (B11, taqdimot 3.5, mobil M14, 2026-12-12).** Yong'oq mukofotiga **qo'shimcha**: ikkalasi birga ishlaydi. Admin `referral.subscriptionProgram.enabled` bilan yoqadi, standartda o'chiq.
- **Do'stga sinov:** kod qabul qilinganda `POST /invites/redeem` javobida `trial: { days: 3, expiresAt }`, berilmagan bo'lsa `trial: null`. Obuna `source: TRIAL`, audio + elektron.
  - Sinov faqat **yangi** hisobga beriladi: kod hisob ochilganidan keyin 7 kun ichida kiritilishi kerak.
  - Hech qachon obunasi bo'lmagan bo'lishi kerak.
  - Taklif qilgan bilan bir qurilmada bo'lmasligi kerak.
  - Shu qurilmadagi boshqa hisob sinov olmagan bo'lishi kerak.
  - Taklif `BURST_SIGNUPS` (bir kodga qisqa vaqtda ko'p hisob) bilan belgilanmagan bo'lishi kerak.
  - Kod qayta yuborilsa, avval berilgan sinov yana qaytadi. Admin taklifni rad etsa, sinov to'xtatiladi.
- **Taklif qilganga:** **5 ta** do'st **pulli** obuna olganda **90 kunlik** obuna (`source: REWARD`), **bir marta**.
  - Do'st taklifdan keyin obuna olgan va taklifdan **oldin** pulli obunasi bo'lmagan bo'lishi kerak (eski obunachining avtomatik yangilanishi sanalmaydi). Qaytarilgan to'lov sanalmaydi.
  - Mukofot 5 daqiqalik skaner orqali beriladi, bildirishnoma `ACHIEVEMENT` turida ketadi.
  - Mukofot **takrorlanmaydi** (biznes qarori, 2026-12-14): 10 ta do'st bo'lsa ham bitta 90 kun.
  - Eksklyuziv (sotuvdagi) kitoblarni obuna baribir ochmaydi.
- `POST /me/invites` javobida `subscriptionProgram: { enabled, paidFriends, friendsPerReward, progress, rewardsEarned, completed, inviterRewardDays, inviteeTrialDays }` keladi. Ilova "2/5 do'st obuna oldi" yozuvini `progress`/`friendsPerReward` dan chizadi. `completed: true` — mukofot olingan, hisoblagich 5/5 da qoladi; ilova "Mukofot olindi" ko'rsatadi.
- `GET /app-config` → `invites.subscriptionProgram` — dastur shartlari (matnlar uchun).

---

### 3.14. Reytinglar (C, P2)

**Dalillar:**
- `V2LeaderFriends`: tablar `"Do'stlar | Global"`, `"Hafta | Oy | Yil"`, `"3 kun qoldi"`, banner `"Hafta g'olibiga «Do'stlar chempioni» nishoni"`, qatorlar `1 Madina 312`, `2 Ali (siz) 268`, `3 Jasur 241`, `4 Shahzod 198 "Kecha 40 daqiqa o'qidi"`, `5 Zarina 154 "3 kun seriya"`, pastki qator `"Siz · Ali"`, `"Madinaga yetish uchun 44 yong'oq"`.
- `V2LeaderMonth`: `"17 kun qoldi"`, `"OKTABR SOVRINI"`, `"1-o'ringa 1 yillik Gold obuna + imzoli kitoblar to'plami"`, `"Sovrinlar"`; `1 Dilnoza 4 120`, `2 Sardor 3 870`, `3 Madina 3 455`, `4 Bekzod "Samarqand · 41 kun seriya" 3 210`, `5 Nodira "Farg'ona · 12 ta kitob" 3 064`, `6 Otabek "Toshkent · 9 ta kitob" 2 980`; o'zim `"1 248"`, `"Top 1000'gacha 64 yong'oq qoldi"`.
- `V2LeaderYear`: `"78 kun qoldi"`, `"2026 · YIL KITOBXONI"`, `"Muallif bilan uchrashuv + 1 yillik Gold + nashriyot kitoblari"`; `1 Malika 38 940`, `2 Dilnoza 36 515`, `3 Jasur 33 270`, `4 Sardor "Toshkent · 118 ta kitob"`, `5 Kamola "Namangan · 204 kun seriya"`; o'zim `"3 412"`, `"Top 10% gacha 410 yong'oq qoldi"`, `"3 140"`.
- `V2LeaderPrizes` qoidalari: `"Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar."`, `"Faqat haqiqiy o'qish vaqti hisoblanadi — fonda ochiq qoldirilgan kitob yong'oq bermaydi."`, `"Ochkolar teng bo'lsa — birinchi yetib kelgan oldinda turadi."`, `"Global reytingda ishtirok ixtiyoriy: Sozlamalarda ismni yashirish mumkin."`, `"Har oy 1-sanada yangidan boshlanadi"`, `"G'oliblar 1-yanvarda e'lon qilinadi"`.

```
GET /leaderboards?scope=friends&period=week          (scope: friends|global; period: week|month|year; ixtiyoriy periodKey=2026-W42|2026-10|2026; ixtiyoriy limit)
→ {
  "scope": "friends", "period": "week", "periodKey": "2026-W42",
  "startsAt": "2026-10-12T03:00:00+05:00", "endsAt": "2026-10-19T03:00:00+05:00", "remainingDays": 3,
  "participants": 5,
  "prizeBanner": { "eyebrow": { "uz": "HAFTA SOVRINI" }, "text": { "uz": "Hafta g'olibiga «Do'stlar chempioni» nishoni" }, "prizesUrl": null },
  "items": [
    { "rank": 1, "userId": "u-madina", "displayName": "Madina", "initials": "MA", "avatarUrl": null, "points": 312, "subtitle": null, "isMe": false, "trend": "SAME" },
    { "rank": 2, "userId": "u-ali", "displayName": "Ali", "initials": "A", "points": 268, "isMe": true, "trend": "UP" },
    { "rank": 4, "userId": "u-shahzod", "displayName": "Shahzod", "initials": "SH", "points": 198, "subtitle": { "uz": "Kecha 40 daqiqa o'qidi" }, "trend": "DOWN" }
  ],
  "me": { "rank": 2, "points": 268, "nextTarget": { "type": "USER", "userName": "Madina", "pointsNeeded": 44 } }
}
```

`global/month` uchun `me.nextTarget = { "type": "TOP_N", "value": 1000, "pointsNeeded": 64 }`, `global/year` uchun `{ "type": "TOP_PERCENT", "value": 10, "pointsNeeded": 410 }`. `participants` — `V2LeaderWin: "18 400 kitobxon orasida"`.

**Javob tafsilotlari (2026-10-19, ilova kodi bilan moslandi):**
- **Katta-kichik harf:** `scope` va `period` qiymatlari mobil API'da **faqat kichik harf**: `friends | global`, `week | month | year`. Bu so'rov parametrlari, `GET /leaderboards` va `GET /leaderboards/prizes` javoblari, `GET /me/leaderboard-awards`, `LEADERBOARD_WIN` payload'i va `/me/stats` ning `period` maydoniga tegishli; ilova katta-kichik harfni farqlaydi. Admin sozlamalaridagi `FRIENDS | GLOBAL`, `WEEK | MONTH | YEAR` (`leaderboards.types[]`, `prizes.tables[]`) — faqat saqlash uchun; backend javobda kichik harfga o'giradi (award sovrin jadvalidan nusxalanganda ham).
- **6 kombinatsiya:** ilova hammasini so'raydi (do'stlar/global × hafta/oy/yil). Admin'da `isEnabled=false` bo'lgan tur uchun ham `200` qaytadi (bo'sh `items`, `prizeBanner: null`), 404 emas.
- **`prizeBanner`** — `leaderboards.types[].prizeBanner.{eyebrow, text}` dan; eyebrow shablonidagi `{MONTH}` / `{year}` ni server to'ldiradi ("OKTABR SOVRINI", "2026 · YIL KITOBXONI"); `isEnabled=false` → `null` (standartda do'stlar·hafta, global·oy, global·yil yoqilgan). Sovrinlar — `prizes.tables[]` dagi jadvallar bo'yicha (standartda do'stlar·hafta «Do'stlar chempioni», global·oy, global·yil).
- **`limit`** (ixtiyoriy; berilmasa shu turning `topListSize`, standart 50; ko'pi bilan 100). FAQAT `limit` berilganda: so'rovchi top N ichida bo'lmasa, oxirgi qator uning o'z qatori bilan almashtiriladi (`isMe: true`, haqiqiy `rank`). `limit` siz to'liq ro'yxatda almashtirilmaydi — "Siz" qatori `me` dan alohida chiziladi. Yutuqlar ekrani `scope=friends&period=week&limit=3` so'raydi va kelgan hamma qatorni chizadi.
- **`items[].trend`**: `UP | SAME | DOWN` (taklif: kechagi kun yopilgandagi o'ringa nisbatan; ma'lumot bo'lmasa `SAME`).
- **`me.nextTarget`**: matnni ilova o'zi yasaydi, `label` kerak emas; `USER` turida `userName` **majburiy** ("{name}ga yetish uchun {n} yong'oq"). `nextTarget: null` **faqat** foydalanuvchi 1-o'rinda bo'lganda (ilova null ni "Siz peshqadamsiz!" deb ko'rsatadi) — shu sababli admin'dagi `nextTarget.mode = NONE` hozircha ishlatilmaydi.
- **Do'stlar reytingida hamma do'st bor** (#29.2), ochko yig'masa ham: `points: 0` bilan, ro'yxat oxirida, **`rank` bilan**. Shu sababli do'stlar reytingida `participants` — ro'yxatdagi hamma do'st (o'zi bilan), ochko yig'maganlar ham. Bu **sovrin shartidagi** "ishtirokchi" bilan bir xil emas: sovrin uchun ochko yig'gan va `prizes.tables[].autoAward.minMinutes` dan o'tganlar sanaladi (§3.15), ya'ni "4 ishtirokchi" ko'rinib, chempion berilmasligi mumkin. Sabab — ilovada alohida do'stlar ro'yxati yo'q, ya'ni taklif qilgan odam do'sti qo'shilganini faqat shu ro'yxatdan ko'radi. Shu sababli `minMinutesToAppear` do'stlar turlarida standart **0** (global'da 10 — shovqinni to'sadi). Sovrin sharti alohida: `prizes.tables[].autoAward.minMinutes` (standart 10).
- **`me`** har doim qaytadi; foydalanuvchi reytingda ko'rinmasa (global'da `HIDDEN` yoki `minMinutesToAppear` ga yetmagan) `rank: null`, `points` baribir beriladi (ilova hozir null o'rinni "0" deb chizadi — ilovada "—" ga tuzatiladi).

**Qoidalar:**
- **Ochko** = davr ichida `countsForLeaderboard = true` bo'lgan ledger yozuvlari yig'indisi (**Qaror Q4** — faqat faollik). `countsForLeaderboard = true` — standartda faqat `ACTIVE_MINUTE`, `CHAPTER_FINISHED`, `BOOK_FINISHED`, `DAILY_GOAL`, `STREAK_7`. `REVIEW`, `HIGHLIGHT`, `INVITE`, `BADGE_UNLOCKED`, `SUBSCRIPTION_PURCHASED`, `LEADERBOARD_PRIZE`, `GIFT_ACORN_BONUS` — `false`; `ADMIN_ADJUSTMENT` — **har doim** `false`; `SESSION_REVERSAL` — asl yozuvnikidek (bekor qilingan faollik ochkosi reytingdan ham ayriladi; yopilgan va tasdiqlangan davrga ta'sir qilmaydi, 4.6). Aks holda "1 000 bonus yong'oq" keyingi davr reytingini buzadi.
- Davr chegaralari Toshkent vaqti bilan: hafta — **dushanba 03:00** dan (**Qaror Q5**; "o'qish kuni" bilan mos), oy — 1-sana, yil — 1-yanvar.
- Tenglikda — shu ochkoga **birinchi yetgan** yuqori (`firstReachedAt` saqlanadi).
- `subtitle` — server tanlaydigan qisqa statistika (`region · N kun seriya`, `N ta kitob`, `Kecha N daqiqa o'qidi`). Buning uchun foydalanuvchida **`region`** maydoni kerak (dizaynda: `"Samarqand"`, `"Farg'ona"`, `"Toshkent"`, `"Namangan"`). **Qaror Q6:** profilda ixtiyoriy "Viloyat" maydoni (`PATCH /users/me { "regionId" }`, ro'yxat admin'da); bo'sh bo'lsa subtitle'da region ko'rsatilmaydi. **P2 (2026-10-20):** viloyatlar ro'yxati uchun hozir settings kaliti yo'q — kelajakda ochiq kalit `regions` → `app-config.regions`; ilovada "Viloyat" maydoni yo'q. Ro'yxat qachon va qanday shaklda kiritilishi — **Ochiq savol (egasi hal qiladi)**; ungacha `subtitle` regionsiz.
- Ismni yashirish: `PATCH /users/me { "leaderboardVisibility": "PUBLIC" | "ANONYMOUS" | "HIDDEN" }` — `ANONYMOUS` → `"Kitobxon #4821"`, `HIDDEN` → global reytingda umuman chiqmaydi (do'stlar reytingida ko'rinadi — **qaror Q5**).
- Bloklangan (admin `leaderboardBanned`) foydalanuvchilar ro'yxatdan chiqariladi, lekin shaxsiy yong'og'i saqlanadi.
- **Ishlash (Tavsiya):** Redis sorted set `lb:{scope}:{periodKey}` (ball = `points * 1e10 + (MAX_TS − firstReachedAtSec)`), do'stlar reytingi — do'stlar ro'yxati bo'yicha `ZMSCORE`. Snapshot har davr oxirida Postgres'ga yoziladi.

---

### 3.15. Sovrinlar, g'oliblar va sovg'ani olish (C, P2)

**Dalillar:**
- `V2LeaderPrizes` (`"Oylik | Yillik"`): `"Oylik musobaqa · Oktabr"`; `1 — 1 yillik Gold obuna + imzoli kitoblar to'plami (uyga yetkazib beriladi)`; `2 — 3 oylik Gold obuna + «Oy kumushi» nishoni`; `3 — 1 oylik Gold obuna + «Oy bronzasi» nishoni`; `4–10 — 1 000 bonus yong'oq + «Top 10» profil ramkasi`. `Yillik · «Yil kitobxoni 2026»`: `1 — Muallif bilan uchrashuv, 1 yillik Gold, nashriyot kitoblari to'plami`; `2–3 — 6 oylik Gold + imzoli kitob`; `Top 100 — Maxsus «Alloma 2026» nishoni va ramka`. `"Sovrinlar namuna sifatida ko'rsatilgan — aniq ro'yxatni nashriyot tasdiqlaydi."`
- `V2LeaderWin`: `"1-o'rin"`, `"OKTABR 2026 · GLOBAL REYTING"`, `"Oy g'olibi — siz!"`, `"4 120 yong'oq bilan 18 400 kitobxon orasida birinchi bo'ldingiz."`, `"1 yillik Gold obuna — Bosganingizda darhol faollashadi"`, `"Imzoli kitoblar to'plami — Yetkazib berish manzilini kiriting"`, `"Sovg'ani olish"`, `"Ulashish"`.

```
GET /leaderboards/prizes?period=month        (month | year | week)
→ {
  "period": "month", "periodKey": "2026-10", "title": { "uz": "Oylik musobaqa · Oktabr" },
  "subtitle": { "uz": "Har oy 1-sanada yangidan boshlanadi" },
  "tiers": [
    { "rankFrom": 1, "rankTo": 1, "kind": "GOLD", "title": { "uz": "1 yillik Gold obuna" }, "subtitle": { "uz": "+ imzoli kitoblar to'plami (uyga yetkazib beriladi)" },
      "rewards": [ { "type": "SUBSCRIPTION_GRANT", "tier": "GOLD", "days": 365 }, { "type": "PHYSICAL_ITEM", "title": { "uz": "Imzoli kitoblar to'plami" } } ] },
    { "rankFrom": 4, "rankTo": 10, "kind": "ACORNS", "title": { "uz": "1 000 bonus yong'oq" }, "subtitle": { "uz": "+ «Top 10» profil ramkasi" },
      "rewards": [ { "type": "ACORN_BONUS", "amount": 1000 }, { "type": "PROFILE_FRAME", "frameCode": "fr-top10" } ] }
    // yillik jadvalda: { "topN": 100, "kind": "BADGE", "title": { "uz": "Maxsus «Alloma 2026» nishoni va ramka" } }  (rankFrom/rankTo o'rniga)
  ],
  "rules": [ { "uz": "Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar." }, … ],
  "disclaimer": { "uz": "Sovrinlar namuna sifatida ko'rsatilgan — aniq ro'yxatni nashriyot tasdiqlaydi." }
}

GET  /me/leaderboard-awards?status=unclaimed
→ { "items": [ { "id": "aw-2026-10", "scope": "global", "period": "month", "periodKey": "2026-10",
    "periodLabel": { "uz": "OKTABR 2026" }, "rank": 1, "points": 4120, "participants": 18400, "status": "PENDING_CLAIM",
    "rewards": [ { "kind": "GOLD", "title": { "uz": "1 yillik Gold obuna" }, "subtitle": { "uz": "Bosganingizda darhol faollashadi" } },
                 { "kind": "BOOK", "title": { "uz": "Imzoli kitoblar to'plami" } } ] } ] }

POST /me/leaderboard-awards/:id/claim   (body ixtiyoriy; rewardIndex yo'q)
→ { "status": "CLAIMED", "subscription": { "tier": "GOLD", "expiresAt": "2027-11-01T…" } }
```
- `tiers[].kind` va `rewards[].kind`: `GOLD | ACORNS | BADGE | BOOK | MEETING` — faqat ikonka uchun (ilova `rewards[]` ni sovrin jadvalida o'qimaydi). "Top 100" bosqichi — `topN` bilan (rankFrom/rankTo o'rniga).
- Award `status`: `PENDING_CLAIM | CLAIMED`. `period` / `scope` — kichik harf (3.14); `periodLabel` — V2LeaderWin sarlavhasi ("OKTABR 2026 · GLOBAL REYTING"), `period` — "Oy/Hafta/Yil g'olibi".
- **Claim:** body IXTIYORIY, `rewardIndex` yo'q. Bitta so'rov award'dagi **BARCHA** sovg'alarni oladi: raqamlilari darhol beriladi (obuna kunlari Q11 bo'yicha qo'shiladi), jismoniylari `PENDING_FULFILLMENT` ga o'tadi va operator manzilni foydalanuvchi bilan bog'lanib oladi (ilovada: "Jismoniy sovg'a bo'yicha siz bilan bog'lanamiz"; manzil formasi yo'q). Aloqa — akkauntdagi telefon; telefon bo'lmasa (faqat Google/Apple bilan kirgan) — akkaunt email'i. `shipping` kelsa (keyingi versiyadagi manzil formasi), u ham saqlanadi. So'rov idempotent.
- **Do'stlar·hafta g'olibi (taklif):** admin tasdig'isiz, avtomatik. Foydalanuvchi o'z do'stlar reytingida 1-o'rinda bo'lsa va chegaralardan o'tsa — `prizes` kalitidagi friends/week jadvali `autoAward { minParticipants, minPoints }` (`ADMIN_PANEL.md §2.15.1`): ishtirokchilar soni ≥ `minParticipants` **va** ochko ≥ `minPoints` — `FRIENDS_CHAMPION` nishoni va `scope: friends` award beriladi. Chegaradan past bo'lsa award yaratilmaydi.

**Jarayon:**
1. Davr tugaydi (Toshkent 03:00) → reyting **muzlatiladi** (snapshot).
2. Avtomatik anti-cheat tekshiruvi (4.4) → shubhali foydalanuvchilar belgilanadi.
3. Admin g'oliblarni **ko'rib tasdiqlaydi** (`ADMIN_PANEL.md §2.15`). Yillik g'oliblar 1-yanvarda e'lon qilinadi.
4. Tasdiqdan keyin: `leaderboard_awards` yaratiladi (`PENDING_CLAIM`), `LEADERBOARD_WIN` celebration + push.
5. Foydalanuvchi "Sovg'ani olish" (bitta tugma, butun award): raqamli sovg'alar darhol (obuna — mavjud obunaga kunlar qo'shiladi), jismoniy — `PENDING_FULFILLMENT` (manzilsiz; operator telefon/email orqali bog'lanadi) → admin `SHIPPED/DELIVERED`.
6. Nishon/ramka/bonus yong'oq avtomatik beriladi.

---

### 3.16. Yil yakuni — Wrapped (C, P2)

**Dalillar:** `V2Wrapped`: `"Yil yakuni · 2026"`, `"ALI, SIZNING YILINGIZ"`, `"Siz o'quvchilarning eng faol 8% idasiz"`, `"23 kitob"`, `"4 120 bet"`, `"86 soat"`, `"Eng uzoq o'qilgan kitob — Binafsha shu'lasi 1 — 14 soat · 9 kun"`, `"Sevimli janr — Oila"`, `"Eng uzun seriya — 41 kun"`, `"Ulashish"`, `"Saqlash"`. `Gamification.dc.html: ranks[4]` *"Alloma — yearly card"*.

```
GET /me/wrapped?year=2026
→ 200 {
  "year": 2026, "available": true,
  "topPercent": 8,
  "booksFinished": 23, "pages": 4120, "hours": 86,
  "longestBook": { "bookId": "…", "title": { "uz": "Binafsha shu'lasi 1" }, "coverUrl": "…", "hours": 14, "minutes": 842, "days": 9 },
  "favoriteCategory": { "id": "…", "name": { "uz": "Oila" } },
  "longestStreak": 41
}
→ 200 { "year": 2026, "available": false, "availableFrom": "2026-12-20",
         "availableUntil": "2027-01-31", "reason": "WINDOW" }   (oyna yopiq yoki faollik kam bo'lsa)
```
- `GET /me/wrapped?year=` **har doim `200`** qaytaradi (404 emas — ilova `available` ni 200 javobidan o'qiydi va kirish nuqtasini doim ko'rsatadi). Oyna yopiq bo'lsa yoki faollik `minActivityMinutes` dan kam bo'lsa: `{ "year", "available": false, "availableFrom", "availableUntil", "reason" }`. `year` berilmasa — joriy oyna yili (20.12–31.01 oralig'ida tugayotgan yil).
- `reason` da **faqat ikki qiymat** bor va u faqat `available: false` da keladi:

  | `reason` | Qachon | Ilova nima yozadi |
  |---|---|---|
  | `WINDOW` | Bugun `availableFrom` dan oldin yoki `availableUntil` dan keyin | Bugun `availableUntil` dan keyin bo'lsa — "oyna yopildi", aks holda "`availableFrom` dan ochiladi" |
  | `WINDOW` (sanalarsiz) | So'ralgan `?year=` `wrapped.year` emas | Sanalar **kelmaydi** — ular sozlamadagi yilga tegishli; ilova "bu yil yakuni yo'q" deydi |
  | `ACTIVITY` | Oyna ochiq, lekin yillik valid daqiqa `minActivityMinutes` dan kam | "Hali yetarlicha o'qimadingiz" |

  `availableFrom`/`availableUntil` bu endpointda **sanа** (`YYYY-MM-DD`), `app-config.wrapped` dagi bir xil nomli maydonlar esa ISO (`2027-01-31T23:59:59+05:00`) — ikki joyda ikki format, app-config parserini bu yerda ishlatmang.

  `gamification.wrapped` flagi endpointga **ta'sir qilmaydi** — flag o'chiq bo'lsa ham javob xuddi shunday keladi; kirish nuqtasini ilova flag bo'yicha yashiradi. Shu sababli `availableUntil` ham javobda: `availableFrom` o'tib ketgan bo'lsa u bilan yopilganini ochilmaganidan ajratish mumkin.
- `TOP_PERCENT` kartasi `cards` ga faqat `topPercent ≤ wrapped.maxTopPercent` (standart 50) bo'lganda qo'shiladi: "eng faol 100% idasiz" maqtov emas. Qiymatning o'zi (`topPercent`) baribir javobda qoladi — nol kartalardagi qoida bilan bir xil (`longestBook: null` ham yuboriladi).
- `longestBook.hours` — **pastga yaxlitlangan** butun soat, ya'ni `hours === 0` ⇔ bir soatdan kam. Shu holat uchun `longestBook.minutes` (umumiy daqiqa) bor: ilova "45 daqiqa · 4 kun" deb yozadi. Ikki maydon bir-biriga qarama-qarshi kelmaydi. Yuqoridagi yillik umumiy `hours` esa **yaxlitlanadi** (`Math.round`) va unda bu muammo yo'q — `minActivityMinutes` 60 daqiqadan kamini to'sadi.
- Kechki cron (dekabr oxiri) bilan oldindan hisoblanadi va keshlanadi. `topPercent` — yillik daqiqalar bo'yicha persentil. `pages` — `pageCount` bo'lmasa `pagesValid` dan (3.8).
- `shareImageUrl` — yo'q: **Qaror Q17** — rasmni ilova o'zi chizadi.
- Ko'rsatish oynasi (sana oralig'i) admin'da.

---

### 3.17. Kitob sahifasi (B + C, P0)

**Dalillar:**
- `V2BookEbook`: `"✓ Obunada mavjud"`, format tanlagich `"E-kitob · 312 bet"`, `"Audio · Tez orada"`, `"4.76"`, `"128 sharh"`, `"312 bet"`, `"O'zbek til"`, `"6 soat o'qish"`, `"Kitob haqida"`, teglar `"Diniy | Siyrat | Oila"`, muallif kartasi `"MUALLIF Ahmad Shuqayriy 3 ta kitob"`, `"Sharhlar"`, `"O'xshash kitoblar"`, `"Yuklab olish"`, `"O'qishni boshlash"`.
- `V2BookAudio`: `"E-kitob + Audio · Obunada"`, `"Audio 7 s 40 d"`, `"18 bob"`, `"Nodira ovoz"`, `"Sinxron · 22%"`, `"Audio 2-bob 08:12 = 54-bet"`, `"Boblar · Barchasi · 18"`, `chap: [{ "01", "Muqaddima", "12:40", "Tinglangan ✓" }, { "02", "Uzoq yo'l boshi", "24:05", "Hozir · 8:12 da to'xtagansiz" }, { "03", "Bog'dagi suhbat", "19:52" }]`, `"Shu muallifdan"`, tugmalar `"O'qish 54-betdan"`, `"Tinglash 2-bob · 08:12"`.
- `V2BookDual`: `"Mundarija · Barchasi · 18"`, `chap: [{ "Muqaddima", "1-bet", "O'qilgan ✓" }, { "Uzoq yo'l boshi", "14-bet", "Hozir · 54-bet" }, { "Bog'dagi suhbat", "31-bet" }]`, `"5 soat o'qish"`.
- `V2BookLocked`: `"Gold obunada"`, `"Bu kitob Gold obunada"`, `"Sizda Silver bor. Gold'ga o'tsangiz — barcha audio va yangi kitoblar ochiladi."`, `"Gold'ga o'tish"`, `"Alohida sotib olish · 45 000 so'm"`, `"Bepul parchani o'qish"`.
- `V2Premium → PremiumSheet.dc.html`: `"Bu kitob obunada"`, `"Tinglash uchun Gold kerak"`, `"Yusufning qizi — 9 bob, 1 soat 49 daq"`, `"Silver'dan oyiga atigi 5 000 so'm qo'shimcha"`.

**Mavjud (A):** `GET /books/:id` — `title, description, coverUrl, accessType, price, avgRating, reviewCount, authors[], categories[], editions[{format, narrator, durationSeconds, pageCount, toc}]`, `isSaved`, `slug` (`MOBILE_FLUTTER.md §5`, `lib/features/catalog/data/models/book_model.dart`); bepul parcha `GET /books/:id/preview` (§8, shartnoma quyida); saqlash `POST/DELETE /books/:id/save` (§9).

**Ilova tayanadigan mavjud shartnomalar — o'zgarmasin (2026-10-19):**
1. `GET /books/:idOrSlug` — slug bilan ham ishlaydi (ulashilgan havola `falaqnashr.uz/book/<slug>`); qolgan `/books/:id/*` lar UUID kutadi.
2. `GET /subscriptions/me` — **massiv**, har elementida `formats: ['EBOOK'] | ['EBOOK','AUDIO']` (xarid paytidagi snapshot) — ilova Silver/Gold farqini shundan oladi: "Gold obunada" qulfi (V2BookLocked), Asosiy Gold upsell kartasi, V2Premium varag'i; bo'sh/yo'q = "cheklov yo'q". §3.30 dagi `plan` / `tier` qo'shilganda ham `formats` saqlansin (3.31).
3. `POST /books/:id/content` faol obuna so'ralgan formatni qamramasa (Silver → AUDIO) → `403 { code: 'SUBSCRIPTION_FORMAT_NOT_COVERED', message: <foydalanuvchi tilida> }` — ilova `code` bo'yicha "Gold'ga o'tish" varag'ini ochadi (5 joyda: kitob sahifasi, reader, pleyer, bildirishnoma detali) va `message` ni ko'rsatadi. v2 dagi `tier`/`includedInTiers` o'zgarishlarida status va kod saqlanadi; obuna umuman yo'q holat uchun boshqa kod. Xato o'ramidagi `code` maydoni hujjatlashtiriladi — mavjud `403 ACCOUNT_DELETED`, `403 ACCOUNT_BLOCKED`, `401 SESSION_REPLACED` ham o'zgarmaydi.
4. `includedInTiers[]` — ixtiyoriy, v2 ilovasi o'qimaydi (P2).

**Bepul namuna — shartnoma (o'zgarmasin):** `GET /books/:id/preview?format=EBOOK|AUDIO` (`format` majburiy; format siz → 400), ochiq — token shart emas (mehmon ham). `200 { url, key, iv, algo, mime, expiresIn }` = shu formatda namuna bor; **`404` = namuna yo'q** (`preview-access` qulflangan bo'lsa `403`). "Namuna yo'q"ni `200` + bo'sh obyekt bilan qaytarmang. Ilova **har kitob sahifasi ochilganda** ikkala formatni tekshiradi ("bor" — sessiya bo'yi, "yo'q" — 1 daqiqa keshlanadi) va faqat 2xx bo'lgan formatda "Tanishish / Bepul parcha" tugmasini ko'rsatadi; boshqa har qanday javob (404/403/429/5xx) tugmani yashiradi — throttling bu endpointda kitob sahifalarini tez-tez ochishga yetadigan limit bilan bo'lsin. **Hozir barcha kitoblar `404`** (namunalar yuklanmagan) — kontent jamoasi har format uchun namunani mavjud edition `PREVIEW` asset'i orqali yuklashi kerak (`ADMIN_PANEL.md §2.28`). Preview sessiyasi yong'oq bermaydi (Q16). **Bajarildi (§4):** BookDto `editions[].hasPreview: bool` — ro'yxatda ham, kitob sahifasida ham keladi, ya'ni probe so'rovlari kerak emas (ilova faqat `true` bo'lsa kalitni so'raydi). Shart endpointning 200 sharti bilan **aynan bir xil**: tayyor `PREVIEW` asset, `r2Key` bor, `previewLocked: false`. Qulflangan yoki hali qayta ishlanmagan namuna `false` beradi — aks holda tugma ko'rinib, bosilganda 403/404 kelardi.

**`editions[]` tarkibi:** ommaviy BookDto `editions[]` da faqat **faol (`isActive`) va kontenti READY** editionlar qaytadi. `durationSeconds`, `pageCount` — **butun son** (JSON'da kasr qismsiz int, satr emas); kasr yoki satr kelsa ilova kitobni (va butun ro'yxatni) o'qiy olmaydi — server yaxlitlasin.

**`pageCount` (P0, ma'lumot):** hozir prod'dagi 19 ta EBOOK nashrining **hammasida `pageCount = null`** (`narrator` ham hamma editionda `null`). Ilova "E-kitob · 312 bet", "312 bet", "o'qish vaqti" (`pageCount × 1.2` daq), mundarija bet raqamlari (`percent/100 × pageCount`), "Davom ettiring · 259 / 507 bet" va "Taxminan N soat qoldi" ni shundan hisoblaydi. Maydon admin kitob formasida allaqachon bor (EBOOK → "Sahifalar soni") — v2 chiqishidan oldin har EBOOK uchun to'ldirilsin; bo'sh qolsa server uni EPUB toza matnidan taxminiy hisoblashi mumkin (masalan `ceil(belgilar soni / 1800)`), admin keyin tuzatadi. Fallback: `pageCount` bo'lmasa `printPage`, `printPageTotal`, `BOOK_FINISHED.pages` = `null` (ilova faqat % ko'rsatadi).

**Qo'shiladigan maydonlar (B):**

| Maydon | Tur | Dalil |
|---|---|---|
| `tags[]` | `{id, name}` | `"Diniy · Siyrat · Oila"` (**Qaror Q19:** mavjud `categories` ishlatiladi, yangi maydon kerak emas) |
| `language` | `"uz" \| "uz-Cyrl" \| "ru" …` | `"O'zbek til"` — **P2** (ilova o'qimaydi) |
| `editions[EBOOK].pageCount` | int (mavjud maydon) | **v2 uchun to'ldirilishi shart (P0, ma'lumot)** — yuqoridagi `pageCount` bandi; hozir barcha kitoblarda `null` |
| ~~`editions[].status`~~ → `comingSoonFormats[]` | `["AUDIO"]` | `"Audio · Tez orada"`. **COMING_SOON nashr `editions[]` ga QO'SHILMAYDI** (nashr yozuvi mavjud bo'lsa ham): v1 (prod) va v2 dagi `hasAudio => editions.any(isAudio)` status'ga qaramaydi — "Tinglash"ni ko'rsatib, `POST /content` xato beradi. "Tez orada" uchun BookDto'ga alohida `comingSoonFormats` (B) — manba admin v2-meta'dagi `editions.{EBOOK\|AUDIO}.status` (nashr hali yaratilmagan bo'lsa ham). Ilova hozir faqat `editions[].status == 'COMING_SOON'` ni taniydi — `comingSoonFormats` ilova yangilanishi bilan |
| `editions[].estimatedReadingMinutes` | int | `"6 soat o'qish"`, `"5 soat o'qish"` — **P2**, v2 ilovasi o'qimaydi (vaqtni `pageCount` dan hisoblaydi) |
| `editions[].chapterCount` | int | `"18 bob"`, `"9 bob"` — **P2** (ilova o'qimaydi) |
| `includedInTiers[]` | `["SILVER","GOLD"]` | `"✓ Obunada mavjud"`, `"Gold obunada"`, `BookDetail.dc.html: plan 'Silver va Gold' / 'Gold'` — **P2** (ilova `subscriptions/me.formats` + 403 kodidan oladi, yuqorida) |
| `price` (SUBSCRIPTION kitobda ham) | int? | `"Alohida sotib olish · 45 000 so'm"` — hozir `SUBSCRIPTION` kitob alohida sotilmaydi (`MOBILE_FLUTTER.md §5`). **Qaror (Q13):** hozirgi backendga moslashamiz — `accessType` bitta qiymat, obuna kitobida "Alohida sotib olish" tugmasi **ko'rsatilmaydi**; `V2BookLocked` faqat "Gold'ga o'tish" bilan. Yangi maydon kerak emas. |
| `author.bookCount` | int | `"3 ta kitob"` — **P2**, shart emas: ilova `GET /books?authorId=` `meta.total` dan oladi |
| `series` | `{id, name, index}?` | `V2SearchResults: "«Binafsha shu'lasi» turkumi · 2 ta kitob"` — **P2** |
| `translatorNote` / `publisherLine` | string? | `V2ReaderFirst: "Tarjima · Falaq Nashr, 2024"` — **P2** (ilova `publishedYear` dan yasaydi) |

**Yangi endpointlar (C):**
```
GET /books/:id/chapters?format=AUDIO      (ochiq — kirish huquqisiz ham ro'yxat ko'rinadi)
→ { "format": "AUDIO", "items": [ { "order": 0, "title": "Muqaddima", "durationSeconds": 760 }, { "order": 1, "title": "Uzoq yo'l boshi", "durationSeconds": 1445 } ] }

GET /books/:id/similar?limit=10           → [BookDto]   ("O'xshash kitoblar") — P2
GET /books?authorId=:authorId&page=1&limit=12 → mavjud filtr ("Shu muallifdan")  — A
```
- ~~Hozir boblar faqat `POST /books/:id/content` javobida keladi~~ → **aniqlashtirildi (2026-10-19):** **EBOOK mundarijasi allaqachon ochiq (A)** — `GET /books/:id` va ro'yxat endpointlari `editions[EBOOK].toc[{ title, anchor, percent }]` qaytaradi (kirish huquqisiz ham); `?format=EBOOK` endpointi kerak emas. Yetishmaydigani — **AUDIO boblari** (nom, `durationSeconds`, tartib): hozir faqat `POST /books/:id/content` javobidagi `chapters[]` da. Yangi narsa (C) faqat AUDIO uchun: yuqoridagi `GET /books/:id/chapters?format=AUDIO` yoki AUDIO editionga `chapters[{ order, title (i18n), durationSeconds }]` — `order` `/content` dagi `chapters[].order` bilan aynan bir xil (0 dan, 3.18). Bob boshidagi bosma bet ("14-bet") — admin chapter-map'dagi `printPage` (ochiq ko'rinishi: §3.19 sync-map yoki `toc[]` elementiga `printPage` qo'shish — B); bo'lmasa `printPage = floor(percent/100 × pageCount) + 1`. Ilova `toc` ni ham, `/chapters` ni ham kitob sahifasida hali o'qimaydi (faqat sessiyada ochilgan kontentdan) — ilova yangilanishi bilan (§6.1 #7).
- **Mundarija sifati (P0, ma'lumot):** 18/19 e-kitobda `toc` = **bitta band** (8 tasida "Start" va `anchor` = server fayl yo'li `/srv/www/…`); "Yusufning qizi" (32 bob) anchorlarining 25 tasida kodlash buzilgan — epub-toc ajratish tuzatilsin, mundarijalar qayta yaratilsin yoki qo'lda to'ldirilsin (`ADMIN_PANEL.md §2.28`, mavjud `GET/PUT /editions/:id/toc`).
- **Tavsiya:** `toc` ro'yxat endpointlaridan (`/books`, `/books/new`, `/books/recommended`, `/library`) olib tashlansin — v1 ham, v2 ham uni BookDto'dan o'qimaydi, javob og'irlashadi va `anchor` kitob matni parchalarini ochiq beradi (`GET /books/:id` da qoladi).
- **"Shu muallifdan"** — `GET /books?authorId=&page=1&limit=12` (**A**); ilova joriy kitobni o'zi chiqarib tashlaydi va `meta.total` ni muallifning kitoblar soni sifatida ko'rsatadi (shuning uchun `author.bookCount` shart emas). `exclude` parametri hozir **yo'q** (400) — qo'shilsa ham ilova uni yubormaydi. "O'xshash kitoblar" hozir birinchi kategoriya bo'yicha `GET /books?categoryId=&limit=12`; `GET /books/:id/similar` — P2. Muallif audio soni — `&format=AUDIO&limit=1` `meta.total` dan.
- Foydalanuvchi holati (`"Tinglangan ✓"`, `"Hozir · 8:12 da to'xtagansiz"`) — progressdan (3.18): progress'da `chapterIndex` va `completedChapters[]` saqlansin.

---

### 3.18. "Davom et", format tanlash, progress (B, P0)

**Dalillar:**
- `V2NavBar`: *"Markaziy tugma oxirgi kitobni ochadi (audio bo'lsa pleyer, e-kitob bo'lsa reader); halqa — progress, nishon — oxirgi format … Ikki formatli kitobni bosib tursangiz format tanlash oynasi chiqadi. U mini-pleyer vazifasini bajaradi"*; aria: `"Davom etish: Yusufning qizi, 2-bob · 22%"`, `"Davom etish: Binafsha shu'lasi 1, 259-bet · 51%"`.
- `V2ContinueSheet`: `"Yusufning qizi · E-kitob + Audio"`, `"Qanday davom etamiz?"`, `"Oxirgi"`, `"Tinglash · 2-bob · 08:12 · 5 soat 58 daqiqa qoldi"`, `"O'qish · 54-bet · 22% · Taxminan 3 soat qoldi"`, `"Joyingiz ikkala formatda sinxron …"`, `"Doim oxirgi formatda ochilsin"`.
- `V2Home → Home.dc.html`: `"Davom ettiring"`, `"O'QILYAPTI Binafsha shu'lasi 1 · Usoma Muslim · 51% · 259 / 507 bet"`, `"TINGLANYAPTI Yusufning qizi · 1-bob · 0:16 / 1:15"` — **ikki** element (o'qish + tinglash).
- `V2HomeAudio → HomeAudio.dc.html`: `"TINGLASHDA DAVOM ETING"`, `"Yusufning qizi"`, `"1-bob · 0:59 qoldi"`.
- `V2Library → Library.dc.html`: `"HOZIR O'QILYAPTI"`, `"Usoma Muslim · 4-bob"`, `"51% · taxminan 3 soat qoldi"`.

**Mavjud (A):** `GET /library/continue → { book, progress } | null`; `PUT/GET /books/:id/progress { format, position, percent }` (`MOBILE_FLUTTER.md §9`; `lib/features/library/data/datasources/library_remote_datasource.dart:92`).

**O'zgarishlar (B) — 2026-10-19 da yagona shartnomaga keltirildi** (avvalgi `?limit=2 → { items: [...] }`, `?v=2` va `/library/continue/list` variantlari olib tashlandi):

**Majburiy:** mavjud `GET /library/continue` ning javob shakli **o'zgartirilmaydi** — v2 ilovasining Asosiy "Davom ettiring" bloki, markaziy "Davom et" tugmasi va do'kondagi v1 faqat `{ book, progress } | null` ni o'qiydi (`library_models.dart:89-104`; `data` Map bo'lmasa — "davom etadigan kitob yo'q"). Unga faqat yangi maydonlar **qo'shiladi**:
```
GET /library/continue                     (parametrsiz — hozirgidek: oxirgi ochilgan kitob)
GET /library/continue?format=EBOOK        (yangi: shu formatda progressi eng yangi BITTA kitob — Asosiy "O'QILYAPTI" kartasi)
GET /library/continue?format=AUDIO        (yangi: "TINGLANYAPTI" kartasi va Audio tab)
→ { "book": { BookDto, "editions": [ … to'liq: format, pageCount, durationSeconds … ] },
    "progress": { "format": "EBOOK", "position": 259, "percent": 51 },          // mavjud — oxirgi format progressi, avvalgidek
    "lastFormat": "EBOOK", "lastOpenedAt": "2026-10-14T20:41:00+05:00",
    "ebookProgress": { "format": "EBOOK", "position": 259, "percent": 51, "chapterIndex": 3, "printPage": 259, "printPageTotal": 507, "remainingMinutes": 180, "updatedAt": "…" },
    "audioProgress": null }
  | null
```
- `ebookProgress` / `audioProgress` — `GET /books/:id/progress` elementi bilan bir xil ProgressDto (`format, position (int), percent, chapterIndex, printPage, updatedAt`) + server hisoblagan `remainingMinutes`/`remainingSeconds`, `printPageTotal`, AUDIO uchun `chapterDurationSeconds`, `completedChapters[]`; ma'lumot bo'lmasa `null`. `position` — **butun son** (satr kelsa ilova `TypeError` bilan "Davom et"ni yo'qotadi).
- `book.editions[]` to'liq qaytsin (hozir bo'sh kelishi mumkin — ilova har kitobga qo'shimcha `GET /books/:id` qiladi; kitob ikki formatli ekanini shundan aniqlaydi).
- `?format=` — yangi query parametr: backend whitelist'iga qo'shilib **avval backend deploy qilinadi**; ilova yangi maydonlar va `?format=` ni hali ishlatmaydi — ilova yangilanishi bilan (P0 backend, ilova keyin).

**Progress maydonlari ma'nosi (ilova kodi bilan aniqlashtirildi):**
- **Bob raqami (`chapterIndex`) — 0 dan boshlanadi.** AUDIO: `POST /books/:id/content` javobidagi `chapters[].order` — backend asset `order`i (`CONTENT_PIPELINE.md`: 0,1,2…; admin chapter-map'dagi `audioChapterOrder` ham shu), massiv indeksi emas: bob o'chirilsa oraliq qolishi mumkin. EBOOK: `editions[].toc[]` dagi o'rni (admin chapter-map'dagi `tocIndex`, 0 dan). Ekranda +1 ko'rsatiladi ("1-bob"). `GET /books/:id/chapters` elementi (`order`), sync-map'dagi `audioChapter`, progress/xatcho'p/heartbeat/sessiyadagi `chapterIndex`, `chaptersCompleted[]`, `completedChapters[]` va `CH:{userId}:{editionId}:{chapterIndex}` kaliti — hammasi shu qiymat. Bob faylini qayta yuklash `order`ni saqlaydi; nashr qilingan kitobda bobni o'chirish/qayta tartiblash yoki mundarijani qayta ajratish saqlangan progress, xatcho'p va `CH:` kalitlarini eskirtiradi — admin panel ogohlantiradi.
- **AUDIO:** `chapterIndex` — bob raqami; `position` — shu **bob ichidagi** soniya (butun son). Ilova hozir joriy bob ichidagi soniya va **bob foizini** yuboradi, `chapterIndex` ni yubormaydi (`ebook_listen_page.dart:259-262`). Shuning uchun kitob bo'yicha `percent`ni **SERVER** boblarning `durationSeconds` yig'indisidan o'zi hisoblaydi: `(oldingi boblar + position) / jami × 100`; ilova yuborgan AUDIO `percent`ga tayanilmaydi. `chapterIndex` kelmagan (eski ilova) ko'p bobli AUDIO yozuvidan `BOOK_FINISHED` berilmaydi va sharh sharti uchun ham hisoblanmaydi (aks holda 1-bob 95% = "kitob tugatildi").
- **Ilova vazifasi (2026-10-20):** Ilova `chapterIndex` ni backend uni qabul qila boshlagandan keyin yuboradi (hozir yangi maydon 400 beradi). Ungacha yuqoridagi "server hisoblaydi" qoidasi va `chapterIndex` siz yozuvlar uchun cheklov amal qiladi.
- **EBOOK:** `percent` — butun kitob foizi; `position` — qurilma sahifasi (faqat ko'rsatish uchun).
- `percent` — 0–100 oralig'idagi **o'nlik son**. Hozir PUT faqat butun son qabul qiladi va ilova `round()` qiladi, shuning uchun 94.5 → 95 = "tugatildi" — o'nlik qabul qilinsin.
- `GET /books/:id/progress` javobi **massiv** bo'lib qoladi; har elementda `chapterIndex`, `printPage`, `updatedAt` qaytadi (ilova resume'ni shundan qiladi).
- `remainingSeconds = (joriy bob davomiyligi − position) + keyingi boblar yig'indisi`; `remainingMinutes = estimatedReadingMinutes × (1 − percent)` (yoki `pageCount × 1.2` dan).

**`PUT /books/:id/progress` yangi maydonlari:** `chapterIndex`, `printPage`, `clientUpdatedAt` (oflayn — 3.34), `deviceId` — hammasi **ixtiyoriy** (`@IsOptional`); eski `{format, position, percent}` so'rovi avvalgidek 200 qaytaradi. Server **eng yangi `clientUpdatedAt`** ni saqlaydi (oflayn eski yozuv yangisini bosib ketmasin): kelgan `clientUpdatedAt` saqlanganidan eski bo'lsa progress yozilmaydi — javob 200, ichida joriy (yangiroq) progress. `clientUpdatedAt` kelmasa yoki server vaqtidan `maxClientClockSkewMin` dan ko'proq oldinda bo'lsa — server qabul qilgan vaqt olinadi (aks holda soati oldinda qurilma boshqa qurilmalar yozuvini doim bosib ketadi). Ilova yangi maydonlarni faqat backend deploy qilingandan keyin yuboradi (whitelist validatsiya 400 bermasligi uchun).
- "Doim oxirgi formatda ochilsin" — ilova sozlamasi (lokal); serverda saqlanmaydi (qaror: faqat qurilmada).

### 3.19. Audio ↔ matn sinxron joy (C, P1, Q14)

**Dalil:** `V2BookAudio: "Sinxron · 22%"`, `"Audio 2-bob 08:12 = 54-bet"`; `V2BookDual: "54-bet = audio 2-bob 08:12"`; `V2ContinueSheet: "Joyingiz ikkala formatda sinxron: o'qigan joyingizdan tinglab, tinglagan joyingizdan o'qiysiz."`

Bu uchun matn va audio o'rtasida moslik jadvali kerak:
```
GET /books/:id/sync-map
→ { "version": 3, "points": [ { "audioChapter": 1, "audioSeconds": 0, "ebookAnchor": "Uzoq yo'l boshi …", "ebookPercent": 5.6, "printPage": 14 },
                               { "audioChapter": 1, "audioSeconds": 492, "ebookPercent": 21.8, "printPage": 54 } ] }
```
- `audioChapter` — bob raqami 0 dan (3.18): dizayndagi "2-bob" → `audioChapter: 1`.
- Eng sodda variant: faqat **bob boshlari** mosligi (admin bob ↔ toc anchor'ni bog'laydi) + bob ichida chiziqli interpolyatsiya.
- To'liq (jumla darajasida) variant — forced alignment pipeline (katta ish).
- **Qaror Q14:** v2 da bob darajasida (bob ↔ bob). Moslik bo'lmagan kitobda "Sinxron" bloki yashiriladi.

---

### 3.20. Kutubxona (B, P0)

**Dalillar:**
- `V2Library → Library.dc.html`: tablar `[['Barchasi', ' 9'], ["Hozir o'qilyapti", ' 3'], ['Audio kitoblar', ' 3'], ['Saqlanganlar', ' 3'], ['Xarid qilingan', ''], ['Yuklab olingan', '']]`, `"So'nggi ochilgan"`, panjara/ro'yxat ko'rinishi, holatlar `pct: '21%'`, `"Tugatildi"`, `"Boshlanmagan"`, `audio: true`, `offline: true`.
- `V2LibraryList`: `"Saqlanganlar · 5"`, `lib[]: { "Binafsha shu'lasi 1", "Usoma Muslim", k: "Elektron", st: "51%" }, { "Yusufning qizi", k: "E-kitob · Audio", st: "22%" }, { st: "Boshlanmagan" }, { st: "Tugatildi ✓" }`.
- `V2LibraryEmpty → LibraryEmpty.dc.html`: `"Hali yuklab olingan kitob yo'q"` (yuklab olinganlar — lokal).
- `V2Profile → Profile.dc.html`: `"Mening javonim"` (so'nggi tugatilganlar), `"Barchasi"`.

**Mavjud (A):** `GET /library?tab=ALL|SAVED|PURCHASED|DOWNLOADED|NOW_READING&page&limit` (`MOBILE_FLUTTER.md §9`).

**O'zgarishlar (B):**
- Yangi tablar: `AUDIO` (audio editionli kitoblar kutubxonada), `FINISHED` ("Mening javonim").
- `sort=recent|title|progress` (`"So'nggi ochilgan"`).
- Har element ichida `myProgress: { percent, status: NOT_STARTED|IN_PROGRESS|FINISHED, lastFormat, chapterTitle, remainingMinutes, lastOpenedAt }`.
- `GET /library/counts → { "ALL": 9, "NOW_READING": 3, "AUDIO": 3, "SAVED": 3, "PURCHASED": 1, "FINISHED": 2 }` (`DOWNLOADED` — lokal, ilova o'zi sanaydi).
- **Qaror:** "Barchasi" — hozirgi backend `GET /library?tab=ALL` nima qaytarsa, o'sha (backendga moslashamiz, yangi qoida kiritilmaydi).
- **`myProgress` qoidalari (2026-10-19):** `myProgress.percent` = `lastFormat` progressi. `status = FINISHED` — istalgan format bir marta ≥ `thresholdPercent` (`earnRules[BOOK_FINISHED].params`, standart 95) ga yetgan bo'lsa; buning uchun progress'da o'chmaydigan `finishedAt` saqlanadi — qayta o'qishda foiz pasaysa ham u o'zgarmaydi ("eng yangi `clientUpdatedAt` yutadi" qoidasi FINISHED'ni o'chirmaydi). `FINISHED` tabi `finishedAt DESC` bo'yicha. `NOW_READING` tabining hozirgi backend xatti-harakati o'zgartirilmaydi: tugatilgan kitob unda kelsa, ilova uni `myProgress.status` bo'yicha "Tugatildi" deb ko'rsatadi. Sharh sharti: progress ≥ `thresholdPercent` (hozirgidek) **YOKI** `finishedAt != null` — qayta o'qishda sharh huquqi yo'qolmaydi.

---

### 3.21. Asosiy sahifa, Audio tab, "Barchasi", bannerlar (A/B/C, P0)

**Dalillar:**
- `V2Home → Home.dc.html`: `"Xayrli kech, Ali"`, `"Bugun nima o'qiymiz?"`, kunlik maqsad vidjeti (3.2), `"Davom ettiring"` (3.18), `"Yangi · Barchasi"`, `"Tavsiya etilgan · Barchasi"`, `"Obunada"`, `"Gold obunaga o'ting · Audiokitoblar ham qo'shiladi — oyiga 34 999 so'm · Ko'rish"`, `"Sizga yoqishi mumkin · Barchasi"` + chiplar `"Audio kitoblar | Badiiy | Ilmiy-ommabop"`.
- `V2HomeAudio → HomeAudio.dc.html`: format tanlagich `"Kitoblar | Audio kitoblar"`, `"Yangi audiokitoblar"` (`len: '1 soat 49 daq · 9 bob'`), chiplar `"Barchasi | 1 soatgacha | Badiiy | Ilmiy-ommabop"`, `"Eng ko'p tinglangan"` (`top: [{ n: 1, 'Yusufning qizi', 'Josim Al-Umron', '1 soat 49 daq' }, …]`).
- `V2SeeAll → SeeAll.dc.html`: `"Tavsiya etilgan"`, `"Muharrirlar tanlovi va kitobxonlar eng yuqori baholagan asarlar."`, `"Barchasi | Audio kitoblar | E-kitoblar"`, `"[N] ta kitob"`, `"Reyting bo'yicha"`, `"Obunada"`.
- `V2Banner`: karusel `"Aksiyalar"`; 1-slayd: `"YANGI AUDIOKITOB"` (overline), `"Fotimaning bolasi endi tinglash uchun"`, CTA `"Tinglash"`, kitob muqovasi; 2-slayd: `"GOLD · 1 YIL"`, `"29% tejang"` (tarif banneri).

| Ehtiyoj | Holat | Endpoint |
|---|---|---|
| Yangi / Tavsiya (+ "Barchasi") | **A** | `GET /books/new?limit=10[&format=AUDIO\|EBOOK]`, `GET /books/recommended?limit=10[&format=]` (`MOBILE_FLUTTER.md §5`) — `format` allaqachon ishlaydi; "Barchasi" sahifasi shu endpointlarni `limit=50` bilan **bitta so'rovda** oladi |
| "Obunada" | — | alohida javon emas — faqat kitob kartasidagi belgi (`accessType`); `GET /books?accessType=SUBSCRIPTION` chaqirilmaydi |
| "Sizga yoqishi mumkin" + janr chiplari | **A** | `GET /categories?page=1&limit=20` (chiplar) + `GET /books?categoryId=<chip>&page=1&limit=20` (birinchi 6 tasi) |
| "1 soatgacha", "Eng ko'p tinglangan" | **B — 2026-11-03 da serverga o'tkazildi** | `GET /books?format=AUDIO&maxDurationSeconds=3600[&categoryId]` va `GET /books/popular?format=AUDIO&period=30d&limit=10`. Ilova endi qurilmada hisoblamaydi (ilgari faqat yuklangan 20 ta kitob ichida saralardi) |
| "Barchasi" saralash | **B — 2026-11-03 da yozildi, 2026-11-07 da to'ldirildi** | `GET /books?sort=rating\|newest\|popular\|title\|price_asc\|price_desc`. Berilmasa standart tartib (`sortOrder` ↑) o'zgarmaydi — adminka ro'yxati ham shu endpointdan |
| Kolleksiya tavsifi | A | `GET /collections/:id` (`description`) |
| Gold upsell kartasi | A | `GET /subscriptions/plans` + `GET /subscriptions/me` (Gold bo'lmasa ko'rsatiladi) |
| Banner | A (+ B — P2) | `GET /banners` — quyida |

**Saralash, davomiylik va mashhurlik (2026-11-03, mobil feedback §5).**
Ilgari bu uchtasi ham qurilmada hisoblanardi, ya'ni faqat **yuklangan
sahifa** ichida ishlardi — butun katalog bo'yicha emas.

```
GET /books?sort=rating|newest|popular|title|price_asc|price_desc
GET /books?format=AUDIO&maxDurationSeconds=3600
GET /books/popular?format=AUDIO&period=7d|30d|90d|all&limit=10
GET /books/popular?categoryId=<uuid>&maxDurationSeconds=3600
GET /books/recommended?categoryId=<uuid>&format=&limit=
```

- **`sort`** — `rating` (reyting ↓, keyin sharh soni), `newest`
  (sana ↓), `popular` (sharh soni ↓, keyin reyting), `title` (nomi
  bo'yicha alifbo ↑), `price_asc` / `price_desc` (narx).
  **Berilmasa standart tartib (`sortOrder` ↑, `createdAt` ↓)
  o'zgarmaydi** — adminka kitoblar ro'yxati ham shu endpointdan
  oziqlanadi. Qidiruv bilan birga kelganda "nomda topildi" kaliti
  **birinchi** qoladi: aks holda nomida aniq moslik bor kitob
  tavsifida topilganidan pastga tushib, qidiruv buzuq ko'rinardi.

  `new` — `newest` ning **eski nomi**, qabul qilinadi (shu hujjatda
  2026-11-03 da `new` deb, `MOBILGA_OZGARISHLAR.md` §3 da esa
  `newest` deb e'lon qilingan edi; birini 400 qilish ishlayotgan
  ekranni buzardi). Shunga o'xshab `period` da `week`/`month`/`quarter`
  — `7d`/`30d`/`90d` ning eski nomlari.

  **`title` so'rov tilidan qat'i nazar `title->>'uz'` bo'yicha
  saralanadi.** Sabab: `LocalizedText` da faqat `uz` majburiy, ya'ni
  so'ralgan til bo'yicha saralansa tili to'ldirilmagan kitoblar
  boshqa alifboga tushib ro'yxat o'rtasida sakrab yurardi; qolaversa
  kalit `?lang=` ga bog'lanib, kesh va `countPublic` ham shuni
  bilishi shart bo'lardi. Falaq katalogida ruscha nom ko'pincha
  o'sha nomning transliteratsiyasi, ya'ni tartib deyarli bir xil.
  Kalit `lower()` bilan: baza `C.UTF-8` da va usiz "Zulfiya"
  "alpomish" dan oldin chiqardi.

  **`price_asc` / `price_desc` — `NULL` narx ikki yo'nalishda ham
  oxirida.** `price = null` "bepul" degani emas, "alohida
  sotilmaydi" degani (`accessType` `FREE` yoki `SUBSCRIPTION`) —
  bunday kitobni narx o'qiga qo'yib bo'lmaydi. Yo'nalishga qarab bir
  marta boshida, bir marta oxirida chiqsa, "arzondan qimmatga"
  tugmasi bosilganda ro'yxatning yarmi almashib ketardi.
- **`maxDurationSeconds`** — audio nashri shu soniyadan oshmaydigan
  kitoblar ("1 soatgacha" = 3600). Shart `EXISTS` bilan, `innerJoin`
  emas: ikki nashrli kitob qatorini takrorlab `meta.total` ni
  buzardi. **Davomiyligi yozilmagan nashr tushib qoladi** — `NULL`
  "bilmayman" degani, chip esa aniq va'da beradi.
  **`format=EBOOK` bilan birga yuborilsa `400`**
  (`catalog.duration_audio_only`): natija ma'nosiz kesishma bo'lardi
  ("e-kitobi bor **va** bir soatgacha audiosi bor"), jimgina bo'sh
  ro'yxat qaytarishdan ko'ra xato aytish to'g'ri. `format=AUDIO`
  yoki formatsiz — ruxsat.
- **`/books/popular`** — tartib **haqiqiy tinglash/o'qish
  daqiqalari** bo'yicha (`activity_sessions.accepted_seconds`),
  sharh soni emas: ilgari ilova "ko'p sharh olgan" ni "ko'p
  tinglangan" deb ko'rsatardi. `accepted_seconds` ishlatiladi,
  `raw_seconds` emas — anti-cheat rad etgan vaqt mashhurlikni ham
  ko'tarmasligi kerak. `format` berilsa shu formatdagi sessiyalar
  sanaladi. **Zaxira:** sessiya ma'lumoti `limit` ga yetmasa qolgan
  o'rinlar sharh soni bo'yicha to'ldiriladi — yangi katalogda bo'lim
  bo'sh ko'rinmasin ("hali hech kim tinglamagan" "bo'lim buzuq"
  bilan aralashib ketardi). Javob — **oddiy massiv**, `/books/new`
  bilan bir xil. `period` standarti `30d`.
  `format` so'ralganda kitobning **tirik nashri** ham bo'lishi shart:
  audio nashri arxivlangan kitob "eshitilgan" bo'lib qolaverar va
  ilova ishlamaydigan "Tinglash" tugmasini ko'rsatardi.
  **Kesh `limit` ga bog'liq emas** (har doim eng katta o'lcham
  keshlanadi va kerakli qism kesiladi): aks holda bitta natija
  to'plami 50 xil kalitga yoyilar va `?limit=1..50` ni aylangan
  klient daqiqada o'nlab **sovuq** agregatni majburlardi.
  Agregat uchun `activity_sessions (started_at, book_id)` indeksi
  qo'shildi (migratsiya `1797000000000`) — usiz so'rov butun
  jadvalni skanerlardi, jadval esa har o'qish sessiyasida o'sadi.

  **`categoryId` va `maxDurationSeconds` ham qabul qiladi**
  (2026-11-07; ilgari ular jimgina e'tiborsiz qolardi, ya'ni janr
  chipi "Barchasi" bilan aynan bir xil ro'yxat ko'rsatardi va
  buzuqligi hech qayerda bilinmasdi). Shartlar **agregatdan oldin**
  qo'llanadi: aks holda "janrdagi eng ko'p tinglangan 10 ta" o'rniga
  "eng ko'p tinglangan 10 tadan janrdagilari" chiqar va chip
  ko'pincha bo'm-bo'sh ko'rinardi. Zaxira yo'li ham aynan o'sha
  filtrlarni oladi. `maxDurationSeconds` + `format=EBOOK` → `400`,
  `/books` dagi bilan bir xil kalit.

  **Filtrlangan so'rov keshlanmaydi.** `categoryId` har qanday UUID
  (mavjudligi tekshirilmaydi), `maxDurationSeconds` esa 1..360000
  oralig'idagi har qanday son, endpoint ustiga autentifikatsiyasiz —
  ularni kalitga qo'shish Redis'ni bir martalik kalitlar bilan
  to'ldirish yo'lini ochardi. Keshlanadigan yo'l bosh sahifaning
  filtrsiz chaqiruvi, ya'ni haqiqatan tez-tez keladigani; janr va
  "1 soatgacha" chiplari odam qo'li bilan bosiladi.

  **`limit` chegaradan oshsa 400 emas, qirqiladi** (1..50): qiymat
  admin sozlamasidan kelishi mumkin — `homeSections` JSON'idagi
  `limit` hech qayerda 50 ga solishtirilmaydi, ya'ni admin 60 yozsa
  butun javon 400 bo'lib qolardi. `?lang=` ham qabul qilinadi
  (`/books/new`, `/books/recommended` bilan bir xil). Qolgan xato
  parametrlar — `period`, `format`, `categoryId`,
  `maxDurationSeconds` — **400** beradi: jimgina e'tiborsiz
  qoldirilsa ilova "saralash ishlayapti" deb o'ylab turardi.

  **O'chirilgan turkum chiqarib tashlanadi** (`categories` ga join):
  xom SQL'da bu shartni TypeORM qo'shib bermaydi, zaxira yo'li va
  `GET /books?categoryId=` da esa qo'shadi — usiz
  `homeSections.chipCategoryIds` da qolib ketgan o'chirilgan turkum
  ikki endpointda boshqacha javob berardi.

  **`/books?sort=popular` bilan mezoni bir xil emas:** u sharh soni
  bo'yicha, bu esa tinglash daqiqalari bo'yicha saralaydi. Shuning
  uchun ilova "Eng ko'p tinglangan" bo'limida **hamma chipni**
  (`Barchasi`, janr, "1 soatgacha") shu endpointdan so'rashi kerak —
  aks holda janr chipida tartib "Barchasi" dagidan boshqacha
  chiqardi (mobil saralash hisoboti 2026-11-06 §3).
- **`/books/recommended?categoryId=`** — "Sizga yoqishi mumkin"
  bo'limi uchun. Kesh kaliti `categoryId` ni ham o'z ichiga oladi,
  aks holda bir turkum uchun keshlangan ro'yxat boshqasiga ham
  berilardi.

**Barcha yangi tartiblarning oxirgi kaliti — unikal `id`.**
`createdAt` unikal emas (ommaviy import bir xil `now()` yozadi, u
tranzaksiya vaqti), reyting va sharh soni esa nol katalogda butunlay
teng. Unikal kalit bo'lmasa Postgres har sahifada boshqa tartib
qaytarishga haqli va cheksiz varaqlashda ba'zi kitob ikki marta
chiqib, ba'zisi umuman ko'rinmasdi. Sharhlar tartibida ham shunday.

**Bo'sh qiymat — `400`, "filtrsiz" emas.** `?rating=` va
`?maxDurationSeconds=` da bo'sh satr nolga aylanadi va `Min(1)` ni
buzadi. Chip yoki yulduz filtri olib tashlanganda **kalitni umuman
yubormang** (bu `?page=` bilan bir xil xatti-harakat).

**`sort` berilganda ham o'z sharhingiz 1-sahifada qoladi** — faqat
`rating` filtri bu qoidadan ozod qiladi. Sabab: pinlashning maqsadi
foydalanuvchi ko'rmayotgan sharhini bilmasdan ustiga yozib
yubormasligi, va bu har qanday tartibda amal qiladi.

**Javob shakli o'zgarmasin (v1 va v2):** `/banners`, `/books/new`, `/books/recommended` → `data` = **oddiy massiv**; `{ items, meta }` ga o'tkazilsa ilova bu bo'limlarni jimgina bo'sh ko'rsatadi (`catalog_remote_datasource.dart:62-72`). `/books`, `/categories`, `/authors`, `/collections`, `/books/:id/reviews` → `{ items, meta }`. Ro'yxat elementlarida `editions[]` (`format`, `durationSeconds`, `pageCount`), `reviewCount`, `avgRating` bo'lishi shart.

**Joriy ilovalar bannerdan faqat mavjud maydonlarni o'qiydi.** v2 (1.2.x): `title` — asosiy matn (≤ 3 qator); `subtitle` — dizayndagi **eyebrow/overline** (katta harf, 1 qator, masalan "YANGI AUDIOKITOB"); `targetType` = `BOOK | COLLECTION | URL` (+ `targetBookId`, `targetCollectionId`, `targetUrl`), `sortOrder`. BOOK bannerda muqova va CTA ("Tinglash" — audio bo'lsa, aks holda "O'qish") kitobning o'zidan (`GET /books/:targetBookId`), `imageUrl` faqat kitob muqovasi bo'lmasa zaxira; COLLECTION/URL bannerda `imageUrl` o'ngda kichik **2:3 muqova** (96×144, burilgan) bo'lib chiziladi, CTA yo'q. Do'kondagi v1 esa `imageUrl` ni **to'liq fon** sifatida chizadi — rasm tayyorlashda ikkalasini hisobga oling (BOOK banner ikkala versiyada to'g'ri). Yangi maydonlar (`variant`, `eyebrow`, `ctaLabel`, `backgroundColor`, `audience`, `targetPlanId`) — ixtiyoriy, joriy ilova o'qimaydi (P2, ilova yangilanishi bilan); eyebrow matni `subtitle` ga ham yozilaversin.
**Moslik:** joriy ilovalar (v1 va v2 1.2.x) yangi maqsadlarni tushunmaydi (`default: break` — banner bosilmaydi; `BOOK_LISTEN` esa BOOK bannerning muqova/CTA'sini ham yo'qotadi) — shuning uchun ommaviy `GET /banners` da `targetType` v1 qiymatida (`BOOK | COLLECTION | URL`) qolsin, v2 maqsadi (`PLAN`, `SUBSCRIPTION_PAGE`, `REWARDS`, `LEADERBOARD`, `BOOK_LISTEN`) qo'shimcha maydonda yoki faqat yangi ilova versiyasiga (header / `?v=2`) berilsin. Ilova `/banners` ni 30 daqiqa keshlaydi va obuna o'zgarganda tozalamaydi — `endsAt`, o'zgarishlar va `audience` ilovada 30 daqiqagacha kechikadi. Banner rasmi — `POST /admin/uploads` orqali.

**Banner o'zgarishlari (B, P2):** hozir `{ title, subtitle, imageUrl, targetType: BOOK|COLLECTION|URL, … }` (`MOBILE_FLUTTER.md §5`, `banner_model.dart`). Qo'shiladi:
```json
{ "id": "b-2", "variant": "PLAN_PROMO",
  "eyebrow": { "uz": "GOLD · 1 YIL" }, "title": { "uz": "29% tejang" }, "ctaLabel": null,
  "targetType": "PLAN", "targetPlanId": "plan-gold-12",
  "audience": "NON_GOLD", "backgroundColor": "#13264F", "imageUrl": null, "sortOrder": 1 }
```
`variant`: `BOOK_COVER | PLAN_PROMO | IMAGE`; v2 `targetType` ro'yxati (ADMIN §2.22 bilan bir xil): `BOOK | COLLECTION | URL` + `PLAN`, `SUBSCRIPTION_PAGE`, `REWARDS`, `LEADERBOARD`, `BOOK_LISTEN` (yuqoridagi moslik qoidasi bilan); `audience`: `ALL | NON_SUBSCRIBER | NON_GOLD | SUBSCRIBER` (**Tavsiya**).

---

### 3.22. Qidiruv (B — P0; C — P2) va "Kitob so'rash" (C, P2 — ilovada yo'q)

**Dalillar:**
- `V2SearchRecent`: placeholder `"Kitob, muallif yoki janr"`, `"So'nggi qidiruvlar · Tozalash"` (`["Binafsha shu'lasi", "Josim Al-Umron", "oila haqida", "audio kitoblar"]`), `"Janrlar"` (`[{ "Diniy", "128 ta" }, { "Badiiy", "86 ta" }, { "Oila", "54 ta" }, { "Psixologiya", "37 ta" }, { "Tarix", "29 ta" }, { "Bolalar", "22 ta" }]`), `"Ommabop mualliflar"` (`Ahmad Shuqayriy, Josim Al-Umron, Hasson Shamsiy Posho, Usoma Muslim`).
- `V2SearchResults`: `"Hammasi · 4 | Elektron | Audio | Mualliflar"`, `"4 ta natija"`, muallif kartasi `"MUALLIF Usoma Muslim — «Binafsha shu'lasi» turkumi · 2 ta kitob"`, natijalar: mos qism ajratilgan (`pre/hl/post`: `"Binaf" + "sha shu'lasi 1"`), `k: "Elektron · Audio"`, `r: "4.59"`, tavsifdagi moslik `"Tavsifda: «binafsha gul»"`.
- `V2SearchEmpty`: `"Hech narsa topilmadi"`, `"BALKI SHULARNI QIDIRGANSIZ"` (`Psixologiya | Ruhiy salomatlik | Oila`), `"Kitobni topa olmadingizmi?"`, `"So'rov qoldiring — nashriyot ko'rib chiqadi va chiqqanda xabar beramiz."`, `"Kitob so'rash"`.

**Hozir:** faqat `GET /books?search=` (A). Ilova (1.2.x) qidiruvda `GET /books?search=&format=` va `GET /authors?search=` ni chaqiradi (`search_page.dart:36-41`), `GET /search` ni emas; qaytgan kitob tavsifida so'rov bo'lsa "Tavsifda: «…»" ni o'zi ko'rsatadi.

**P0 (ilova o'zgarishsiz foyda beradi):** mavjud `GET /books?search=` va `GET /authors?search=` kuchaytirilsin, javob shakli o'zgarmaydi (`{ items, meta }`):
1. `title` (uz, uz-Cyrl, ru, en) **va `description`** bo'yicha moslik (jonli: `search=mehmonxona` → 0, garchi tavsifda bor);
2. muallif ismi bo'yicha (shu muallif kitoblari ham chiqsin; jonli: `search=Josim` → 0 kitob);
3. apostrof normalizatsiyasi: `'`, `ʻ`, `ʼ`, `’`, `‘`, `` ` `` bitta belgi deb olinsin (o‘ / g‘ — iOS klaviaturasi ’ yozadi) — so'rovga ham, indekslangan matnga ham (jonli: `Qulogʻim` → 0, `Qulog'im` → 1);
4. lotin ↔ kirill transliteratsiyasi.
Tartib: nomdagi moslik birinchi. Qoidalar `search` kalitidagi `normalization` / `synonyms` dan olinadi (faqat server). `GET /search`, `/search/suggestions` — **P2** (ilova yangilanishi bilan).

**Harf foldingi (mobil hisoboti 2026-11-05 §1.2).** Apostrofni bitta belgiga keltirish yetarli emas edi: foydalanuvchi uni umuman yozmaydi, kirillni esa rus klaviaturasida yozadi — unda `ҳ`, `қ`, `ғ`, `ў` yo'q. Shuning uchun solishtirishdan oldin ikkala tomonda ham (so'rovda **va** bazadagi matnda) quyidagilar yo'qotiladi:

| | Fold | Natija |
|---|---|---|
| Apostrof | `'` → *(o'chadi)* | `o'tkan` = `otkan`, `g'ulom` = `gulom` |
| Kirill | `ҳ→х`, `қ→к`, `ғ→г`, `ў→у` | `Меҳробдан` = `Мехробдан`, `Қодирий` = `Кодирий` |
| Lotin | `x→h`, `q→k` | `Mexrobdan` = `Mehrobdan`, `Qodiriy` = `Kodiriy` |

Lotin juftliklari **majburiy**: kirill foldingi `ҳ/х` va `қ/к` farqini yo'qotadi, transliteratsiya jadvali esa ularni turli lotin harfiga o'giradi — lotin tomoni birlashtirilmasa `Мехробдан` → "Mehrobdan chayon" ishlamasdi. `ў→у` uchun lotin juftligi yo'q (`u→o` butun katalogni buzardi); u ishlaydi, chunki transliteratsiya foldingdan **oldin** bajariladi: `Ўтган` → `o'tgan` → `otgan`.

Fold **admin sozlamasida emas** (`normalization.pairs` faqat apostrof variantlarini bitta `'` ga keltiradi): lotin va kirill juftliklari bir-biriga va transliteratsiya jadvaliga bog'langan, biri o'chirilsa qidiruv jimgina ishlamay qo'yardi. Kod: `src/modules/search/search-fold.ts`.

Fold `lower()` dan **keyin** qo'llanadi (`FOLD_FROM` da faqat kichik harflar), ya'ni `lower()` ning kirillni kichiklashtirishiga tayanadi. `LC_CTYPE=C` bilan qurilgan bazada bu ASCII bilan cheklanib, katta harfli kirill sarlavha (`Меҳробдан`) topilmay qolardi. Prod/staging tekshirildi (2026-11-06): `datcollate = datctype = C.UTF-8`, `lower('ҲҚҒЎ')` → `ҳқғў` — ya'ni bu glibc'da `C.UTF-8` to'liq Unicode harf jadvalini beradi va hammasi joyida. Yangi muhitda bir marta shu so'rov bilan tasdiqlansin.

`match.ranges` **asl** sarlavhadagi o'rinni ko'rsatadi, normallashtirilganidagi emas: fold apostrofni o'chiradi, ya'ni matn qisqaradi, shuning uchun har belgi uchun asl o'rin xaritasi yuritiladi (`O'tkan kunlar` + `otkan` → `[[0, 6]]`, ya'ni `O'tkan`).

**Janrlar va ommabop mualliflar (P0):**
- `GET /categories?page&limit` — **javob shakli o'zgarmaydi** (`{ items, meta }`); har elementga **doim, parametrsiz** `bookCount` (faol, PUBLISHED kitoblar soni) qo'shiladi — ilova allaqachon `bookCount` (yoki `booksCount`) ni o'qiydi ("Diniy · 128 ta"). `withCounts` kerak emas: ilova uni yubormaydi, backend esa noma'lum query parametrni 400 bilan rad etadi. Tartib — server `sortOrder` (hozir hammasi 0), ko'rinish — `isActive`.
- **"Ommabop mualliflar"** hozir `GET /authors?page=1&limit=8` ning standart tartibi (`createdAt` ↓ — eng yangi qo'shilganlar). Ommaboplik uchun: `GET /authors?sort=popular&limit=N` → avval `search.popularAuthors.pinnedAuthorIds` (settings `search` kaliti), `autoFill` bo'lsa qolgani `readersCount` ↓ (gamification sessiyalari yig'ilmaguncha — kitoblarida progressi bor unikal foydalanuvchilar). `sort` whitelist'ga qo'shilib **avval backend deploy qilinadi**, keyin v2 ilovasi parametrni yuboradi (hozir 400). `GET /authors` standart tartibini o'zgartirmang — admin panel mualliflar ro'yxati ham shu endpointdan.

**P2 — yangi qidiruv endpointlari:**

```
GET /search?q=Binaf&type=all&page=1&limit=20         (type: all | ebook | audio | authors)
→ {
  "counts": { "all": 4, "ebook": 3, "audio": 1, "authors": 1 },
  "authors": [ { "id": "…", "name": { "uz": "Usoma Muslim" }, "initials": "UM", "bookCount": 2,
                 "series": { "name": { "uz": "Binafsha shu'lasi" }, "bookCount": 2 } } ],
  "books": { "items": [
      { "book": { BookDto }, "match": { "field": "TITLE", "ranges": [[0, 5]] } },
      { "book": { BookDto }, "match": { "field": "DESCRIPTION", "snippet": "binafsha gul", "ranges": [[0, 8]] } } ],
    "meta": { … } }
}

GET /search/suggestions?q=Ruhiyat ilmi kitobi
→ { "suggestions": [ { "type": "CATEGORY", "id": "…", "label": { "uz": "Psixologiya" } }, { "type": "QUERY", "label": { "uz": "Ruhiy salomatlik" } } ] }

// ~~GET /categories?withCounts=true~~, ~~GET /authors?sort=popular (massiv)~~ — yuqoridagi P0 bandi bilan almashtirildi

// P2 — ilovada hozir yo'q
POST /book-requests { "query": "Ruhiyat ilmi kitobi", "note": null }
→ { "id": "…", "status": "OPEN" }
```
- Transliteratsiya va apostrof variantlari — yuqoridagi P0 bandida (mavjud `?search=` uchun ham).
- "So'nggi qidiruvlar" — ilovada lokal saqlanadi (**Tavsiya**; serverga shart emas). "BALKI SHULARNI QIDIRGANSIZ" hozir ilovada birinchi 3 kategoriya.
- **"Kitob so'rash" — v2.0 ilovasida yo'q** (olib tashlangan, §6.4). `POST /book-requests`, `BOOK_REQUEST_FULFILLED` va admin "Kitob so'rovlari" (`/admin/book-requests`) — **P2**: admin resursi qilinsa ham ilova so'rov yubormaguncha ro'yxat bo'sh bo'ladi.

---

### 3.23. Muallif sahifasi va kuzatish (B + C, P0)

**Dalillar:** `V2Author`: `"Ahmad Shuqayriy"`, `"Muallif · 3 ta kitob · 2 ta audio"`, `"Kuzatish"`, `"4.6 o'rtacha baho"`, `"2.4k o'quvchi"`, `"1.1k kuzatuvchi"`, `"Muallif haqida"`, `"Kitoblari"` (`abooks: [{ "Habibimiz oramizda bo'lsalar", r: "4.76", k: "Elektron" }, { "Jannat bo'stonidagi oilaviy oqshomlar", r: "4.32", k: "Elektron · Audio" }]`). `V2NotifDetail`: `"Sevimli muallifingizdan yangi audio"`.

**Mavjud (A):** `GET /authors/:id → { id, name, bio, photoUrl }`, `GET /books?authorId=` (`MOBILE_FLUTTER.md §5`).

**Qo'shiladi (B):** `bookCount`, `audioBookCount`, `avgRating`, `readersCount` (kamida 1 sessiya ochgan unikal foydalanuvchilar), `followersCount`, `isFollowedByMe` (token bo'lsa).
**Yangi (C):**
```
POST   /authors/:id/follow    → { "followersCount": 1101, "isFollowedByMe": true }
DELETE /authors/:id/follow
GET    /me/followed-authors
```
Kuzatilgan muallifning yangi kitobi/audio formati chiqqanda — `AUTHOR_NEW_RELEASE` bildirishnomasi.

---

### 3.24. Sharhlar (B + C, P0; +15 — P1)

**Dalillar:**
- `V2Reviews`: `"Sharhlar"`, `"4.76"`, `"128 ta baho"`, taqsimot `dist: [{ s: 5, w: "61%" }, { s: 4, "24%" }, { s: 3, "9%" }, { s: 2, "3%" }, { s: 1, "2%" }]`, saralash `"Eng foydali | Yangi"`, filtr chiplari `"5 | 4"`, sharh `{ n: "Madina", d: "3 kun oldin", s: 5, l: 24 }` → `"Foydali · 24"`, avatar `revs[].av`, `"Sharh yozish"`.
- `V2ReviewWrite`: `"Kitob sizga yoqdimi?"`, `"Juda yaxshi"`, `"NIMASI YOQDI?"` teglar `"Tili oson | Foydali | Ta'sirli | Oila uchun | Ovozi yoqimli"`, `"Fikringiz (ixtiyoriy)"`, `"47 / 500"`, `"+15 yong'oq sharh uchun — moderatsiyadan so'ng"`, `"Yuborish"`.
- `V2RateBook`: `"Kitobga baho bering"` (yulduzlar), `"Sharh yozish · +15"`.

**Mavjud (A):** `GET /books/:id/reviews`, `PUT/DELETE /books/:id/reviews/my` (`MOBILE_FLUTTER.md §10`); `adminReply` (`lib/features/catalog/data/models/review_model.dart:4`). Shart: progress ≥ 95%.
- `GET /books/:id/reviews?page&limit` → `{ items: [{ id, bookId, bookTitle, userName, rating, text, createdAt, isMyReview, adminReply }], meta }`. `isMyReview` (token bo'lsa) ilova uchun **majburiy** — tahrirlash/o'chirish, "Sharh yozish" ↔ "Sharhimni tahrirlash" va "+15 yong'oq" taklifi shunga bog'liq.

**O'zgarishlar (B):**
- **P0:** token bilan so'ralganda foydalanuvchining o'z sharhi (bo'lsa) **1-sahifaning birinchi elementi** bo'lib qaytsin va **keyingi sahifalarda takrorlanmasin** (ilova sahifalarni ketma-ket qo'shib boradi; `meta.total` o'zgarmaydi; `limit=100` bilan olinadigan taqsimotda ham bir marta). Ilova kitob sahifasida faqat 1-sahifani (20 ta) ko'radi — aks holda sharhi keyingi sahifada qolgan foydalanuvchiga "+15 — sharh qoldiring" chiqadi va u eski sharhini ko'rmasdan ustidan yozadi ("Yusufning qizi" — 69 sharh). Muqobil: `GET /books/:id/reviews/my → ReviewDto | null` (hozir bu yo'l yo'q — 404; ilova yangilanishi kerak).
- `PUT /books/:id/reviews/my { rating, text?, tags?: ["EASY_LANGUAGE","USEFUL"] }` — `tags` kodlari `app-config.reviews.tags` dan (← settings kaliti `reviewTags`) — P2.
- `ReviewDto` ga: `tags[]`, `status: PENDING | APPROVED | REJECTED` (o'zinikida ko'rinadi), `helpfulCount`, `isHelpfulByMe`, `userAvatarUrl`, `userLevel`.
- `GET /books/:id/reviews?sort=&rating=` — **2026-11-03 da yozildi**: `sort=newest` (standart) `| oldest | rating_high | rating_low`, `rating=1..5`. `sort=helpful` **hali yo'q** — u `review_helpful_votes` jadvalini va `POST /reviews/:id/helpful` ni talab qiladi, ya'ni "Foydali" bandi bilan birga keladi; oq ro'yxatga oldindan kiritilmadi, chunki qabul qilib boshqa tartib berish ilovani jimgina chalg'itardi. `rating` berilganda "o'z sharhim 1-sahifada" qoidasi qo'llanmaydi.
- `GET /books/:id/reviews/summary → { "avgRating": 4.76, "ratingCount": 128, "reviewCount": 96, "distribution": { "5": 61, "4": 24, "3": 9, "2": 3, "1": 2 } }`.
- Baho matnsiz ham qo'yiladi (`V2RateBook` — faqat yulduz) → `text` ixtiyoriy (hozir ham ixtiyoriy — A).

**Yangi (C):** `POST /reviews/:id/helpful`, `DELETE /reviews/:id/helpful`.

**+15 qoidasi:** birinchi sharh shu kitob uchun, matn ≥ 20 belgi (`Gamification.dc.html: earn[5]`), **moderator tasdiqlagandan keyin** (`V2ReviewWrite`) → ledger `REVIEW:{userId}:{bookId}` + `REVIEW_APPROVED` celebration. Sharh o'chirilib qayta yozilsa — qayta berilmaydi.
**Ziddiyat:** sharh yozish sharti hozir progress **≥ 95%** (`MOBILE_FLUTTER.md §10`), "kitob tugatildi" esa **≥ 90%** (`Gamification.dc.html: earn[4]`). `V2RateBook` (90% da chiqadi) dan sharh yozishga o'tganda 403 bo'lmasligi uchun ikkalasi bir xil bo'lishi kerak.
**Qaror (Q3):** hozirgi backend ustun — "kitob tugatildi" ham **≥ 95%**. `V2RateBook` ham 95% da chiqadi. Backend sharh shartini o'zgartirmaydi.
- **Yagona chegara (2026-10-19):** `BOOK_FINISHED` (4.3), sharh yozish sharti va `myProgress.status = FINISHED` (3.20) uchalasi ham bitta qiymatdan — `earnRules[BOOK_FINISHED].params.thresholdPercent` (standart **95**; ochiq konfiguratsiyada, ilova RateBook va "Tugatildi" belgisini shu bo'yicha ko'rsatadi). Backend sharh shartini hozircha qattiq 95 da qoldirsa — admin qiymatni 95 dan pastga qo'ya olmasin (`ADMIN_PANEL.md §2.3` validatsiyasi), aks holda V2RateBook → "Sharh yozish" → 403. Sharh sharti `finishedAt != null` ni ham qabul qiladi (3.20).
- **Moderatsiya rejimi** (`reviewModeration` — faqat server; `POST` — hozirgi backend kabi): yangi sharh `PENDING` holatida **darhol ko'rinadi**; moderator `APPROVED` qilganda +15 beriladi (birinchi sharh, matn ≥ `earnRules[REVIEW].params.minChars`). "Yashirish" = `REJECTED` (sabab majburiy), qayta ko'rsatish = `APPROVED` (yong'oq ikkinchi marta berilmaydi — idempotencyKey). `PRE` rejimida `PENDING` ko'rinmaydi. Admin endpointi — `ADMIN_API.md`.
- v2 dan oldingi sharhlar migratsiyada `APPROVED` bo'ladi, +15 berilmaydi (Q18); `ReviewDto.status` faqat sharh egasiga qaytadi.
- **Tugatish sharti sozlama ostida** (`reviewSettings.requireCompletion`, standart **`false`**; `app-config.reviews.requireCompletion` orqali ilovaga ham ko'rinadi). Yoqilganda yangi sharh `403 { code: "REVIEW_NOT_ALLOWED" }` oladi, **mavjud sharhni tahrirlash** esa doim ochiq.

  **Nega standart o'chiq.** Backend do'kondagi ilovadan oldin yangilanadi. Eski ilova baholash ekranini kitob tugashidan qat'i nazar ochadi, ya'ni shart yoqiq bo'lsa o'sha foydalanuvchilar `403` olardi. Audio bundan ham qattiqroq: eski ilova `chapterIndex` yubormaydi, shuning uchun `hasCompletedReading` ko'p bobli audiokitobda **hech qachon** rost bo'lmaydi (§3.18) — ya'ni kitobni oxirigacha tinglagan odam ham baho qoldira olmasdi, va bu o'z-o'zidan tuzalmasdi.

  **Qachon yoqiladi:** yangi ilova do'konda chiqqan kundan keyin, admin paneldan. Mobil jamoa shartni aynan shuning uchun qaytarishni so'ragan (2026-10-31 feedback, band #2) — yangi ilovada baholash ekrani faqat kitob tugaganda ochiladi.

  **Yoqishdan oldin bilib qo'ying:** eski (v1) progress yozuvlarida `chapterIndex` ham, `finishedAt` ham yo'q. Shart yoqilganda audiokitobni faqat eski ilovada tinglab tugatgan foydalanuvchi baho qoldira olmaydi — u kitobni yangi ilovada qaytadan ochib chegaradan o'tkazmaguncha. Bu alohida qaror: kerak bo'lsa eski AUDIO yozuvlari uchun `finishedAt` to'ldiriladigan migratsiya yoziladi.

---

### 3.25. Bildirishnomalar (B, P0)

**Dalillar:**
- `V2Notifs → Notifications.dc.html`: filtr `"Barchasi | O'qilmagan · 3"`, `"Hammasini o'qish"`, sana guruhlari `"Bugun"`, `"25 sentabr 2026"`; elementlar: `"Sovg'a qutisi tayyor!" / "7 kunlik seriya uchun sovg'angizni oching"` (ikonka sovg'a); `"Kunlik maqsadga 8 daqiqa qoldi" / "Binafsha shu'lasi 1 — 4-bobdan davom eting"`; `"«Yusufning qizi» endi audio formatda"` (muqova bilan); `"Ilovada yangilanish" / "Ilovadagi xatoliklar tuzatildi"`; `"Yangi audio kitob"`.
- `V2NotifSettings → Notifications.dc.html`: global `"Bildirishnomalar · O'chirilsa, hech qanday bildirishnoma kelmaydi"`; `"Turlari"`: `Yangi kitoblar (on)`, `O'qish eslatmasi · Har kuni 21:00 (on)`, `Yutuqlar va sovg'alar · Seriya, daraja, sovg'a qutisi (on)`, `Aksiyalar (off)`, `Obuna muddati · Tugashidan 3 kun oldin (on)`, `Sharhimga javob (on)`.
- `V2NotifEmpty`: tablar `"Barchasi | Yangiliklar | Yutuqlar"`, `"Eslatmalarni sozlash"`.
- `V2NotifDetail`: `"YANGI AUDIOKITOB"`, `"Fotimaning bolasi"`, `"Bugun, 09:14 · Falaq Nashr"`, `"Sevimli muallifingizdan yangi audio"`, matn, chiplar `"6 s 20 d | 16 bob"`, tugmalar `"Tinglash"`, `"Kitob sahifasi"`.
- `Gamification.dc.html: principles[2]` *"At most one reminder a day"*.

**Mavjud (A):** `GET /notifications/me`, `unread-count`, `PATCH /:id/read`, `POST /read-all`, `GET/PUT /notifications/preferences { enabled, disabledTypes }` (`MOBILE_FLUTTER.md §10`). Turlar: `NEW_BOOK`, `PROMO`, `REMINDER`, `LICENSE_EXPIRY`, ilovada `REVIEW_REPLY` ham (`lib/features/notifications/data/models/notification_model.dart:15-19`).

**O'zgarishlar (B):**

| Sozlamadagi tur (dizayn) | `type` | Holat |
|---|---|---|
| Yangi kitoblar | `NEW_BOOK` (+ `subtype`: `NEW_AUDIO_EDITION`, `AUTHOR_NEW_RELEASE`, `BOOK_REQUEST_FULFILLED` — alohida `type` emas) | A + yangi kichik turlar |
| O'qish eslatmasi | `REMINDER` | A (+ vaqt) |
| Yutuqlar va sovg'alar | `ACHIEVEMENT` (GIFT_READY, LEVEL_UP, BADGE, STREAK, INVITE, LEADERBOARD_WIN) | **C** |
| Aksiyalar | `PROMO` | A |
| Obuna muddati | `SUBSCRIPTION_EXPIRY` | **C** (`LICENSE_EXPIRY` — boshqa narsa) |
| Sharhimga javob | `REVIEW_REPLY` | A (hujjatga qo'shish) |
| Ilovada yangilanish | `SYSTEM` | **C** (sozlamada yo'q — o'chirib bo'lmaydi) |

- `NotificationDto` ga: `category: NEWS | ACHIEVEMENTS | SYSTEM` (`"Yangiliklar | Yutuqlar"` tablari), `eyebrow`, `imageUrl` (muqova), `meta[]` (`"6 s 20 d"`, `"16 bob"`), `actions[] { label, deepLink }` (`"Tinglash"` → `falaq://book/:id/listen`, `"Kitob sahifasi"` → `falaq://book/:id`), `deepLink`, `sender` (`"Falaq Nashr"`).
- **Matn maydonlari turi:** `NotificationDto` matnlari — `title`, `body`, `eyebrow`, `meta[]`, `actions[].label`, `sender` — **oddiy satr** (i18n obyekt emas). Server ularni yuborish paytida foydalanuvchi tilida (`users.language`) admin i18n shablonidan tanlab saqlaydi va qaytaradi (hozirgi `title/body` kabi). Ilova `title`/`body` ni satr sifatida o'qiydi — obyekt kelsa butun ro'yxat ochilmaydi.
- **`refId` — faqat kitob id:** ilova `GET /books/:refId` ni yuklaydi va bosilganda kitob sahifasini ochadi. Kitobga bog'liq bo'lmagan turlarda (`ACHIEVEMENT` — jumladan `LEADERBOARD_WIN`, `GIFT_READY`; `SUBSCRIPTION_EXPIRY`, `SYSTEM`) `refId: null`, manzil faqat `deepLink` da (masalan `falaq://rewards`, `falaq://subscription`).
- **Kichik turlar alohida `type` emas:** `type: NEW_BOOK` qoladi, farq yangi `subtype: NEW_AUDIO_EDITION | AUTHOR_NEW_RELEASE | BOOK_REQUEST_FULFILLED` maydonida (shablon shu bo'yicha tanlanadi; ilova noma'lum `type` ni "unknown" deb ikonkasiz ko'rsatadi). `disabledTypes` faqat foydalanuvchi turlari bilan ishlaydi (`NEW_BOOK, REMINDER, ACHIEVEMENT, PROMO, SUBSCRIPTION_EXPIRY, REVIEW_REPLY, LICENSE_EXPIRY`); `NEW_BOOK` o'chirilsa uning barcha kichik turlari ham yuborilmaydi.
- `GET /notifications/me?filter=unread|news|achievements`.
- ~~Preferences'ga: `reminderTime` (yoki `PUT /me/goal` bilan bitta manba — Tavsiya)~~ → **qaror (2026-10-19):** eslatma vaqti va yoqilganligi uchun **YAGONA MANBA** — `user_gamification` (`PUT /me/goal`, 3.3). `GET /notifications/preferences` uni faqat o'qish uchun qaytarishi mumkin (`reminderTime`), `PUT /notifications/preferences` uni qabul qilmaydi. Push yuboriladi, agar: `enabled && REMINDER ∉ disabledTypes && reminderEnabled && !goalReached`; kuniga ko'pi bilan 1 marta (foydalanuvchi bo'yicha).
- `SUBSCRIPTION_EXPIRY` — `expiresAt − 3 kun` (kunlar soni admin'da).
- Push matnlari shablonlari va til (`users.language`) — admin'da (`ADMIN_PANEL.md`).

---

### 3.26. Iqtiboslar (highlights) — serverga sinxron (C, P1)

**Dalillar:**
- `V2ReaderSelect → ReaderSelect.dc.html`: belgilash turkumlari `Muhim (#FFE07A) | G'oya (#9FD8A8) | Savol (#8EC2F5) | Sevimli (#F5A3C0) | Yodlash (#C3ABE8)`, `"Nusxa"`, `"Ulashish"`.
- `V2ReaderToc → ReaderSheets.dc.html`: tablar `"Mundarija | Iqtiboslar | Xatcho'plar"`, `"Hali iqtibos yo'q"`, `chipCats: ['Muhim · 2', 'Sevimli · 1', "G'oya"]`, `quotes: [{ cat: 'Muhim', t: 'Oila qurish masalasida…', meta: '62-bet · bugun' }]`.
- `V2Quotes`: `"Iqtiboslar"`, `"Hammasi · 3 | Izohli · 1 | Xatcho'plar · 5"`, `qs: [{ q: "Odamning qadri gapirgan so'zida emas…", p: "1-bob · 12-bet", n: "Bolalarga aytib berish kerak", d: "Bugun" }]` — **izoh (note)** bilan.
- `Gamification.dc.html: earn[6]` `"+2"`, *"up to 10 a day"*; nishon `Iqtibosshunos — 25 highlights`.

**Holat: yozildi (2026-11-02, mobil feedback #11).** Ilgari faqat qurilmada (Hive) edi — `lib/features/ebook_reader/data/highlight_service.dart` (`ReaderHighlight { id, bookId, blockStart, offStart, blockEnd, offEnd, text, colorIndex, createdAt }`), shuning uchun `HIGHLIGHT` yong'oq qoidasi va `QUOTE_LOVER` nishoni e'lon qilingan bo'lsa ham **hech qachon ishlamasdi**. Modul: `src/modules/highlights/`.

```
POST /books/:bookId/highlights
{ "clientId": "7f3c…", "categoryCode": "IMPORTANT", "text": "Odamning qadri gapirgan so'zida emas, va'dasiga qanchalik sodiq qolganida.",
  "note": "Bolalarga aytib berish kerak",
  "locator": { "blockStart": 41, "offStart": 0, "blockEnd": 41, "offEnd": 74, "percent": 3.8, "chapterIndex": 1, "printPage": 12 },
  "editionId": "…", "createdAt": "2026-10-14T20:10:00+05:00" }
→ { "id": "h-1", …, "acornsAwarded": 2, "celebrations": [] }

GET    /books/:bookId/highlights?category=IMPORTANT&hasNote=true
GET    /me/highlights?page=1        (barcha kitoblar bo'yicha — Tavsiya)
PATCH  /highlights/:id { "categoryCode": "FAVORITE", "note": "…" }
DELETE /highlights/:id
```
- `clientId` bo'yicha idempotent (oflaynda yaratilib keyin yuborilsa ikkilanmasin).
- `categoryCode` ↔ ilovadagi `colorIndex` (0 Muhim, 1 G'oya, 2 Savol, 3 Sevimli, 4 Yodlash — `lib/features/ebook_reader/domain/highlight_category.dart`) — tartib o'zgarmasin.
- +2 yong'oq: kuniga birinchi 10 ta iqtibos uchun; o'chirib qayta yaratish limitni aylanib o'tmasin (o'chirilganda yong'oq qaytarilmaydi, lekin limit hisobida qoladi — **Tavsiya**). Matn kamida N belgi (**Tavsiya**, masalan 15).
- Locator EPUB blok/offsetiga bog'liq — `epub-reader-blocks` shartnomasi (clean-text) o'zgarsa, `percent` zaxira sifatida saqlanadi.

**HighlightDto va oflayn-first qoidalari (2026-10-19, ilova Hive navbatiga mos):**
- `HighlightDto`: `{ id, clientId, bookId, editionId, categoryCode, text, note, locator{blockStart,offStart,blockEnd,offEnd,percent,chapterIndex,printPage}, createdAt, updatedAt, deletedAt }`.
- `clientId` — ilova yaratgan satr (≤ 64 belgi, UUID shart emas: mavjud lokal id'lar `mikrosekund_tasodifiy` ko'rinishida), `(userId, clientId)` unique.
- POST javobi — to'liq DTO + `acornsAwarded`, `celebrations[]`.
- `GET /books/:bookId/highlights` — kitob bo'yicha sahifalanmagan to'liq ro'yxat; `?updatedSince=` berilsa o'chirilganlar ham `deletedAt` bilan qaytadi.
- `PATCH/DELETE /highlights/:id` — `:id` o'rnida `clientId` ham qabul qilinadi (oflaynda yaratilib, server id hali kelmagan iqtibos).
- Qisqa matnli iqtibos **RAD ETILMAYDI**: saqlanadi, faqat `acornsAwarded: 0`.
- Q18 (backfill yo'q): v2 dan oldin qurilmada yaratilgan iqtiboslar birinchi sinxronda yuklanadi, lekin ular uchun yong'oq berilmaydi va `Iqtibosshunos` nishoni hisobiga kirmaydi.

**Amalga oshirish qarorlari (2026-11-02):**

- **Eski iqtibos chegarasi.** `gamification.startDate` sozlamasi kiritilmadi: uning qiymati mahsulot qarori bo'lardi va noto'g'ri sana ilk sinxronda yuzlab eski iqtibos uchun yong'oq berib yuborardi. O'rniga **mavjud** oyna ishlatiladi — `gamification.lateEventStreakWindowHours` (standart 72 soat), ya'ni kechikkan hodisa savolini seriya tuzatishi bilan bir xil hal qiladi. So'rovda `createdAt` ko'rsatilmasa — hozir yaratilgan hisoblanadi.
- **`QUOTE_LOVER` o'lchovi — yong'oq ledgeri**, `highlights` jadvali emas (`V2_ROADMAP` dagi "mijoz yozadigan jadvallardan olinmaydi" qoidasi). Natijasi: kunlik chegaradan (10) oshgan va qisqa matnli iqtiboslar nishon hisobiga kirmaydi, ya'ni nishon kamida uch kunda ochiladi. Q18 ham shundan bepul kelib chiqadi.
- **`PATCH` faqat `categoryCode` va `note` ni o'zgartiradi.** `text`/`locator` tahririga ruxsat berilsa, bir marta berilgan yong'oqni boshqa matnga ko'chirib olish mumkin bo'lardi.
- **`POST` kitobga kirishni tekshiradi** (`AccessService`, `EBOOK`) — xatcho'pda bunday talab yo'q, lekin iqtibos yong'oq beradi: tekshiruvsiz kitobni ocholmaydigan odam ham kuniga 20 yong'oq yig'ib olardi. Huquq yo'q bo'lsa `403 license.access_denied`.
- **Qisqa matn chegarasi** `earnRules[HIGHLIGHT].params.minChars` dan o'qiladi (standart 15; kalit `DEFAULT_EARN_RULES` ga ham qo'shildi, ya'ni adminkada maydon sifatida ko'rinadi).
- **`clientId` yuborilmasa** yong'oq kaliti **mazmundan** quriladi (`HL:{userId}:{bookId}:{sha1(locator+text)}`), server id'sidan emas. Sabab: har yangi qator yangi UUID oladi, ya'ni `clientId` yubormaydigan ilova bitta iqtibosni o'chirib qayta yaratish bilan kuniga 10 ta yangi ledger yozuvi yasar va uch kunda bitta haqiqiy iqtibos bilan `Iqtibosshunos` nishonini (+20) olib ketardi. Yon foyda: `clientId` siz oddiy tarmoq qayta urinishi ham idempotent.
- **Tartib `createdAt` (ya'ni ilovadagi vaqt) bo'yicha**, serverga yozilish vaqti bo'yicha emas. Ustun `NOT NULL` (ilova vaqt yubormasa — server vaqti): aks holda oflayn navbat bir sekundda yozilgan uchta iqtibosni ilova turli kunlar deb ko'rsatar, tartibi esa yozilish tartibida qolardi.
- **`GET /me/highlights?search=`** matn **va** izoh bo'yicha qidiradi. Maydon `PaginationDto` dan meros keladi, ya'ni Swagger'da baribir ko'rinadi — jimgina e'tiborsiz qoldirilsa, ilova qidiruv ishlayapti deb o'ylab filtrsiz ro'yxat olardi.
- **`:id` uzunligi 64 bilan cheklangan** (`clientId` ustuni shuncha): undan uzun qiymat hech qachon mos kelmaydi, `404`.
- **`quoteCategories` hali urug'lanmagan bo'lsa** (yangi muhitda `seed:settings` dan oldingi oyna) tekshiruv **standart ro'yxat** bo'yicha ketadi — butunlay o'chirib qo'yish noma'lum kodni bazaga kiritar va u ilovadagi `colorIndex` xaritasini buzardi.
- **Takroriy `clientId`** o'chirilgan iqtibosni ham topadi va **tiklaydi** (`deletedAt: null`), yangi qator yaratmaydi — unikal indeks `(userId, clientId)` `deleted_at` ni tekshirmaydi. Aks holda ilova oflayn navbatini qayta yuborganda bir iqtibos ikki marta ko'rinardi. Yangilashda **faqat yuborilgan maydonlar** yoziladi, `createdAt` saqlanadi.
- **Nishon javobda darhol qaytadi:** mukofot berilgandan keyin `BadgesService.unlock` chaqiriladi, ya'ni `celebrations[]` bo'sh bo'lmasligi mumkin va ilova keyingi heartbeat'ni kutmaydi.
- **Bo'sh `clientId` rad etiladi** (`400`): bo'sh satr `NULL` emas, ya'ni unikal indeksga tushadi va har safar `""` yuborgan ilova hamma iqtibosini bitta qatorga aylantirib yuborardi.
- **Bir `clientId` — bir iqtibos.** O'sha kalit boshqa `bookId` bilan kelsa `400 content.highlight_client_id_conflict`: jimgina yangilansa, matn va joy almashar, kitob esa eskisi bo'lib qolar va iqtibos boshqa kitobning matnini ko'rsatib turardi.
- **Parallel bir xil `clientId`** (ilova oflayn navbatini qayta yuborganda odatiy hol): ikkinchi so'rov unikal indeksga uriladi va **bir marta qayta urinadi** — endi qator bor, ya'ni yangilash yo'liga tushadi; yong'oq ledger kaliti bilan ikkilanmaydi (`acornsAwarded: 0` qaytadi, chunki g'olib so'rov allaqachon olgan).
- `GET /books/:bookId/highlights` ko'pi bilan **1000** ta qaytaradi (sahifalanmagan ro'yxat chegarasiz bo'lmasligi kerak); `text` ≤ 2000, `note` ≤ 1000 belgi.
- `?hasNote=false` filtrni **o'chiradi** (yoqmaydi). Bu arzimas ko'rinadi, lekin jonli serverda aynan shu ishlamagan edi: `ValidationPipe` `enableImplicitConversion` bilan ishlaydi va maydonning turi `boolean` bo'lgani uchun class-transformer `'false'` ni `@Transform` dan **oldin** `Boolean('false') === true` ga o'girib yuboradi. Yechim — xom qiymatni o'qish (`parseQueryBool(obj[key])`, `src/common/dto/query-bool.ts`). Shu naqsh loyihadagi boshqa boolean filtrlariga ham qo'llandi.

### 3.27. Xatcho'plar (A → B, P0)

`V2Bookmarks → Bookmarks.dc.html`: `"Joriy joy · 7-sahifa · Muqaddima"`, `"Izoh"`, `"Saqlash"`, `marks: [{ '7-sahifa', 'Muqaddima · bugun' }, { '41-sahifa', "2-bob · «Fatvo haqida qayta o'qish»" }]`. Mavjud: `POST/GET /books/:id/bookmarks { format, position, note? }`, `DELETE /bookmarks/:id` (`MOBILE_FLUTTER.md §9`). `V2Quotes` dagi `"Xatcho'plar · 5"` soni — shu ro'yxat uzunligi.

**O'zgarish (B, 2026-10-19 — §6.1 #8 bilan bir xil):** `POST /books/:id/bookmarks { format, position, note?, chapterIndex?, percent?, locator? }`; `GET` elementlari ham shu maydonlar bilan qaytadi.

**2026-11-02 — idempotentlik (mobil feedback #13):** so'rovga ixtiyoriy `clientId` (≤ 64 belgi) qo'shildi. Bir xil `clientId` bilan qayta yuborilsa **yangi xatcho'p yaratilmaydi** — mavjudi yangilanadi va qaytariladi (`id` va `createdAt` saqlanadi). Qayta urinish (tarmoq uzilishi, tugmani ikki marta bosish) shu bilan yopiladi; `(userId, clientId)` qisman unikal indeks bilan qo'riqlanadi, ya'ni bir vaqtda kelgan ikkita so'rov ham bitta yozuv beradi.

Yangilashda **faqat yuborilgan maydonlar** yoziladi: `clientId` bilan kelgan qisqa so'rov (masalan izohsiz "shu joyni belgila") eski `note` va `locator` ni o'chirib tashlamaydi.

`clientId` javobda ham qaytadi (`GET` elementlarida ham), shunda ilova mahalliy xatcho'pini serverdagi yozuv bilan moslashtira oladi — masalan qayta o'rnatishdan keyin — va uni ikkinchi marta yuborishi shart bo'lmaydi. Kalit yubormagan yozuvlarda `null`.

`clientId` berilmasa dedup yo'q va xulq **o'zgarmaydi** — eski ilova avvalgidek ishlaydi.

Kalitni **ilova beradi**, server joy bo'yicha taxmin qilmaydi: AUDIO da `position` — bob ichidagi sekund (1-bobning 120-soniyasi va 5-bobning 120-soniyasi bir xil qiymat), EBOOK da esa qurilma sahifasi — bir xil raqam turli qurilmalarda turli joyni ko'rsatadi. Joy bo'yicha dedup shu ikki holatda begona xatcho'pni bosib ketardi.
- AUDIO: `chapterIndex` (bob raqami — backend `order`, 0 dan, 3.18) + `position` — shu bob ichidagi soniya; eski yozuvlarda `chapterIndex` null (hozir ilova boshqa bob xatcho'pini joriy bobda `seek` qiladi).
- EBOOK: `percent` (0–100, o'nlik son) — qurilmadan mustaqil joy; aniq sakrash uchun ixtiyoriy `locator { blockStart, offStart }` (iqtiboslardagi `locator` bilan bir xil nomlar, 3.26; avvalgi `{ blockIndex, offset }` ishlatilmaydi) — server uni o'zgartirmay saqlaydi; `position` (qurilma sahifasi) eski ilovalar uchun qoladi.
- `chapterTitle`/`printPage` saqlanmaydi — ilova `toc` va `pageCount`dan hisoblaydi.
- Yangi maydonlarning hammasi ixtiyoriy (`@IsOptional`): eski ilova 400 olmaydi, yangi ilova ularni backend deploy qilingandan keyin yuboradi.

---

### 3.28. Reader: sessiya yakuni, kitob tugatildi, baho (C, P1)

**Dalillar:**
- `V2ReaderBars`: yuqori panelda `"12 / 312"`, `"Mundarija | Iqtiboslar | Tinglash | Matn"`; `Reader.dc.html`: `"Bugun 12 / 20 daq"` (reader ichidagi maqsad indikatori).
- `V2ReaderEnd`: `"Bugungi o'qish"`, `"18 / 20 daqiqa"`, `"Zo'r o'qidingiz!"`, `"Bugungi maqsadga atigi 2 daqiqa qoldi. Yana bir bet o'qiysizmi?"`, `"7 kun"`, `"+5 yong'oq"`, `"9 bet"`, `"O'qishni davom ettirish"`, `"Kitobni yopish"`. `Reader.dc.html`: `"Bugun 18 daqiqa o'qidingiz"`, `"7 sahifa · 3-bob davom etmoqda"`, `"Maqsadga 2 daqiqa qoldi"`, `"Yana 2 daqiqa"`.
- `V2RateBook`: `"KITOB TUGATILDI"`, `"Tabriklaymiz, Ali!"`, `"Bu yil tugatgan 7-kitobingiz. 312 bet · 6 kun."`, `"+50 yong'oq"`, `"Kitobga baho bering"`, `"Sharh yozish · +15"`, `"KEYINGI KITOB — Jannat bo'stonidagi oilaviy oqshomlar — Shu muallifdan — Boshlash"`.

~~Hammasi `POST /activity/sessions/:id/end` javobidan keladi (4.3).~~ → **2026-10-19 (ilova oqimi bilan moslandi, 4.2):**
- **V2ReaderEnd** sessiya **tugamasdan** ko'rsatiladi (orqaga bosilganda; "O'qishni davom ettirish" mumkin) — heartbeat javobidagi `session` yig'indisi va `today`/`streak` dan to'ldiriladi (ilova sheet'dan oldin navbatdan tashqari heartbeat yuboradi).
- **V2RateBook** oxirgi sahifada darhol ochiladi — `BOOK_FINISHED` celebration 95% ni kesib o'tgan heartbeat yoki `PUT /books/:id/progress` javobida qaytadi, `end` kutilmaydi.
- `BOOK_FINISHED` celebration payload'ida `nextBook` — server tavsiyasi (shu muallif → shu turkum → shu janr; shakli 3.10).

### 3.29. Ulashish (faqat ilova / A)

`V2ShareQuote`: `"Iqtibosni ulashish"`, `"FALAQ NASHR"`, fon tanlash, `"Telegram | Stories | Saqlash | Nusxa"` — rasm ilovada yasaladi. Kitob havolasi — `https://falaqnashr.uz/book/<slug>` (`slug` BookDto'da bor; AASA'da `/book/*` — `QR-DEEPLINK-SPEC.md`). Backend talab qilinmaydi. Celebration/Wrapped/Badge "Ulashish" ham ilovada.

---

### 3.30. Obuna tariflari — 6 ta (B, P0)

> **2026-12-12 — ikki tarif va kirish narxi (B3, B4).** Silver/Gold o'rniga **oylik 29 999** va **yillik 169 999** (ikkalasi audio + elektron); quyidagi 6 tarif jadvali tarix sifatida qoldi. Narxlar avvalgidek faqat `GET /subscriptions/plans` dan.
>
> Ilova uchun yangi: **token bilan** so'ralsa har tarifda `introPrice` va `introEndsAt` keladi — ro'yxatdan o'tgandan keyingi 3 kun ichida yillik **159 999** (M8 sanog'i: "chegirma 2 kun 5 soatdan keyin tugaydi" — `introEndsAt` dan). Amal qilmasa ikkalasi `null`. Narxni ilova yubormaydi: `subscribe` buyurtmaga server hisoblagan narxni yozadi, `GET /payments/payme/orders/...` va chek shu summada. Yillik birinchi turishi va "Tavsiya" nishoni — `sortOrder` va `isRecommended` dan (M7, adminka qo'yadi). Batafsil — `v2-api/commerce-notifications-support.md` §6.4.

**Dalillar (`V2Subscription → Subscription.dc.html`):**

| Tarif | 1 oy | 3 oy | 1 yil |
|---|---|---|---|
| Silver — *"E-kitoblarga to'liq kirish"* | **29 999** so'm / oy | **69 999** / 3 oy, eski `89 997`, `"22% tejang"`, `"≈ 23 333 so'm / oy"` | **249 999** / yil, eski `359 988`, `"31% tejang"`, `"≈ 20 833 so'm / oy"` |
| Gold — *"E-kitoblar va audiokitoblarga to'liq kirish"* | **34 999** so'm / oy | **backenddan** (`GET /subscriptions/plans`, Q11), eski narx va `"% tejang"` ham backenddan | **299 999** / yil, eski `419 988`, `"29% tejang"`, `"≈ 25 000 so'm / oy"` |

Boshqa: muddat tablari `"1 oy | 3 oy · 22% gacha | 1 yil · 31% gacha"`; nishonlar `"Eng foydali"` (Gold · 1 yil), `"Tavsiya"` (Gold boshqa muddatlar); `"FAOL"`; `"Obunangiz faol · Silver · 1 oy"`, `"23 sentabr 2027 gacha amal qiladi"`; afzalliklar `"Cheksiz kitoblar · Barcha e-kitoblar"`, `"Audiokitoblar · Gold tarifida"`, `"Reklamasiz · Oflayn ham"`; solishtirish jadvali `"Barcha e-kitoblar"`, `"Audiokitoblar" (Silver yo'q)`, `"Oflayn yuklab olish"`, `"Yangi kitoblarga erta kirish"`; CTA `"Obunani uzaytirish (+30 kun)"`, `"Joriy muddatga +30 kun qo'shiladi"`, `"Joriy obunaning qolgan kunlari yangi muddatga qo'shiladi [tasdiqlang]"`; `"Tiklash"`.
`V2Banner: "GOLD · 1 YIL 29% tejang"`; `Home: "oyiga 34 999 so'm"`; `PremiumSheet: "1 yil — oyiga ≈ 20 833 so'm dan"`, `"31% gacha"`, `"Silver'dan oyiga atigi 5 000 so'm qo'shimcha"`.

**Hozir mavjud (A, jonli 2026-10-19):** `GET /subscriptions/plans` — **6 tarif**: `id, name, description, price, oldPrice, discountPercent, periodDays (30/90/365), formats[], features[], iconUrl, sortOrder, isActive` (+ fiskal `mxikCode, packageCode, vatPercent`). Ilova Silver/Gold'ni `formats` dan (AUDIO bor → Gold), muddatni `periodDays` dan oladi, nishonni o'zi hisoblaydi (Gold eng uzun muddat — «Eng foydali», boshqa Gold — «Tavsiya»); `tier`/`badge`/`periodMonths` ni hozircha o'qimaydi (`subscription_catalog.dart:8-38, 205-215`).

**Qo'shiladi (B) — faqat:** `tier`, `periodMonths`, `badge` (i18n), `isRecommended` — admin ularni alohida endpoint orqali saqlaydi (`PUT /admin/subscription-plans/:id/v2`, `ADMIN_API.md`; mavjud tarif DTO'si o'zgarmaydi), backend ularni ochiq `GET /subscriptions/plans` elementiga qo'shib qaytaradi. Qoidalar: `formats` — kirish huquqining **yagona manbai**, o'chirilmaydi; `tier` unga mos bo'lishi shart (`SILVER` ⇔ `[EBOOK]`, `GOLD` ⇔ `[EBOOK, AUDIO]`); `periodMonths` `periodDays` ga mos (1⇔30, 3⇔90, 12⇔365) — aks holda `400`; ochiq ro'yxatda faqat `isActive = true`. Quyidagi namuna — to'liq ko'rinish (mavjud + yangi maydonlar):
```json
{ "id": "plan-silver-3", "tier": "SILVER", "tierName": { "uz": "Silver" },
  "name": { "uz": "Silver · 3 oy" }, "tagline": { "uz": "E-kitoblarga to'liq kirish" },
  "periodDays": 90, "periodMonths": 3,
  "price": 69999, "oldPrice": 89997, "discountPercent": 22, "pricePerMonth": 23333,
  "formats": ["EBOOK"], "badge": null, "isRecommended": false, "sortOrder": 2,
  "features": [ { "title": { "uz": "Barcha e-kitoblar" } }, { "title": { "uz": "Oflayn yuklab olish" } }, { "title": { "uz": "Yangi kitoblarga erta kirish" } } ],
  "comparison": { "EBOOKS": true, "AUDIOBOOKS": false, "OFFLINE": true, "EARLY_ACCESS": true },
  "isActive": true }
```
- `tier` (SILVER/GOLD), `periodMonths`, `badge` (`"Eng foydali"`/`"Tavsiya"` — ko'p tilli), `tagline`, `pricePerMonth` (server hisoblaydi, yaxlitlash qoidasi bilan), `sortOrder`, `comparison` (yoki `features` bilan yetadi). `tagline`, `tierName`, `comparison` — daraja matnlari `subscription` sozlama kalitida (`tiers[]`, `comparison[]`); v2 ilovasi ularni hozircha lokal tarjimadan ko'rsatadi. `autoRenewable` — **tarifda yo'q**: avtomatik yangilash tarifning xossasi emas, foydalanuvchining tanlovi (`PATCH /subscriptions/me/auto-renew`). Usul qo'llab-quvvatlashini `app-config.payments.methods[].supportsAutoRenew` bildiradi.
- Muddat tabidagi `"22% gacha"`/`"31% gacha"` — shu muddatdagi tariflar `discountPercent` maksimumi (ilova hisoblaydi).
- `GET /subscriptions/me` — **massiv** bo'lib qoladi (3.31); har elementga qo'shiladi: `plan` (embed: `id`, `tier`, `name`, `periodMonths`), `source: PAYMENT | REWARD | PRIZE | TRIAL`. `formats` saqlanadi. `autoRenew: boolean` — **bor** (2026-11-05): avtomatik yangilanadigan obunada `true`. Bayroq bitta qatorda turadi va har to'lovda oxirgi qatorga ko'chadi, ya'ni ro'yxatda ko'pi bilan bittasida `true` bo'ladi.
- Kirish huquqi xatosi (`403 SUBSCRIPTION_FORMAT_NOT_COVERED`) — o'zgarmaydi, §3.17 "Ilova tayanadigan mavjud shartnomalar" 3-band.
- **Qaror (Q11):** hech bir narx ilovaga qattiq yozilmaydi — hammasi (Gold 3 oy ham) `GET /subscriptions/plans` dan; dizayndagi raqamlar faqat namuna. Upgrade/uzaytirish: **xuddi shu tarif** uzaytirilsa — kunlar joriy muddat oxiriga qo'shiladi; **Silver → Gold** — Gold darhol boshlanadi, qolgan Silver kunlari pul qiymati bo'yicha Gold kunlariga aylantiriladi (pastga yaxlitlanadi).
- **Ochiq savol (Q11 ga qo'shimcha, mahsulot egasi tanlaydi):** Gold faol bo'lganda Silver sotib olinsa (ilova bunga ruxsat beradi) — (a) Silver Gold tugagach boshlanadi (`status: SCHEDULED`, `startsAt = Gold.expiresAt`; amaldagi davrda Gold `ACTIVE` qoladi) **yoki** (b) `409 { code: DOWNGRADE_NOT_ALLOWED }`. Ikkinchi ACTIVE yozuv sifatida qo'shilmasin — aks holda ilova uzoqroq tugaydigan Silver'ni joriy obuna deb ko'rsatadi. Tanlov shu yerda yoziladi. **Ochiq savol (egasi hal qiladi).** Qaror kelguncha backend standarti — **(b) `409 { code: DOWNGRADE_NOT_ALLOWED }`** (2026-10-20).

### 3.31. To'lov, promokod, muvaffaqiyat (B + C, P0)

**Dalillar:**
- `V2Payment`: `"Gold · 1 yil"`, `"Barcha elektron va audio kitoblar"`, `"O'zgartirish"`, promokod `"FALAQ10"`, `"Qo'llandi ✓"`, `"To'lov usuli"`: `"Click"`, `"Payme"`, `"Uzcard / Humo karta"`; `"Tarif narxi 299 999 so'm"`, `"Promokod (−10%) −30 000 so'm"`, `"Jami 269 999 so'm"`, `"To'lash · 269 999 so'm"`, `"Har yili avtomatik yangilanadi. Istalgan vaqtda bekor qilish mumkin."` — dizayn v51 da bu matn `"Avtomatik yangilanmaydi…"` ga o'zgartirilgan edi (Q12), **2026-11-05 dan esa avtomatik yangilash bor**: matn foydalanuvchining tanloviga qarab ko'rsatiladi (`GET /subscriptions/me` → `autoRenew`, `app-config.payments.methods[].supportsAutoRenew`)
- `V2PaySuccess`: `"Gold faollashdi!"`, `"6-oktabr 2027 gacha barcha kitoblar va audio siz uchun ochiq."`, `"+100 yong'oq bonus"`, `"Tinglashni boshlash"`, `"Chekni ko'rish"`.

**Hozir (A, jonli — Payme; v2 da o'zgarmaydi):** obuna — `POST /subscriptions/subscribe { planId }` → `{ id, status: PENDING }`; kitob — `POST /purchases { bookId }` → `{ id, status: PENDING }`. So'ng `POST /payments/payme/checkout { type, orderId }` (`type` = `subscription` | `book`, kichik harf; `orderId` = obuna yoki xarid id) → `{ checkoutUrl }`; ilova havolani tashqi ilovada ochadi va `GET /payments/payme/orders/:type/:orderId/status` → `{ isPaid, status }` ni so'rab turadi (obuna 2 s × 60, kitob 3 s × 100; ilovaga qaytganda darhol ham) — `lib/core/services/payment_service.dart:9-53`. Ilova faqat `isPaid: true` yoki `status: PAID` ni muvaffaqiyat deb oladi; boshqa har qanday javobda (jumladan `FAILED`) urinishlar tugaguncha so'rashda davom etadi. Yo'llar, `type` qiymatlari, `checkoutUrl`, `isPaid`/`status` maydonlari **o'zgarmasin**; `status` kamida `PENDING | PAID | FAILED` (Payme bekor qilsa yoki muddat o'tsa — `FAILED`). Mock `POST /subscriptions/:id/confirm` va `POST /purchases/:id/confirm` ni ilova chaqirmaydi — **productionda foydalanuvchi uchun yopilsin** (to'lovsiz ACTIVE/PAID bo'lmasin).

**Yangi/o'zgaradi:**
```
POST /promo-codes/validate { "code": "FALAQ10", "planId": "plan-gold-12" }     (planId yoki bookId — bittasi majburiy)
→ { "valid": true, "discountPercent": 10, "discountAmount": 30000, "finalPrice": 269999, "expiresAt": "…" }
→ 400 { "message": "Promokod muddati tugagan" }

POST /subscriptions/subscribe { "planId": "plan-gold-12", "promoCode": "FALAQ10", "paymentMethod": "PAYME" }   (promoCode, paymentMethod — ixtiyoriy; standart PAYME)
→ { "id": "sub-…", "status": "PENDING", "amount": 269999 }          (checkout bloki yo'q — checkout faqat /payments/payme/checkout orqali)
POST /purchases { "bookId": "…", "promoCode": "…" }                  (promoCode — ixtiyoriy)

(Payme Merchant API → server) → status ACTIVE/PAID, ledger SUBSCRIPTION_PURCHASED, push
GET /payments/payme/orders/:type/:orderId/status
→ { "isPaid": true, "status": "PAID", "acornsAwarded": 100, "celebrations": [] }   (acornsAwarded, celebrations — yangi)

GET   /subscriptions/me      → [ { id, planId, status, expiresAt, createdAt, formats, plan: { … }, source } ]   (massiv — A)
POST  /subscriptions/restore  → GET /subscriptions/me bilan bir xil massiv (+ restoredCount)
```
- **Ilova hozir faqat `planId` / `bookId` yuboradi** — `promoCode`, `paymentMethod` ixtiyoriy bo'lishi shart (whitelist 400 bermasin).
- **Promokod oqimi — jonli (2026-12-12).** `subscribe` va `purchases` `promoCode` ni qabul qiladi; chegirma buyurtma yaratilganda qo'llanadi, chegirmali summa buyurtmada saqlanadi (obunada `chargeAmount`, xaridda `amount`) va `POST /payments/payme/checkout` Payme'ga **shu summani** yuboradi (ilova summa yubormaydi). Kod yaroqsiz bo'lsa buyurtma **umuman yaratilmaydi** (`400`) — ya'ni ilova jimgina to'liq narxga o'tib ketmaydi, xato matnini ko'rsatishi kerak. Chegirma **faqat birinchi to'lovga**: avtomatik uzaytirishda to'liq tarif narxi yechiladi (qaror, 2026-12-12). Kodda `minFinalAmount` chegarasi bo'lsa, chegirma yakuniy narxni undan pastga tushirmaydi (`commerce-notifications-support.md` §7.1). Kod tarif/kitob turiga mos kelmasa `400` (`appliesTo: SUBSCRIPTION | BOOK | BOTH`, `ADMIN_PANEL.md §2.25`). Sovg'adan kelgan shaxsiy promokod faollashtirilgan bo'lsa (3.11) — keyingi `subscribe` da avtomatik qo'llanadi. **Diqqat (2026-10-20):** ilova checkout'da hali `subscribe.amount` emas, to'liq tarif narxini ko'rsatadi — shuning uchun `PROMO_CODE` sovg'alari ilova yangilanmaguncha berilmaydi (3.11).
- **`GET /subscriptions/me`** → **massiv** (hozirgidek, A; obyektga aylantirilmasin — `data` massiv bo'lmasa ilova obunani yo'q deb hisoblaydi, `subscriptions_remote_datasource.dart:94-101`). Har element: `{ id, planId, status: PENDING|ACTIVE|CANCELLED|EXPIRED, expiresAt, createdAt, formats: [EBOOK, AUDIO] }` + yangi `plan: { id, tier, name, periodMonths }`, `source: PAYMENT|REWARD|PRIZE|TRIAL`. `formats` (xarid paytidagi qamrov) o'chirilmaydi. Ilova amaldagi obuna deb `status = ACTIVE` va `expiresAt > now` bo'lgan yozuvlar ichidan eng kech tugaydiganini oladi. Q11: shu tarif uzaytirilsa — hozirgi xatti-harakat saqlanadi (yangi muddat joriy `expiresAt` ustiga qo'shiladi, bir nechta ACTIVE yozuv bo'lishi mumkin); Silver → Gold bo'lsa — Silver yozuvi darhol `CANCELLED` qilinadi (kunlari Gold'ga aylantirilgan), aks holda uzoqroq tugaydigan Silver ilovada joriy obuna bo'lib ko'rinadi. `source ≠ PAYMENT` yozuvlar ham shu ro'yxatda (kirish huquqi uchun); mos tarif bo'lmasa `planId: null`. Diqqat: ilova xaridlar tarixida `PENDING` dan boshqa barcha yozuvlarni to'lov sifatida ko'rsatadi — sovg'a/sovrin obunalarini u yerdan `source` bo'yicha chiqarish ilova vazifasi.
- **Avtomatik yangilash — bor (2026-11-05, Q12 bekor qilindi).** Payme Subscribe API orqali: foydalanuvchi kartani bir marta saqlaydi (karta raqami **serverga tushmaydi**, ilova Payme bilan to'g'ridan ishlaydi), keyin obuna muddati tugaydigan kuni kartadan **joriy** tarif narxi yechiladi.
  - Yoqish/o'chirish: `PATCH /subscriptions/me/auto-renew` `{ enabled, cardId? }`. O'chirish `POST /subscriptions/cancel` bilan ham ishlaydi (ikkisi bir xil ishni qiladi).
  - Yangi davr **eski muddat ustiga** qo'yiladi — birorta kun yo'qolmaydi.
  - Bildirishnomalar: `SUBSCRIPTION_RENEW_SOON` (3 kun oldin, o'chirilishi mumkin), `SUBSCRIPTION_RENEWED` va `SUBSCRIPTION_RENEW_FAILED` (`SYSTEM` turi — **o'chirib bo'lmaydi**, kartadan pul yechilgani va kirish yo'qolishi haqida).
  - Avtomatik yangilanadigan obunaga `SUBSCRIPTION_EXPIRY` ("tugaydi, uzaytiring") **yuborilmaydi** — o'rniga `SUBSCRIPTION_RENEW_SOON` ketadi.
  - Uch marta urinilgandan keyin (muddat kuni + ikki kun) bayroq o'chadi va foydalanuvchiga xabar beriladi. Sozlamasi: `subscription.autoRenew` (`isEnabled`, `reminderDays`, `maxAttempts`).
- **`POST /subscriptions/restore`** (Bearer, body yo'q). IAP yo'q — do'kondan tiklash emas: server foydalanuvchining yakunlanmagan (`PENDING`) obuna/xarid buyurtmalarini o'zidagi Payme tranzaksiya holati bilan solishtiradi (Merchant API'da holat Payme'dan `PerformTransaction` orqali keladi; Subscribe API ishlatilsa — `receipts.check`). To'lov bajarilgan, lekin buyurtma faollashmagan bo'lsa — faollashtiradi (bonus va push bir marta). Javob — **`GET /subscriptions/me` bilan bir xil massiv** (+ `restoredCount`). Idempotent. Endpoint bo'lmaguncha ilova "Tiklash" da `GET /subscriptions/me` ni keshsiz qayta o'qiydi.
- **To'lov bonusi:** Payme status javobiga `status: PAID` bo'lgach `acornsAwarded` (ledger'ga yozilgan haqiqiy miqdor; bonus o'chirilgan yoki to'lov bonusga loyiq bo'lmasa 0) va `celebrations[]` qo'shiladi. Ilova V2PaySuccess dagi "+N yong'oq bonus" ni shundan ko'rsatadi (0 → qator yashiriladi; hozir ilovada `100` qattiq yozilgan — ilova yangilanishi). Miqdor manbai — `earnRules[SUBSCRIPTION_PURCHASED].amount`.
- **Qaror (Q12):** hozircha **faqat `PAYME`**. Octobank keyin qo'shilishi mumkin, shuning uchun `paymentMethod` enum va provayder qatlami kengaytiriladigan bo'ladi (`PAYME | OCTOBANK`). Dizayndagi Click va Uzcard/Humo **ko'rsatilmaydi**; `V2Payment` da usul tanlash bloki faqat bitta Payme qatori bilan chiqadi. Avtomatik yangilash **bor** (2026-11-05 qarori, Payme Subscribe API). IAP v2 da yo'q (`TZ.md §7` xavfi saqlanadi).
- Promokod yaxlitlash: 10% × 299 999 = 29 999.9 → `30 000` (dizayn). Qoida: chegirma butun so'mga yaxlitlanadi.
- `+100` bonus (`earnRules[SUBSCRIPTION_PURCHASED].amount`) — faqat haqiqiy to'lovda (trial/sovrin obunasida emas), bir to'lov uchun bir marta.
- Sovg'a sifatida generatsiya qilingan shaxsiy promokodlar (3.11) shu jadvalda (`ownerUserId` bilan).

**Obuna xaridi uchun yong'oq (§6, 2026-11-05):** obuna faollashganda
`earnRules.SUBSCRIPTION_PURCHASED` (standart **100**) beriladi va
`GET /payme/orders/subscription/:id/status` javobida
`acornsAwarded` qaytadi. Ilova muvaffaqiyat ekranida **javobdagi
sonni** ko'rsatsin — miqdor admin panelidan o'zgaradi.

Mukofot **navbat orqali** beriladi (modullar aylanmasligi uchun),
ya'ni to'lovdan keyingi birinchi so'rovda hali `0` bo'lishi mumkin;
ilova holatni polling qiladi. Idempotent: kalit obuna id'si, takroriy
webhook yoki qayta urinish ikkinchi marta yong'oq bermaydi. Kitob
xaridiga qoida yo'q — u doim `0`.

### 3.31a. Trafik manbasi — "qayerdan keldi" (B + C, P0, 2026-12-12)

To'liq shartnoma: `v2-api/commerce-notifications-support.md` §11. Mobil uchun qisqasi:

```
# 1. Deep link: https://falaqnashr.uz/ochish?manba=instagram-dekabr&utm_source=instagram-dekabr
#    Ilova `manba` (bo'lmasa `utm_source`) qiymatini saqlab turadi.

GET /traffic-sources/instagram-dekabr        (ochiq — kirishdan oldin ham ishlaydi)
→ { "code": "instagram-dekabr", "promoCode": "FALAQ10" }    (kampaniya o'chirilgan/noma'lum bo'lsa promoCode: null)

# 2. Ro'yxatdan o'tishda:
POST /auth/request-otp { "phone": "+998901234567", "fullName": "…", "source": "instagram-dekabr" }
POST /auth/google      { "idToken": "…", "source": "instagram-dekabr" }
POST /auth/apple       { "identityToken": "…", "source": "instagram-dekabr" }
```

- `source` — **ixtiyoriy**, eski ilova yubormasa ham hammasi ishlaydi. Qiymat serverda tozalanadi (kichik harf, `_` va bo'sh joy → `-`, 32 belgi), noto'g'ri bo'lsa jimgina tashlanadi — ro'yxatdan o'tish **hech qachon** manba tufayli to'xtamaydi.
- Manba faqat **yangi akkauntga** yoziladi. Login'da (ism yuborilmaganda) e'tiborsiz qoldiriladi: bitta odam ikki kampaniyaga yozilmasligi kerak.
- Yangi deep link yo'li **kerak emas** — `/ochish` allaqachon universal havola (`QR-DEEPLINK-SPEC.md`), AASA va manifest o'zgarmaydi. Ilovadan kerak bo'lgani: query'dan qiymatni o'qib, ro'yxatdan o'tishda qaytarish.
- Kampaniyaga promokod ulangan bo'lsa, ilova uni promokod maydoniga tayyor qo'yib ko'rsatadi (§3.31).

### 3.31b. Ro'yxatdan keyingi so'rovnoma — yosh, jins, viloyat, "qayerdan eshitdingiz" (B + C, P1, 2026-12-12)

Taqdimot 3.7 (mobil M15, backend B12). Ilova ro'yxatdan o'tgandan keyin bir marta ko'rsatadi.

```
GET /app-config → "survey": {
  "enabled": true,
  "heardFromOptions": [ { "code": "instagram", "label": { "uz": "Instagram", … } }, … ]
}

POST /users/me/survey
{ "birthYear": 1998, "gender": "FEMALE", "regionCode": "UZ-TK", "heardFrom": "instagram" }
→ 200 UserDto (yangilangan profil)
```

- **Qachon ko'rsatiladi:** `GET /users/me` dagi `surveyCompletedAt === null` va `app-config.survey.enabled`. Mavjud foydalanuvchilarga ham bir marta chiqadi.
- **Hamma maydon ixtiyoriy.** "O'tkazib yuborish" — bo'sh tana `{}`: `surveyCompletedAt` to'ladi va so'rovnoma qayta chiqmaydi. Qayta yuborish mumkin (profilda tahrirlash) — faqat yuborilgan maydonlar o'zgaradi. `null` — "javob bermadi", maydon yuborilmagani bilan bir xil (saqlangan javobni o'chirmaydi). Keyin yashirilgan variant ham, agar u shu odamning saqlangan javobi bo'lsa, qayta yuborilganda qabul qilinadi.
- `birthYear` — faqat yil (to'liq sana so'ralmaydi), 5–100 yosh, aks holda `400 survey.invalid_birth_year`. `gender` — `MALE | FEMALE`.
- `regionCode` — "shahar" savoli shu: `app-config.regions` ro'yxati (Toshkent shahri alohida kod), profildagi viloyat bilan **bitta maydon**. Noma'lum kod `400 auth.unknown_region`.
- `heardFrom` — variant **kodi**; variantlar va nomlari adminkadan (`survey` sozlamasi), ilovaga qattiq yozilmaydi. Ro'yxatda yo'q kod `400 survey.unknown_heard_from`.
- `UserDto` ga qo'shildi: `birthYear`, `gender`, `heardFrom`, `surveyCompletedAt` (barchasi `null` bo'lishi mumkin). Eski maydonlar o'zgarmadi.
- `heardFrom` va §3.31a dagi `source` farqi: `source` havoladan avtomatik yoziladi, `heardFrom` — odamning o'z javobi.

### 3.31c. Format bo'yicha kitob narxi — elektron / audio / ikkalasi (B + C, P0, 2026-12-12)

Taqdimot 3.1 (mobil M9, backend B5). Misol: elektron 12 000, audio 16 000, ikkalasi 19 999.

```
GET /books/:id → { …, "price": 19999, "ebookPrice": 12000, "audioPrice": 16000, "editions": [ … ] }

POST /purchases { "bookId": "…", "format": "EBOOK" }      # EBOOK | AUDIO | BOTH, berilmasa BOTH
→ { "id": "…", "amount": 12000, "format": "EBOOK", "status": "PENDING", … }

POST /promo-codes/validate { "code": "FALAQ10", "bookId": "…", "format": "EBOOK" }   # chegirma shu format narxidan
```

- `price` — **ikkalasi** (`BOTH`) narxi. v1 ilova faqat shuni ko'radi va formatsiz sotib oladi — u uchun hech narsa o'zgarmaydi.
- `ebookPrice` / `audioPrice` — `null` bo'lsa o'sha format **alohida sotilmaydi**: ilova format tanlovida faqat "ikkalasi" ni ko'rsatadi. Kitobda nashri yo'q format ham sotilmaydi (`400 purchase.format_not_sold`).
- **Kirish huquqi format bo'yicha:** elektron variantni olgan odam audioga kira olmaydi (litsenziya `403`, avvalgi "sotib olinmagan" bilan bir xil). **Eski xaridlar** (`format: null`) ikkala formatni ochadi.
- Bitta formati bor odam: yetishmayotgan formatni o'z narxida oladi; `BOTH` — `400 purchase.buy_missing_format` (bir formatga ikki marta to'lamasin). Ilova `GET /purchases/me` dagi `format` dan nima borligini biladi va faqat yetishmayotganini taklif qiladi.
- Payme cheki nomida format ko'rinadi: "Kitob nomi (audiokitob)". `GET /payments/me` dagi `formats` ham sotib olingan formatni ko'rsatadi (bitta format olingan bo'lsa — faqat o'sha).
- `price: null`, lekin `ebookPrice`/`audioPrice` bor — kitob faqat alohida formatlarda sotiladi ("ikkalasi" tugmasi chiqmaydi).

### 3.31d. Eksklyuziv kitob — avval sotuvda, keyin obunada (B + C, P1, 2026-12-12)

Taqdimot 3.2 (backend B6). Yangi kitob bir muddat faqat sotiladi, keyin obuna katalogiga qo'shiladi.

- `GET /books/:id` → `subscriptionFrom` (ISO yoki `null`). `accessType: PURCHASE` va `subscriptionFrom` kelajakda — ilova "15-yanvardan obunada ham" yozuvini ko'rsatishi mumkin.
- Sana kelganda server kitobni **o'zi** o'tkazadi (har soat boshida): `accessType: SUBSCRIPTION`, narxlar `null`. Ilova yangi holatni avvalgidek `accessType` dan o'qiydi — alohida mantiq kerak emas.
- **Sotib olganlar huquqi saqlanadi:** obunaga o'tgan kitobni sotib olgan odam obunasiz ham ochadi, muddatsiz. Bu admin kitob turini qo'lda almashtirganda ham ishlaydi (ilgari shunday kitobda xaridorlar kirishni yo'qotardi).

### 3.31e. Sovg'a obuna — "Sovg'a qilish" va "Sovg'ani qabul qilish" (B + C, P1, 2026-12-12)

Taqdimot 3.1 (backend B13, mobil M16). Xaridor tarifni to'laydi, oluvchi kod yoki havola bilan qabul qiladi.

**Sovg'a qilish:**
1. `POST /gifts` `{ planId, recipientPhone?, message? }` → `SentGiftDto` (`id`, `code`, `amount`, `status: PENDING`).
   - `recipientPhone` (`+998XXXXXXXXX`) berilsa, sovg'ani faqat shu raqamli akkaunt qabul qiladi. Ro'yxatdan o'tgan bo'lsa, unga bildirishnoma boradi. Berilmasa, havolasi bor har kim qabul qiladi.
   - Narx — tarifning joriy narxi. Kirish narxi (§3.30) va promokod sovg'aga **qo'llanmaydi**.
2. To'lov odatdagi Payme yo'li bilan, `type: "gift"`, `orderId: id`: checkout (`POST /payments/payme/checkout`), saqlangan karta va holatni so'rash. Avtomatik yangilash yo'q.
3. To'langach, ilova `code` ni ulashadi (havola, masalan `falaq.uz/gift/K7QM-2XRP-9HTA`, yoki matn). `GET /gifts/sent` — yuborilgan sovg'alar va holati (`PAID` / `REDEEMED` / `REFUNDED`).

**Sovg'ani qabul qilish:**
- `GET /gifts/:code` — sovg'a ko'rinishi: tarif, jo'natuvchi ismi, tabrik, `availability` (`AVAILABLE` / `REDEEMED` / `EXPIRED` / `REFUNDED`), `canRedeem`. To'lanmagan yoki mavjud bo'lmagan kod — bir xil `404 gift.not_found`.
- `GET /gifts/received` — shu akkaunt telefoniga atalgan, hali qabul qilinmagan sovg'alar (havola yo'qolgan bo'lsa ham).
- `POST /gifts/redeem` `{ code }` → `{ plan, startsAt, expiresAt }`. Kodning registri va defislari ahamiyatsiz. Tarifning to'liq davri beriladi; faol obuna bo'lsa, uning oxiriga qo'shiladi. Obuna `source: REWARD` (to'lovsiz) bo'lib ko'rinadi.
- Xatolar: `400 gift.redeemed` / `gift.expired` / `gift.refunded`, `403 gift.wrong_recipient`. Kod bilan ishlaydigan endpointlarda limit — daqiqasiga 10 so'rov.
- Qabul qilish muddati — to'lovdan keyin **365 kun**.

**To'lov qaytarilsa (Payme):** sovg'a `REFUNDED` bo'ladi. Qabul qilingan bo'lsa, oluvchining sovg'a obunasi darhol to'xtaydi. Oluvchi sovg'adan keyin o'zi to'lagan va sovg'a tugashidan boshlangan obuna esa sovg'aning qolgan kunlariga **oldinga suriladi**: qaytarilgan kunlar unda qolib ketmaydi.
- `GET /gifts/:code` boshqa raqamga atalgan sovg'ada jo'natuvchi ismini va tabrikni ko'rsatmaydi (`null`).

**Tarix va hisobot:** `GET /payments/me` da sovg'a to'lovi `kind: SUBSCRIPTION`, sarlavha "Sovg'a: <tarif>", `validFrom`/`validTo` `null` (obuna xaridorga emas). Obuna filtri sovg'a to'lovlarini ham oladi. Tushum sovg'a xaridida (`paid_at` bo'yicha) hisoblanadi, oluvchi qatorida `amount: 0`. Admin dashboard'i (`revenue*`), obuna grafigi (`metric=subscriptions`, `amount`) va kampaniya hisobotlari (§3.31a, xaridor manbasi bo'yicha) sovg'a tushumini ham oladi. Qaytarilgan sovg'a hisobga kirmaydi.

### 3.32. Xaridlar tarixi va chek (B + C, P0)

**Dalillar:**
- `V2Purchases → Purchases.dc.html`: `"Joriy obuna · Silver 1 oy · 23 sentabr 2027 gacha · Boshqarish"`, filtr `"Barchasi | Obunalar | Kitoblar"`, oy guruhlari `"Sentabr 2026"`, elementlar `{ 'Silver · 1 oy obuna', '23.09.2026 · +30 kun', "29 999 so'm", "To'langan" }`, `{ "Habibimiz oramizda bo'lsalar", '12.09.2026 · E-kitob', '[NARX]' }`, `{ 'Gold · 1 oy obuna', '22.08.2026', "34 999 so'm", "O'tmadi" }`; chek: `Sana`, `Amal muddati 23.09 — 23.10.2026`, `To'lov usuli [Click / Payme / karta]`, `Tranzaksiya [ID]`, `Hisob Ali · +998 •• ••• •• ••`, `"Ulashish"`, `"Yordam"`.
- `V2Receipt`: `"Chek"`, `"To'langan"`, `"29 999 so'm"`, `"Tarif Silver · 1 oy"`, `"Sana 23 avgust 2027, 14:32"`, `"Amal qiladi 23 sentabr 2027 gacha"`, `"To'lov usuli Click"`, `"Tranzaksiya FN-270823-00418"`, `"Avtomatik yangilanish Yoqilgan"` (2026-11-05 dan **ko'rsatiladi**: `GET /subscriptions/me` da `autoRenew`), `"Jami 29 999 so'm"`, `"Ulashish"`, `"PDF"`, `"To'lov bo'yicha yordam"`.
- `V2PurchasesEmpty`: `"Hali xaridlar yo'q"`, `"Tariflarni ko'rish"`.

**Hozir (A):** `GET /purchases/me → [{ id, bookId, amount, status, paidAt }]` — faqat kitoblar, kitob embed yo'q (ilova N+1 so'rov qiladi), obuna to'lovlari yo'q. **Javob shakli o'zgarmasdan qoladi** — ilova kitobga kirish holatini shundan oladi (`book_access_cache.dart:47-61`).

**2026-11-02 o'zgarishi (mobil feedback #3):** ro'yxat `PENDING` yozuvlarni **qaytarmaydi**. Maydonlar va massiv shakli o'zgarmadi, kirish holatiga ta'siri yo'q (`PENDING` egalik bermaydi).

Sabab: har "To'lash" bosilishi yangi buyurtma yaratadi va **shunday bo'lishi kerak** — Payme `CreateTransaction` ni o'sha `order_id` uchun `CREATED` tranzaksiya bo'lsa rad etadi (`assertNoActiveTransaction`, muddatni tekshirmaydi), ya'ni buyurtmani qayta ishlatish tashlab ketilgan kassadan keyin to'lovni butunlay imkonsiz qilardi. Shuning uchun dublikat **yozuvlar** emas, ro'yxatning **ko'rinishi** tuzatildi: ilova xaridlar tarixini shu ro'yxatdan yig'adi va `FAILED` ni yashiradi, `PENDING` ni esa yashirmasdi (`MOBILE_V2.md` §146).

To'lov urinishining taqdiri `GET /payments/me` da ko'rinadi — u `payme_transactions` dan quriladi va muddati o'tgan `CREATED` ni `FAILED` qilib ko'rsatadi (`visibleWhere`). `GET /subscriptions/me` **o'zgarmadi**: u `PENDING` ni qaytaraveradi, chunki shartnoma uni e'lon qilgan va ilova xaridlar tarixida uni o'zi chiqarib tashlaydi (3.31).

**Yangi (C):**
```
GET /payments/me?type=all|subscription|book&page=1
→ { "items": [
  { "id": "pay-1", "kind": "SUBSCRIPTION", "title": { "uz": "Silver · 1 oy obuna" }, "amount": 29999, "currency": "UZS",
    "status": "PAID", "createdAt": "2026-09-23T14:32:00+05:00", "addedDays": 30, "planId": "plan-silver-1" },
  { "id": "pay-2", "kind": "BOOK", "title": { "uz": "Habibimiz oramizda bo'lsalar" }, "coverUrl": "…", "format": "EBOOK", "amount": 25000, "status": "PAID", "createdAt": "2026-09-12T…" },
  { "id": "pay-3", "kind": "SUBSCRIPTION", "title": { "uz": "Gold · 1 oy obuna" }, "amount": 34999, "status": "FAILED", "createdAt": "2026-08-22T…" } ],
  "meta": { … } }

GET /payments/pay-1
→ { …, "transactionId": "FN-270823-00418", "paymentMethod": "PAYME", "validFrom": "2026-09-23", "validTo": "2026-10-23",
    "account": { "fullName": "Ali", "phoneMasked": "+998 •• ••• •• ••" }, "promoCode": null, "discountAmount": 0, "total": 29999 }

GET /payments/pay-1/receipt.pdf   → application/pdf
```
- **`GET /payments/me` elementi (2026-10-19, xaridlar ekrani bilan moslandi):** obuna uchun `tier`, `periodDays`, `periodMonths`, `validFrom`, `validTo` (ilova sarlavhani tier+davrdan yasaydi: "Joriy obuna · Silver 1 oy … gacha", "+30 kun"); kitob uchun `bookId`, `formats[]` (`format` o'rniga — kitob ikki formatda bo'lishi mumkin, "E-kitob + Audio"); hammasida `paymentMethod: PAYME`. `amount` — **haqiqatda to'langan** summa (promokoddan keyin; ilova hozir tarifning bugungi narxini ko'rsatadi — narx o'zgarsa noto'g'ri); `originalAmount` va `discountAmount` alohida.
- Statuslar: `PENDING | PAID | FAILED | REFUNDED`, lekin ro'yxatda faqat `PAID | FAILED | REFUNDED`: tranzaksiyasiz `PENDING` (Payme sahifasi yopilgan) qaytarilmaydi, Payme muddati o'tsa `FAILED` ga o'tadi. Sovg'a/sovrin obunalari (`source ≠ PAYMENT`) bu ro'yxatda yo'q. Tranzaksiya raqami formati `FN-YYMMDD-NNNNN` (dizayndagi namuna). Avtomatik yangilash to'lovlari ham shu ro'yxatda (`source: PAYMENT`).
- "To'lov bo'yicha yordam" — `GET /settings` → `data.support` (**YANGI**, §6.3).

---

### 3.33. Profil, til, rejim, chiqish, hisobni o'chirish (A, P0)

- `V2Language`: `"O'zbekcha lotin | Ўзбекча кирилл | Русский | English"`, `"Kitoblar matni o'z tilida qoladi — faqat ilova menyulari o'zgaradi."` → `PATCH /users/me { language }` (A, `MOBILE_FLUTTER.md §4`).
- `V2Mode` — faqat ilova (lokal).
- `V2EditProfile`: `"To'liq ism"`, `"Telefon raqami · O'zgartirish"`, `"Bog'langan akkauntlar · Google · Ulangan"`, `"Hisobni o'chirish"` → `PATCH /users/me`, `/auth/link/*` (`lib/features/account_link/data/datasources/account_link_remote_datasource.dart:51-75`) — A + **`GET /users/me` ga `linkedAccounts` (B)**: `[{ provider: PHONE, identifier: "+998…" }, { provider: GOOGLE, email }, { provider: APPLE, email }]` — akkauntga bog'langan barcha kirish usullari (asosiy `authProvider` ham); ilova uni allaqachon o'qiydi (`user_model.dart:75-90`), bo'lmasa Google bog'langan telefon foydalanuvchisi ham "Ulanmagan" ko'radi. Bog'lashdan keyin `GET /users/me` yangi ro'yxatni qaytaradi; boshqa akkauntga tegishli usul → `409`. Qayta Google/Apple login'da `fullName` ustidan yozilmaydi. Ilova o'qiydigan `isReviewer` maydoni saqlanadi. Telefonni **almashtirish** — **qaror Q20:** mavjud account-link (telefon OTP) oqimi qayta ishlatiladi.
- `V2Logout` → `POST /auth/logout` (A). `V2Delete` → `DELETE /auth/account` (A) — **B qoidasi:** o'chirishda gamification ma'lumotlari, do'stliklar, reyting yozuvlari ham o'chiriladi/anonimlashtiriladi; ledger audit uchun anonim saqlanadi.
- `V2Profile`: `"Yordam"` → `GET /settings` → `data.support` (**YANGI**, §6.3); `"Falaq Nashr · v[X.Y.Z]"` — ilova.

### 3.33a. Qurilmalar soni to'ldi va "Mening qurilmalarim" (B + C, P0, 2026-12-12)

Taqdimot 3.3 (B9, mobil M12). Qaror 2026-12-12: bitta akkaunt — ko'pi bilan **2 qurilma**, eski va yangi foydalanuvchilarga birdek (`MAX_DEVICES_PER_ACCOUNT=2`).

**Login.** `POST /auth/otp/verify`, `/auth/google`, `/auth/apple` ga ixtiyoriy `onDeviceLimit` maydoni qo'shildi. Natija `deviceId` yuborilgan-yuborilmaganiga ham bog'liq:

| `onDeviceLimit` | `deviceId` | 3-qurilmada nima bo'ladi |
|---|---|---|
| yuborilmagan yoki `REPLACE_OLDEST` | har qanday | Eng eski qurilma jimgina chiqariladi (v1 xatti-harakati, eski ilovalar o'zgarmaydi) |
| `ASK` | yuborilgan | `409` qaytadi, hech narsa bekor qilinmaydi |
| `ASK` | yuborilmagan | `REPLACE_OLDEST` kabi |

`ASK` bo'lganda qaytadigan javob:

```
409 {
  "code": "DEVICE_LIMIT",
  "message": "Qurilmalar soni to'ldi. Davom etish uchun bitta qurilmadan chiqing.",
  "details": {
    "maxDevices": 2,
    "ticket": "…",                 // 5 daqiqa, bir martalik
    "ticketExpiresIn": 300,
    "devices": [
      { "sessionId": "uuid", "deviceId": "…", "platform": "IOS", "model": "iPhone 13",
        "lastSeenAt": "…", "signedInAt": "…" }
    ]
  }
}
```

- Foydalanuvchi oynani yopsa, hech narsa o'zgarmaydi.
- Shu qurilmadan qayta kirish limitga sanalmaydi.
- OTP qayta so'ralmaydi: login chipta bilan yakunlanadi.

```
POST /auth/device-limit/resolve  { "ticket": "…", "signOutSessionIds": ["uuid"] }
→ 200, login javobi bilan bir xil ({ user, tokens })
```

- Yetarli qurilma tanlanmasa (yoki shu orada boshqa qurilmadan kirilsa), yangi chipta bilan yana `409 DEVICE_LIMIT` qaytadi.
- Chipta eskirgan yoki ishlatilgan bo'lsa, `401` qaytadi. Ilova login ekraniga qaytaradi.
- Chiqarilgan qurilma keyingi refreshda `401 SESSION_REPLACED` oladi ("Akkauntingizga boshqa qurilmadan kirildi").

**Navbat va 503.** Bitta foydalanuvchining login, refresh, chiqish va qurilma chiqarish amallari Redis qulfi bilan navbatga qo'yiladi. Aks holda refresh chiqarishdan keyin yangi sessiya yozib, chiqarilgan qurilma qaytib kirardi. Qulf 10 soniyada olinmasa `503 auth.login_busy` qaytadi (amalda faqat server qayta ishga tushganda). Refresh'dagi 503 da ilova 1–2 soniyadan keyin qayta urinadi va foydalanuvchini **chiqarmaydi**. Login va resolve'dagi 503 da OTP kodi yoki chipta allaqachon ishlatilgan bo'ladi, shuning uchun ilova login boshiga qaytaradi. Bloklangan yoki o'chirilgan akkaunt refresh'da `401` oladi.

**"Mening qurilmalarim".**
- `GET /devices`: har elementga `current` (shu qurilma), `signedIn` (faol sessiyasi bor, limitga sanaladi) va `model` qo'shildi.
- Chiqarish: `DELETE /devices/:id` (o'zgarmagan).
- `POST /devices` ga ixtiyoriy `model` ("iPhone 13", 1–100 belgi) qo'shildi. Ilova uni yuborsa, ro'yxatda tushunarli nom chiqadi.

**Deployda:** migratsiya limitdan ortiq qurilmalarni chiqaradi (qurilma bo'yicha sanaladi), har akkauntda eng yangi 2 ta qurilma qoladi. 2026-12-12 holatiga prodda bunday akkaunt 3 ta.

### 3.34. Oflayn (B, P0)

`V2Offline`: `"Oflayn rejim"`, `"Internet aloqasi yo'q"`, `"Yuklab olingan kitoblaringiz ochiq"`, `"Yuklab olinganlar · 3"`, `"Yangi kitoblar internetga ulanganingizda ko'rinadi"`. `V2Online`: `"Internet qayta ulandi"`, `"O'qish taraqqiyoti sinxronlandi"`.
- Kontent/litsenziya (30 kun) — A (`MOBILE_FLUTTER.md §8`).
- Oflayn davrdagi faollik (`POST /activity/sessions/batch`, 4.6) va progress (`clientUpdatedAt`) — B/C. Oflayn o'qilgan daqiqalar ham yong'oq/seriyaga hisoblanadi (validatsiyadan keyin).

### 3.34a. Audioni oflayn tinglash — faqat obunada (B + C, P1, 2026-12-12)

Taqdimot 3.3 (backend B8, mobil M11). Bepul audiokitobni hamma **onlayn** tinglaydi, lekin **yuklab olish** — obuna imtiyozi.

- `POST /books/:id/content` ga ixtiyoriy `offline: true` (yuklab olish tugmasi bosilganda). Bepul kitobning audiosi so'ralsa va faol obuna bo'lmasa — `403`, `code: OFFLINE_REQUIRES_SUBSCRIPTION`. Ilova shunda "Obuna bilan oflayn tinglang" taklifini va obuna ekraniga o'tishni ko'rsatadi.
- Obuna **audioni qamrashi** kerak (faqat e-kitobli eski tarif yetmaydi). Oflayn litsenziya obuna tugashidan oshmaydi.
- Cheklanmaydi: sotib olingan kitob (pul to'langan; bepulga o'tkazilgan kitobning audio xaridori ham), obuna orqali ochilgan kitob, e-kitob.
- **Qaror serverda.** Oflayn huquqi bo'lmasa, `offline` yuborilmagan so'rovda ham kontent beriladi (onlayn tinglash), lekin `expiresAt` **qisqa** — signed URL muddati (`urlExpiresIn`, standart 1 soat), 30 kun emas. Ilova muddat tugagach avvalgidek qayta `POST .../content` chaqiradi. Eski (v1) ilovalarda bepul audio oflayn **30 kun saqlanmay qoladi** — bu qarorning maqsadi; javob shakli o'zgarmagan.
- Ilova tugmani oldindan ham yashirishi mumkin: `accessType: FREE` + audio + audioni qamraydigan faol obuna yo'q → yuklab olish o'rniga taklif.
- Ilova `offline` ni faqat backend deploy qilingandan keyin yuboradi (aks holda `400` — noma'lum maydon).

### 3.35. Pleyer va reader sozlamalari (faqat ilova)

`V2Player → Player.dc.html`, `V2Chapters → PlayerSheets.dc.html` (`"9 bob · 1 soat 49 daq"`, `"Barchasini yuklash"`), `V2Speed` (`0.75×…2×`, *"Tezlik har bir kitob uchun alohida eslab qolinadi"*), `V2Timer` (`O'chiq, 5, 15, 30, 45 daqiqa, 1 soat, Bob oxirigacha`), `V2ReaderSettings` (mavzular `Oq/Sepiya/Kulrang/Tun`, shrift `Tinos/Arimo`, o'lcham, qator oralig'i, `Sahifa | Lenta`). Kontent — `POST /books/:id/content` `chapters[]` (A). Backend o'zgarishi shart emas. Tinglash daqiqalari faollik sessiyasi orqali yuboriladi (4-bo'lim).

---

## 4. Hodisaga asoslangan dizayn (event-driven)

### 4.1. Umumiy oqim

```
Ilova (reader/pleyer)                         Server
  │ POST /activity/sessions  ───────────────▶  sessiya yaratadi (clientSessionId bo'yicha idempotent)
  │ har 30–60 s: POST …/heartbeat ──────────▶  validatsiya → daily_activity yangilanadi
  │                                            → qoidalar dvigateli (yong'oq, maqsad, seriya, nishon, daraja, sovg'a)
  │ ◀──────── { today, acornsEarned, celebrations[] }
  │ yopilganda: POST …/end ─────────────────▶  yakuniy hisob, BOOK_FINISHED / CHAPTER_FINISHED
  │ ◀──────── { sessionSummary, celebrations[] }
  │ oflayn: lokal navbat → POST /activity/sessions/batch (ulanganda)
```

- Mavjud `PUT /books/:id/progress` (30–60 s) saqlanadi; **Tavsiya:** heartbeat progressni ham olib, serverda progressni yangilasin — bitta so'rov (eski endpoint orqaga moslik uchun qoladi).
- Barcha hisob-kitob **serverda**; ilova yuborgan `acorns`, `minutes`, `goalReached` kabi qiymatlar **qabul qilinmaydi**.

### 4.2. Endpointlar

```
POST /activity/sessions
{ "clientSessionId": "6b1e…", "bookId": "…", "editionId": "…", "format": "EBOOK", "deviceId": "…",
  "startedAt": "2026-10-14T20:30:00+05:00", "startPosition": { "percent": 21.0, "chapterIndex": 2 } }
→ { "sessionId": "s-1", "today": { "minutes": 12, "goalMinutes": 20 } }

POST /activity/sessions/s-1/heartbeat
{ "seq": 4, "sentAt": "2026-10-14T20:34:00+05:00",
  "interval": { "from": "2026-10-14T20:33:00+05:00", "to": "2026-10-14T20:34:00+05:00" },
  "ebook": { "pageTurns": [ "2026-10-14T20:33:05+05:00", "2026-10-14T20:33:41+05:00", "2026-10-14T20:33:58+05:00" ], "percent": 21.4, "chapterIndex": 2, "printPage": 55 },
  "audio": null,
  "app": { "foreground": true, "screenOn": true } }
→ { "acceptedSeconds": 60, "today": { "minutes": 13, "goalMinutes": 20, "goalReached": false },
    "session": { "minutes": 4, "pages": 3, "acornsEarned": 1 }, "streak": { "current": 7 },
    "acornsEarned": 1, "acornsTotal": 1241, "celebrations": [] }

(audio uchun) "audio": { "playingSeconds": 60, "positionSeconds": 552, "chapterIndex": 2, "playbackRate": 1.25 }

POST /activity/sessions/s-1/end
{ "endedAt": "2026-10-14T20:48:00+05:00", "endPosition": { "percent": 23.9, "chapterIndex": 3, "printPage": 63 },
  "chaptersCompleted": [2] }
→ {
  "summary": { "minutes": 18, "pages": 9, "acornsEarned": 5, "chapterTitle": "3-bob" },
  "today": { "minutes": 18, "goalMinutes": 20, "goalReached": false, "remainingMinutes": 2 },
  "streak": { "current": 7 },
  "celebrations": []
}

POST /activity/sessions/batch          (oflayn yig'ilganlar)
{ "sessions": [ { "clientSessionId": "…", "bookId": "…", "format": "AUDIO", "startedAt": "…", "endedAt": "…",
                  "heartbeats": [ … ], "end": { … } } ] }
→ { "results": [ { "clientSessionId": "…", "status": "ACCEPTED", "acceptedSeconds": 1140 } ], "celebrations": [ … ] }
```
~~`V2ReaderEnd` aynan `end` javobidan to'ldiriladi.~~ Maqsad bajarilgan bo'lsa, `celebrations` ichida `GOAL_REACHED` (`V2Celebration`) keladi.

**Sessiya va ekranlar (2026-10-19, ilova oqimi bilan aniqlashtirildi):**
- **Heartbeat javobida sessiya yig'indisi:** `"session": { "minutes", "pages", "acornsEarned" }` (shu sessiya bo'yicha jami) va `"streak": { "current" }`. **V2ReaderEnd** (`"18 / 20 daqiqa"`, `"+5 yong'oq"`, `"9 bet"`, `"7 kun"`) sessiya **TUGAMASDAN** ko'rsatiladi (orqaga bosilganda; foydalanuvchi "O'qishni davom ettirish" ni tanlashi mumkin — `ebook_reader_page.dart:344-377`). Ilova sheet'dan oldin navbatdan tashqari heartbeat yuboradi va sheet'ni shu javobdan to'ldiradi. Bu heartbeat rate-limit'ga (§4.4, 1/20 s) tushsa ham rad etilmaydi: server `acceptedSeconds: 0` bilan joriy yig'indini qaytaradi. Oflaynda javob bo'lmasa — oyna lokal daqiqa va sahifa bilan, yong'oq qatorisiz.
- **`end`** faqat reader/pleyer yopilganda chaqiriladi. `end` dan keyin shu `sessionId` ga kelgan heartbeat `409 SESSION_ENDED` oladi — ilova yangi `clientSessionId` bilan yangi sessiya ochadi. `today`/`streak` kun bo'yicha hisoblangani uchun keyingi oynada ham to'g'ri chiqadi.
- **`BOOK_FINISHED` vaqti:** e-kitob oxirgi betiga yetganda (yoki audio oxirgi bob tugaganda) ilova navbatdan tashqari heartbeat yuboradi. Server `BOOK_FINISHED` ni 95% (`thresholdPercent`) ni kesib o'tgan heartbeat yoki `PUT /books/:id/progress` javobidagi `celebrations[]` da qaytaradi — `end` kutilmaydi (V2RateBook oxirgi sahifada darhol ochiladi). Ilova V2RateBook'ni shu payload bilan (`acorns`, `finishedThisYearIndex`, `pages`, `days`, `nextBook`) ochadi va darhol `POST /me/celebrations/ack` qiladi. Ack qilingan celebration `end` javobida ham, `GET /me/celebrations` da ham qayta kelmaydi. Qayta o'qishda `acorns: 0`. Oflaynda ilova RateBook'ni lokal 95% bo'yicha, yong'oq qatorisiz ochadi; keyin kelgan shu `bookId` li `BOOK_FINISHED` ko'rsatilmasdan ack qilinadi.
- **Sessiyani yopish (timeout):** ilova `end` ni ishonchli yubora olmaydi (surib o'chirishda `exit(0)`, `dispose` dagi so'rov javobsiz). `end` kelmasa, server oxirgi qabul qilingan heartbeat'dan `sessionIdleTimeoutSec` (standart 300 s; `antiCheat` kalitida — faqat server) o'tgach sessiyani o'zi yopadi (`endedAt` = oxirgi heartbeat `interval.to`, `closedBy: TIMEOUT`) va yakuniy qoidalarni (`CHAPTER_FINISHED`, `BOOK_FINISHED`) shu paytda bajaradi; natija `GET /me/celebrations` orqali keladi. `chaptersCompleted` faqat `end` bilan keladi, shuning uchun bob tugashini server heartbeat'lardagi `chapterIndex` va pozitsiya (EBOOK `percent`, AUDIO `positionSeconds`) o'zgarishidan ham aniqlaydi (§4.4 qoplash qoidasi bilan). Kechikib kelgan `end` yoki `batch` `clientSessionId` bo'yicha idempotent: allaqachon hisoblangan vaqt va yong'oq qayta berilmaydi. Audio sessiyasi sahifaga emas, **pleyerga** bog'liq: sahifa yopilib, fonda ijro davom etsa ham heartbeat yuboriladi.
- **`pageTurns[]`** — to'liq ISO-8601 vaqt (`2026-10-14T20:33:05+05:00`) yoki `interval.from` dan boshlab millisekund siljishlar (`[5000, 41000, 58000]`); faqat `HH:mm:ss` ishlatilmaydi (03:00 chegarasi, yarim tun va bir necha kun o'tib yuborilgan oflayn batch'da noto'g'ri kunga tushadi). Har qiymat `interval` ichida bo'lishi shart.

### 4.3. Qoidalar dvigateli (har qabul qilingan interval uchun)

1. `dayKey` hisoblanadi (3.4/1). Agar kun yangi bo'lsa — kecha yopiladi (muzlatgich/seriya).
2. `daily_activity.validSeconds += acceptedSeconds`; har to'liq yangi daqiqa uchun `ACTIVE_MINUTE +1` (kunlik `≤ 60`).
3. `validMinutes ≥ goalMinutes` birinchi marta → `DAILY_GOAL +10`, seriya +1, `GOAL_REACHED`; seriya % 7 == 0 → `STREAK_7 +30` (+ seriya sovg'a qutisi, agar konfiguratsiyada bo'lsa).
4. `end` / `chaptersCompleted` (yoki timeout'da heartbeat'lardan aniqlangan, 4.2) → har yangi tugagan bob uchun `CHAPTER_FINISHED +5` (`idempotencyKey = CH:{userId}:{editionId}:{chapterIndex}` — bir bob bir marta; `chapterIndex` 0 dan, 3.18). Tekshiruv — quyidagi "Bob/kitob tugatish validatsiyasi".
5. Edition progress ≥ `earnRules[BOOK_FINISHED].params.thresholdPercent` (standart **95**, Q3; `bookFinishedPercent` nomi ishlatilmaydi) birinchi marta → `BOOK_FINISHED +50` (`BOOK:{userId}:{bookId}` — formatlardan qat'i nazar bir marta), marafon hisobchisi +1, `BOOK_FINISHED` celebration. **Q18:** `BOOK_FINISHED` faqat v2 sessiyasida chegara **kesib o'tilganda** beriladi (`startPercent < threshold ≤ endPercent`). Launch paytida progressi allaqachon ≥ threshold bo'lgan (user, book) juftliklari uchun bir martalik migratsiya `BOOK:{userId}:{bookId}` kalitini 0 miqdorli `MIGRATED` yozuv bilan band qiladi — yong'oq, marafon, nishon, celebration yo'q. AUDIO uchun foiz server hisoblaganidir (3.18).
6. Nishon shartlari tekshiriladi → `BADGE_UNLOCKED` (+ `rewardAcorns`).
7. `acornsTotal` yangilanadi → daraja (`LEVEL_UP`), sovg'alar yo'li (`REWARD_UNLOCKED`/`GIFT_READY`).
8. Reyting ballari (Redis) yangilanadi (`countsForLeaderboard`).
9. Taklif: agar foydalanuvchi taklif bilan kelgan va jami valid daqiqasi ≥ 10 → taklif qiluvchiga `INVITE +50`.
10. Celebration'lar yoziladi va javobga qo'shiladi; tegishli push'lar navbatga qo'yiladi (4.7).

Hammasi bitta DB tranzaksiyasida (yoki outbox pattern bilan) — qisman yozilish bo'lmasin (**Tavsiya**).

**Bob/kitob tugatish validatsiyasi (2026-10-19; §4.1 "ilova qiymatlari qabul qilinmaydi" tamoyiliga moslash):**
- `chaptersCompleted` — faqat **maslahat**. Server bobni tugagan deb faqat shu bob oralig'i (EBOOK — `editions[].toc[]` dagi qo'shni `percent`lar oralig'i; AUDIO — bob davomiyligi) qabul qilingan intervallar bilan kamida `minChapterCoverage` (standart 0.5) qoplangandagina hisoblaydi.
- `BOOK_FINISHED` uchun ikki shart: percent ≥ `thresholdPercent` **VA** shu kitob bo'yicha jami qabul qilingan vaqt ≥ `minFinishShare` (standart 0.3) × kutilgan vaqt.

  **`minFinishShare` 0.3 da qoladi (2026-11-05 qarori).** Mobil feedback #26
  70–80% tavsiya qilgan, lekin o'lchov `max(bet × secondsPerPage, audio
  davomiyligi)` ga nisbatan olinadi — ya'ni audio nashri uzun bo'lgan
  kitobda e-kitob o'quvchisi uchun chegara ko'tariladi. Stagingdagi haqiqiy
  kitoblarda o'lchandi:

  | Kitob | bet × 72s | Audio | O'lchov | 0.3 kerak | 0.7 kerak |
  |---|---|---|---|---|---|
  | Mehrobdan chayon | 5.6h | 15h | 15h | 4.5h | **10.5h** |
  | O'tkan kunlar | 7.4h | 18h | 18h | 5.4h | **12.6h** |
  | Dunyoning ishlari | 3.2h | 8h | 8h | 2.4h | **5.6h** |

  0.7 da e-kitobni **to'liq o'qigan** odam ham mukofot olmaydi (280 betni
  oxirigacha o'qish ~5.6 soat, talab 10.5 soat) — ya'ni 1-bo'limdagi
  birinchi blocker qaytib kelardi. Bob sakrash hujumi 0.3 da ham
  bloklangan (`chapter-skip.spec.ts`).

  **Ochiq kamchilik — chegara emas, o'lchov.** Audio e-kitob taxminidan
  ancha uzun bo'lgan kitoblarda 0.3 ham tig'iz: "Mehrobdan chayon" uchun
  4.5 soat talab, to'liq o'qish 5.6 soat, ya'ni 72s/bet dan tezroq
  o'qiydigan odam rad etiladi. Yechim: admin `ebookReadingMinutes` ni
  to'ldirishi (u birinchi o'rinda olinadi) yoki `content.processor` EPUB
  belgilar sonini yozishi (§4.3 asl g'oyasi — `charsPerMinute`).

  Kutilgan vaqt **kitobga** tegishli va sessiya formatiga **bog'liq emas** — chunki sarflangan vaqt ham ikkala formatdan qo'shib hisoblanadi (`BOOK:{userId}:{bookId}`, formatdan qat'i nazar bir marta). Aks holda bir xil iste'mol turli o'lchov bilan baholanib, foydalanuvchi arzon formatni tanlab oxirgi heartbeat'ni o'sha yerdan yuborardi. Manba — `expected-reading-time.ts`:
  1. `estimatedReadingMinutes` (admin qiymati) — bo'lsa, faqat o'sha;
  2. bo'lmasa `max(pageCount × ebookSecondsPerPage, audio durationSeconds)` — mavjud bo'lganlaridan **qattiqrog'i**;
  3. ikkalasi ham bo'sh — tugatish **tasdiqlanmaydi** (jurnalda WARN).

  `ebookSecondsPerPage` standarti 72 s = §3.18 dagi 1.2 daqiqa. `max` tanlangani: `percent` ni ilova yuboradi, ya'ni vaqt ulushi serverdagi yagona himoya; qolaversa audio nashri butun kitobni qoplashi kafolatlanmagan (24 soniyalik namuna yolg'iz o'lchov bo'lsa, 100 betli kitobni 7 soniyada "tugatish" mumkin edi).
- `PUT /progress` yoki heartbeat'dagi keskin foiz sakrashi (masalan 5 → 100) faqat resume uchun saqlanadi — yong'oq, reyting ochkosi, marafon va nishon bermaydi (sharh sharti o'zgarmaydi).
- Parametrlar (`minChapterCoverage`, `minFinishShare`, `ebookSecondsPerPage`, `sessionIdleTimeoutSec`) — serverdagi `antiCheat` kalitida, ilovaga chiqmaydi. `charsPerMinute` **bekor qilindi**: loyihada matn uzunligi hech qayerda saqlanmaydi, shuning uchun sozlama o'qilmas edi va uning o'rnini `ebookSecondsPerPage` oldi.

### 4.4. Anti-cheat va validatsiya (dizayn + Tavsiya)

| Qoida | Manba |
|---|---|
| E-kitob daqiqasi faqat oxirgi **3 daqiqa** ichida sahifa o'tishi bo'lsa hisoblanadi | `Gamification.dc.html` (dizayn) |
| **6 soniyadan** tez varaqlangan sahifalar hisoblanmaydi (na daqiqa, na sahifa) | `Gamification.dc.html` (dizayn) |
| Audio daqiqasi faqat haqiqatan ijro etilganda (`playingSeconds`) | `Gamification.dc.html` (dizayn) |
| Fonda ochiq qolgan kitob hisoblanmaydi (`foreground=false` → e-kitob 0) | `V2LeaderPrizes` (dizayn) |
| `acceptedSeconds ≤ interval davomiyligi`; intervallar bir-birini qoplasa (bir nechta qurilma/sessiya) — **bir marta** hisoblanadi | Tavsiya |
| Audio `playbackRate` > 2.0 yoki bir vaqtda e-kitob+audio — vaqt ikki marta hisoblanmaydi | Tavsiya |
| `startedAt/sentAt` kelajakda (> server vaqti + 5 daq) → rad; 30 kundan eski (litsenziya muddati) → rad | Tavsiya |
| Kunlik umumiy daqiqa chegarasi (masalan 16 soat) va g'ayritabiiy patternlar (24/7, juda tekis intervallar) → `flagged`, reytingdan vaqtincha chiqarish, admin ko'rib chiqadi | Tavsiya |
| Faqat ruxsatli kitob (`FREE`, sotib olingan yoki obuna) uchun sessiya; preview sessiyasi **hisoblanmaydi** (Q16) | Qaror |
| Heartbeat rate limit (masalan 1/20 s per session), `seq` monoton; V2ReaderEnd oldidan navbatdan tashqari heartbeat rad etilmaydi (`acceptedSeconds: 0`, 4.2) | Tavsiya |
| Bob tugashi — interval qoplami bilan, kitob tugashi — vaqt ulushi bilan (4.3 "Bob/kitob tugatish validatsiyasi") | Tavsiya (2026-10-19) |

### 4.5. Idempotentlik

- `clientSessionId` (UUID, ilova yaratadi) — `(userId, clientSessionId)` unique.
- Heartbeat `seq` — takror kelgan `seq` e'tiborsiz qoldiriladi (javob avvalgidek qaytadi).
- Ledger `idempotencyKey` unique (3.5).
- `open/activate/claim` va to'lov so'rovlari — `Idempotency-Key` header (**Tavsiya**).

### 4.6. Oflayn va kechikkan hodisalar

- Ilova oflaynda heartbeat'larni lokal navbatga yozadi; ulanganda `batch` bilan yuboradi (`V2Online: "O'qish taraqqiyoti sinxronlandi"`).
- Server hodisani `occurredAt` (mijoz vaqti) bo'yicha **o'sha** `dayKey` ga yozadi, lekin vaqt validatsiyasidan o'tkazadi (4.4).
- Kechikkan ma'lumot o'tgan kunni bajarilgan qilsa va u `lateEventStreakWindowHours` ichida bo'lsa — seriya qayta hisoblanadi (ishlatilgan muzlatgich qaytariladi). Undan eski bo'lsa — faqat statistika va yong'oq, seriya o'zgarmaydi.
- Reyting davri yopilib, g'oliblar tasdiqlangan bo'lsa, kechikkan ballar yopilgan davrga qo'shilmaydi.

### 4.7. Push bildirishnomalar (gamification tomonidan)

| Hodisa | Push turi (`type`) | Matn namunasi (dizayndan) | Shart |
|---|---|---|---|
| Kunlik eslatma | `REMINDER` | `"Kunlik maqsadga 8 daqiqa qoldi"` / `"Binafsha shu'lasi 1 — 4-bobdan davom eting"` | `reminderTime` da, maqsad bajarilmagan, kuniga 1 marta |
| Sovg'a qutisi | `ACHIEVEMENT` | `"Sovg'a qutisi tayyor!"` / `"7 kunlik seriya uchun sovg'angizni oching"` | `GIFT_READY` |
| Daraja/nishon | `ACHIEVEMENT` | `V2LevelUp`/`V2Badge` sarlavhalari | faqat ilova yopiq bo'lsa (**Tavsiya**; ochiq bo'lsa modal yetarli) |
| Reyting g'olibi | `ACHIEVEMENT` | `"Oy g'olibi — siz!"` | admin tasdiqlagach |
| Do'st taklifi bajarildi | `ACHIEVEMENT` | (**Tavsiya**) `"Jasur qo'shildi — +50 yong'oq"` | `INVITE_QUALIFIED` |
| Obuna tugashi | `SUBSCRIPTION_EXPIRY` | `"Tugashidan 3 kun oldin"` | `expiresAt − N kun` |

Barcha push'lar `notifications/preferences` (`enabled`, `disabledTypes`) va `users.language` ni hurmat qiladi; "quiet by default" — gamification push'lari kuniga ko'pi bilan 1–2 ta (**Tavsiya**, chegara admin'da — `notificationTemplates.limits`, faqat server).

**Push (FCM) formati (2026-10-19, ilova kodi bilan):**
- `notification: { title, body }` — **majburiy** (foydalanuvchi tilida); faqat `data` li xabar ilovada ko'rinmaydi (background handler faqat log yozadi).
- `data` (hamma qiymat satr): `notificationId`, `type`, `refId` (kitob id — bosilganda kitob sahifasi ochiladi), `deep_link` (masalan `falaq://book/<id>`; ilova hozir faqat `/book/<id>` ko'rinishini taniydi — `url|link|route|path|deep_link` kalitlaridan; boshqa manzillar keyingi versiyada), ilova yangilanishi uchun `action: update`. Kitobga bog'liq bo'lmagan turlarda `refId` yuborilmaydi.

**Yetkazish qoidalari (dublikat push'larga qarshi):**
- Har push foydalanuvchining **noyob `fcmToken`lari** bo'yicha yuboriladi (`DISTINCT fcm_token … WHERE user_id = :id`). `POST /devices` da shu token boshqa qatorlardan tozalanadi; FCM `UNREGISTERED` → token o'chiriladi; `POST /auth/logout` va `DELETE /auth/account` shu qurilma tokenini bo'shatadi (`PUSH-DUPLICATE-FIX.md` §5.1–5.4).
- Kunlik limitlar (eslatma ≤ 1, gamification ≤ 2) **foydalanuvchi** bo'yicha hisoblanadi, qurilma yozuvi bo'yicha emas.
- FCM `all` topic'i (ilova har o'rnatishda obuna bo'ladi) faqat `SYSTEM` (ilova yangilanishi) uchun; preferences'ga bo'ysunadigan turlar (`NEW_BOOK`, `PROMO`, `REMINDER`, `ACHIEVEMENT`, …) topic orqali yuborilmaydi.

### 4.8. Ma'lumotlar modeli (jadval ro'yxati)

| Jadval | Asosiy maydonlar |
|---|---|
| `user_gamification` | `userId PK, acornsTotal, levelNumber, streakCurrent, streakBest, streakLastDayKey, freezesAvailable, goalMinutes, pendingGoalMinutes, pendingGoalFrom, reminderEnabled, reminderTime, leaderboardVisibility, leaderboardBanned, region, avatarId, frameId, updatedAt` |
| `activity_sessions` | `id, userId, clientSessionId, bookId, editionId, format, deviceId, startedAt, endedAt, rawSeconds, acceptedSeconds, pagesValid, startPercent, endPercent, flags[], createdAt` |
| `activity_heartbeats` (ixtiyoriy, 30 kun saqlanadi) | `sessionId, seq, from, to, payload jsonb, acceptedSeconds` |
| `daily_activity` | `userId, dayKey (PK juft), readingSeconds, listeningSeconds, validMinutes, pages, goalMinutesSnapshot, goalMet, frozen, acorns, firstGoalAt` |
| `acorn_ledger` | 3.5 |
| ~~`level_defs`, `badge_defs`, `reward_defs`, `gift_box_defs`, `avatar_defs`, `frame_defs`~~ | **alohida `*_defs` jadvallari yo'q (2026-10-19):** ta'riflar settings kalit hujjatlarida (`levels`, `badges`, `rewards`, `giftBoxes`, `avatars` (+ ramkalar), `earnRules`, …; 3.1). Server ularni keshlaydi va `PUT /admin/settings/:key` dan keyin yangilaydi |
| `user_badges` | `userId, badgeCode, progressCurrent, unlockedAt, source` |
| `user_rewards` (inventar) | `id, userId, rewardCode, type, status, payload, expiresAt, openedAt, activatedAt, claimedAt, shipping jsonb` (`rewardCode` — avvalgi `rewardId` o'rniga; quti uchun `boxCode`) |
| `celebrations` | 3.10 |
| `friendships`, `invites` | `userId, friendId, source, createdAt` / `code, inviterId, inviteeId, status, qualifiedAt, rewardedAt` |
| `leaderboard_snapshots`, `leaderboard_awards` | `scope, periodKey, userId, rank, points, firstReachedAt` / `id, userId, scope, periodKey, rank, rewards jsonb, status, reviewedBy, shipping` |
| `yearly_challenges` | `userId, year, targetBooks, finishedBooks, completedAt` |
| `highlights` | 3.26 |
| `author_follows`, `review_helpful_votes`, `book_requests`, `promo_codes`, `promo_redemptions`, `payments` | tegishli bo'limlar |

**Ta'rifga bog'lanish:** foydalanuvchi yozuvlari ta'rifga barqaror `code` orqali bog'lanadi (FK emas): `acorn_ledger.ruleCode`, `user_badges.badgeCode`, `user_rewards.rewardCode` / `boxCode`, `user_gamification.avatarId`/`frameId` — avatar/ramka `code` i, `celebrations.payload.*.code`. Shu sabab kodlar o'zgarmaydi va o'chirilmaydi (`isActive=false`); server PUT'da buni tekshiradi (`ADMIN_PANEL.md §1`). Ledger va inventarda `title` snapshot saqlash — Tavsiya.

---

## 5. Qabul qilingan qarorlar

**Tamoyil (mahsulot egasi, 2026-10-14):** dizayn hozirgi backend bilan to'qnashsa — **dizayn backendga moslashtiriladi**; dizaynning o'zida ziddiyat bo'lsa — yakuniy dizayn (canvas 2-sahifa, `V2*`) ustun. Barcha raqamli qiymatlar admin'da o'zgaradi — quyidagilar faqat **boshlang'ich qiymatlar**.

| # | Savol | Qaror |
|---|---|---|
| Q1 | Donishmand chegarasi, oltin ramka | **3 000** yong'oq (`V2LevelUp`, yakuniy dizayn). Darajalar: Havaskor 0 · Kitobxon 300 · Bilimdon 1 500 · Donishmand 3 000 · Alloma 15 000. Oltin ramka — **Bilimdon** darajasida. |
| Q2 | Nishon nomi va sharti | **"Tungi kitobxon"**; 5 alohida kecha (22:00–03:00, kamida 1 hisoblangan sessiya). |
| Q3 | "Kitob tugatildi" chegarasi | **≥ 95%** — hozirgi backend sharh sharti bilan bir xil. Backend o'zgarmaydi. |
| Q4 | Reyting ochkosi | **Faqat faollik:** o'qish/tinglash daqiqalari, bob/kitob tugatish, kunlik maqsad, seriya mukofotlari. **Kirmaydi:** sharh, iqtibos, taklif (+50), nishon bonusi, sovg'a/sovrin, obuna/xarid bonusi, admin tuzatishlari. Har bir yong'oq qoidasida `countsForLeaderboard` admin'da o'zgaradi. |
| Q5 | Haftalik reyting chegarasi, ism yashirish | Davrlar **dushanba 03:00 (Asia/Tashkent)** da almashadi (seriya kuni bilan bir xil). Ism yashirish faqat **global** reytingda; do'stlar bir-birini ismi bilan ko'radi. |
| Q6 | Region | Profilda **ixtiyoriy "Viloyat"** maydoni (ro'yxat admin'da). Bo'sh bo'lsa reytingda region ko'rsatilmaydi. **Hal qilindi (2026-10-29):** `regions` kaliti yozildi → `app-config.regions`; kod **ISO 3166-2:UZ**, 14 ta hudud, nom ko'p tilli. Panel va ilova faqat kodni yuboradi (`shipping.regionCode`, `PATCH /users/me { regionCode }`); yetkazib berish yozuvida nom snapshot bo'ladi, qolgan javoblarda joriy nom. |
| Q7 | Do'st qo'shish | v2 da **faqat taklif havolasi/kodi** orqali. Kontakt, QR, qidiruv — yo'q. |
| Q8 | Muzlatgich limiti, 7 kunlik quti | Max 2 — **barcha manbalarga** (sovg'adan kelganiga ham) tegishli. 7 kunlik seriya qutisi **har 7 kunda** takrorlanadi (7, 14, 21…); 30 va 100 kunlik — bir seriyada bir marta. |
| Q9 | Sovg'a qutisi tarkibi | **Og'irlikli tasodifiy pool**, admin'da sozlanadi; boshlang'ich pool dizayndagi sovg'alardan. |
| Q10 | Yillik marafon maqsadi | Hammaga bir xil, **24 kitob**; admin o'zgartiradi. Foydalanuvchi tanlamaydi. |
| Q11 | Gold 3 oy narxi, upgrade | Narxlar **backenddan** (`GET /subscriptions/plans`), ilovada hech bir narx yozilmaydi. Shu tarif uzaytirilsa — kunlar qo'shiladi; Silver→Gold — darhol, qolgan Silver kunlari pul qiymati bo'yicha Gold kunlariga aylanadi. Gold→Silver — **Ochiq savol (egasi hal qiladi)** (`SCHEDULED` yoki `409 DOWNGRADE_NOT_ALLOWED`, §3.30); qaror kelguncha backend standarti — `409 DOWNGRADE_NOT_ALLOWED`. |
| Q12 | To'lov provayderi | **Faqat Payme** (hozircha). Octobank keyin qo'shilishi mumkin — provayder qatlami kengaytiriladigan. Click, Uzcard/Humo yo'q. IAP v2 da yo'q. **Avto-yangilash bo'yicha qaror 2026-11-05 da o'zgardi: u endi bor** (Payme Subscribe API) — §3.30–§3.32. |
| Q13 | Obuna kitobini alohida sotish | **Yo'q** — hozirgi backendga moslashamiz (`accessType` bitta). `V2BookLocked` da faqat "Gold'ga o'tish". |
| Q14 | Audio↔matn sinxron | v2 da **bob darajasida** (bob ↔ bob). Aniqroq moslik keyingi versiyada. |
| Q15 | Avatar | Ikkalasi: maskot avatarlar (darajada ochiladi) **va** o'z rasmini yuklash (mavjud endpoint). |
| Q16 | Preview o'qish | Yong'oq va seriyaga **hisoblanmaydi**. |
| Q17 | Wrapped | Rasmni **ilova** chizadi (server faqat statistikani beradi). Ochilish oynasi admin'da (standart: 20-dekabr — 31-yanvar). |
| Q18 | Mavjud foydalanuvchilar (backfill) | **Yo'q** — hamma noldan boshlaydi. Tarixiy progressdan yong'oq/nishon berilmaydi. **Aniqlik (2026-10-19):** noldan boshlanadi — yong'oq, daraja, nishonlar, seriya, `totals.*`, marafon, reytinglar, Wrapped — `gamification.startDate` (launch sanasi) dan. Kutubxonadagi "Tugatilgan" tab va "Mening javonim" — mavjud progressdan (tarixiy). `BOOK_FINISHED` faqat chegara kesib o'tilganda (4.3 #5, `MIGRATED` yozuv). **Ochiq savol (egasi hal qiladi):** 2026 marafoni va "Yil kitobxoni 2026" launchdan (oktabr oxiri) hisoblanadimi yoki 2027 dan yoqiladimi. Bu hujjatning tavsiyasi — qaror kelguncha `featureFlags.gamification.yearlyChallenge` va yillik reyting (`leaderboards.types[]` dagi `period: YEAR` yozuvlarining `isEnabled`) `false`; **lekin** `ADMIN_PANEL.md §2.1` va §2.14 seed'lari hozir ularni `true` qilib qo'ygan. Ikkalasi qarama-qarshi — qiymatni egasi tanlaydi. Backend qiymatni hard-code qilmaydi, faqat shu flag/`isEnabled` ni o'qiydi. |
| Q19 | Kitob teglari | Mavjud **kategoriyalar** ishlatiladi, yangi teg tizimi yo'q. |
| Q20 | Telefon raqamini almashtirish | Mavjud **account-link** (telefon OTP) oqimi qayta ishlatiladi. |

---

## 6. Ilova yozilgandan keyin aniqlangan talablar (2026-10-15)

> v2 ekranlari yozilib, har bir tugma/mantiq tekshirilgandan keyin (QA) aniqlangan ro'yxat. **"Ilova hozir nima qiladi"** — vaqtinchalik yechim. Ilova **allaqachon o'qiydigan** maydon u chaqirayotgan endpoint javobiga qo'shilsa — ilova o'zi ishlatadi; **yangi endpoint, yangi query-parametr yoki ilova hali o'qimaydigan maydon** — ilova yangilanishini talab qiladi ("Ilova tayyormi" ustuni). Backend noma'lum query parametrlarni 400 ("… ruxsat etilmagan maydon") bilan rad etadi — avval backend deploy qilinadi, keyin ilova parametrni yuboradi. "Hujjatda" — shu hujjatdagi bo'lim; **YANGI** — avval yo'q edi.

### 6.1. Ertaga birinchi navbatda (P0 — v2 chiqishi uchun)

| # | Nima kerak | Endpoint / maydon | Ilova hozir nima qiladi | Ilova tayyormi | Hujjatda |
|---|---|---|---|---|---|
| 1 | **Yordam sahifasi ma'lumotlari** (telefon, email, Telegram, Instagram, sayt, ish vaqti, FAQ) | `GET /api/v1/settings` javobiga `data.support` bloki (6.3); saqlash — settings kaliti `support` | `GET /settings` har ochilishda va fondan qaytishda so'raladi, oxirgi muvaffaqiyatli javob qurilmada keshlanadi; **statik zaxira yo'q**; `support` bo'lmasa `contacts` dagi telefon/havolalar ko'rsatiladi | **ha** | **YANGI**, §6.3 |
| 2 | **Tariflarda `tier`** (SILVER/GOLD), `badge` (`oldPrice`, `discountPercent` — allaqachon bor) | `GET /subscriptions/plans` | Tier `formats` dan (AUDIO → Gold), davr `periodDays` dan; nishonni o'zi hisoblaydi | `oldPrice`, `discountPercent` — ha; `tier`, `badge` — **yo'q** | §3.30 |
| 3 | **Payme**: to'lov holati, `FAILED`, tranzaksiya ID, usul; mavjud Payme oqimi o'zgarmasin | `POST /payments/payme/checkout`, `GET /payments/payme/orders/:type/:orderId/status` (A); `GET /payments/me`, `GET /payments/:id` (C) | PENDING → checkout → polling (obuna 2 s × 60, kitob 3 s × 100); FAILED ko'rinmaydi; chekda tranzaksiya ID yo'q | Payme — ha; `/payments/me`, `/payments/:id` — **yo'q** | §3.31, §3.32 |
| 4 | **Obunani tiklash** | `POST /subscriptions/restore` (javob = `GET /subscriptions/me` massivi) | Faqat `GET /subscriptions/me` ni keshsiz qayta o'qiydi | **yo'q** | §3.31 |
| 5 | **"Davom et" — ikkala format progressi** | `GET /library/continue` — **mavjud javob `{ book, progress }` o'zgarmaydi**; qo'shimcha `lastFormat`, `lastOpenedAt`, `ebookProgress`, `audioProgress`; `?format=EBOOK\|AUDIO` (bitta kitob, xuddi shu shakl); `book.editions[]` to'liq | Bitta progress; ikkinchi format jonli pleyerdan; editions uchun qo'shimcha `GET /books/:id` | **yo'q** (faqat `{ book, progress }` o'qiladi) | §3.18 |
| 6 | **Kutubxona**: tab sanoqlari, har kitob progressi, `FINISHED` tab, saralash | `GET /library/counts`, `items[].myProgress`, `?tab=FINISHED`, `?sort=` | Sanoq faqat tanlangan tabda; progress faqat "davom et" kitobida; saralash qurilmada | **yo'q** | §3.20 |
| 7 | **Kitob boblari (ochiq ro'yxat)** | EBOOK — mavjud `editions[].toc[]` (A, ochiq); AUDIO — `GET /books/:id/chapters?format=AUDIO` yoki `editions[AUDIO].chapters[]` (C, `order` 0 dan) | Boblar faqat kontent ochilgan/yuklangandan keyin ko'rinadi | **yo'q** (`toc` ham o'qilmaydi) | §3.17 |
| 8 | **Xatcho'p joyi** (AUDIO bob raqami, EBOOK qurilmadan mustaqil joy) | `POST/GET /books/:id/bookmarks` → ixtiyoriy `chapterIndex` (AUDIO), `percent`, `locator` (EBOOK) | Pozitsiya joriy bob ichidagi soniya deb olinadi — boshqa bob xatcho'pi noto'g'ri joyga sakrashi mumkin | **yo'q** | **YANGI**, §3.27 |
| 9 | **Sharhlar xulosasi** (yulduzlar taqsimoti); o'z sharhi 1-sahifada | `GET /books/:id/reviews/summary`; `GET /books/:id/reviews` (`isMyReview`) | ≤100 sharhda qurilmada hisoblanadi, ko'p bo'lsa yashiriladi | summary — **yo'q**; `isMyReview` / o'z sharhi 1-sahifada — ha | §3.24 |
| 10 | **Bildirishnomalar**: `category`, `imageUrl`, `?filter=unread`, turlar `ACHIEVEMENT`, `SUBSCRIPTION_EXPIRY`, `reminderTime` (faqat o'qish uchun) | `GET /notifications/me?filter=…`, `GET/PUT /notifications/preferences` (`enabled`, `disabledTypes`); `GET` `reminderTime` ni **faqat o'qish uchun** qaytaradi — haqiqat manbai `PUT /me/goal` (§3.3), `PUT /notifications/preferences` uni qabul qilmaydi (§3.25) | Filtr qurilmada; 2 tur yashirilgan; "Har kuni 21:00" ko'rsatilmaydi | `imageUrl` — ha; `category`, `?filter=unread`, `ACHIEVEMENT` / `SUBSCRIPTION_EXPIRY` turlari, `reminderTime` — **yo'q** | §3.25 |

### 6.2. Gamification (P1 — hozir mock, `GamificationRepository`)

| # | Nima kerak | Endpoint | Izoh | Hujjatda |
|---|---|---|---|---|
| 11 | Faollik sessiyalari | `POST /activity/sessions` (+ heartbeat/end/batch) | Reader faol vaqtni hisoblaydi (ilova oldinda, oxirgi varaqlashdan ≤3 daq) | §4.1–§4.6 |
| 12 | Umumiy holat | `GET /me/gamification` | Yong'oq, daraja, seriya, muzlatgich, bugungi daqiqa | §3.2 |
| 13 | **Kunlik maqsad** — istalgan payt o'zgaradi, **ertadan** kuchga kiradi | `PUT /me/goal {minutes, reminderEnabled, reminderTime}` → `{ minutes, pendingMinutes, pendingFrom, reminderEnabled, reminderTime }` (§3.3). `GET /me/gamification` da `today.goalMinutes` va `goalSettings.*` aynan shu nomlar bilan (ilova `goalSettings.pendingMinutes` ni o'qiydi) | Asosiy / Yutuqlar / Sozlamalar'dan ochiladi; "20 daqiqa · ertadan 30 daqiqa". **Eslatma vaqti** foydalanuvchi tanlaydi (soat tanlagich, `HH:mm`, 24 soat) — server shu vaqtda push yuboradi, maqsad bajarilgan bo'lsa yubormaydi | §3.3 (aniqlashtirildi) |
| 14 | **Seriya kalendari** (yangi ekran, dizayn v53 `V2StreakCalendar`) | `GET /me/streak/calendar?month=YYYY-MM` (+ `firstMonth`), `GET /me/streak/history?limit=5` — yagona shartnoma §3.4 da | Oyma-oy orqaga o'tiladi; hozir mock | §3.4 |
| 15 | Statistika, marafon, nishonlar, sovg'alar, reyting, Wrapped | `GET /me/stats`, `/me/challenges/yearly`, `/me/badges`, `/me/rewards`, `/leaderboards…`, `/me/wrapped` | Profildagi "12 kitob · 41 soat", "6 nishon", "1 sovg'a" — mock | §3.7–§3.9, §3.11, §3.14–§3.16 |
| 16 | Bayram hodisalari | javoblarda `celebrations[]` + `GET /me/celebrations` | Ilovada `showGoalReachedCelebration`, `showLevelUp`, `showBadgeUnlocked` tayyor | §3.10, §4 |
| 17 | Avatarlar katalogi | `app-config.avatars[]` (← `avatars` kaliti) | Mock ro'yxat | §3.12 |

### 6.3. `GET /api/v1/settings` — `support` bloki (YANGI, №1)

```json
{ "data": {
  "contacts": { "phones": ["+998 ..."], "socials": [{"name":"Telegram","link":"https://t.me/falaqnashr"}] },
  "support": {
    "phones": ["+998 99 011 66 06"],
    "email": "support@falaq.uz",
    "telegram": "https://t.me/falaqnashr",
    "instagram": "https://www.instagram.com/falaqnashr/",
    "website": "https://falaq.uz",
    "workingHours": {"uz": "Du–Ju, 9:00–18:00", "uz-Cyrl": "Ду–Жу, 9:00–18:00", "ru": "Пн–Пт, 9:00–18:00", "en": "Mon–Fri, 9:00–18:00"},
    "faq": [ {"question": {"uz": "...", "uz-Cyrl": "...", "ru": "...", "en": "..."}, "answer": {"uz": "...", "uz-Cyrl": "...", "ru": "...", "en": "..."}} ]
  }
} }
```
- Ochiq endpoint (token shart emas). `phone` (satr) yoki `phones` (massiv) — ikkalasi qabul qilinadi.
- **Saqlash:** settings kaliti `support` (admin `PUT /admin/settings/support`, saqlangan zahoti jonli). Ochiq `GET /settings` lokalizatsiyalangan maydonlarni (`workingHours`, `faq[].question/answer`) `x-lang` bo'yicha satrga aylantiradi — ilova satrni ham, `{uz, uz-Cyrl, ru, en}` obyektni ham qabul qiladi. `contacts` — v1 ilovalar uchun qoladi.
- **Ilova xatti-harakati (statik zaxira yo'q):** har ochilishda va fondan qaytishda so'raladi, oxirgi muvaffaqiyatli javob qurilmada keshlanadi. Ilova `support.telegram/instagram/website` ga `contacts.socials[]` dagi havolalarni **ham qo'shadi** (faqat aynan bir xil satr takrorlanmaydi), `support.phones` bo'sh bo'lsa `contacts.phones` ni oladi. Shuning uchun bir tarmoq ikki kalitda har xil yozilmasin: jonli `contacts` dagi `https://t.me/Falaqnashr_support_bot`, `https://instagram.com/falaqnashr` ≠ yuqoridagi namuna/admin standartidagi `https://t.me/falaqnashr`, `https://www.instagram.com/falaqnashr/` → ikkita Telegram va ikkita Instagram qatori chiqadi.
- Telefon, email yoki havoladan **kamida bittasi** shart — faqat FAQ bo'lsa sahifa "yuklab bo'lmadi" holatini ko'rsatadi.
- `faq` — faqat yoqilgan savollar, ko'rsatish tartibida; o'chirilganlari `faqHidden` da (faqat admin uchun, ilova o'qimaydi; ochiq javobdan olib tashlash — Tavsiya).
- **Ochiq kalitlar oq ro'yxati:** ochiq `GET /settings` faqat oq ro'yxatdagi kalitlarni qaytaradi — hozir `contacts` va `support`; boshqa ochiq kalit faqat ataylab oq ro'yxatga qo'shilsa chiqadi, yangi kalit avtomatik ochiq bo'lmaydi. Faqat-server kalitlar (`antiCheat`, `reviewModeration` va b.) hech qachon chiqmaydi. `GET /settings` va `GET /app-config` har kalitdan faqat ochiq maydonlarni proyeksiya qiladi (`ADMIN_PANEL.md §3.1` "Ko'rinish" ustuni).

### 6.4. P2 — keyinroq (dizaynda bor, hozir yashirilgan yoki qurilmada hisoblanadi)

- `GET /books/popular` (eng ko'p tinglangan) — **tinglash daqiqalari bo'yicha** (`activity_sessions.accepted_seconds`), §3.21. Sessiya ma'lumoti yetarli bo'lmasa qolgan o'rinlar sharh soni bo'yicha to'ldiriladi.
- `GET /search` (tab sanoqlari, tavsifdan topilganlar) — hozir qurilmada (§3.22; P0 — mavjud `?search=` ni kuchaytirish).
- `GET /books/:id/similar`, `BOOK_FINISHED.nextBook` — hozir shu muallifning boshqa kitobi (§3.17, §3.28).
- Muallif statistikasi va obuna (follow) — yashirilgan (§3.23).
- Sharh teglari, "Foydali" ovozi, saralash — yashirilgan (§3.24).
- `editions[].status` ("Tez orada") — kelsa ilova o'zi ko'rsatadi, lekin COMING_SOON nashr `editions[]` ga qo'shilmaydi — `comingSoonFormats` (§3.17). `language`, `translatorNote` / `publisherLine`, `series`, `includedInTiers`, `editions[].chapterCount`, `estimatedReadingMinutes`, `author.bookCount` — ilova **o'qimaydi**, ilova yangilanishi bilan (P2). Muallif kitoblari soni hozir `GET /books?authorId=` `meta.total` dan, audio soni — `&format=AUDIO&limit=1` dan olinadi (§3.17).
- Iqtiboslar (highlight) server sinxronizatsiyasi — hozir faqat qurilmada (§3.26).
- Audio↔matn sinxron xaritasi — yashirilgan (Q14).
- Promokod — maydon yashirilgan (§3.31).
- Kitob so'rash (`POST /book-requests`) — olib tashlangan (§3.22).
- Har kitob uchun pleyer tezligini eslab qolish — hozir yo'q.

---

## 6.5. Mobil feedback §2.2 — mahsulot qarorlari (2026-11-05)

| Savol | Qaror | Natija |
|---|---|---|
| OTP uzunligi | **Prodda 5 xona** | `OTP_LENGTH` standarti 5 ga o'tdi va productionda Joi boshqa qiymatni **qabul qilmaydi** (fail-fast, `OTP_DEMO_MODE` bilan bir xil naqsh). Sabab: do'kondagi eski ilova versiyalari faqat 5 katak chizadi — 6 ga o'tilsa o'sha versiyadagi hamma foydalanuvchi (prodda 12 155) kira olmaydi. Uzunlikni o'zgartirish **majburiy yangilanish** bilan birga chiqarilsin. Stagingda 6 ham mumkin (hozir berilmagan, ya'ni 5 — prod bilan bir xil sinov uchun yaxshi). **Xavfsizlik narxi o'lchangan:** kod maydoni 10⁶ → 10⁵. Amaldagi chegaralar bilan (`OTP_MAX_ATTEMPTS: 5` har kod, soatiga 5 SMS) nishonga olingan raqamga soatiga ~25 taxmin to'g'ri keladi — kuniga ~0,6% muvaffaqiyat ehtimoli (6 xonada ~0,06%). Prodda bu **allaqachon amaldagi holat** edi, ya'ni regressiya emas. **Tavsiya:** telefon bo'yicha kunlik tasdiqlash chegarasi qo'shilsa, bu raqam yana 10 barobar pasayadi — alohida ish. |
| Sharh moderatsiyasi | **Oldindan (`PRE`)** | `reviewModeration.moderationMode` standarti `PRE`. `PENDING` sharh faqat muallifning o'ziga ko'rinadi, `reviewCount`/`avgRating`/`/reviews/summary` faqat `APPROVED` dan, +15 yong'oq tasdiqdan keyin. Mavjud muhitlar uchun migratsiya `1797400000000` (guard aynan `POST` ni talab qiladi). Noma'lum qiymat `PRE` ga qaytadi: `POST` ga tushib ketish moderatsiyadan o'tmagan sharhni chiqarib yuborardi. **Diqqat:** o'tishdan keyin bazadagi `PENDING` sharhlar ommaviy ro'yxatdan chiqadi — admin ularni ko'rib chiqsin (stagingda 2 ta bor edi). |
| Q18 — 2026 marafoni va "Yil kitobxoni 2026" | **Qaror keldi (2026-11-05)** | 2026 — **mini-marafon**: maqsad `yearlyChallenge.targetsByYear["2026"] = 4`, "ortda/oldinda" hisobi `max(1-yanvar, yearlyChallenge.startDate, ro'yxatdan o'tgan kun)` dan. **"Yil kitobxoni 2026" o'chiq**: `leaderboards` dagi `YEAR` turlari `isEnabled: false` → `app-config.leaderboards.tabs[].periods` dan `year` tushadi. 2027 da admin yoqadi va maqsad o'zi 24 ga qaytadi (`targetsByYear` da 2027 yo'q). Migratsiya `1797600000000`; `startDate` ni operator prodga chiqishda yozadi. |
| #28 — v1 da o'qilgan kitoblar marafonda sanalsinmi (A/B) | **B (2026-11-05)** | Shu yil ichida tugatilgan kitoblar sanaladi, v1 progressidan ham: `booksFinishedBeforeLaunch` `reading_progress.finishedAt` dan oladi, lekin **faqat `startDate` dan oldingilarini** — keyingisi `PUT /books/:id/progress` bilan forjlanishi mumkin. Ledgerda sanalgan kitob ikki marta hisoblanmaydi. **Yong'oq, nishon va seriya orqaga qarab berilmaydi:** `MARATHONER` sharti faqat tekshirilgan ledger yozuvlarini sanaydi (`badge-progress.service.ts`), ya'ni eski o'qishlar kartada ko'rinadi, nishon bermaydi. |
| D9-5 — `NEW_BOOK` shablonining standart matni | **Bajarilgan** | To'rt tilda seed'da (`notification-templates.defaults.ts`), admin tahrirlaydi. |
| #10 — sharhlar xulosasi kitob bilan mos emas | **Tuzatildi (PRE qarori bilan birga)** | Sabab: `books.avgRating`/`reviewCount` denormallashtirilgan va rejim bilan mos kelmay qolgan edi ("O'tkan kunlar": kartada `4.80 / 2`, summary `5.0 / 1`). Migratsiya `1797400000000` hamma kitobni bir marta qayta hisoblaydi, keyingi hisoblar esa `visibleStatuses` dan **bitta manba** bo'yicha boradi. Invariant testda: `recalculate` va `summaryForBook` bir xil holat ro'yxatini ishlatadi (mutatsiya bilan tekshirildi). Muallifdagi `avgRating` — kitob bahosining o'rtachasi (boshqa ko'rsatkich), ya'ni kitoblar to'g'ri bo'lsa u ham to'g'ri. |

---

## 7. Mobil feedback §6 — "hujjat ≠ server" tasdiqlari (2026-11-05)

Mobil jamoa 2026-10-31 da ro'yxat berdi: ilova **serverga** moslangan,
hujjat esa boshqa narsa deydi. Har biri tekshirildi; qaysi biri
**server to'g'ri** (hujjat tuzatildi), qaysi biri **server xato**
(tuzatildi) — pastda.

| Band | Qaror | Izoh |
|---|---|---|
| `/me/celebrations`, `/me/invites`, `/me/leaderboard-awards` — `data` oddiy massiv; `/me/friends`, `/me/followed-authors` — `{items, meta}` | **Server to'g'ri** | Sahifalanadigan ro'yxat `{items, meta}`, chekli ro'yxat esa oddiy massiv. v1 shartnomasi — o'zgarmaydi. |
| `POST /me/celebrations/ack` → `200, data: null` | **Server to'g'ri** | Loyihada hamma javob `TransformInterceptor` bilan o'raladi (`{success, data, …}`), ya'ni 204 bo'lishi mumkin emas. |
| `/me/rewards` da `rules[]` bor | **Server to'g'ri** | Mukofotlar yo'li qoidalari (`GET /me/rewards.rules`) — ilovadagi "Qanday ishlaydi" matni. Yo'l bosqichi: `{ rewardId, atAcorns, status, progress, title, subtitle }`. |
| Sovrin bosqichlarida `rewards[]` yo'q, `topN` da `rankFrom/rankTo: null` | **Server to'g'ri** | Bu `GET /leaderboards/prizes` (mukofotlar yo'li emas). `rewards[]` **ataylab** chiqmaydi: nimadan iborat ekani ilovaga kerak emas (matn `title`/`subtitle` da), davr yopilganda esa saqlangan nusxaga yoziladi — shablon keyin o'zgarsa ham sovrin o'sha nusxadan beriladi. `topN` rejimidagi bosqichda `rankFrom/rankTo` ma'nosiz. |
| `leaderboards` da ochkosiz foydalanuvchida `me.rank: null` | **Server to'g'ri** (do'stlarda o'zgardi) | Global reytingda `minMinutesToAppear` saqlanadi. Do'stlar reytingida esa **#29.2 bilan** hamma do'st `rank` oladi. |
| `app-config.earnRules[].capUnit = COUNT` (hujjatda `EVENTS`) | **Server to'g'ri** | `capUnit`: `AMOUNT \| COUNT`. `EVENTS` hujjatdagi eski nom edi. |
| `goal.sheetTitle/sheetSubtitle` yo'q | **Hali yo'q** | Matn ilovada. Admin tahrirlasin desa — alohida sozlama kerak, mobil bilan kelishiladi. |
| `PUT /me/goal` — uchala maydon majburiy | **Allaqachon tuzatilgan (#18)** | Faqat `minutes` majburiy; `reminderEnabled`/`reminderTime` berilmasa saqlangan qiymat o'zgarmaydi. Feedback yozilgan paytdagi holat eski deploy edi. |
| `POST /auth/refresh` — tokenlar `data` ning o'zida, `verify` da `data.tokens` | **Server to'g'ri** | `refresh` `TokenPair` ni to'g'ridan qaytaradi (`auth.service.ts`), `verify` esa `{ user, tokens }`. Ikkisi ham v1 shartnomasi (prodda 12 000+ foydalanuvchi) — o'zgartirilmaydi. |
| `/notifications/me/unread-count`, `/notifications/me?filter=unread\|news\|achievements` | **Server to'g'ri** | Hujjatdagi `/notifications/unread-count` eski nom. |
| `GET /notifications/preferences` da `reminderTime` yo'q | **Server to'g'ri** | Eslatma vaqti kunlik maqsadga tegishli: `GET/PUT /me/goal` (`reminderEnabled`, `reminderTime`). Bildirishnoma sozlamalarida takrorlanmaydi. |
| `POST /subscriptions/restore` → `{ items, restoredCount }` | **Server to'g'ri** | `restoredCount` — "nechta tiklandi" matni uchun. |
| Payme holat javobida `acornsAwarded` yo'q; "+100 yong'oq" ilovada qattiq yozilgan | **Server xato edi — tuzatildi** | `SUBSCRIPTION_PURCHASED` qoidasi (100) `earnRules` da bor edi, lekin **hech kim bermasdi**. Endi obuna faollashganda beriladi (navbat orqali, idempotent) va `GET /payme/orders/:type/:id/status` javobida `acornsAwarded` qaytadi. Miqdor admin panelidan o'zgaradi — ilova javobdagi sonni ko'rsatsin. |
| Payme holat javobida `celebrations` yo'q | **Kelishish kerak** | Yangi `CelebrationType` (masalan `SUBSCRIPTION_PURCHASED`) qo'shish kerak — mobil bilan birga kelishiladi, chunki ilova uni chizadigan ekran kutadi. |
| `/search`: `counts.all` faqat kitoblarni sanaydi | **Server to'g'ri** | `all` — "Hammasi" tabidagi **kitoblar** soni; mualliflar `counts.authors` da. `ebook`/`audio` — shu formatdagi kitoblar (bir kitob ikkisida ham bo'lishi mumkin). |
| `/search`: `match.snippet` — satr (Swagger'da obyekt) | **Swagger xato edi — tuzatildi** | Tur `string \| null` deb aniq yozildi. |
| `/search`: `type=authors` da `books.meta.total > 0`, `items` bo'sh | **Server to'g'ri (ataylab)** | Mualliflar tabida sahifalash ma'lumoti **mualliflarniki**: `authors` oddiy massiv, ya'ni o'z `meta` si yo'q. `books.items` bo'sh — bu tabda kitob ko'rsatilmaydi. |
| `/search`: mualliflarda `photoUrl` yo'q | **Server xato edi — tuzatildi** | `authors[].photoUrl` qo'shildi; `null` bo'lsa ilova `initials` ni chizadi. |
| `/search`: `ru` da lotin `uz` sarlavha bo'yicha topadi, `ranges` kirill sarlavhaga mos kelmaydi | **Ma'lum cheklov** | Moslik **normallashtirilgan** matnda topiladi (transliteratsiya + apostrof), `ranges` esa shu matndagi o'rin. Boshqa yozuvdagi sarlavhaga ko'chirish uchun belgilar xaritasi kerak — hozir ilova `ranges` ni faqat so'ralgan til sarlavhasiga qo'llasin. |
| `/activity/sessions/end` javobida `chapterTitle` yo'q | **Hali yo'q** | `chapterTitle` kutubxona javobida bor (`/library`, `/library/continue`). Sessiya yakunida kerak bo'lsa — qo'shiladi, mobil aytsin. |
| AUDIO `percent` boblardan qayta hisoblanadimi | **Ha** | `seed:content` dan keyin stagingda audio boblar bor — tekshirib ko'rish mumkin. |

---

## Ilova: har bir V2 ekran → backend

| Ekran (fayl) | Kerakli ma'lumot | Endpoint(lar) | Holat |
|---|---|---|---|
| V2Home (→Home) | salom ismi, kunlik maqsad vidjeti, davom ettirish (2 ta), yangi, tavsiya, Gold upsell, sizga yoqishi mumkin ("Obunada" — alohida javon emas, kartadagi `accessType` belgisi) | `/users/me` (salom ismi), `/banners` (+ BOOK banner uchun `GET /books/:id`), `/books/new?limit=10`, `/books/recommended?limit=10`, `/categories?page=1&limit=20`, `/books?categoryId=&page=1&limit=20`, `/library/continue` (+ `GET /books/:id`; ikki karta — `?format=EBOOK` + `?format=AUDIO`, ilova yangilanishi bilan), `/subscriptions/plans`, `/subscriptions/me`, `/me/gamification` (hozir mock) | A+B+C |
| V2HomeAudio (→HomeAudio) | tinglashda davom eting, yangi audio, 1 soatgacha, eng ko'p tinglangan | `/library/continue?format=AUDIO` (ilova yangilanishi bilan), `/books/new?limit=10&format=AUDIO`, `/books?format=AUDIO&page=1&limit=20` (1 soatgacha / eng ko'p tinglangan — ilova hisoblaydi); `maxDurationSeconds`, `/books/popular` — P2 | A+B |
| V2SeeAll (→SeeAll) | kolleksiya tavsifi, filtr, son, saralash | `/books/new` yoki `/books/recommended` `?format=&limit=50` (bitta so'rov, saralash qurilmada), `/collections/:id`; `sort` — P2 | A |
| V2Banner | bannerlar (eyebrow = `subtitle`, CTA kitobdan) | `/banners` (+ `GET /books/:targetBookId`); yangi maydonlar — P2 | A (+B P2) |
| V2Skeleton, V2Refresh | — | (yuklanish holatlari) | — |
| V2Offline, V2Online | yuklab olinganlar, sinxron | lokal + `/activity/sessions/batch`, `/books/:id/progress` | B |
| V2Premium (→PremiumSheet) | tarif narxlari, farq | `/subscriptions/plans`, `/subscriptions/me` | B |
| V2NavBar | oxirgi kitob, format, progress | `/library/continue` | B |
| V2SearchRecent | so'nggi (lokal), janrlar soni, ommabop mualliflar | `/categories?page=1&limit=20` (`bookCount` — parametrsiz), `/authors?page=1&limit=8`; `?sort=popular` — backend deploydan keyin | A+B |
| V2SearchResults | tablar+son, muallif kartasi, moslik | `/books?search=&format=`, `/authors?search=` (P0 — kuchaytirish, §3.22); `/search` — P2 | B (+C P2) |
| V2SearchEmpty | takliflar (kitob so'rash — ilovada yo'q) | takliflar — ilovada birinchi 3 kategoriya; `/search/suggestions`, `/book-requests` — P2 | A (+C P2) |
| V2BookEbook | teglar, til, o'qish vaqti, "Tez orada", sharhlar, o'xshash, yuklab olish | `/books/:idOrSlug`, `/books/:id/reviews?page=1&limit=20`, `/books?authorId=&limit=12` (shu muallifdan), `/books?categoryId=&limit=12` (o'xshash), `/books/:id/preview?format=EBOOK\|AUDIO` (probe), `/subscriptions/me` (`formats`), `/books/:id/content`; `/books/:id/similar` — P2 | A+B |
| V2BookAudio, V2BookDual | boblar ro'yxati + holati, hikoyachi, sinxron | EBOOK `editions[].toc` (A), `/books/:id/chapters?format=AUDIO` (C), `/books/:id/progress`, `/books/:id/sync-map` | A+B+C |
| V2ContinueSheet | ikki format progressi, qolgan vaqt | `/library/continue`, `/books/:id/progress` | B |
| V2BookLocked | tarif talabi (`subscriptions/me.formats`, 403 `SUBSCRIPTION_FORMAT_NOT_COVERED`; `includedInTiers` — P2), bepul namuna (alohida narx yo'q — Q13) | `/books/:id`, `/subscriptions/me`, `/books/:id/preview?format=EBOOK\|AUDIO` (404 = yo'q) | A |
| V2Author | statistika, kuzatish, kitoblar | `/authors/:id`, `/books?authorId=` (+ `&format=AUDIO&limit=1` audio soni uchun); statistika va `/authors/:id/follow` — P2 | A (+B/C P2) |
| V2Reviews | taqsimot, saralash, foydali | `/books/:id/reviews?page&limit=20` (+ `limit=100` taqsimot uchun, sharhlar ≤ 100 bo'lsa), `GET /books/:id` (sarlavha/reyting), `GET /books/:id/progress` (≥ 95% sharti), `PUT/DELETE /books/:id/reviews/my`; summary / helpful / sort — P2 | A (+B/C) |
| V2ReviewWrite | teglar, 500 belgi, moderatsiya, +15 | `PUT /books/:id/reviews/my`, `app-config.reviews.tags` (← `reviewTags` kaliti) | B |
| V2ReaderFirst, V2ReaderPage, V2ReaderBars | kontent, bugungi daqiqa | `/books/:id/content`, `/me/gamification` (today) | A+C |
| V2ReaderSettings | — | ilova | — |
| V2ReaderSelect, V2Quotes, V2QuotesEmpty | iqtiboslar (turkum, izoh) | `/books/:id/highlights` | C |
| V2ReaderToc | mundarija, iqtiboslar, xatcho'plar | `content.toc` (A), highlights (C), bookmarks (A) | A+C |
| V2Bookmarks | xatcho'plar + izoh | `/books/:id/bookmarks` | A |
| V2ShareQuote | — | ilova | — |
| V2ReaderEnd | sessiya xulosasi (sessiya ochiq holda) | heartbeat javobidagi `session`, `today`, `streak` (§4.2) | C |
| V2RateBook | kitob tugatildi, baho, keyingi kitob | heartbeat / `PUT /books/:id/progress` javobidagi `BOOK_FINISHED` celebration (§4.2), `PUT reviews/my` | A+C |
| V2Player, V2Chapters, V2Speed, V2Timer | boblar, yuklab olish | `/books/:id/content` + sessiyalar | A+C |
| V2Library, V2LibraryList, V2LibraryEmpty | tablar soni, progress, saralash | `/library`, `/library/counts` | B |
| V2Profile (→Profile) | daraja kartasi, statistika, javon, menyu badge'lari | `/me/gamification`, `/library?tab=FINISHED`, `/subscriptions/me`, `/notifications/me/unread-count` | A+B+C |
| V2EditProfile, V2Avatar | ism, telefon, bog'lash, avatar (qulf) | `PATCH /users/me`, `/auth/link/*`, `GET /users/me` (`linkedAccounts`), `app-config.avatars` | A+B |
| V2Mode | — | ilova | — |
| V2Language | til | `PATCH /users/me {language}` | A |
| V2Purchases, V2Receipt, V2PurchasesEmpty | xaridlar + obunalar, chek, PDF | `/payments/me`, `/payments/:id`, `/payments/:id/receipt.pdf` | C |
| V2Logout, V2Delete | chiqish, o'chirish (yo'qotiladiganlar ro'yxati) | `/auth/logout`, `/auth/account`, `/me/gamification` | A |
| V2Achievements (→Achievements) | daraja, seriya, maqsad, statistika, marafon, nishonlar, do'stlar | `/me/gamification`, `/me/stats`, `/me/challenges/yearly`, `/me/badges`, `/leaderboards?scope=friends&period=week&limit=3` | C |
| V2Goal (→GoalSheet) | maqsad variantlari, eslatma | `app-config.goal`, `PUT /me/goal` | C |
| V2StreakCalendar | joriy seriya, oy kalendari, statistika, oldingi seriyalar | `/me/gamification`, `/me/streak/calendar?month=`, `/me/streak/history` | C |
| V2Celebration (→Celebration) | maqsad bajarildi | `celebrations[]` (`GOAL_REACHED`) | C |
| V2LevelUp | yangi daraja | `LEVEL_UP` | C |
| V2Badge | yangi nishon | `BADGE_UNLOCKED` | C |
| V2Rewards (→Rewards) | yo'l, seriya sovg'alari, inventar | `/me/rewards`, `/me/rewards/:id/activate` | C |
| V2Gift (→GiftOpen) | quti ochish | `POST /me/gifts/:id/open` | C |
| V2Wrapped | yil yakuni | `/me/wrapped` | C |
| V2LeaderFriends/Month/Year | reyting | `/leaderboards` | C |
| V2LeaderPrizes | sovrinlar, qoidalar | `/leaderboards/prizes` | C |
| V2LeaderWin | g'olib, sovg'ani olish | `/me/leaderboard-awards`, `…/claim` | C |
| V2Notifs, V2NotifEmpty | ro'yxat, filtr, kategoriyalar | `/notifications/me?filter` | B |
| V2NotifSettings | global + 6 tur, eslatma vaqti, obuna muddati | `/notifications/preferences` | B |
| V2NotifDetail | boy kontent, tugmalar | `/notifications/me` (yangi maydonlar) | B |
| V2Subscription (→Subscription) | 6 tarif, faol obuna, tiklash | `/subscriptions/plans`, `/subscriptions/me`, `/subscriptions/restore` | B |
| V2Payment | usul (faqat Payme), promokod | `/subscriptions/subscribe`, `POST /purchases`, `POST /payments/payme/checkout`, `GET /payments/payme/orders/:type/:orderId/status`, `/promo-codes/validate` | A+B+C |
| V2PaySuccess | muddat, +N yong'oq | `/subscriptions/me`, Payme status (`acornsAwarded`) | B+C |
