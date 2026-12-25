# Falaq Nashr v2 — Admin panel talablari

> Auditoriya: admin panel dasturchilari. Til — o'zbekcha (lotin), texnik atamalar inglizcha.
> Holat: 2026-10-20 (mobil repo branch `ali-feature/version2-mobile`, admin panel repo branch `ali-feature/version2-admin`). Backend API: [`BACKEND_API.md`](./BACKEND_API.md). Aniq admin endpointlari: `ADMIN_API.md` (alohida yetkaziladi, admin panel repo'sida). Dizayn: https://claude.ai/artifact/4RkPwti1Fe64FJHDvDWrTJ (lokal: `D:\Projects\devline\falaq_v2_design\`).
>
> **Bog'liq fayllar (hand-off paketiga kiritilgan, mobil repo ildizida):** `MOBILE_FLUTTER.md` (§2 ko'p tilli maydonlar, §5 bannerlar, §8 litsenziya); `TZ.md` (§3.2 mavjud admin ekranlari — kengaytiriladiganlar); `QR-DEEPLINK-SPEC.md` (taklif havolasi uslubi, §2.16).

### O'zgarishlar (2026-10-19/20)

- §1: saqlash arxitekturasi — har bo'lim bitta settings kaliti (`GET/PUT /admin/settings/:key`, to'liq almashtirish, saqlangan zahoti jonli, audit), draft→publish/`effectiveFrom` v2 da yo'q; kalitlar ro'yxati, ochiq/faqat-server, rasmlar `POST /admin/uploads`, server validatsiyasi, kalit hujjatida holat/hisoblagich saqlanmaydi, operatsion amallar — `/admin/...` REST (`ADMIN_API.md`).
- §3: `app-config` — settings kalitlaridan yig'iladi (alohida nashr yo'q), ilovaga o'rnatilgan zaxira nusxa yo'q, `version` → `configVersion`; yangi §3.1 «app-config bloki ↔ settings kaliti» jadvali; namuna qarorlarga keltirildi (Donishmand 3 000, `BOOK_FINISHED` 95%, yo'ldagi 1 000 → «Sovg'a qutisi», `rewards.rules[]`, `giftBoxes`/`wrapped`/`mascot`, `bg`/`fg` (2026-10-20 gacha `bgColor`/`fgColor`), `search.bookRequests: false`).
- «Bitta qiymat — bitta kalit»: yong'oq miqdorlari/shartlari faqat `earnRules` da (§2.16, §2.20, §2.24 dagi dublikatlar olib tashlandi); kun chegarasi faqat `gamification.dayBoundaryTime`; obuna eslatmasi kunlari faqat `notificationTemplates`.
- Reyting ochkosi (Q4): `ADMIN_ADJUSTMENT` hech qachon reytingga kirmaydi (§2.17), tizim ledger kodlari (`GIFT_ACORN_BONUS`, `SESSION_REVERSAL` — 2026-10-20 da qayta nomlangan) §2.3 ostida; API'da `scope`/`period` kichik harf (§2.14); `prizeBanner { eyebrow, text }`.
- Nishonlar: `iconUrl` faqat bir rangli SVG, `icon` zaxira kaliti, `style` har nishonda (§2.8); sovrin `tiers[].kind` (§2.15.1); claim'da manzil ixtiyoriy (§2.15.3); `prizes` — bitta shablon, oylik nusxalash yo'q; `stockLimit` (§4 #4).
- Maqsad/eslatma qoidalari (§2.5, `removedOptionMigration`), seriya kalendari `calendarMonthsBack` (§2.6), anti-cheat faqat server + 3 maslahat (§2.4), celebration turlari to'liq + `modalOrder` (§2.19), sharh moderatsiyasi `POST` rejimi qoidasi (§2.20), iqtibos turkumlari `quoteCategories` + `index` (§2.21).
- Kontent: bannerlar — joriy ilova faqat mavjud maydonlarni o'qiydi (§2.22); `homeSections` ilovada hali o'qilmaydi (§2.23); tarif — alohida tier jadvali yo'q, fiskal maydonlar (§2.24); **avtomatik yangilash 2026-11-05 dan bor** (§2.26a); `paymentMethods` — `defaultMethod: PAYME`, ilova statik (§2.26); bildirishnomalar — `LICENSE_EXPIRY` foydalanuvchi o'chira oladigan tur (`userConfigurable: true`), kichik turlar `subtype`, qo'lda push'da `refId` (§2.27); kitob formasi — `pageCount`, `narrator`, mundarija, bepul namuna, `COMING_SOON` qoidasi, Q13/Q19, P2 belgilari (§2.28); «Ommabop mualliflar» pin (§2.29); qidiruv `search` kaliti (§2.30); «Kitob so'rash» — P2 (§2.31).
- §4 #3, #4 va §5 #1–#6 yangi arxitekturaga moslandi.
- **2026-10-20 — sarlavha:** branch nomlari (`ali-feature/version2-mobile`, `ali-feature/version2-admin`) va "Bog'liq fayllar" izohi.
- **2026-10-20 — `earnRules` massiv (D1):** kalit va `app-config` da barqaror `code` li qoidalar massivi; havolalar `earnRules[CODE].…` ko'rinishiga keltirildi (§2.3).
- **2026-10-20 — iqtibos ranglari (D2):** `bgColor`/`fgColor` → `bg`/`fg` (§2.21, §3 namunasi).
- **2026-10-20 — Gold upsell matni (D3):** yagona manba `subscription.goldUpsellText`; §2.23 `homeSections` uni alohida saqlamaydi.
- **2026-10-20 — settings (D4):** hujjat o'zgartirilmasdan saqlanadi; saqlanmagan kalit → `200 { key, value: null }` (§1).
- **2026-10-20 — tizim ledger kodlari (D5):** `GIFT_ACORN_BONUS`, `SESSION_REVERSAL` (avvalgi `REWARD_BONUS`, `ANTI_CHEAT_REVOKE`); `REWARD_BONUS` qatori §2.3 jadvalidan olib tashlandi (§2.3, §2.9.1, §2.18).
- **2026-10-20 — celebration tartibi (D6):** `modalOrder` = ilova tartibi `GOAL_REACHED → BADGE_UNLOCKED → LEVEL_UP → LEADERBOARD_WIN`, `BOOK_FINISHED` alohida (§2.19, §3 namunasi).
- **2026-10-20 — `configVersion` (D7):** hamma joyda `configVersion` (§3).
- **2026-10-20 — do'stlar·hafta avtomatik sovrini (D8):** `prizes` friends/week jadvaliga `autoAward { minParticipants, minPoints }` (§2.15.1).
- **2026-10-20 — ochiq savollar (D9, egasi hal qiladi):** yillik marafon / yillik reyting standarti (§2.1, §2.14 seed'lari `true` ↔ `BACKEND_API.md` Q18 tavsiyasi `false`); viloyatlar — P2, kelajakdagi `regions` kaliti (§3.1, §4 #10).
- **2026-10-20 — eslatma (§2.5):** `REMINDER` turi va `reminderEnabled` — ikki mustaqil bayroq, AND bilan birlashtiriladi (`BACKEND_API.md §3.3`).
- **2026-10-20 — sovg'a promokodlari (§2.9):** ilova `subscribe.amount` ni ko'rsatmaguncha `PROMO_CODE` sovg'alari `isActive=false`.
- **2026-10-20 — anti-cheat (§2.4):** `heartbeatIntervalSec` havolasi → `BACKEND_API.md §4.2`; ilovaga boradigan 3 maslahat maydoni sanab o'tildi, `GET /settings` `antiCheat` ni hech qachon qaytarmaydi.
- **2026-10-20 — havolalar:** `leaderboards[].minMinutesToAppear` → `leaderboards.types[].minMinutesToAppear` (§1, §3.1); `LICENSE_EXPIRY` — foydalanuvchi o'chira oladigan tur (sarlavhadagi "o'chiriladi" yozuvi §2.27 ga moslandi).

---

## 1. Qisqacha va tamoyillar

**Asosiy talab (mahsulot egasidan):** dizaynda taklif qilingan **hamma narsa** — ayniqsa gamification — **admin paneldan sozlanadigan** bo'lishi kerak, ilovada ham, backendda ham hard-code qilinmaydi. Ya'ni: yong'oq miqdorlari, maqsad variantlari, daraja nomlari va chegaralari, nishonlar, muzlatgich qoidalari, sovg'alar va sovg'a qutilari, avatarlar, marafon maqsadi, reyting davrlari/sovrinlari/qoidalari, bannerlar, 6 ta obuna tarifi, bildirishnoma turlari va matnlari, gamification bo'limlarini yoqish/o'chirish flaglari.

Tamoyillar:
1. **Saqlash — settings kalitlari (bitta manba).** Har v2 sozlama bo'limi mavjud key-value settings jadvalida (bugungi `contacts` bilan bir xil mexanizm) bitta JSON hujjat: `GET /admin/settings/:key` → `{ key, value }`, `PUT /admin/settings/:key` ← `{ value }` (to'liq almashtirish). Kalitlar: `featureFlags`, `gamification`, `antiCheat` (faqat server), `earnRules`, `dailyGoal`, `streak`, `levels`, `badges`, `rewards`, `giftBoxes`, `avatars`, `yearlyChallenge`, `wrapped`, `celebrations`, `leaderboards`, `prizes`, `referral`, `reviewTags`, `quoteCategories`, `homeSections`, `search`, `paymentMethods`, `notificationTemplates`, `support`. Admin panel kodida yana `subscription` (ochiq, §2.24), `reviewSettings` (ochiq, §2.20) va `reviewModeration` (faqat server) bor; mavjud `contacts` o'zgarmaydi. Bo'lim ↔ kalit ↔ app-config bloki — §3.1 jadvalida. Backend shu kalitlardan `GET /app-config` ni yig'adi (§3) va qoidalar dvigateli ham shulardan o'qiydi. Ilova ochiq kalitlarni `GET /app-config` va `GET /settings` (`contacts`, `support`) orqali o'qiydi. Yakuniy kalitlar ro'yxati va **aniq admin endpointlari — `ADMIN_API.md`**.
2. **Saqlash = jonli.** `PUT` to'liq almashtiradi va saqlanganda **darhol jonli** bo'ladi. v2 da qoralama → nashr oqimi va `effectiveFrom` **yo'q** (keyingi versiyada qo'shilishi mumkin). Har `PUT` `configVersion` ni oshiradi — `app-config` ning `ETag`/`configVersion` faqat keshlash uchun. Har o'zgarish audit jurnaliga yoziladi (§2.32). Qiymatlar o'zgarishi o'tgan hisob-kitobni o'zgartirmaydi — ledger yozuvlari o'z vaqtidagi qiymat bilan qoladi (qayta hisoblash yo'q, §4 #7).
3. **Ko'p tilli matnlar.** Foydalanuvchiga ko'rinadigan har matn maydoni `{ uz, uz-Cyrl, ru, en }` (`MOBILE_FLUTTER.md §2`); `uz` majburiy, qolganlari ixtiyoriy (fallback `uz`). **`uz` va `en` ga kirill matn yozib bo'lmaydi** — server `400` beradi (`validation.isLatinScript`, 2026-11-07): ikki maydon o'rni almashtirilsa ilova o'qilmaydigan matn ko'rsatardi. Teskarisi — `uz-Cyrl` da lotin harfi — ruxsat (brend nomlari uchun). **Qamrov:** faqat `LocalizedTextDto` / `LocalizedTextMax` orqali keladigan maydonlar, ya'ni katalog (kitob, muallif, turkum, kolleksiya, seriya, banner, tarif) va bildirishnoma yozuvlari. **`PUT /admin/settings/:key` orqali saqlanadigan matnlar tekshirilmaydi** — `value` sxemasiz (qaror D4, `BACKEND_API.md §3.1`), ya'ni `celebrations`, `homeSections`, `notificationTemplates`, `quoteCategories`, `support` ichidagi `uz` matnlariga kirill yozib qo'yish hali ham mumkin. Shu kalitlarni to'ldirganda yozuvni o'zingiz tekshiring.
4. **Audit.** Har o'zgarish (kim, qachon, eski → yangi qiymat, sabab) audit jurnaliga yoziladi (§2.32). Foydalanuvchi balansiga ta'sir qiluvchi qo'lda amallar uchun **sabab majburiy**.
5. **Kodlar o'zgarmaydi.** Har ta'rifda barqaror `code` (masalan `STREAK_7`, `KITOBXON`) — ilova va analitika shunga tayanadi; nom/ikonka/qiymat o'zgarsa ham `code` qoladi. O'chirish o'rniga `isActive=false` (arxiv).
6. Quyidagi "Standart qiymat" ustuni — dizayndan olingan boshlang'ich qiymat va uning dalili. Dalil yozuvi: `V2Ekran → Komponent.dc.html: "dizayndagi matn"` (`BACKEND_API.md §1.1` ga qarang).
7. **Operatsion resurslar — `/admin/...` REST.** Kalit hujjatida faqat admin tahrirlaydigan **ta'riflar** saqlanadi. Hisoblagich va holatlar (berilganlar soni, `rarityPercent`, egalar soni, davr snapshotlari) server jadvallarida; amallar — `/admin/...` REST: promokodlar, gamification g'oliblari/yetkazib berish, anti-cheat bayroqlari, `users/:id/gamification` + qo'lda ledger tuzatish (sabab majburiy), kitob so'rovlari, audit jurnali, sharh ko'rinishi. Aniq shartnoma — `ADMIN_API.md`.
8. **Ochiq va faqat-server.** Ochiq `GET /settings` faqat oq ro'yxatdagi kalitlarni qaytaradi (hozir `contacts` va `support`); yangi kalit avtomatik ochiq bo'lmaydi. Faqat-server kalitlar (`antiCheat`, `reviewModeration`) hech qachon ochiq javobga chiqmaydi. `GET /settings` va `GET /app-config` har kalitdan faqat ochiq maydonlarni proyeksiya qiladi (§3.1 «Ko'rinish» ustuni). Ochiq kalit ichidagi faqat-server maydonlar: `gamification.lateEventStreakWindowHours`, `giftBoxes[].contents`, `wrapped.minActivityMinutes`, `wrapped.maxTopPercent`, `leaderboards.types[].minMinutesToAppear`, `referral.sameDeviceBlocks`, `dailyGoal.removedOptionMigration`, `rewards.catalog`, `search.normalization/synonyms/suggestions/popularAuthors.pinnedAuthorIds`, `notificationTemplates.templates/limits`, `support.faqHidden` (admin uchun).
9. **Rasmlar.** Barcha rasm maydonlari `POST /admin/uploads` orqali yuklanadi (multipart `file`, ixtiyoriy `folder`: `badges`, `avatars`, `levels`, `rewards`, `notifications`, `banners` …) → `{ url }`. Kalit hujjatiga faqat qaytgan `url` yoziladi. Server formatni tekshiradi: PNG, WebP, SVG, JPEG (admin panel shularni yuboradi). Hajm cheklovi va SVG ni tozalash — **Tavsiya**. Eski fayl darhol o'chirilmaydi (ilovalar keshida bo'lishi mumkin). Aniq shartnoma — `ADMIN_API.md`.
10. **Saqlashda server validatsiyasi (majburiy).** `PUT /admin/settings/:key` butun hujjatni tekshiradi; xato bo'lsa `400 { errors: [...] }` va hech narsa saqlanmaydi (admin paneldagi validatsiya — faqat qulaylik; optimistik qulf — keyinroq). Invariantlar:
   1. Foydalanuvchi yozuvlari havola qiladigan ro'yxatlarda (`earnRules`, `badges`, `rewards`, `giftBoxes`, `avatars`/`frames`, `quoteCategories` — `index` bilan, `reviewTags`) avvalgi `code` lar yo'qolmaydi/o'zgarmaydi — faqat `isActive=false`. Darajalarda `isActive` yo'q va admin panel darajani olib tashlay oladi: daraja olib tashlash qoidasi alohida aniqlanadi (daraja hech qachon pasaymaydi).
   2. `dailyGoal`: `isDefault` aynan bittasi; `minutes` unique, 1–240.
   3. `levels`: 1-daraja `minAcorns = 0`, `minAcorns` qat'iy o'suvchi.
   4. `rewards.road`: `atAcorns` qat'iy o'suvchi.
   5. `prizes.tables[].tiers[]`: o'rin oraliqlari kesishmaydi.
   6. `giftBoxes[].contents[]`: `weight > 0`, mavjud `rewardCode` ga havola.
   7. `quoteCategories`: `index` o'zgarmas, qayta ishlatilmaydi; faqat oxiriga qo'shiladi.
   8. Havolalar (`rewardCode`, `boxCode`, `badgeCode`, `frameCode`, `avatarCodes[]`) mavjud kodga ishora qiladi.
   9. `earnRules[BOOK_FINISHED].params.thresholdPercent` ≥ 95 (§2.3).
11. **Hujjat o'zgartirilmasdan saqlanadi (D4, 2026-10-20).** Backend `PUT` dagi `value` ni aynan saqlaydi — noma'lum maydonlarni tashlamaydi (admin panel ilova hali o'qimaydigan maydonlarni ham yozadi). Hech qachon saqlanmagan kalit: `GET /admin/settings/:key` → `200 { key, value: null }` (404 emas) — panel shunda standart qiymatlarni ko'rsatadi.

---

## 2. Admin ekranlari

Har ekran uchun: maqsad · maydonlar (tur, validatsiya, standart qiymat + dalil) · ilova qayerdan o'qiydi · audit/moderatsiya.

### 2.1. Feature flaglar

Gamification bo'limlarini alohida-alohida yoqish/o'chirish (bosqichma-bosqich chiqarish, muammo bo'lsa tez o'chirish).

| Flag | Tur | Standart | Ta'siri (ilovada) |
|---|---|---|---|
| `gamification.enabled` | bool | `true` | Umumiy kalit: o'chsa Yutuqlar tabi, Home vidjeti, Profil daraja kartasi yashiriladi; server yong'oq hisoblashni to'xtatmaydi (ma'lumot yig'ilaveradi) — **Tavsiya** |
| `gamification.dailyGoal` | bool | `true` | Home maqsad vidjeti (`V2Home → Home.dc.html: "Kunlik maqsad"`), reader indikatori (`Reader.dc.html: "Bugun 12 / 20 daq"`) |
| `gamification.streak` | bool | `true` | Seriya, muzlatgich |
| `gamification.levels` | bool | `true` | Daraja kartasi, LevelUp |
| `gamification.badges` | bool | `true` | Nishonlar bo'limi, Badge modali |
| `gamification.stats` | bool | `true` | Statistika bloki |
| `gamification.yearlyChallenge` | bool | `true` (seed) — **Ochiq savol (egasi hal qiladi)**, quyida | `"2026 marafoni"` bloki |
| `gamification.rewards` | bool | `true` | Sovg'alar ekrani, sovg'a qutisi |
| `gamification.wrapped` | bool | `false` | Yil yakuni. Flag — funksiyaga ruxsat; ko'rinish vaqti §2.13 oynasi bilan; ilova `flag && oyna ichida` bo'lsa ko'rsatadi |
| `social.friends` | bool | `true` | Do'stlar reytingi, taklif |
| `social.leaderboardGlobal` | bool | `true` | Global reyting tablari |
| `social.prizes` | bool | `true` | Sovrinlar banner/ekrani |
| `reader.highlightsSync` | bool | `true` | Iqtiboslarni serverga yozish |
| `book.formatSync` | bool | `false` | `"Sinxron · 22%"` bloki (moslik tayyor bo'lmaguncha) |
| `search.bookRequests` | bool | **`false`** | `"Kitob so'rash"` — v2.0 ilovasida yo'q (P2, §2.31); `POST /book-requests` ishga tushganda yoqiladi |
| `payments.promoCodes` | bool | **`false`** | Promokod maydoni (ilovada hozir yashirilgan); `POST /promo-codes/validate` ishga tushganda yoqiladi |
| `navigation.achievementsTab` | bool | `true` | Pastki navigatsiyadagi "Yutuqlar" tabi (`V2NavBar`) |

- Ixtiyoriy: foydalanuvchi segmenti bo'yicha (platforma, ilova versiyasi, foiz rollout) — **Tavsiya**.
- **Ochiq savol (egasi hal qiladi) — yillik marafon va yillik reyting (Q18, 2026-10-20):** bu yerdagi seed `gamification.yearlyChallenge = true` va §2.14 dagi yillik reyting turlari `isEnabled = true`; `BACKEND_API.md §5 Q18` esa launch (oktabr oxiri) yilida ularni qaror kelguncha `false` qilishni tavsiya qiladi. Qaysi standart qo'yilishini egasi tanlaydi. Backend qiymatni hard-code qilmaydi — faqat shu flag va `leaderboards.types[].isEnabled` ni o'qiydi.
- Ilova: `app-config.featureFlags`. Settings kaliti: `featureFlags`.
- Audit: har o'zgarish.

### 2.2. Gamification umumiy sozlamalari

| Maydon | Tur | Validatsiya | Standart | Dalil |
|---|---|---|---|---|
| `timezone` | string (IANA) | faqat ro'yxatdan | `Asia/Tashkent` | foydalanuvchilar O'zbekistonda; `BACKEND_API.md §1.3` |
| `dayBoundaryTime` | `HH:mm` | 00:00–06:00 | `03:00` | `Gamification.dc.html: rules[0]` *"The day ends at 03:00 local time"* |
| `currencyName` | i18n string | majburiy | `{ uz: "yong'oq" }` | hamma ekranlarda `"yong'oq"` |
| `currencyIconUrl` | image (`POST /admin/uploads`) | SVG/PNG | flat to'q sariq yong'oq | `Gamification.dc.html`: *"The flat orange acorn glyph is the currency yong'oq"* |
| `lateEventStreakWindowHours` | int | 0–168 | `72` | **Tavsiya** (`BACKEND_API.md §4.6`); **faqat server** (app-config'ga chiqmaydi) |
| `principlesNote` | — | — | — | (faqat ma'lumot) *"Gamification lives in one Home widget, the Profile card and the Yutuqlar screen. Never inside the reading page."* |

Settings kaliti: `gamification` → `app-config.gamification.{timezone, dayBoundaryTime, currency}`. Kun chegarasi faqat shu yerda (`dayBoundaryTime`) — boshqa bo'limlar (seriya, reyting `resetTime`) shundan o'qiydi.

### 2.3. Yong'oq qoidalari (earn rules)

Jadval ko'rinishida tahrirlanadi. Har qator:

| Maydon | Tur | Validatsiya |
|---|---|---|
| `code` | enum (o'zgarmaydi) | — |
| `title` | i18n | majburiy |
| `description` | i18n | ixtiyoriy (ilovada "Qoidalar"da ko'rsatiladi) |
| `amount` | int | 0–10 000 |
| `dailyCap` | int? | null = cheksiz; miqdor yoki hodisa soni (`capUnit: AMOUNT \| EVENTS`) |
| `params` | jsonb | qoidaga xos (quyida) |
| `countsForLeaderboard` | bool | — |
| `isActive` | bool | — |

**Standart qiymatlar:**

| `code` | Nom | Miqdor | Limit / parametr | Reytingga kiradi | Dalil |
|---|---|---|---|---|---|
| `ACTIVE_MINUTE` | O'qish yoki tinglash | **+1** / daqiqa | `dailyCap = 60` | ha | `Gamification.dc.html: earn[0]` *"Per active minute · up to 60 a day" "+1"* |
| `CHAPTER_FINISHED` | Bobni tugatish | **+5** | bir bob bir marta | ha | `earn[1]` *"Chapter finished (e-book or audio)" "+5"*; `V2ReaderEnd: "+5 yong'oq"` |
| `DAILY_GOAL` | Kunlik maqsad | **+10** | kuniga 1 | ha | `earn[2]` `"+10"`; `V2Home → Home.dc.html: "Bajarsangiz +10 yong'oq"`; `Celebration.dc.html: "+10 yong'oq"` |
| `STREAK_7` | Har 7 kunlik seriya | **+30** | `everyNDays = 7` | ha | `earn[3]` *"Every 7th consecutive goal day" "+30"* |
| `BOOK_FINISHED` | Kitobni tugatish | **+50** | `thresholdPercent = 95` (Q3; hozirgi backend sharh sharti bilan bir xil), kitobga 1 marta. **Validatsiya: ≥ 95** — mavjud sharh sharti (progress ≥ 95%) bilan bir xil bo'lishi shart; pastroq qiymat V2RateBook → sharh yozishda 403 beradi. BOOK_FINISHED, sharh sharti va `myProgress.status = FINISHED` uchalasi bitta sozlamadan o'qilishi kerak; backend sharh shartini shu qiymatdan o'qisa, cheklovni olib tashlash mumkin | ha | `earn[4]` *"Book finished (≥ 90% read or heard)" "+50"* (konsepsiya; qaror 95%); `V2RateBook: "+50 yong'oq"` |
| `REVIEW` | Sharh yozish | **+15** | `minChars = 20`, kitobga 1 marta, `requiresModeration = true` | yo'q (Q4) | `earn[5]` *"First review per book, ≥ 20 characters" "+15"*; `V2ReviewWrite: "+15 yong'oq sharh uchun — moderatsiyadan so'ng"` |
| `HIGHLIGHT` | Iqtibos saqlash | **+2** | `dailyCap = 10` (hodisa) | yo'q (Q4) | `earn[6]` *"Highlight saved · up to 10 a day" "+2"* |
| `INVITE` | Do'st taklif qilish | **+50** | `inviteeMinMinutes = 10`, `monthlyCap` (**Tavsiya** 10) | yo'q (Q4) | `earn[7]` *"Friend joins and reads 10 min" "+50"*; `Achievements.dc.html: "Do'stni taklif qilish · +50"` |
| `BADGE_UNLOCKED` | Nishon olish | nishon ta'rifidan (standart **+20**) | — | yo'q | `V2Badge: "+20 yong'oq"` |
| `SUBSCRIPTION_PURCHASED` | Obuna sotib olish | **+100** | faqat pullik to'lov | yo'q | `V2PaySuccess: "+100 yong'oq bonus"` |
| `LEADERBOARD_PRIZE` | Reyting bonusi | sovrin ta'rifidan (**+1 000**) | — | yo'q | `V2LeaderPrizes: "4–10 · 1 000 bonus yong'oq"` |

**Tizim ledger kodlari (tahrirlanmaydi; `earnRules` kalitiga qo'shilmaydi, qiymati qat'iy):** `ADMIN_ADJUSTMENT` (qo'lda tuzatish, §2.17) — reytingga **hech qachon** kirmaydi; `GIFT_ACORN_BONUS` (sovg'a qutisi / sovg'alar yo'lidagi `ACORN_BONUS`, miqdori sovg'a ta'rifidagi `params.amount`; §2.9.1) — reytingga kirmaydi (Q4); `SESSION_REVERSAL` (admin sessiyani bekor qilganda, §2.18; o'sha sessiyadan kelgan har yozuv manfiy teskari yozuv bilan qaytariladi) — `countsForLeaderboard` ni **asl yozuvdan nusxalaydi** (asl yozuv reytingga kirgan bo'lsa, reytingdan ham ayriladi). Ular `earnRules` qatorlari **emas** — faqat `BACKEND_API.md §3.5` kodlar jadvalida sanab o'tiladi. (2026-10-20 gacha `REWARD_BONUS` / `ANTI_CHEAT_REVOKE` deb atalgan.)

- "Reytingga kiradi" ustuni — Qaror Q4 (§4 #11): faqat faollik yong'oqlari (`ACTIVE_MINUTE`, `CHAPTER_FINISHED`, `BOOK_FINISHED`, `DAILY_GOAL`, `STREAK_7`). Dizayn dalili: `V2LeaderPrizes: "Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar."`
- **Bitta qiymat — bitta kalit:** yong'oq miqdori, limit va shartlar (kunlik maqsad mukofoti, taklif mukofoti va sharti, sharh `minChars`, obuna bonusi) **faqat** shu `earnRules` kalitida saqlanadi. Boshqa bo'limlar (§2.5, §2.16, §2.20, §2.24) ularni faqat ko'rsatadi; `app-config` dagi `invites.rewardAcorns`, `invites.inviteeMinMinutes`, `reviews.minCharsForReward` saqlanmaydi — backend ularni yig'ishda `earnRules` dan hosil qiladi.
- Settings kaliti: `earnRules` — **massiv** (har element yuqoridagi qator, barqaror `code` bilan; map emas, D1). Ilova: `app-config.gamification.earnRules` (xuddi shu massiv, faqat `isActive` qoidalar; Home vidjetidagi `"+10"`, BookDetail'dagi `"+15"`, taklifdagi `"+50"` shu yerdan o'qiladi; `earnRules[BOOK_FINISHED].params.thresholdPercent` — RateBook va "Tugatildi" belgisi uchun). Hujjatdagi `earnRules[CODE].…` yozuvi "massivdagi shu `code` li element" degani.
- Audit: har o'zgarish; **ogohlantirish**: miqdor o'zgarishi faqat kelajakdagi hodisalarga ta'sir qiladi.

### 2.4. Anti-cheat parametrlari

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| `ebookPageTurnWindowSec` | int | `180` (3 daq) | `Gamification.dc.html`: *"a minute counts only with a page turn in the last 3 min (e-book)"* |
| `minSecondsPerPage` | int | `6` | *"pages flipped faster than 6 s don't count"* |
| `heartbeatIntervalSec` | int (15–300) | `60` | ilovaga maslahat — heartbeat oralig'i (`BACKEND_API.md §4.2`) |
| `audioRequiresPlaying` | bool | `true` | *"or audio actually playing"* |
| `backgroundCounts` | bool | `false` | `V2LeaderPrizes: "fonda ochiq qoldirilgan kitob yong'oq bermaydi"` |
| `maxPlaybackRateCounted` | decimal | `2.0` | **Tavsiya** (pleyer maks. `2×` — `V2Speed`) |
| `maxDailyMinutes` | int | `960` (16 soat) | **Tavsiya** |
| `maxClientClockSkewMin` | int | `5` | **Tavsiya** |
| `maxOfflineEventAgeDays` | int (1–90) | `30` | **Tavsiya** (litsenziya muddati, `MOBILE_FLUTTER.md §8`) |
| `maxOfflineBackfillDays` | int (1–30) | `3` | Zaxira oynasi: offline sessiya shundan eski kunga yozilmaydi. `maxOfflineEventAgeDays` dan oshsa, server jimgina o'shanga tenglashtiradi |
| `sessionIdleTimeoutSec` | int (60–3600) | `300` | Sessiya `end` siz shuncha jim tursa server uni o'zi yopadi |
| `minChapterCoverage` | decimal (0–1) | `0.5` | Bob "tugadi" deyish uchun bob oralig'ining qancha qismi o'qilgan bo'lsin |
| `minFinishShare` | decimal (0–1) | `0.3` | Kitob "tugadi" deyish uchun kutilgan vaqtning qancha ulushi sarflansin |
| `ebookSecondsPerPage` | int (10–600) | `72` | E-kitobning kutilgan o'qish vaqti noma'lum bo'lsa, bir sahifaga shuncha soniya. `pageCount × 1.2 daq` taxmini bilan ataylab bir xil (`library.service.ts` "qancha qoldi" ni shu bilan hisoblaydi) |
| `previewCounts` | bool | `false` | Qaror: preview hisoblanmaydi. **Server bu kalitni o'qimaydi** — qoida tuzilmaviy bajariladi: sessiya `AccessService` orqali ochiladi, namuna esa kirish huquqi bermaydi, ya'ni preview sessiyasi umuman yaratilmaydi. Panelda ko'rsatilsa "ta'siri yo'q" deb belgilansin |
| `autoFlagRules` | jsonb | pastdagi jadval | **Tavsiya** |

**`autoFlagRules` — avtomatik signal qoidalari.** `null` — qoida **o'chiq**
(boolean kalitlarda `false` ham, `null` ham o'chiq degani). Oraliqdan chiqqan
yoki buzuq qiymat **standart bilan almashadi**: buzuq konfiguratsiya
anti-cheat'ni jimgina o'chirib qo'ymasligi kerak.

| Maydon | Tur | Standart | Qo'yiladigan bayroq |
|---|---|---|---|
| `longSessionMinutes` | int (30–1440) yoki `null` | `360` | `TOO_LONG` — sessiya shundan uzoq |
| `activeHoursPerDay` | int (1–24) yoki `null` | `20` | `ROUND_THE_CLOCK` — bir kunda shuncha turli soatda faollik |
| `fastPageTurnSharePercent` | int (1–100) yoki `null` | `50` | `FAST_PAGE_TURN_SHARE` — juda tez varaqlangan sahifalar ulushi |
| `uniformIntervals` | bool | `true` (yoqilgan) | `FLAT_INTERVALS` — kundagi sessiyalar uzunligi bir xil |
| `accountsPerDevice` | int (2–50) yoki `null` | `3` | `MULTI_ACCOUNT_DEVICE` — bitta qurilmada shuncha akkaunt |
| `concurrentDevices` | bool | `true` (yoqilgan) | `CONCURRENT_DEVICES` — bir vaqtda ikki qurilmada o'qish |
| `unknownDevice` | bool | `true` (yoqilgan) | `UNKNOWN_DEVICE` — sessiya ro'yxatdan o'tmagan qurilmadan. Spetsifikatsiya jadvalida yo'q, ataylab qo'shilgan: qurilma nomi ixtiyoriy bo'lgani uchun har sessiyaga tasodifiy nom berish `MULTI_ACCOUNT_DEVICE` va `CONCURRENT_DEVICES` ni aylanib o'tish yo'li edi |
| `playbackRateSignal` | decimal (1–10) yoki `null` | `null` (**o'chiq**) | `HIGH_PLAYBACK_RATE` — ijro tezligi shundan yuqori. `maxPlaybackRateCounted` dan **alohida**: u "qancha tezlikkacha vaqtni sanaymiz" (standart 2), ilova esa 4× gacha ruxsat beradi, ya'ni 2.5× oddiy foydalanuvchi tanlovi — uni signal qilish har bir tez tinglovchiga operator ishi ochardi, holbuki vaqti baribir sanalmagan |

> **Diqqat — `PUT /admin/settings/antiCheat` butun qiymatni almashtiradi
> (PATCH emas).** Panel faqat o'zi ko'rsatadigan kalitlarni yuborsa, qolganlari
> saqlangan JSON'dan **o'chib ketadi**. Hozir ular standart qiymatda, shuning
> uchun xatti-harakat o'zgarmaydi (yo'q kalit standart bilan to'ldiriladi),
> lekin admin ularning birortasini o'zgartirgan bo'lsa, o'sha qiymat jimgina
> standartga qaytadi. Shuning uchun panel formani saqlashdan oldin
> `GET /admin/settings/antiCheat` dagi obyektni **butunlay** olib, faqat
> tahrirlangan maydonlarni ustiga yozib yuborishi kerak.

Settings kaliti `antiCheat` — **faqat server**: `GET /settings` `antiCheat` kalitini **hech qachon** qaytarmaydi (oq ro'yxatda yo'q), `/app-config` ga ham to'liq holda chiqmaydi. `/app-config` yig'ilganda undan faqat ilovaga kerak bo'lgan **3 ta maslahat maydoni** `app-config.gamification.antiCheat` ga nusxalanadi: `ebookPageTurnWindowSec` (180), `minSecondsPerPage` (6), `heartbeatIntervalSec` (standart **60**) (admin `docs/v2-api/gamification-core.md` §2 dagi `pick`). Qolganlari (`maxDailyMinutes`, `maxPlaybackRateCounted`, `autoFlagRules` va h.k.) chiqmaydi. Eslatma: ilovada hozir faol oyna 3 daq va heartbeat 30 s qattiq yozilgan — maslahat maydonlarini o'qish ilova yangilanishi bilan.

### 2.5. Kunlik maqsad variantlari va eslatma

**Variantlar ro'yxati** (tartiblanadi, 2–6 ta):

| Maydon | Tur | Validatsiya | Standart (dalil: `V2Goal → GoalSheet.dc.html`) |
|---|---|---|---|
| `minutes` | int | 1–240, unique | `5`, `10`, `20`, `30` |
| `name` | i18n | majburiy | `Yengil`, `Muntazam`, `Jiddiy`, `Ishtiyoqli` |
| `description` | i18n | ixtiyoriy | `~35 sahifa haftasiga`, `~70 sahifa haftasiga`, `~140 sahifa haftasiga`, `~210 sahifa haftasiga` |
| `isDefault` | bool | aynan bittasi `true` | `20` (`state = { picked: 20 }`) |
| `sortOrder` | int | — | 1..4 |

Eslatma: `Gamification.dc.html: earn[2]` ham *"(5 / 10 / 20 / 30 min)"* deydi.

**Umumiy:**

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| `goalChangeAppliesFrom` | enum `NEXT_DAY \| IMMEDIATE` | `NEXT_DAY` (qaror; ilova matni shunga tayanadi) | `GoalSheet: "Yangi maqsad ertadan boshlanadi — bugungi seriya buzilmaydi."` `NEXT_DAY` da ham **pasaytirish bugun faollik bo'lmagan kunda darhol** kuchga kiradi (BACKEND_API §3.3, 2026-11-02) |
| `reminderDefaultEnabled` | bool | `true` | `Notifications.dc.html: "O'qish eslatmasi" on` |
| `reminderDefaultTime` | `HH:mm` | `21:00` | `GoalSheet: "Har kuni 21:00"`; `Notifications.dc.html: "Har kuni 21:00"` |
| `reminderSkipIfGoalDone` | bool | `true` | `"maqsad bajarilsa yuborilmaydi"` |
| `reminderMaxPerDay` | int | `1` | `Gamification.dc.html: principles[2]` *"At most one reminder a day"* |
| `sheetTitle`, `sheetSubtitle` | i18n | `Kunlik maqsadingiz`, `Kuniga qancha vaqt ajrata olasiz? Keyin o'zgartirsa bo'ladi.` | `GoalSheet` |
| `removedOptionMigration` | enum `NEAREST \| DEFAULT` | `NEAREST` | faqat server; quyida |

Settings kaliti: `dailyGoal`. Ilova: `app-config.goal` (`removedOptionMigration` — faqat server). Server: `PUT /me/goal` faqat shu ro'yxatdagi `minutes` ni qabul qiladi. Kunlik maqsad mukofoti — faqat `earnRules[DAILY_GOAL].amount` (§2.3), bu yerda saqlanmaydi.

**Qoidalar (ilova shunga tayanadi, `BACKEND_API.md §3.3`):**
- Maqsad o'zgarishi **har doim** ertangi o'qish kunidan kuchga kiradi (`pendingMinutes`, `pendingFrom`), birinchi o'zgarish ham. Yangi foydalanuvchining bugungi maqsadi — `isDefault` varianti (20); "maqsad hali yo'q" holati bo'lmaydi.
- `minutes` bugungi `goalMinutes` ga teng bo'lsa — kutilayotgan o'zgarish bekor qilinadi; `pendingMinutes` ga teng bo'lsa — hech narsa o'zgarmaydi; kun ichida bir necha marta o'zgarsa — oxirgisi kuchda.
- Ilova har doim `minutes`, `reminderEnabled`, `reminderTime` uchalasini yuboradi (faqat eslatma o'zgarganda ham); `reminderEnabled=false` bo'lsa ham `reminderTime` saqlanadi. Eslatma vaqti va yoqilganligining yagona manbai — foydalanuvchining `reminderEnabled` + `reminderTime` (`HH:mm`, 24 soat, foydalanuvchi tanlaydi; faqat `PUT /me/goal` yozadi). `notifications/preferences` dagi `REMINDER` turi bunga **bog'lanmagan** — bu ikki **mustaqil** bayroq, server ularni AND bilan birlashtiradi (`BACKEND_API.md §3.3`): push yuboriladi, agar `preferences.enabled && REMINDER ∉ disabledTypes && reminderEnabled && !goalReached`. Birini o'zgartirish ikkinchisini o'zgartirmaydi.
- `reminderMaxPerDay` va `reminderSkipIfGoalDone` admin'da sozlanadigan bo'lib qoladi (admin panelda bor), standartlari qarorga teng: `NEXT_DAY`, `1`, `true` — kuniga ko'pi bilan bitta eslatma, maqsad bajarilgan kuni yuborilmaydi.

Audit: variant o'chirilsa, uni tanlagan foydalanuvchilar uchun **migratsiya qoidasi** — admin tanlaydi: `removedOptionMigration: NEAREST | DEFAULT` (standart `NEAREST` — eng yaqin daqiqa, teng bo'lsa kichigi; `DEFAULT` — `isDefault` variant); ko'chirish ertangi o'qish kunidan.

### 2.6. Seriya va muzlatgich

| Maydon | Tur | Validatsiya | Standart | Dalil |
|---|---|---|---|---|
| `dayCountsWhen` | enum `GOAL_MET \| ANY_ACTIVITY` | — | `GOAL_MET` | `rules[0]` *"A day counts when the daily goal is met."* |
| `freezeGrantWeekday` | enum MON..SUN / `NONE` | — | `MON` | `rules[1]` *"one is granted every Monday"* |
| `freezeGrantAmount` | int | 0–3 | `1` | *"One automatic streak freeze per week"* |
| `freezeMaxStored` | int | 0–10 | `2` | *"max 2 stored"* |
| `freezeAutoUse` | bool | — | `true` | *"used automatically on a missed day"*; `Rewards.dc.html: "O'tkazib yuborilgan kunda avtomatik ishlaydi"` |
| `rewardFreezesRespectCap` | bool | — | `true` (qaror) | `Rewards.dc.html: "Seriya muzlatgich × 2"` |
| `frozenDayExtendsStreak` | bool | — | `false` (**Tavsiya**) | — |
| `showBestStreakOnLoss` | bool | — | `true` | `principles[1]` *"Losing a streak shows your best streak"* |
| `calendarMonthsBack` | int | 1–60 | `12` | seriya kalendari (`V2StreakCalendar`) necha oy orqaga ko'rinadi: `firstMonth` = max(foydalanuvchining birinchi faollik oyi, joriy oy − (`calendarMonthsBack` − 1)) (`BACKEND_API.md §3.4`) |

Settings kaliti: `streak`. Ilova: `app-config.streak` (Achievements'dagi `"1 ta muzlatgich bor"` shaxsiy qiymat — `GET /me/gamification`). Kun tugash vaqti bu yerda emas — `gamification.dayBoundaryTime` (§2.2).

### 2.7. Darajalar

Ro'yxat (tartib = daraja raqami):

| Maydon | Tur | Validatsiya |
|---|---|---|
| `number` | int | 1.., ketma-ket |
| `code` | string | unique, o'zgarmaydi |
| `name` | i18n | majburiy |
| `minAcorns` | int | qat'iy o'suvchi; 1-daraja = 0 |
| `iconUrl` / `color` | image (`POST /admin/uploads`) / hex | ixtiyoriy |
| `unlocks[]` | ro'yxat: `{ type: AVATAR \| FRAME \| GIFT_BOX \| BADGE \| FEATURE, refId, title i18n }` | — |
| `unlockDescription` | i18n | Gamification taxtasidagi matn |

**Standart qiymatlar** (`Gamification.dc.html: ranks[]`):

| № | `code` | Nom | `minAcorns` | Ochiladi |
|---|---|---|---|---|
| 1 | `HAVASKOR` | Havaskor | 0 | *Start · squirrel avatar* |
| 2 | `KITOBXON` | Kitobxon | 300 | *+2 mascot avatars* (`V2Rewards: "300 — Kitobxon avatarlari — 2 ta yangi maskot avatari"`) |
| 3 | `BILIMDON` | Bilimdon | 1 500 | *Profile frame colours*; `V2LevelUp: "Profil uchun oltin ramka"`, `"Yangi sovg'a qutisi tayyor"` |
| 4 | `DONISHMAND` | Donishmand | **3 000** (yakuniy dizayn `V2LevelUp`; konsepsiyada 5 000 edi) | *Early-access badge* (oltin ramka — Bilimdon'da) |
| 5 | `ALLOMA` | Alloma | 15 000 | *Special pose avatar · yearly card*; `V2Rewards: "15 000 — Muallif imzosi bilan kitob — Alloma darajasi sovg'asi"` |

- Validatsiya: chegarani pasaytirish → ko'p foydalanuvchi bir vaqtda daraja oladi; panel **oldindan ko'rish** ko'rsatsin: "Bu o'zgarish N foydalanuvchini X-darajaga ko'taradi" (**Tavsiya**) — bu kalit maydoni emas, operatsion endpoint (`ADMIN_API.md`). Daraja hech qachon pasaymaydi.
- Settings kaliti: `levels`. Ilova: `app-config.levels` (Profil: `"2-daraja · Kitobxon"`, `"Bilimdon'gacha 260"`; AvatarSheet: `"Bilimdon darajasiga 260 yong'oq qoldi"`).

### 2.8. Nishonlar

| Maydon | Tur | Validatsiya |
|---|---|---|
| `code` | string | unique, o'zgarmaydi |
| `name`, `description` | i18n | majburiy |
| `iconUrl` | **faqat SVG (bir rangli)** — ilova `SvgPicture` bilan o'zi bo'yaydi; `POST /admin/uploads` | majburiy |
| `icon` | zaxira ikonka kaliti (ro'yxatdan tanlanadi): `book \| check \| flame \| moon \| quote \| star \| headphones \| spark \| trophy` | `iconUrl` bo'lmasa ishlatiladi; standart `star` |
| `style` | enum `GOLD \| BLUE` (dizayndagi `on` / `blue`) | har nishonda to'ldiriladi; `LOCKED` qiymati yo'q (qulf — `unlockedAt == null`) |
| `conditionType` | enum (quyida) | — |
| `conditionParams` | jsonb | tur bo'yicha validatsiya |
| `target` | int | ≥ 1 (progress `current/target`) |
| `rewardAcorns` | int | standart 20 (`V2Badge: "+20 yong'oq"`) |
| `showProgressWhenLocked` | bool | `true` (*"locked ones show progress"*) |
| `isHidden` | bool | yashirin nishon (ochilmaguncha ko'rinmaydi) — **Tavsiya** |
| `isActive`, `sortOrder` | — | — |
| `awardType` | enum `AUTO \| MANUAL \| PRIZE` | reyting nishonlari `PRIZE` |

**`conditionType` ro'yxati:** `BOOKS_OPENED`, `BOOKS_FINISHED`, `AUDIOBOOKS_FINISHED`, `STREAK_DAYS`, `SESSIONS_AFTER_TIME {time, distinctNights}`, `SESSIONS_BEFORE_TIME {time}`, `HIGHLIGHTS_COUNT`, `REVIEWS_APPROVED`, `YEARLY_CHALLENGE_DONE`, `MINUTES_TOTAL`, `LEADERBOARD_RANK {scope, period, rankFrom, rankTo}`.

**Standart 12 ta** (`Gamification.dc.html: badges[]`, *"12 at launch"*):

| `code` | Nom | Shart | target | style |
|---|---|---|---|---|
| `FIRST_STEP` | Ilk qadam | BOOKS_OPENED | 1 | GOLD |
| `FIRST_BOOK` | Birinchi kitob | BOOKS_FINISHED | 1 | GOLD |
| `STREAK_7` | 7 kun | STREAK_DAYS | 7 | GOLD |
| `NIGHT_READER` | Tungi kitobxon | SESSIONS_AFTER_TIME `{time: "22:00", distinctNights: true}` | 5 | BLUE |
| `QUOTE_LOVER` | Iqtibosshunos | HIGHLIGHTS_COUNT | 25 | BLUE |
| `REVIEWER` | Sharhchi | REVIEWS_APPROVED | 5 | GOLD |
| `LISTENER` | Tinglovchi | AUDIOBOOKS_FINISHED | 5 | GOLD |
| `STREAK_30` | 30 kun | STREAK_DAYS | 30 | GOLD |
| `BOOKS_5` | 5 kitob | BOOKS_FINISHED | 5 | GOLD |
| `EARLY_BIRD` | Tong yulduzi | SESSIONS_BEFORE_TIME `{time: "07:00"}` | 5 | BLUE |
| `STREAK_100` | 100 kun | STREAK_DAYS | 100 | GOLD |
| `MARATHONER` | Marafonchi | YEARLY_CHALLENGE_DONE | 1 | GOLD |

(Dizaynda qulflangan 6 ta nishonning rangi yo'q edi — standart `style` taklif; admin o'zgartiradi.)

**Reyting nishonlari** (`awardType = PRIZE`): `FRIENDS_CHAMPION` «Do'stlar chempioni» (`V2LeaderFriends: "Hafta g'olibiga «Do'stlar chempioni» nishoni"`), `MONTH_SILVER` «Oy kumushi», `MONTH_BRONZE` «Oy bronzasi» (`V2LeaderPrizes`), `ALLOMA_2026` «Alloma 2026» (`"Top 100 — Maxsus «Alloma 2026» nishoni va ramka"`).

- Qo'lda berish/olib qo'yish — §2.17.
- Statistika ustuni: ega bo'lganlar soni va `rarityPercent` (`V2Badge: "O'quvchilarning atigi 12% ida bor."`) — faqat o'qish uchun; kalit hujjatida saqlanmaydi, operatsion endpoint (`GET /admin/gamification/badges/stats`, `ADMIN_API.md`).
- Settings kaliti: `badges`. Ilova: **`GET /me/badges` to'liq element** qaytaradi (`code, name, description, iconUrl, icon, style, progress, unlockedAt, rarityPercent, rewardAcorns`; qulfli nishonda ham `name` va `description` majburiy) — ilova katalogni `app-config.badges` bilan birlashtirmaydi (`BACKEND_API.md §3.7`). `app-config.badges` — katalog ma'lumoti sifatida qoladi.
- Audit: shart o'zgarsa — "qayta hisoblash" (orqaga sanab berish) **v2 da yo'q** (§4 #7, Q18 — backfill yo'q); keyinroq qo'shilsa — faqat launch'dan keyingi faollik bo'yicha, nishon olib qo'yilmaydi.

### 2.9. Sovg'alar: katalog, sovg'alar yo'li, seriya sovg'alari

**2.9.1. Sovg'a ta'rifi (reward definition)**

| Maydon | Tur | Validatsiya |
|---|---|---|
| `code` | string | unique |
| `title`, `subtitle` | i18n | majburiy / ixtiyoriy |
| `type` | enum `STREAK_FREEZE \| SUBSCRIPTION_TRIAL \| SUBSCRIPTION_GRANT \| PROMO_CODE \| AVATAR_PACK \| PROFILE_FRAME \| PHYSICAL_ITEM \| ACORN_BONUS \| BADGE \| GIFT_BOX` | — |
| `params` | jsonb | tur bo'yicha (kanonik nomlar, `BACKEND_API.md §3.11` bilan bir xil): `STREAK_FREEZE` — `count`; `SUBSCRIPTION_TRIAL` — `tier`, `days`, `activateWithinDays` (inventardagi `activateBefore` — server hisoblaydigan sana); `SUBSCRIPTION_GRANT` — `tier`, `days` (obuna kunlari darhol qo'shiladi, Q11); `PROMO_CODE` — `percent`, `planIds[]`, `validDays`; `AVATAR_PACK` — `avatarCodes[]`; `PROFILE_FRAME` — `frameCode`; `PHYSICAL_ITEM` — `requiresAddress`; `ACORN_BONUS` — `amount` (ledger kodi `GIFT_ACORN_BONUS`, reytingga kirmaydi); `BADGE` — `badgeCode`; `GIFT_BOX` — `boxCode` |
| `iconUrl` | image (`POST /admin/uploads`) | — |
| `stockLimit` | int? | ixtiyoriy (null — cheksiz); quyida |
| `isActive` | bool | — |

**`PROMO_CODE` sovg'alari — hozircha o'chiq (2026-10-20):** ilova checkout'da to'liq tarif narxini ko'rsatadi, Payme esa chegirmali `amount` ni yechadi (`BACKEND_API.md §3.11`, §3.31). Shuning uchun ilova `subscribe.amount` ni ko'rsatmaguncha `PROMO_CODE` turidagi sovg'alar (`PROMO_10`, `PROMO_50`) seed'da va tavsiya sifatida **`isActive=false`** — server ularni bermaydi (yo'l/seriya qadamida va qutilarda ham). Ilova yangilangach admin yoqadi.

**Stock:** v2 da ombor hisobi yo'q. Sovg'a ta'rifida ixtiyoriy `stockLimit` (null — cheksiz). Server berilganlar sonini `user_rewards` dan sanaydi va limitga yetganda shu sovg'ani berishni to'xtatadi; qutida bo'lsa, qolgan tarkib og'irliklari bo'yicha tanlanadi. Kalit hujjati (`isActive`) server tomonidan o'zgartirilmaydi. (Sovrinlardagi `quantity` — bitta g'olibga beriladigan dona soni, stock emas.)

**2.9.2. Sovg'alar yo'li (acorn milestones)** — `V2Rewards → Rewards.dc.html: road[]`, sarlavha `"Sovg'alar yo'li · yong'oq yig'ilgani sari"`:

| `atAcorns` | Sovg'a | Turi / parametrlar | Standart matn |
|---|---|---|---|
| 300 | Kitobxon avatarlari | `AVATAR_PACK` (2 ta) | `"2 ta yangi maskot avatari"` |
| 700 | 3 kunlik Gold sinovi | `SUBSCRIPTION_TRIAL {tier: GOLD, days: 3, activateWithinDays: …}` | `"Audiokitoblarni bepul sinab ko'ring"`; inventarda `"31.10.2026 gacha faollashtiring"` |
| 1 000 | Sovg'a qutisi | `GIFT_BOX {boxCode: ROAD_BOX}` (reward kodi `GIFT_BOX_ROAD`) | `"Ichida tasodifiy sovg'a bor"` — Q1: dizayndagi "Oltin profil ramkasi" sovg'a qutisiga almashtirilgan; oltin ramka faqat Bilimdon darajasida |
| 1 500 | Obunaga 10% chegirma | `PROMO_CODE {percent: 10, planIds: all}` — hozircha `isActive=false` (§2.9.1) | `"Istalgan tarif uchun promokod"` |
| 2 500 | 7 kun Gold bepul | `SUBSCRIPTION_GRANT {tier: GOLD, days: 7}` | `"Barcha audiokitoblar bir hafta"` |
| 5 000 | Falaq Nashr bosma kitobi | `PHYSICAL_ITEM {requiresAddress: true}` | `"Tanlangan kitob uyingizga yetkaziladi"` |
| 15 000 | Muallif imzosi bilan kitob | `PHYSICAL_ITEM` | `"Alloma darajasi sovg'asi"` |

Maydonlar: `atAcorns` (int, qat'iy o'suvchi), `rewardCode`, `sortOrder`, `isActive`. Holatlar (`Olindi`, `Keyingi · 83%`, qulf) server hisoblaydi.

**2.9.3. Seriya sovg'alari** — `Rewards.dc.html: streak[]`:

| `streakDays` | Sovg'a | Takrorlanadi? |
|---|---|---|
| 7 | Muzlatgich (sovg'a qutisi orqali — `V2Gift: "7 KUNLIK SERIYA"`, `"Seriya muzlatgich × 1"`) | ha, har 7 kunda (7, 14, 21…) — qaror |
| 30 | 50% chegirma (`PROMO_CODE {percent: 50}`; hozircha `isActive=false`, §2.9.1) | yo'q |
| 100 | 1 oy Gold (`SUBSCRIPTION_GRANT {tier: GOLD, days: 30}`) | yo'q |

Maydonlar: `streakDays`, `rewardCode` yoki `giftBoxCode`, `repeatable` (bool), `isActive`.

- "Keyingi sovg'a" sarlavhasi (`"KEYINGI SOVG'A Obunaga 10% chegirma"`) — avtomatik (yo'ldagi keyingi element).
- Rewards ekrani `"Qoidalar"` tugmasi (aria `"Qoidalar"`) uchun matn: `rules[]` (i18n ro'yxat — har band alohida; ilova ro'yxat ko'rsatadi) → `app-config.rewards.rules[]`.
- Settings kaliti: `rewards` → `app-config.rewards.{road, streak, rules[]}` (`catalog` — sovg'a ta'riflari §2.9.1 — faqat server). Ilova: `app-config.rewards` (yo'l va seriya sovg'alari) + `GET /me/rewards` (holat).
- **Moderatsiya:** jismoniy sovg'alar navbati — §2.15 dagi yetkazib berish ekrani bilan umumiy.

### 2.10. Sovg'a qutilari (gift box)

| Maydon | Tur | Validatsiya | Standart |
|---|---|---|---|
| `code` | string | unique | `STREAK_7_BOX` |
| `title` | i18n | — | `"7 kunlik seriya sovg'asi"` (`Rewards.dc.html`), `"Sizga sovg'a bor"` (`GiftOpen`) |
| `eyebrow` | i18n | — | `"7 KUNLIK SERIYA"` |
| `trigger` | enum `STREAK_DAYS \| LEVEL_UP \| MANUAL \| CAMPAIGN` + param | — | `STREAK_DAYS: 7`; `LEVEL_UP` (`V2LevelUp: "Yangi sovg'a qutisi tayyor"`) |
| `contents[]` | `{ rewardCode, weight }` | weight > 0; yig'indi > 0 | `[{ STREAK_FREEZE ×1, weight: 100 }]` (dizaynda yagona natija) |
| `openWithinDays` | int? | — | null |
| `resultMessage` | i18n shablon | `{streakDays}` o'zgaruvchisi | `"Bir kun o'qiy olmasangiz ham, {streakDays} kunlik seriyangiz saqlanib qoladi."` |

**Standart qutilar:**

| `code` | `eyebrow` | `trigger` | `contents[]` |
|---|---|---|---|
| `STREAK_7_BOX` | `"7 KUNLIK SERIYA"` | `STREAK_DAYS: 7` | `STREAK_FREEZE ×1` (100) |
| `LEVEL_BOX` | `"YANGI DARAJA"` | `LEVEL_UP` (Bilimdon, `V2LevelUp: "Yangi sovg'a qutisi tayyor"`) | Q9 pool — admin to'ldiradi |
| `ROAD_BOX` | `"SOVG'ALAR YO'LI"` | `MANUAL` (sovg'alar yo'li orqali, 1 000 yong'oq — §2.9.2) | `FREEZE_1` (50), `GOLD_TRIAL_3D` (30), `PROMO_10` (20) — **Tavsiya**, Q9 |

- Og'irlikli tasodifiy tarkib — **Qaror Q9** (dizayn faqat bitta natijani ko'rsatadi; `BACKEND_API.md §3.11`). Natija ochish vaqtida serverda aniqlanadi.
- Panel: har kontent ehtimolini % da ko'rsatsin; `stockLimit` ga yetgan sovg'a server tomonidan tanlovdan chiqariladi (§2.9.1 "Stock"; kalit hujjati o'zgartirilmaydi).
- Settings kaliti: `giftBoxes`. Ilova natijani serverdan oladi; `app-config.giftBoxes` da faqat `code/title/eyebrow` (`contents` — faqat server).

### 2.11. Avatarlar va profil ramkalari

**Avatar:**

| Maydon | Tur | Validatsiya | Standart (dalil) |
|---|---|---|---|
| `id` / `code` | string | unique | — |
| `name` | i18n | majburiy | `Olmaxon`, `Kitobxon`, `Bog'bon` (`AvatarSheet.dc.html`); `Xursand`, `O'ychan`, `Hayratda` (`EditProfile.dc.html`) |
| `imageUrl` | PNG/WebP (kvadrat, ≥ 256px; `POST /admin/uploads`) | majburiy | maskot pozalari (`assets/*.png`) |
| `unlockType` | enum `DEFAULT \| LEVEL \| REWARD \| PRIZE` | — | — |
| `unlockLevel` | int? | 1–5 | Olmaxon/Kitobxon/Bog'bon — ochiq; `'3-daraja'` ×2, `'4-daraja'` ×2, `'5-daraja'` ×1 (`AvatarSheet`); `'Hayratda — 3-darajada ochiladi'` (`EditProfile`) |
| `isDefault` | bool | bittasi | `Olmaxon` (`open('var(--av1)', 'Olmaxon', true)`) |
| `sortOrder`, `isActive` | — | — | — |

Eslatma: konsepsiyada 1-daraja *"squirrel avatar"*, 2-daraja *"+2 mascot avatars"*, 5-daraja *"Special pose avatar"* — dizayn ekranlari bilan to'liq mos emas; nashriyot yakuniy taqsimotni kiritadi.

**Ramka:** `id`, `name`, `imageUrl`/`color` (`POST /admin/uploads`), `unlockType` (`LEVEL`/`REWARD`/`PRIZE`), `unlockLevel` — standart: "Oltin ramka" — `unlockType: LEVEL`, `unlockLevel: 3` (Bilimdon, Q1; `V2LevelUp` 3-daraja), "«Top 10» profil ramkasi", "«Alloma 2026» ramka".

- Settings kaliti: `avatars` (ramkalar ham shu hujjat ichida). Ilova: `app-config.avatars`, `app-config.frames`. Qulf matni (`"3-darajada ochiladi"`) ilovada `unlockLevel` dan yasaladi.
- Moderatsiya: foydalanuvchi avatarini majburan standartga qaytarish (agar shaxsiy rasm yuklash qolsa) — §2.17.

### 2.12. Yillik marafon

| Maydon | Tur | Validatsiya | Standart | Dalil |
|---|---|---|---|---|
| `year` | int | — | `2026` | `Achievements.dc.html: "2026 marafoni"` |
| `title` | i18n shablon | `{year}`, `{target}` | `"{year} marafoni · {target} kitob"` | `"2026 marafoni · 24 kitob"` |
| `defaultTargetBooks` | int | 1–365 | `24` | `"24 kitob"` |
| `userCanChangeTarget` | bool | — | `false` (qaror) | dizaynda o'zgartirish tugmasi yo'q |
| `targetOptions[]` | int[] | — | `[12, 24, 36, 52]` (**Tavsiya**, faqat `userCanChangeTarget=true` bo'lsa) | — |
| `countsAudio` | bool | — | `true` | `"o'qish va tinglash"` |
| `completionBadgeCode` | ref | — | `MARATHONER` | `Gamification.dc.html: "Marafonchi — Yearly challenge done"` |
| `targetsByYear` | `{"YYYY": int}` | `{"2026": 4}` | yil 4 raqam, maqsad 1–365 | Yil bo'yicha maqsad (2026 — mini-marafon). Ro'yxatda yo'q yil `defaultTargetBooks` ni oladi. |
| `startDate` | date \| null | `null` | — | **v2 launch kuni** — "ortda" hisobi va eski (v1) o'qishlar chegarasi. Prodga chiqishda yoziladi. |

Settings kaliti: `yearlyChallenge`. Ilova: `app-config.yearlyChallenge`.

### 2.13. Yil yakuni (Wrapped)

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| `year` | int | 2026 | `V2Wrapped: "Yil yakuni · 2026"` |
| `availableFrom`, `availableUntil` | datetime | 20.12 – 31.01 (standart, Q17) | — |
| `minActivityMinutes` | int | 60 (**Tavsiya**: juda kam o'qiganlarga ko'rsatilmaydi); faqat server | — |
| `maxTopPercent` | int | 50 (1–100); faqat server. `topPercent` shundan katta bo'lsa `TOP_PERCENT` kartasi yuborilmaydi | — |
| `cards[]` | tanlov + tartib: `TOP_PERCENT`, `BOOKS`, `PAGES`, `HOURS`, `LONGEST_BOOK`, `FAVORITE_CATEGORY`, `LONGEST_STREAK` | hammasi yoqiq | `"Siz o'quvchilarning eng faol 8% idasiz"`, `"23 kitob · 4 120 bet · 86 soat"`, `"Eng uzoq o'qilgan kitob"`, `"Sevimli janr"`, `"Eng uzun seriya"` |
| `texts` | i18n shablonlar | `"{name}, SIZNING YILINGIZ"` | `"ALI, SIZNING YILINGIZ"` |
| `recomputeNow` | tugma | — | cron'ni qo'lda ishga tushirish — kalit maydoni emas, operatsion endpoint (`ADMIN_API.md`) |

Settings kaliti: `wrapped`. Ilova: `app-config.wrapped` (+ `featureFlags.gamification.wrapped`; ilova `flag && oyna ichida` bo'lsa ko'rsatadi).

### 2.14. Reytinglar

**Reyting turi** (har kombinatsiya alohida yozuv):

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| `scope` | enum `FRIENDS \| GLOBAL` (saqlash uchun; **API'da kichik harf** bilan qaytariladi: `friends \| global`) | — | `V2LeaderFriends: "Do'stlar | Global"` |
| `period` | enum `WEEK \| MONTH \| YEAR` (API'da `week \| month \| year`) | — | `"Hafta | Oy | Yil"` |
| `isEnabled` | bool | hammasi `true` (seed; `period: YEAR` turlari uchun — **Ochiq savol (egasi hal qiladi)**, §2.1) | `isEnabled=false` bo'lsa ham `GET /leaderboards` `200` qaytaradi (ilova 6 kombinatsiyaning hammasini so'raydi) |
| `weekStartsOn` | enum | `MON` (Q5) | — |
| `resetTime` | `HH:mm` | `03:00` (o'qish kuni chegarasi) | — |
| `topListSize` | int | 50 | ekranda 5–6 qator + "o'zim"; `GET /leaderboards` da `limit` berilmasa shu qiymat (ko'pi bilan 100, `BACKEND_API.md §3.14`) |
| `nextTargetMode` | enum `NEXT_USER \| TOP_N \| TOP_PERCENT` + qiymat | FRIENDS: `NEXT_USER`; GLOBAL/MONTH: `TOP_N 1000`; GLOBAL/YEAR: `TOP_PERCENT 10` | `"Madinaga yetish uchun 44 yong'oq"`, `"Top 1000'gacha 64 yong'oq qoldi"`, `"Top 10% gacha 410 yong'oq qoldi"` |
| `rowSubtitleMode` | enum `REGION_STREAK \| REGION_BOOKS \| YESTERDAY_MINUTES \| NONE` | GLOBAL: region + seriya/kitoblar; FRIENDS: kechagi daqiqa/seriya | `"Samarqand · 41 kun seriya"`, `"Farg'ona · 12 ta kitob"`, `"Kecha 40 daqiqa o'qidi"`, `"3 kun seriya"` |
| `prizeBanner` | `{ isEnabled, eyebrow (i18n shablon, {MONTH} / {year}), text (i18n) }` (admin panelda shunday amalga oshirilgan) | `isEnabled`: FRIENDS/WEEK, GLOBAL/MONTH, GLOBAL/YEAR — `true`. FRIENDS/WEEK: text `"Hafta g'olibiga «Do'stlar chempioni» nishoni"`; GLOBAL/MONTH: eyebrow `"{MONTH} SOVRINI"`, text `"1-o'ringa 1 yillik Gold obuna + imzoli kitoblar to'plami"`; GLOBAL/YEAR: eyebrow `"{year} · YIL KITOBXONI"`, text `"Muallif bilan uchrashuv + 1 yillik Gold + nashriyot kitoblari"` | `V2LeaderFriends/Month/Year`. API: `prizeBanner { eyebrow, text, prizesUrl }`, shablonni server to'ldiradi; `isEnabled=false` → `prizeBanner: null` |
| `minMinutesToAppear` | int | **GLOBAL — 10** (Tavsiya: ro'yxatni bo'sh akkauntlardan tozalash), **FRIENDS — 0** (#29.2: do'stlar ro'yxatida hamma do'st ko'rinishi kerak, aks holda yangi do'st hech qayerda ko'rinmaydi — ilovada alohida do'stlar ro'yxati yo'q); faqat server | Sovrin sharti bu sondan o'qilmaydi — `autoAward.minMinutes` (quyida) |

**Umumiy qoidalar:**

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| `pointsSource` | earn-rule `countsForLeaderboard` (§2.3) | — | `"Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar."` |
| `tieBreak` | enum | `FIRST_REACHED` | `"Ochkolar teng bo'lsa — birinchi yetib kelgan oldinda turadi."` |
| `globalParticipationDefault` | enum `PUBLIC \| ANONYMOUS \| HIDDEN` | `PUBLIC` (qaror; ism + familiya bosh harfi) | `"Global reytingda ishtirok ixtiyoriy: Sozlamalarda ismni yashirish mumkin."` |
| `anonymousNameTemplate` | i18n | `"Kitobxon #{n}"` (**Tavsiya**) | — |
| `rulesText[]` | i18n ro'yxat | dizayndagi 5 qoida | `V2LeaderPrizes: "Qoidalar"` |
| `disclaimer` | i18n | `"Sovrinlar namuna sifatida ko'rsatilgan — aniq ro'yxatni nashriyot tasdiqlaydi."` | `V2LeaderPrizes` |

Settings kaliti: `leaderboards` (`types[]` + umumiy qoidalar). Ilova: `app-config.leaderboards` (tablar, matnlar) + `GET /leaderboards`, `GET /leaderboards/prizes`. Admin'dagi `FRIENDS | GLOBAL`, `WEEK | MONTH | YEAR` (`leaderboards.types[]`, `prizes.tables[]`) — faqat saqlash uchun; backend mobil API javoblarida (so'rov parametrlari, `GET /leaderboards`, `/leaderboards/prizes`, `/me/leaderboard-awards`, `LEADERBOARD_WIN` payload, `/me/stats.period`) **kichik harfga** o'giradi — ilova katta-kichik harfni farqlaydi (`BACKEND_API.md §3.14`).

### 2.15. Sovrinlar, g'oliblarni tasdiqlash va yetkazib berish

**2.15.1. Sovrin jadvali** — settings kaliti `prizes`: har `scope + period` uchun **bitta shablon** (`tables[]`; matnlarda `{month}` / `{year}` o'zgaruvchilari). Davr yopilganda server shablondan snapshot oladi (g'oliblar bilan birga, `/admin/leaderboard-periods/:id/winners` — `ADMIN_API.md`); oylik nusxalash yo'q. Ilova sovrinlarni `GET /leaderboards/prizes` dan oladi (app-config'da yo'q).

| Maydon | Tur | Validatsiya |
|---|---|---|
| `scope`, `period` | — | `periodKey` (`2026-10`, `2026`, `2026-W42`) — shablonda emas, snapshotda |
| `title`, `subtitle` | i18n | `"Oylik musobaqa · Oktabr"`, `"Har oy 1-sanada yangidan boshlanadi"`; yillik: `"Yillik · «Yil kitobxoni 2026»"`, `"G'oliblar 1-yanvarda e'lon qilinadi"` |
| `tiers[]` | `{ rankFrom, rankTo \| topN, kind, title i18n, subtitle i18n, rewards[] (rewardCode yoki inline; `quantity` — bitta g'olibga dona soni) }`; `kind`: `GOLD \| ACORNS \| BADGE \| BOOK \| MEETING` — faqat ilovadagi ikonka uchun; "Top 100" bosqichi `topN: 100` bilan (rankFrom/rankTo o'rniga) | oraliqlar kesishmasin (server validatsiyasi, §1) |
| `announceAt` | datetime | yillik: 01.01 |
| `requiresReview` | bool | standart `true` (friends/week — `false`, avtomatik; `autoAward` bilan) |
| `autoAward` | `{ minParticipants: int, minPoints: int, minMinutes: int }` — **faqat friends/week** jadvalida (2026-10-20, D8) | ≥ 0 (`minMinutes` 0–600); standart **Tavsiya** `{ minParticipants: 3, minPoints: 50, minMinutes: 10 }`. Haftalik do'stlar g'olibi admin tasdig'isiz avtomatik taqdirlanadi (`FRIENDS_CHAMPION` nishoni + `scope: friends` award) **faqat** guruhda `minMinutes` dan o'tgan ishtirokchilar soni ≥ `minParticipants` **va** 1-o'rin ochkosi ≥ `minPoints` bo'lsa; aks holda award yaratilmaydi (`BACKEND_API.md §3.15`). `minMinutes` reytingdagi `minMinutesToAppear` dan mustaqil: do'stlar ro'yxatida u 0 (#29.2, hamma do'st ko'rinadi), sovrin sharti esa o'zgarmaydi |

**Standart (`V2LeaderPrizes`):**

| Davr | O'rin | Sovrin |
|---|---|---|
| Oylik | 1 | 1 yillik Gold obuna + imzoli kitoblar to'plami (uyga yetkazib beriladi) |
| Oylik | 2 | 3 oylik Gold obuna + «Oy kumushi» nishoni |
| Oylik | 3 | 1 oylik Gold obuna + «Oy bronzasi» nishoni |
| Oylik | 4–10 | 1 000 bonus yong'oq + «Top 10» profil ramkasi |
| Yillik | 1 | Muallif bilan uchrashuv, 1 yillik Gold, nashriyot kitoblari to'plami |
| Yillik | 2–3 | 6 oylik Gold + imzoli kitob |
| Yillik | Top 100 | Maxsus «Alloma 2026» nishoni va ramka |
| Haftalik (do'stlar) | 1 | «Do'stlar chempioni» nishoni (`V2LeaderFriends`) |

**2.15.2. G'oliblarni ko'rib chiqish ekrani** (davr yopilgach avtomatik yaratiladi):
- Muzlatilgan reyting (snapshot): o'rin, foydalanuvchi, ochko, davrdagi daqiqalar, kunlar soni, sessiyalar soni, **anti-cheat bayroqlari**, akkaunt yoshi, qurilmalar soni.
- Har g'olibga amallar: `Tasdiqlash`, `Rad etish (sabab)` → keyingi o'rin yuqoriga suriladi (qayta hisoblash), `Sessiyalarni ko'rish` (§2.18).
- `Hammasini tasdiqlash va e'lon qilish` → `leaderboard_awards` yaratiladi, `LEADERBOARD_WIN` celebration + push (`V2LeaderWin: "Oy g'olibi — siz!"`).
- Muddat: tasdiqlanmagan sovrinlar uchun eslatma (masalan 3 kun ichida).

**2.15.3. Sovg'alarni berish / yetkazib berish navbati** (reyting + sovg'alar yo'li jismoniy sovg'alari):
- Ustunlar: foydalanuvchi, sovg'a, manba (`PRIZE`/`ROAD`), holat `PENDING_CLAIM → PENDING_FULFILLMENT → SHIPPED → DELIVERED | CANCELLED`, manzil — **ixtiyoriy** (`shipping: null` bo'lishi mumkin: v2 ilovasida manzil formasi yo'q, claim body'siz yuboriladi va ilova "Jismoniy sovg'a bo'yicha siz bilan bog'lanamiz" deydi; operator manzilni foydalanuvchi bilan bog'lanib oladi; dizayndagi `V2LeaderWin: "Yetkazib berish manzilini kiriting"` — keyingi versiya), aloqa — akkauntdagi telefon, u bo'lmasa (faqat Google/Apple bilan kirgan) — akkaunt email'i, izoh, kuzatuv raqami.
- Raqamli sovg'alar (`"1 yillik Gold obuna — Bosganingizda darhol faollashadi"`) avtomatik; xato bo'lsa "qayta berish".
- Audit: har holat o'zgarishi.

### 2.16. Do'stlar va taklif

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| ~~`inviteRewardAcorns`~~, ~~`inviteeQualifyMinutes`~~, ~~`monthlyRewardedInvitesCap`~~ | — | **bu kalitda saqlanmaydi** — faqat `earnRules[INVITE].amount` (50), `params.inviteeMinMinutes` (10, *"Friend joins and reads 10 min"*), `monthlyCap` (§2.3); panel ularni faqat ko'rsatadi | §2.3 `INVITE` |
| `inviteeBonusAcorns` | int | 0 (**Tavsiya**: taklif qilinganga ham bonus?) | — |
| `sameDeviceBlocks` | bool | `true` (**Tavsiya**); faqat server | — |
| `inviteLinkBase` | url | `https://falaqnashr.uz/i/` | `QR-DEEPLINK-SPEC.md` uslubi |
| `shareText` | i18n shablon | `"Falaq Nashr'da birga o'qiylik! {link}"` (**Tavsiya**) | — |
| `ctaLabel` | i18n | `"Do'stni taklif qilish · +{amount}"` | `Achievements.dc.html` |

Moderatsiya: takliflar ro'yxati (taklif qiluvchi, taklif qilingan, holat `JOINED/QUALIFIED/REWARDED/REJECTED`, sabab) — firibgarlikni rad etish. Settings kaliti: `referral`. Ilova: `app-config.invites` (`rewardAcorns`, `inviteeMinMinutes` — backend `earnRules[INVITE]` dan hosil qiladi; ikkinchi manba yo'q). Izoh: admin panelning `referral` sahifasi hozir miqdor va shartni o'zida saqlaydi — qoidaga ko'ra `earnRules[INVITE]` ni faqat ko'rsatishi kerak (admin panel bilan moslansin).

### 2.17. Foydalanuvchi gamification kartasi (support/moderatsiya)

Mavjud "Foydalanuvchilar ro'yxati" (`TZ.md §3.2`) ichida yangi tab:

- **Ko'rish:** yong'oq jami, daraja, seriya (joriy/eng uzun), muzlatgichlar, maqsad, nishonlar, inventar, do'stlar soni, reyting o'rinlari, ledger (filtr: qoida, sana), sessiyalar (§2.18), celebration tarixi.
- **Amallar (har biri sabab majburiy, audit + ixtiyoriy foydalanuvchiga xabar):**
  - Yong'oqni qo'lda qo'shish/ayirish (`ADMIN_ADJUSTMENT`) — reytingga **hech qachon** kirmaydi (Q4). Server `countsForLeaderboard=false` yozadi va so'rovdagi qiymatni e'tiborsiz qoldiradi; admin paneldagi «Reyting ochkosiga kiritish» belgisi olib tashlansin. Sabab majburiy.
  - Nishon berish / olib qo'yish.
  - Muzlatgich berish; seriyani tiklash (texnik nosozlikda) — `streakCurrent` ni qo'lda o'rnatish.
  - Sovg'ani qo'lda berish / bekor qilish; promokodni qayta generatsiya.
  - **Reytingdan chetlatish** (`leaderboardBanned`: muddat, sabab; global/do'stlar alohida) — foydalanuvchi ro'yxatda ko'rinmaydi, yong'og'i saqlanadi.
  - Gamificationdan to'liq chetlatish (yong'oq to'planmaydi) — og'ir holatlar uchun (**Tavsiya**).
  - Avatar/ismni majburan almashtirish (nomaqbul ism reytingda chiqmasligi uchun).
- **Rollar:** ko'rish — support; balans o'zgartirish — faqat `gamification_admin`; ikki bosqichli tasdiq katta miqdorlar uchun (masalan > 1 000) — **Tavsiya**.

### 2.18. Anti-cheat monitoring

- Shubhali sessiyalar ro'yxati (avtomatik bayroqlar: juda uzun, 24/7, tez varaqlash ulushi yuqori, kelajak vaqt, bir qurilmada ko'p akkaunt, bir vaqtda bir nechta qurilma).
- Har sessiya: kitob, format, boshlanish/tugash, xom va qabul qilingan soniyalar, heartbeat grafigi, berilgan yong'oqlar.
- Amallar: `Bekor qilish` (sessiyadan kelgan har ledger yozuvi uchun teskari yozuv `SESSION_REVERSAL`: `amount = −asl`, `reversesId`, asl yozuvdan nusxalangan `countsForLeaderboard` qiymati bilan — reyting ochkosidan ham ayriladi; statistika qayta hisoblanadi; yopilgan va tasdiqlangan davrga ta'sir qilmaydi, `BACKEND_API.md §4.6`), `Normal deb belgilash`, foydalanuvchini kuzatuvga olish. Amallar — `/admin/...` REST (`ADMIN_API.md`).
- Dashboard: kunlik faol o'quvchilar, o'rtacha daqiqa, maqsad bajarish ulushi, yong'oq emissiyasi qoida bo'yicha (inflyatsiyani kuzatish uchun) — **Tavsiya**.

### 2.19. Celebration va maskot matnlari

Ilovadagi bayram oynalari matnlari shablon sifatida (i18n, o'zgaruvchilar bilan):

| Hodisa | Standart sarlavha / matn (dizayndan) | O'zgaruvchilar |
|---|---|---|
| `GOAL_REACHED` | `"Kunlik maqsad bajarildi!"` / `"Bugun {minutes} daqiqa o'qidingiz. Seriyangiz {streak} kunga yetdi — ofarin, {name}!"` (`Celebration.dc.html`) | `minutes, streak, name` |
| `LEVEL_UP` | `"YANGI DARAJA"` / `"{acorns} yong'oq to'pladingiz. {prev}dan {level}ga ko'tarildingiz!"` (`V2LevelUp`) | `acorns, prev, level` |
| `BADGE_UNLOCKED` | `"YANGI NISHON"` / nishon `description` + `"O'quvchilarning atigi {rarity}% ida bor."` (`V2Badge`) | `rarity` |
| `BOOK_FINISHED` | `"KITOB TUGATILDI"` / `"Tabriklaymiz, {name}!"` / `"Bu yil tugatgan {n}-kitobingiz. {pages} bet · {days} kun."` (`V2RateBook`) | `name, n, pages, days` |
| `SESSION_END` | `"Zo'r o'qidingiz!"` / `"Bugungi maqsadga atigi {left} daqiqa qoldi. Yana bir bet o'qiysizmi?"` (`V2ReaderEnd`) — **celebration turi emas**: `POST /activity/sessions/:id/end` xulosasi uchun matn | `left` |
| `LEADERBOARD_WIN` | `"Oy g'olibi — siz!"` / `"{points} yong'oq bilan {participants} kitobxon orasida birinchi bo'ldingiz. Tabriklaymiz, {name}!"` (`V2LeaderWin`) | `points, participants, name` |
| `GIFT_OPENED` | `"SIZ YUTDINGIZ"` (`GiftOpen`) — **celebration turi emas**: `POST /me/gifts/:id/open` natijasi uchun matn | — |
| `STREAK_MILESTONE` | `notificationTemplates` → `STREAK_MILESTONE` (to'rt tilda to'ldirilgan) | `days, acorns` |
| `GIFT_READY` | `notificationTemplates` → `GIFT_READY` | `title` |
| `REWARD_UNLOCKED` | `notificationTemplates` → `REWARD_UNLOCKED` | `title` (`atAcorns` yo'q — `BACKEND_API.md §3.10`) |
| `REVIEW_APPROVED` | `notificationTemplates` → `REVIEW_APPROVED` | `acorns, bookId` |
| `INVITE_QUALIFIED` | `notificationTemplates` → `INVITE_QUALIFIED` | `friend, amount` |
| `STREAK_RESET` | `notificationTemplates` → `STREAK_RESET` (maskot «Xush kelibsiz») | `previous, best` |
| `FREEZE_USED` | `notificationTemplates` → `FREEZE_USED` | `streak` |

Jadval `BACKEND_API.md §3.10` dagi barcha celebration `type` larini qamraydi — ilovada hech bir matn hard-code qilinmaydi.

**Pastdagi yettita qator — oyna emas, bildirishnoma** (mobil feedback D9-6).
Ilova ularni ko'rsatmaydi, faqat `ack` qiladi, shuning uchun matn
`celebrations` sozlamasida emas, `notificationTemplates.templates` da:
hodisa yuz berganda shu shablon bo'yicha `ACHIEVEMENT` bildirishnomasi
yasaladi. Shablon o'chirilsa (`isActive: false`) hodisa jimgina
xabarsiz qoladi — bu ataylab, admin o'chira olishi kerak.

O'zgaruvchi nomlari shablonda ishlatiladigan nomlar (hodisa `payload`
maydonlari emas): xarita `celebration-notification.ts` da, shablonda
yo'q nom yozilsa matnda literal `{nom}` bo'lib qolardi.

`notificationTemplates` ga shu bosqichda `STREAK_MILESTONE`,
`REWARD_UNLOCKED`, `REVIEW_APPROVED`, `STREAK_RESET`, `FREEZE_USED` va
`INVITE_ACCEPTED` qo'shildi; `GIFT_READY`, `LEVEL_UP`, `BADGE`,
`LEADERBOARD_WIN`, `INVITE_QUALIFIED` matnlari tuzatilib to'rt tilga
to'ldirildi.
`modalOrder` — modal oynalar ketma-ketligi; standart (2026-10-20, ilova tartibi — `ebook_reader_page.dart`): `GOAL_REACHED, BADGE_UNLOCKED, LEVEL_UP, LEADERBOARD_WIN` (prototipdagidek: maqsad oynasidan keyin nishon oynasi). `BOOK_FINISHED` (V2RateBook) `modalOrder` ga kirmaydi — reader ichida alohida, qolganlaridan oldin ko'rsatiladi. `BACKEND_API.md §3.10` bilan bir xil (avvalgi `BOOK_FINISHED, LEVEL_UP, GOAL_REACHED, …` standarti bekor).

Maskot pozalari (`Gamification.dc.html: states[]` — Salom, O'qiyapti, Xursand, Bayram, Uyquda, Xush kelibsiz) — rasm/Rive fayllari ilovaga bundle qilinadi; admin'da faqat `sleepyAfterTime` (`"After 20:00 if goal not met"`) sozlamasi — **Tavsiya**.
Settings kaliti: `celebrations`. Ilova: `app-config.texts.celebrations` (+ `mascot`) — yo'l o'zgarmaydi (admin `gamification-core.md` §1–2).

### 2.20. Sharh moderatsiyasi va sharh teglari

**Moderatsiya navbati** (mavjud "Sharhlarni ko'rish/o'chirish" — `TZ.md §3.2` — kengaytiriladi):
- Holatlar: `PENDING → APPROVED | REJECTED (sabab)`. Tasdiqlanganda (birinchi sharh, ≥ 20 belgi) +15 yong'oq va `REVIEW_APPROVED` (`V2ReviewWrite: "+15 yong'oq sharh uchun — moderatsiyadan so'ng"`).
- Nashriyot javobi (`adminReply` — mavjud, `review_model.dart:4`) → `REVIEW_REPLY` push.
- Avto-moderatsiya qoidalari (taqiqlangan so'zlar, havola) — **Tavsiya**.
- Sozlama: `moderationMode: PRE (tasdiqlanguncha ko'rinmaydi) | POST (darhol ko'rinadi, yong'oq tasdiqdan keyin)` — **qaror: `POST`** (mahsulot egasi tasdiqladi, 2026-11-13). 2026-11-05 da standart `PRE` ga o'zgartirilib "mahsulot egasi qarori" deb yozilgan edi — bunday qaror bo'lmagan, nisbat noto'g'ri berilgan. `PRE` ni yoqish mumkin, lekin u navbatni muntazam kuzatadigan odamni talab qiladi.
- **`PRE` rejimi qoidasi (amaldagi):** yangi sharh `PENDING` holatida **faqat muallifning o'ziga** ko'rinadi (`GET /books/:id/reviews` o'z sharhini `status` bilan alohida qaytaradi); `reviewCount`, `avgRating` va `/reviews/summary` faqat `APPROVED` dan hisoblanadi; +15 yong'oq tasdiqlangandan keyin. Ilgari `POST` edi va `PENDING` sharh mehmonlarga ham ko'rinib, reytingga darhol qo'shilardi — moderatsiyaning ma'nosi qolmasdi.
- **`POST` rejimi qoidasi:** yangi sharh `PENDING` holatida **darhol ko'rinadi**; moderator `APPROVED` qilganda +15 beriladi (birinchi sharh, matn ≥ `earnRules[REVIEW].params.minChars`). «Yashirish» = `REJECTED` (sabab majburiy), qayta ko'rsatish = `APPROVED` (yong'oq ikkinchi marta berilmaydi — idempotencyKey). `PRE` rejimida `PENDING` ko'rinmaydi. v2 dan oldingi sharhlar migratsiyada `APPROVED`, +15 berilmaydi (Q18). Rejim — faqat-server kalit `reviewModeration` (`moderationMode`, avto-moderatsiya). Endpoint (`PATCH /admin/reviews/:id/moderation`) — `ADMIN_API.md`.

**Sharh teglari** (`V2ReviewWrite: "NIMASI YOQDI?"`):

| `code` | Standart nom | Faqat audio? |
|---|---|---|
| `EASY_LANGUAGE` | Tili oson | yo'q |
| `USEFUL` | Foydali | yo'q |
| `MOVING` | Ta'sirli | yo'q |
| `FOR_FAMILY` | Oila uchun | yo'q |
| `NICE_VOICE` | Ovozi yoqimli | **ha** (faqat audio edition bo'lsa ko'rsatiladi — **Tavsiya**) |

Maydonlar: `code`, `name` i18n, `appliesTo: ANY | AUDIO | EBOOK`, `sortOrder`, `isActive`. Sozlamalar: `reviewMaxChars = 500` (`"47 / 500"`), `ratingLabels` (`"Juda yaxshi"` va h.k. — 1..5 uchun i18n). Mukofot uchun minimal uzunlik bu yerda saqlanmaydi — faqat `earnRules[REVIEW].params.minChars` (§2.3).
Settings kalitlari: `reviewTags` → `app-config.reviews.tags`; `reviewSettings` → `app-config.reviews.{maxChars, ratingLabels, requireCompletion}`; `reviews.minCharsForReward` — `earnRules[REVIEW].params.minChars` dan hosila (saqlanmaydi); `reviewModeration` — faqat server. Ilova: `app-config.reviews`.

### 2.21. Iqtibos turkumlari

`V2ReaderSelect → ReaderSelect.dc.html: cats[]`:

| `code` | Nom | Fon | Matn rangi | Ilova `colorIndex` |
|---|---|---|---|---|
| `IMPORTANT` | Muhim | `#FFE07A` | `#5C4300` | 0 |
| `IDEA` | G'oya | `#9FD8A8` | `#14532D` | 1 |
| `QUESTION` | Savol | `#8EC2F5` | `#0B3A6B` | 2 |
| `FAVORITE` | Sevimli | `#F5A3C0` | `#6B1235` | 3 |
| `MEMORIZE` | Yodlash | `#C3ABE8` | `#3B1E6E` | 4 |

Maydonlar: `code` (o'zgarmaydi), `name` i18n, `bg` (fon, hex), `fg` (matn rangi, hex), `iconKey`, `sortOrder`, `isActive`. **Cheklov:** ilova hozir turkumni indeks bilan saqlaydi (`lib/features/ebook_reader/domain/highlight_category.dart` — *"tartibni o'zgartirmang, faqat oxiriga qo'shing"*) — admin faqat **oxiriga qo'shishi** va nom/rangni o'zgartirishi mumkin, o'chirish o'rniga arxivlash. Ilova: `app-config.highlightCategories`.

**Saqlash:** settings kaliti — `quoteCategories` (`/app-config` dagi yo'li — `highlightCategories`, §3.1; ADMIN_API mapping jadvalida aniq yoziladi). Element shakli bitta: `code` (barqaror; boshlang'ich `IMPORTANT | IDEA | QUESTION | FAVORITE | MEMORIZE`), `index` (o'zgarmas, ilovadagi `colorIndex`; boshlang'ich 0–4, yangi turkum keyingi raqamni oladi, raqam qayta ishlatilmaydi), `name` i18n, `bg`, `fg`, `iconKey`, `sortOrder`, `isActive` (rang maydonlari hamma joyda `bg`/`fg`; `bgColor`/`fgColor` nomlari ishlatilmaydi — 2026-10-20). Server `POST /books/:id/highlights` dagi `categoryCode` ni shu ro'yxat bo'yicha tekshiradi. **Eslatma:** ilova hozir 5 ta turkumni o'zida saqlaydi — yangi turkum yoki rang ilova bu kalitni o'qiy boshlamaguncha ko'rinmaydi.

### 2.22. Bannerlar (aksiyalar karuseli)

Mavjud banner boshqaruvi (`MOBILE_FLUTTER.md §5`: `title, subtitle, imageUrl, targetType BOOK|COLLECTION|URL, sortOrder, startsAt/endsAt`) kengaytiriladi:

| Maydon | Tur | Validatsiya | Dalil |
|---|---|---|---|
| `variant` | enum `BOOK_COVER \| PLAN_PROMO \| IMAGE` | — | `V2Banner`: 1-slayd muqova bilan, 2-slayd tarif |
| `eyebrow` | i18n | ≤ 24 belgi, katta harf | `"YANGI AUDIOKITOB"`, `"GOLD · 1 YIL"` |
| `title` | i18n | ≤ 60 belgi (3 qator) | `"Fotimaning bolasi endi tinglash uchun"`, `"29% tejang"` |
| `ctaLabel` | i18n? | ≤ 16 | `"Tinglash"` |
| `targetType` | + `PLAN`, `SUBSCRIPTION_PAGE`, `REWARDS`, `LEADERBOARD`, `BOOK_LISTEN` (ro'yxat `BACKEND_API.md §3.21` bilan bir xil) | v2 maqsadi tanlanganda ogohlantirish: "joriy ilova (1.2.x) bu maqsadni qo'llamaydi — v1 maqsadi (BOOK/COLLECTION/URL) ham to'ldirilsin" | tarif banneri → tarif |
| `targetPlanId` | ref | `PLAN` bo'lsa majburiy | — |
| `title` avto | bool | `PLAN_PROMO` da sarlavhani tarif `discountPercent` dan avto yasash (`"{percent}% tejang"`) | narx o'zgarsa banner eskirmasin |
| `backgroundColor` / `imageUrl` | hex / image (`POST /admin/uploads`) | — | — |
| `audience` | enum `ALL \| NON_SUBSCRIBER \| NON_GOLD \| SUBSCRIBER` | — | **Tavsiya** |
| `startsAt`, `endsAt`, `sortOrder`, `isActive` | mavjud | — | — |

Ilova: `GET /banners`. Oldindan ko'rish (telefon maketida) — **Tavsiya**.

**Joriy ilovalar bannerdan faqat mavjud maydonlarni o'qiydi** (`BACKEND_API.md §3.21`):
- v2 (1.2.x): `title` — asosiy matn (≤ 3 qator); `subtitle` — dizayndagi **eyebrow/overline** (katta harf, 1 qator, masalan `"YANGI AUDIOKITOB"`); `targetType` = `BOOK | COLLECTION | URL` (+ `targetBookId`, `targetCollectionId`, `targetUrl`), `sortOrder`. BOOK bannerda muqova va CTA (`"Tinglash"` — audio bo'lsa, aks holda `"O'qish"`) kitobning o'zidan (`GET /books/:targetBookId`), `imageUrl` faqat kitob muqovasi bo'lmasa zaxira; COLLECTION/URL bannerda `imageUrl` o'ngda kichik **2:3 muqova** (96×144) bo'lib chiziladi, CTA yo'q.
- Do'kondagi v1 esa `imageUrl` ni **to'liq fon** sifatida chizadi — rasm tayyorlashda ikkalasini hisobga oling (BOOK banner ikkala versiyada to'g'ri).
- Yangi maydonlar (`variant`, `eyebrow`, `ctaLabel`, `backgroundColor`, `audience`, `targetPlanId`) — ixtiyoriy, joriy ilova o'qimaydi (P2, ilova yangilanishi bilan); eyebrow matni `subtitle` ga ham yozilaversin.
- **Moslik:** joriy ilovalar (v1 va v2 1.2.x) yangi maqsadlarni tushunmaydi (banner bosilmaydi; `BOOK_LISTEN` esa BOOK bannerning muqova/CTA'sini ham yo'qotadi) — shuning uchun ommaviy `GET /banners` da `targetType` v1 qiymatida (`BOOK | COLLECTION | URL`) qolsin, v2 maqsadi qo'shimcha maydonda yoki faqat yangi ilova versiyasiga berilsin.
- Ilova `/banners` ni 30 daqiqa keshlaydi va obuna o'zgarganda tozalamaydi — `endsAt`, o'zgarishlar va `audience` ilovada 30 daqiqagacha kechikadi. Hozir jonli `GET /banners` → `[]`.

### 2.23. Asosiy sahifa bo'limlari (Tavsiya)

`V2Home` qatorlari: `Kunlik maqsad` → `Davom ettiring` → `Yangi` → `Tavsiya etilgan` → `Obunada` → `Gold obunaga o'ting` kartasi → `Sizga yoqishi mumkin` (+ janr chiplari `Audio kitoblar | Badiiy | Ilmiy-ommabop`). `V2HomeAudio`: `Tinglashda davom eting` → `Yangi audiokitoblar` → chiplar `Barchasi | 1 soatgacha | Badiiy | Ilmiy-ommabop` → `Eng ko'p tinglangan`.
Admin'da: bo'limlar tartibi, yoqish/o'chirish, har bo'lim manbai (kolleksiya / avtomatik), sarlavha (i18n), "Barchasi" sahifasi tavsifi (`SeeAll: "Muharrirlar tanlovi va kitobxonlar eng yuqori baholagan asarlar."` — kolleksiya `description`), chip ro'yxati (kategoriyalar), "1 soatgacha" chegarasi (`3600` s). Gold upsell kartasi matni bu yerda **saqlanmaydi** — yagona manba `subscription.goldUpsellText` (settings kaliti `subscription` → `app-config.subscription`, §2.24; D3). Ilova: `app-config.home` (yoki keyinchalik `GET /home` layout endpoint).

Saqlash — **`homeSections`** kaliti (settings store, ochiq; `PUT /admin/settings/homeSections` — to'liq almashtirish, saqlangan zahoti jonli). Ilovaga **`app-config.home`** yo'li bilan beriladi (§3 namunasidagi `home` blokini kengaytiradi: kalit nomi `homeSections`, app-config yo'li `home`). **Diqqat: v2 ilovasi (1.2.x) bu blokni hali o'qimaydi** — Asosiy sahifa tartibi, sarlavhalar va upsell matni ilovada qat'iy, "1 soatgacha" = 3600 s, "Tavsiya etilgan · Barchasi" tavsifi lokal matn, chiplar = `GET /categories`. Hozir admin ta'sir qila oladigan joylar: bannerlar (§2.22), kategoriyalar `sortOrder` / `isActive` (chiplar va "Janrlar"), kolleksiya `description` (faqat COLLECTION bannerdan ochilgan "Barchasi" sahifasi), `/books/new` va `/books/recommended` tarkibi (backend mantig'i). `home` blokini ilovada o'qish — ilova yangilanishi bilan (P2).

### 2.24. Obuna tariflari (6 ta)

**Tarif darajasi (tier):**

> **2026-10-19:** alohida tier jadvali (entity) **yo'q**: `tier` — tarifning enum maydoni (`SILVER | GOLD`), `formats` tarifda qoladi (kirish huquqining yagona manbai). Daraja matnlari (`name`, `tagline`, `iconUrl`, `ringColor`) va `comparison` — `subscription` sozlama kalitida (`tiers[]`, `comparison[]`); v2 ilovasi ularni hozircha lokal tarjimadan ko'rsatadi. Quyidagi jadval — shu `tiers[]` ning standart qiymatlari (dalil sifatida saqlangan).

| Maydon | Tur | Standart | Dalil |
|---|---|---|---|
| `code` | `SILVER \| GOLD` | — | `Subscription.dc.html` |
| `name` | i18n | `Silver`, `Gold` | — |
| `tagline` | i18n | Silver: `"E-kitoblarga to'liq kirish"`; Gold: `"E-kitoblar va audiokitoblarga to'liq kirish"` | `mk('silver', …)`, `mk('gold', …)` |
| `formats[]` | `EBOOK`, `AUDIO` — tarifning o'z maydoni (tier'da emas) | Silver `[EBOOK]`; Gold `[EBOOK, AUDIO]` | `"Audiokitoblar · Gold tarifida"` |
| `comparison` | jadval qatorlari (bool) | `Barcha e-kitoblar ✓✓`, `Audiokitoblar ✗✓`, `Oflayn yuklab olish ✓✓`, `Yangi kitoblarga erta kirish ✓✓` | `rows[]` |
| `iconUrl`, `ringColor` | — | Gold — oltin halqa | `iconRing` |

**Tarif (plan) — 6 qator:**

Jonli backend allaqachon 6 tarif qaytaradi: `id, name, description, price, oldPrice, discountPercent, periodDays, formats[], features[], iconUrl, sortOrder, isActive` (+ fiskal `mxikCode, packageCode, vatPercent`). Ilova Silver/Gold'ni `formats` dan (AUDIO bor → Gold), muddatni `periodDays` dan oladi, nishonni o'zi hisoblaydi (Gold eng uzun muddat — «Eng foydali», boshqa Gold — «Tavsiya»). Yangi v2 maydonlari (`tier`, `periodMonths`, `badge`, `isRecommended`) admin tomonidan alohida endpoint orqali saqlanadi (`PUT /admin/subscription-plans/:id/v2`; mavjud tarif DTO'si o'zgarmaydi), backend ularni ochiq `GET /subscriptions/plans` elementiga qo'shib qaytaradi (ochiq ro'yxatda faqat `isActive = true`).

| Maydon | Tur | Validatsiya |
|---|---|---|
| `tier` | enum `SILVER \| GOLD` | majburiy; `formats` ga mos bo'lishi shart (`SILVER` ⇔ [EBOOK], `GOLD` ⇔ [EBOOK, AUDIO]) — aks holda `400` |
| `formats[]` | mavjud | kirish huquqining yagona manbai, o'chirilmaydi |
| `periodMonths` / `periodDays` | int | 1/30, 3/90, 12/365 (`days = { '1': 30, '3': 90, '12': 365 }`) — mos bo'lmasa `400` |
| `name` | i18n (avto: `"{tier} · {period}"`) | — |
| `price` | int (so'm) | > 0 |
| `oldPrice` | int? | > `price` |
| `discountPercent` | int? | avto hisoblash taklifi: `round((1 − price/oldPrice)×100)` (admin o'zgartira oladi) |
| `badge` | i18n? | `"Eng foydali"`, `"Tavsiya"` |
| `isRecommended` | bool | — |
| `features[]` | `{ title i18n, subtitle i18n? }` | ilova allaqachon o'qiydi (`subscription_plan_model.dart`) |
| ~~`autoRenewable`~~ | — | tarifda yo'q: avtomatik yangilash tarifning xossasi emas, foydalanuvchining tanlovi (§2.26a) |
| `isActive`, `sortOrder` | — | — |
| `storeProductIds` | `{ ios?, android? }` | v2 da ishlatilmaydi (IAP yo'q), kelajak uchun maydon |
| `mxikCode` (IKPU), `packageCode` (o'lchov birligi kodi), `vatPercent` | mavjud (backendda bor, hozir hammasi `null`) | Payme fiskal cheki (`detail.items[].code / package_code / vat_percent`) uchun to'lov yoqilgan tarifda to'ldiriladi (bo'sh bo'lsa panel ogohlantiradi). Ilova o'qimaydi |

**Standart qiymatlar** (`V2Subscription → Subscription.dc.html: P`):

| Tarif | Narx | Eski narx | Chegirma | Oyiga | Nishon |
|---|---|---|---|---|---|
| Silver · 1 oy | 29 999 | — | — | — | — |
| Silver · 3 oy | 69 999 | 89 997 | 22% | ≈ 23 333 | — |
| Silver · 1 yil | 249 999 | 359 988 | 31% | ≈ 20 833 | — |
| Gold · 1 oy | 34 999 | — | — | — | Tavsiya |
| Gold · 3 oy | **admin kiritadi** (dizayndagi 99 999 — faqat namuna; ilova narxni backenddan oladi; jonli: 99 999 / 104 997 / 5%) | admin | avtomatik | — | Tavsiya |
| Gold · 1 yil | 299 999 | 419 988 | 29% | ≈ 25 000 | Eng foydali |

**Umumiy obuna sozlamalari** — settings kaliti `subscription` (ochiq, `app-config.subscription`):

| Maydon | Standart | Dalil |
|---|---|---|
| `perks[]` (ekran tepasidagi 3 ta) | `Cheksiz kitoblar · Barcha e-kitoblar`, `Audiokitoblar · Gold tarifida`, `Reklamasiz · Oflayn ham` | `Subscription.dc.html: perks` |
| `screenTitle`, `screenSubtitle` | `"Falaq Obuna"`, `"Kutubxonadagi barcha kitoblar — bitta obunada."` | — |
| `goldUpsellText` | `"Audiokitoblar ham qo'shiladi — oyiga {price} so'm"` — **yagona manba** (`homeSections` da takrorlanmaydi, §2.23) | V2Home upsell |
| `tiers[] { code, name, tagline, iconUrl, ringColor }`, `comparison[]` | yuqoridagi "Tarif darajasi" jadvali | `Subscription.dc.html` |
| `renewalAddsToCurrent` | `true` (shu tarif uzaytirilsa) | `"Joriy muddatga +30 kun qo'shiladi"` |
| `upgradeCarryOverRule` | **`CONVERT_BY_VALUE`** (Q11: Silver→Gold — qolgan kunlar pul qiymati bo'yicha, pastga yaxlitlab; avvalgi `ADD_REMAINING_DAYS (tasdiqlash kerak)` Q11 ga zid edi) | `"Joriy obunaning qolgan kunlari yangi muddatga qo'shiladi [tasdiqlang]"` |
| ~~`expiryReminderDaysBefore`~~ | bu yerda saqlanmaydi → `notificationTemplates.types[SUBSCRIPTION_EXPIRY].params.days` (3, §2.27) | `Notifications.dc.html: "Obuna muddati · Tugashidan 3 kun oldin"` |
| ~~`purchaseBonusAcorns`~~ | bu yerda saqlanmaydi → `earnRules[SUBSCRIPTION_PURCHASED].amount` (100, §2.3) | `V2PaySuccess` |

Izoh: v2 ilovasi bu matnlarni hozircha lokal tarjimadan (`v2sub.*`) ko'rsatadi — kalit keyingi versiya uchun. V2PaySuccess dagi «+N yong'oq bonus» — Payme status javobidagi `acornsAwarded` dan (`BACKEND_API.md §3.31`; 0 → qator yashiriladi).

- Validatsiya: har tier uchun har `periodMonths` dan ko'pi bilan bitta faol tarif; narx o'zgarishi faol obunalarga ta'sir qilmaydi — **uzaytirishda ham, avtomatik yangilashda ham o'sha paytdagi narx** olinadi (§2.26a).
- Ilova: `GET /subscriptions/plans` (va upsell matnlari uchun `app-config.subscription`).
- Audit: narx o'zgarishlari alohida jurnal (moliyaviy).

### 2.24a. Ikki tarifga o'tish — kirish narxi va voris tarif (2026-12-12)

Shartnoma: `v2-api/commerce-notifications-support.md` §6.4. Tarif formasiga uchta maydon:

- **Kirish narxi** (`introPrice`) + **oyna, soat** (`introWindowHours`) — birga to'ldiriladi yoki birga bo'sh. Yorliq: "Ro'yxatdan o'tgandan keyin … soat ichida … so'm". 72 soat = 3 kun.
- **O'rnini bosuvchi tarif** (`successorPlanId`) — tanlash ro'yxati. Izoh: "Bu tarif sotuvdan olinganda obunachilarning avtomatik yangilanishi tanlangan tarifda, uning narxida davom etadi."

**Prodda o'tish tartibi** (har bir qadam alohida saqlanadi, tartib muhim):

1. **Oylik** va **yillik** tarifni yangi narx bilan tayyorlang. Eng sodda yo'l — mavjud **Gold · 1 oy** va **Gold · 1 yil** ni tahrirlash (narx 29 999 / 169 999, nom, `oldPrice`): ikkalasi allaqachon audio + elektron. Yangi qator yaratilsa — avval eski Gold'ni sotuvdan oling, chunki bitta daraja + muddat uchun bitta faol tarif (`409 subscription.tier_period_taken`).
2. Yillikka **kirish narxi**: `introPrice: 159999`, `introWindowHours: 72`. Yillikka `isRecommended: true` va eng kichik `sortOrder` (ilovada birinchi, M7).
3. Qolgan tariflarni (**Silver 1/3/12, Gold 3 oy**) `isActive: false` qiling va har biriga **voris** tanlang. Tavsiya: 1 oylik → yangi oylik, 3 va 12 oylik → yangi yillik. Bu biznes tanlovi — yuqoridagi faqat taklif.
4. `subscription` sozlamasida `tiers[].name` dan "Silver"/"Gold" nomlarini olib tashlang (kartadagi `tierName` shundan keladi).

**Joriy obunachilar:** muddati tugaguncha o'z tarifida qoladi (hech narsa o'zgarmaydi). Avtomatik yangilashi bor bo'lsa — yangilanish kunidan `reminderDays` oldin "yangi tarif, yangi narx" eslatmasi ketadi va yangilash voris tarifda bo'ladi. **Voris tanlanmasa** yangilash to'xtaydi va foydalanuvchiga "to'lov amalga oshmadi" xabari ketadi.

**Oferta:** yangi narx avtomatik yangilashda qo'llanishi ofertada yozilishi shart (4.6-a band) — o'tishdan **oldin** chiqsin.

### 2.25. Promokodlar

| Maydon | Tur | Validatsiya | Dalil |
|---|---|---|---|
| `code` | string | A–Z0–9, 4–20, unique | `V2Payment: "FALAQ10"` |
| `type` | enum `PERCENT \| FIXED` | — | `"Promokod (−10%)"` |
| `value` | int | 1–100 (%) | 10 |
| `planIds[]` / `tierCodes[]` | ref | bo'sh = hammasi | `"Istalgan tarif uchun promokod"` (`Rewards.dc.html`) |
| `appliesTo` | `SUBSCRIPTION \| BOOK \| BOTH` | — | — |
| `validFrom`, `validUntil` | datetime | — | — |
| `maxRedemptions`, `maxPerUser` | int | — | — |
| `minFinalAmount` (yangi, 2026-12-12) | int? so'm | ≥ 0; bo'sh — chegara yo'q | Chegirmadan keyingi eng kam yakuniy narx. Promokod tarifning o'z chegirmasi ustiga qo'shiladi, shuning uchun yillik uchun qaror — **120 000** (narx bundan pastga tushmaydi) |
| `firstPurchaseOnly` | bool | — | **Tavsiya** |
| `ownerUserId` | ref? | shaxsiy (sovg'adan generatsiya) | `V2Rewards: "1 500 — Obunaga 10% chegirma"`, seriya `"30 — 50% chegirma"` |
| `source` | `MANUAL \| REWARD \| PRIZE \| CAMPAIGN` | — | — |
| `rounding` | `NEAREST_SOM` | — | `"−30 000 so'm"` (10% × 299 999) |

Ekranlar: ro'yxat (ishlatilganlar soni), yaratish (ommaviy generatsiya — N ta tasodifiy kod), foydalanishlar tarixi. Ilova promokodlarni o'qimaydi (faqat `POST /promo-codes/validate`). Promokodlar — operatsion REST resurs (`/admin/promo-codes`, `ADMIN_API.md`).
Oqim (`BACKEND_API.md §3.31`): `POST /promo-codes/validate { code, planId?, bookId? }` (bittasi majburiy); `POST /purchases { bookId, promoCode? }`, `POST /subscriptions/subscribe { planId, promoCode? }`. Promokod buyurtma yaratilganda qo'llanadi, chegirmali summa buyurtmaning `amount` ida saqlanadi va `POST /payments/payme/checkout` Payme'ga **shu summani** yuboradi (ilova summa yubormaydi). Kod tarif/kitob turiga (`appliesTo`) mos kelmasa `400`.

### 2.26. To'lov usullari

| Maydon | Standart | Dalil |
|---|---|---|
| `methods[]` `{ code, name, iconUrl, isEnabled, sortOrder, supportsAutoRenew }` | `PAYME — Payme` (yagona, yoqilgan, `supportsAutoRenew: true` — 2026-11-05); `OCTOBANK` — keyin qo'shiladi (o'chiq, `false`) | `V2Payment: "To'lov usuli"` |
| `defaultMethod` | **`PAYME`** (Click Q12 bo'yicha yo'q) | birinchi tanlangan |
| ~~`autoRenewNote`~~ | admin panelda bunday maydon yo'q — matn ilovada. 2026-11-05 dan avtomatik yangilash **bor**, ya'ni ilovadagi `"Avtomatik yangilanmaydi…"` matni eskirgan (mobil jamoa yangilaydi) | `V2Payment` |


### 2.26a. Avtomatik yangilash (`subscription.autoRenew`) — yangi, 2026-11-05

Qaror **Q12 bekor qilindi**: v2 da avtomatik yangilash bor. Foydalanuvchi
kartani ilovada saqlaydi (karta raqami bizning serverga tushmaydi) va
muddat tugaydigan kuni kartadan **o'sha paytdagi** tarif narxi yechiladi.

Admin boshqaradigan maydonlar (`subscription` kaliti ichida):

| Maydon | Standart | Nima qiladi |
|---|---|---|
| `autoRenew.isEnabled` | `true` | **Rubilnik.** `false` bo'lsa hech kimdan pul yechilmaydi va eslatma ham ketmaydi; o'shanda avtomatik obunachilar oddiy "obunangiz tugayapti" ogohlantirishini oladi. |
| `autoRenew.reminderDays` | `3` | Necha kun oldin "yangilanadi" deb eslatiladi. `SUBSCRIPTION_EXPIRY` eslatmasi bilan bir xil kun — bir odam ikki xil xabar olmasligi uchun. |
| `autoRenew.maxAttempts` | `3` | Ketma-ket necha marta urinilsa (muddat kuni + ikki kun). Chegaraga yetganda bayroq o'chadi va foydalanuvchiga xabar beriladi. |

**Panelda nima qilish kerak:** shu uchta maydon uchun forma. `isEnabled`
ni o'chirish — pulga tegadigan amal, tasdiq oynasi qo'ysangiz yaxshi.

**Uchta yangi bildirishnoma shabloni** (§2.27 dagi ro'yxatga qo'shildi):

| Kod | Turi | Izoh |
|---|---|---|
| `SUBSCRIPTION_RENEW_SOON` | `SUBSCRIPTION_EXPIRY` | "{days} kundan keyin yangilanadi". Foydalanuvchi o'chira oladi. |
| `SUBSCRIPTION_RENEWED` | `SYSTEM` | "Obuna yangilandi, {amount} so'm yechildi". **O'chirib bo'lmaydi** — pul yechilgani haqidagi xabar. |
| `SUBSCRIPTION_RENEW_FAILED` | `SYSTEM` | "Yangilanmadi, avtomatik yangilash o'chirildi". **O'chirib bo'lmaydi.** |

O'zgaruvchilari: `{plan}`, `{date}`, `{amount}` va `SUBSCRIPTION_RENEW_SOON`
da `{days}`. Ro'yxat `GET /admin/notifications/template-vars` da.

**Yo'l-yo'lakay tuzatilgan narsa:** oltita eski shablon
(`STREAK_MILESTONE`, `STREAK_RESET`, `FREEZE_USED`, `REWARD_UNLOCKED`,
`REVIEW_APPROVED`, `INVITE_ACCEPTED`) server ro'yxatida yo'q bo'lgani
uchun **hech qachon yuborilmagan** edi — endi ishlaydi. Panelda ular
ko'rinadi va tahrirlanadi.

Provayder kalitlari (merchant ID, secret) — muhit o'zgaruvchilari, panelda faqat yoqish/o'chirish. **Qaror:** hozircha faqat Payme; Octobank keyin qo'shilishi mumkin — panelda qator sifatida tayyor turadi, lekin o'chiq. Click va Uzcard/Humo yo'q.
Settings kaliti: `paymentMethods` (→ `app-config.payments`). **v2 ilovasi usullar ro'yxatini o'qimaydi** — faqat Payme (statik). `paymentMethods` kaliti backendda ishlatiladi: provayder o'chirilsa `POST /payments/payme/checkout` `503 { code: PAYMENT_METHOD_DISABLED }` qaytaradi; ilova ro'yxatni Octobank qo'shilganda o'qiy boshlaydi.
**To'lovlar ekrani** (mavjud "Sotuvlar ro'yxati" kengaytirilgan): obuna + kitob to'lovlari, holat (`PAID/FAILED/REFUNDED`), tranzaksiya raqami (`FN-270823-00418`), usul, promokod, chek PDF qayta yaratish, qaytarish (refund) — audit bilan.

### 2.27. Bildirishnoma turlari, shablonlari va yuborish

**Turlar** (`V2NotifSettings → Notifications.dc.html: types[]`):

| `type` | Sozlamadagi nom | Izoh (subtitle) | Standart holat | Foydalanuvchi o'chira oladimi |
|---|---|---|---|---|
| `NEW_BOOK` | Yangi kitoblar | — | on | ha |
| `REMINDER` | O'qish eslatmasi | `"Har kuni {time}"` → `"Har kuni 21:00"` | on | ha |
| `ACHIEVEMENT` | Yutuqlar va sovg'alar | `"Seriya, daraja, sovg'a qutisi"` | on | ha |
| `PROMO` | Aksiyalar | — | **off** | ha |
| `SUBSCRIPTION_EXPIRY` | Obuna muddati | `"Tugashidan {days} kun oldin"` → 3 | on | ha |
| `REVIEW_REPLY` | Sharhimga javob | — | on | ha |
| `SYSTEM` | (ro'yxatda yo'q) | `"Ilovada yangilanish"` | on | yo'q |
| `LICENSE_EXPIRY` | Litsenziya muddati (mavjud tur) | — | on | **ha** — v2 ilovasida «Litsenziya muddati» toggle bor va `disabledTypes` ga `LICENSE_EXPIRY` yoziladi; backend buni hurmat qiladi (hozirgidek). Admin `notificationTemplates.types` standartida `userConfigurable: true` bo'lsin (hozir `false` — moslansin; agar mahsulot egasi yashirishni tanlasa, toggle ilovadan ham olib tashlanadi — ikkalasi bir xil bo'lsin) |

Maydonlar: `type`, `name` i18n, `subtitleTemplate` i18n, `iconKey`, `category: NEWS | ACHIEVEMENTS | SYSTEM` (`V2NotifEmpty: "Barchasi | Yangiliklar | Yutuqlar"`), `defaultEnabled`, `userConfigurable`, `sortOrder`, `params` (masalan `SUBSCRIPTION_EXPIRY.params.days = 3` — obuna eslatmasi kunlarining yagona manbai). Settings kaliti: `notificationTemplates` → `app-config.notifications.types` (`templates`, `limits` — faqat server). **v2 ilovasida turlar ro'yxati statik** (`NEW_BOOK, REMINDER, PROMO, LICENSE_EXPIRY, REVIEW_REPLY`) — `app-config.notifications.types` ni hozircha o'qimaydi; `ACHIEVEMENT`, `SUBSCRIPTION_EXPIRY` qatorlari keyingi versiyada. Ilova `disabledTypes` ni to'liq yuboradi (o'zi bilmaydigan turlarni ham saqlab qoladi) — server ro'yxatni butunligicha saqlaydi.

**Avtomatik shablonlar** (har biri: sarlavha/matn i18n, o'zgaruvchilar, deep link, rasm manbai, yuborish vaqti/sharti, kunlik limit):

| Shablon | Standart (dizayndan) |
|---|---|
| `REMINDER_GOAL` | `"Kunlik maqsadga {left} daqiqa qoldi"` / `"Bugun {minutesToday} / {goalMinutes} daqiqa o'qildi. Bir bet ham hisoblanadi."` — standart matn **kitobga tayanmaydi**: eslatma kitobi yo'q odamga ham boradi va `{bookTitle}` qavslari bilan qolib ketardi. `{bookTitle}`, `{chapter}`, `{bookId}` baribir uzatiladi, admin xohlasa qo'shadi |
| `GIFT_READY` | `"Sovg'a qutisi tayyor!"` / `"{streak} kunlik seriya uchun sovg'angizni oching"` |
| `NEW_AUDIO_EDITION` | `"«{bookTitle}» endi audio formatda"` / `"Kitoblarni audio formatini birin-ketin yuklashni boshladik"`; detal: `"YANGI AUDIOKITOB"`, `"Sevimli muallifingizdan yangi audio"`, `"{duration} · {chapters} bob"`, tugmalar `"Tinglash"`, `"Kitob sahifasi"` (`V2NotifDetail`) |
| `NEW_BOOK` | `"Yangi audio kitob"` / `"«{bookTitle}» kitobining endi audio formati ilovada"`  — `{bookTitle}`/`{bookId}` ni **admin yuborishida** server to'ldiradi, lekin faqat kitob biriktirilganda (`refId`). Biriktirilmasa so'rov rad etiladi (`NOTIFICATION_PLACEHOLDER_NOT_SUPPORTED`) — ilgari matn qavslari bilan ketardi |
| `APP_UPDATE` | `"Ilovada yangilanish"` / `"Ilovadagi xatoliklar tuzatildi"` |
| `LEVEL_UP`, `BADGE`, `LEADERBOARD_WIN`, `INVITE_QUALIFIED`, `SUBSCRIPTION_EXPIRY`, `REVIEW_REPLY`, `BOOK_REQUEST_FULFILLED` (P2 — §2.31) | §2.19 va `BACKEND_API.md §4.7` matnlari asosida |

**Kichik turlar:** `NEW_AUDIO_EDITION`, `AUTHOR_NEW_RELEASE`, `BOOK_REQUEST_FULFILLED` alohida `type` emas — `type: NEW_BOOK` qoladi, farq `subtype` maydonida (shablon shu bo'yicha tanlanadi). `disabledTypes` faqat foydalanuvchi turlari bilan ishlaydi (`NEW_BOOK, REMINDER, ACHIEVEMENT, PROMO, SUBSCRIPTION_EXPIRY, REVIEW_REPLY, LICENSE_EXPIRY`); `NEW_BOOK` o'chirilsa uning barcha kichik turlari ham yuborilmaydi.

**Qo'lda yuborish** (mavjud "Push bildirishnoma yuborish (hammaga yoki segmentga)" — `TZ.md §3.2`) kengaytiriladi: `type`, `category`, `eyebrow`, `title`, `body`, `imageUrl` (`POST /admin/uploads`), `refId` (kitob tanlash — bosilganda kitob sahifasi ochiladi; mavjud broadcast ham `refId` yuboradi), `meta[]`, `actions[] {label, deepLink}`, segment (hammasi / obunachilar / tier / til / daraja / kitobni o'qiyotganlar / muallif kuzatuvchilari), rejalashtirish, oldindan ko'rish, "faqat in-app" yoki "push + in-app". Push FCM formati (`BACKEND_API.md §4.7`): `notification: { title, body }` **majburiy** (faqat `data` li xabar ilovada ko'rinmaydi); `data` — `notificationId`, `type`, `refId`, `deep_link` (ilova hozir faqat `/book/<id>` ni taniydi), `action: update`.
**Global cheklovlar:** `gamificationPushMaxPerDay` (standart 2, **Tavsiya**), `quietHours` (masalan 22:30–08:00 — **Tavsiya**; eslatma vaqti foydalanuvchi tanlovi bo'lgani uchun istisno).

### 2.28. Kitob metadata kengaytmalari

Mavjud kitob formasi (`TZ.md §3.2`) ga qo'shiladi (`BACKEND_API.md §3.17`):

| Maydon | Tur | Dalil |
|---|---|---|
| ~~`tags[]`~~ | **Alohida teg yo'q (Q19)** — kitob sahifasidagi teglar = `categories`; yangi maydon yo'q | `V2BookEbook: "Diniy · Siyrat · Oila"` |
| `language` | enum — **P2, v2 ilovasi o'qimaydi** | `"O'zbek til"` |
| `pageCount` (EBOOK, bosma nashr betlari) | int, **majburiy** (P0, ma'lumot) — maydon admin kitob formasida allaqachon bor (EBOOK → "Sahifalar soni"). Hozir prod'dagi 19 ta EBOOK'ning hammasida bo'sh (`null`). Ilova "E-kitob · 312 bet", o'qish vaqti (`pageCount × 1.2` daq), mundarija bet raqamlari, "Davom ettiring · 259 / 507 bet", "Taxminan N soat qoldi" ni shundan hisoblaydi. Bo'sh qolsa server EPUB toza matnidan taxminiy hisoblaydi (masalan `ceil(belgilar soni / 1800)`), admin keyin tuzatadi | `V2BookEbook: "312 bet"` |
| `estimatedReadingMinutes` (EBOOK) | int (avto-hisob tugmasi bilan) — **P2, v2 ilovasi o'qimaydi** (vaqtni `pageCount` dan hisoblaydi) | `"6 soat o'qish"` |
| Edition `status` | `AVAILABLE \| COMING_SOON` — quyidagi "Edition qoidalari" ga qarang | `"Audio · Tez orada"` |
| `includedInTiers[]` | SILVER/GOLD — **P2, v2 ilovasi o'qimaydi** | `"✓ Obunada mavjud"`, `"Gold obunada"` |
| ~~Alohida narx (obuna kitobida)~~ | **Yo'q (Q13):** narx faqat `PURCHASE` kitobda (mavjud `price`); obuna kitobi alohida sotilmaydi | `V2BookLocked: "Alohida sotib olish · 45 000 so'm"` (yakuniy dizaynda olib tashlangan) |
| `mxikCode` (IKPU), `packageCode`, `vatPercent` | mavjud (hozir `null`) — sotiladigan `PURCHASE` kitoblar uchun Payme fiskal cheki (`detail.items[].code / package_code / vat_percent`); bo'sh bo'lsa panel ogohlantiradi. Ilova o'qimaydi | — |
| `series` + tartib raqami | ref — **P2, v2 ilovasi o'qimaydi** | `V2SearchResults: "«Binafsha shu'lasi» turkumi"` |
| `publisherLine` | i18n — **P2, v2 ilovasi o'qimaydi**: ilova `"Tarjima · Falaq Nashr, {yil}"` qatorini `publishedYear` dan yasaydi — `publishedYear` to'ldirilsin | `V2ReaderFirst: "Tarjima · Falaq Nashr, 2024"` |
| `narrator` (AUDIO) | mavjud (`editions[].narrator`), **to'ldirilsin** — hozir hammasi bo'sh | `"Nodira · ovoz"` |
| Bob ↔ sahifa ↔ audio moslik | jadval muharriri: har bob uchun `toc anchor`, `printPage`, `audioChapter`, `audioOffsetSec` | `"Audio 2-bob 08:12 = 54-bet"` (`BACKEND_API.md §3.19`) |
| **Mundarija (toc) tekshiruvi/tahriri** | mavjud `GET/PUT /editions/:id/toc` | P0: kitob sahifasidagi "Mundarija" va reader shunga tayanadi. Hozir 18/19 e-kitobda mundarija **bitta banddan** iborat (8 tasida `"Start"` va `anchor` = server fayl yo'li `/srv/www/…`, 10 tasida kitob nomi); "Yusufning qizi" (32 bob) anchorlarining 25 tasida kodlash buzilgan (`Bo‘ron` → `BoвЂ…ron`) — epub-toc ajratishdagi kodlash xatosi tuzatilsin, mundarijalar qayta yaratilsin yoki qo'lda to'ldirilsin |
| **Bepul namuna (PREVIEW asset)** | mavjud content pipeline: har edition (EBOOK/AUDIO) uchun alohida yuklash, holati (READY) va `preview-access` qulfi | `V2BookLocked: "Bepul parchani o'qish"`. Hozir birorta kitobda namuna yo'q (`GET /books/:id/preview?format=EBOOK|AUDIO` → hammasi `404`) — ilovada "Tanishish / Bepul parcha" tugmasi faqat namuna yuklangan formatda chiqadi (`BACKEND_API.md §3.17`) |
| `similarBooks[]` (qo'lda override) | ref ro'yxat — **P2, v2 ilovasi o'qimaydi** (`/similar` chaqirilmaydi) | `"O'xshash kitoblar"` (aks holda avtomatik) |

**Edition qoidalari (ommaviy BookDto `editions[]`):**
- `editions[]` da faqat **ochiladigan** nashrlar qoladi: faol (`isActive`) va kontenti READY, `status` siz (yoki `AVAILABLE`). `COMING_SOON` nashr `editions[]` ga **qo'shilmaydi** (nashr yozuvi mavjud bo'lsa ham) — aks holda v1 (prod) va v2 dagi `hasAudio` "Tinglash"ni ko'rsatib, `POST /books/:id/content` xato beradi. "Tez orada" uchun BookDto'ga alohida `comingSoonFormats: ["AUDIO"]` (B) — manba admin'dagi `editions.{EBOOK|AUDIO}.status` (nashr hali yaratilmagan bo'lsa ham).
- `durationSeconds`, `pageCount` — **butun son** (JSON'da kasr qismsiz int, satr emas); kasr yoki satr kelsa ilova kitobni (va butun ro'yxatni) o'qiy olmaydi — server yaxlitlasin.

**Turkumlar (series)** — yangi kichik CRUD: `name` i18n, kitoblar tartibi — **P2** (v2 ilovasi o'qimaydi).

### 2.29. Mualliflar

Mavjud CRUD (`TZ.md §3.2`) + faqat o'qish uchun statistika: `bookCount`, `audioBookCount`, `avgRating`, `readersCount`, `followersCount` (`V2Author: "4.6 o'rtacha baho"`, `"2.4k o'quvchi"`, `"1.1k kuzatuvchi"`). Bio matni (`"Matn nashriyot tomonidan to'ldiriladi."`) majburiy emas, lekin bo'sh bo'lsa panelda ogohlantirish. "Ommabop mualliflar" ro'yxatini qo'lda pin qilish (`V2SearchRecent`) — talab (Tavsiya emas); saqlanadigan joy — `search.popularAuthors.pinnedAuthorIds` (settings `search` kaliti, faqat server; muallif DTO'sida emas). Hozir ilovadagi "Ommabop mualliflar" = `GET /authors?page=1&limit=8` ning standart tartibi (`createdAt` ↓ — eng yangi qo'shilganlar). `GET /authors?sort=popular` (avval pin qilinganlar, `autoFill` bo'lsa qolgani `readersCount` ↓) backendda qo'shilgach ilova yangilanadi (`BACKEND_API.md §3.22`); `GET /authors` standart tartibi o'zgartirilmaydi — admin panel mualliflar ro'yxati ham shu endpointdan.

### 2.30. Qidiruv sozlamalari

- **Sinonimlar / takliflar:** `query → [suggestions]` (`V2SearchEmpty: "BALKI SHULARNI QIDIRGANSIZ: Psixologiya | Ruhiy salomatlik | Oila"`), transliteratsiya juftliklari.
- **Mashhur so'rovlar** va **natija topilmagan so'rovlar** hisoboti (kitob xaridi/litsenziyalash uchun signal) — **Tavsiya**.
- Janr ro'yxati tartibi va qaysilari `"Janrlar"` blokida chiqishi (`V2SearchRecent: "Diniy 128 ta"…`). Hozir "Janrlar" bloki va Asosiy chiplari = `GET /categories` (birinchi 20 ta) — tartib server `sortOrder` bo'yicha (hozir hammasi 0), ko'rinish — `isActive`; "128 ta" — har kategoriya elementidagi `bookCount` (backend doim qo'shadi, `BACKEND_API.md §3.22`).
- **Saqlash** — `search` kaliti (settings store), **aralash**: `genres`, `popularAuthors.limit` — ochiq (app-config); `normalization` (apostrof `'` `ʻ` `ʼ` `’` `‘` `` ` `` bitta belgi, lotin ↔ kirill transliteratsiyasi), `synonyms` — e'tibor: apostrofning **butunlay o'chishi** va `ҳ→х`/`қ→к`/`ғ→г`/`ў→у`, `x→h`/`q→k` foldingi `normalization` dan **mustaqil** va sozlanmaydi (`BACKEND_API.md §3.22`), chunki ular transliteratsiya jadvaliga bog'langan, `suggestions`, `popularAuthors.pinnedAuthorIds` — faqat server (normalizatsiya va sinonimlar mavjud `GET /books?search=` va `GET /authors?search=` da ham qo'llanadi — P0, `BACKEND_API.md §3.22`). v2 ilovasi (1.2.x) bu kalitni hali o'qimaydi; "BALKI SHULARNI QIDIRGANSIZ" hozir ilovada birinchi 3 kategoriya.

### 2.31. Kitob so'rovlari (P2 — v2 ilovasida yo'q)

> "Kitob so'rash" — **v2.0 ilovasida yo'q** (olib tashlangan). `POST /book-requests`, `BOOK_REQUEST_FULFILLED` va bu ekran (`/admin/book-requests`) — **P2**: admin resursi qilinsa ham ilova so'rov yubormaguncha ro'yxat bo'sh bo'ladi. Flag `search.bookRequests` standarti `false` (§2.1).

`V2SearchEmpty: "Kitob so'rash"`, `"So'rov qoldiring — nashriyot ko'rib chiqadi va chiqqanda xabar beramiz."`
Ekran: so'rovlar ro'yxati (matn, so'ragan foydalanuvchilar soni — bir xil so'rovlar guruhlanadi, sana), holat `OPEN → PLANNED → PUBLISHED (kitobga bog'lash) | REJECTED`. `PUBLISHED` → barcha so'raganlarga `BOOK_REQUEST_FULFILLED` push.

### 2.33. Trafik manbalari — kampaniya havolalari (yangi, 2026-12-12)

Shartnoma: `v2-api/commerce-notifications-support.md` §11.

**Nima uchun:** "qaysi reklama ishladi" degan savolga javob yo'q edi — foydalanuvchida qayerdan kelgani yozilmasdi.

Ekran: `/admin/traffic-sources` — kampaniyalar ro'yxati.

| Ustun | Izoh |
|---|---|
| Kod | Havoladagi qiymat (`instagram-dekabr`). Kichik harf, raqam, chiziqcha. |
| Nom | Ichki nom, tarjima qilinmaydi. |
| Havola | **Tayyor** — serverdan `link` maydonida keladi, nusxalash tugmasi. Admin URL yozmaydi. |
| Promokod | Ixtiyoriy: havolani ochgan odamga ilova shu kodni tayyor taklif qiladi (§2.25). |
| Ro'yxatdan o'tganlar / To'lov qilganlar / Tushum | Hisoblanadigan ko'rsatkichlar. |
| Holat | `isActive`. O'chirilsa havola promokod taklif qilmaydi, lekin manba baribir yoziladi. |

Shakl: `code`, `name`, `promoCodeId` (tanlash), `note`, `isActive`.

**Diqqat:** **kodni o'zgartirish** faqat hali hech kim kelmagan kampaniyada mumkin (`usersCount = 0`), aks holda `400 traffic.code_in_use` — ulashilgan havola va foydalanuvchilarda yozilgan tarix uzilib qolardi. Panel bu holatda maydonni bloklab qo'ysin.

"To'lov qilganlar" — odamlar soni (kitob ham, obuna ham olgan odam bir marta). **O'chirilgan kampaniyaning kodi qayta ishlatilmaydi** va `none` kodi band — panel `400 traffic.code_taken` / `traffic.invalid_code` xabarini maydon yonida ko'rsatsin.

**Foydalanuvchilar ro'yxati** (`/admin/users`) qo'shimcha oladi: har qatorda `sourceCode` va `?source=<kod>` filtri. `?source=none` — manbasi yo'qlar (eski foydalanuvchilar va do'kondan to'g'ridan kelganlar).

### 2.34. So'rovnoma va demografiya hisoboti (yangi, 2026-12-12)

Mobil shartnoma: `BACKEND_API.md` §3.31b. Taqdimot 3.7–3.8 (B12).

**Sozlama `survey`** (`PUT /admin/settings/survey`, butun qiymat almashadi):

```json
{
  "enabled": true,
  "heardFromOptions": [
    { "code": "instagram", "label": { "uz": "Instagram", "uz-Cyrl": "…", "ru": "…", "en": "…" }, "sortOrder": 1, "isActive": true }
  ]
}
```

- `enabled: false` — ilova so'rovnomani ko'rsatmaydi (javoblar baribir qabul qilinadi).
- Variant **kodi** kichik lotin harf, raqam, `_`/`-`, 2–32 belgi va **o'zgarmaydi**: foydalanuvchi profilida shu kod saqlanadi. Variantni o'chirib bo'lmaydi (`400 … kodi olib tashlangan`) — `isActive: false` qiling: ilovada ko'rinmaydi, hisobotda eski javoblar nomi bilan qoladi.
- Standart ro'yxat — **aniq kodlar** (`src/modules/settings/defaults/survey.defaults.ts`):

  | Kod | Nomi (uz) |
  |---|---|
  | `instagram` | Instagram |
  | `telegram` | Telegram |
  | `youtube` | YouTube |
  | `tiktok` | TikTok |
  | `facebook` | Facebook |
  | `friends` | Do'st yoki tanish |
  | `search` | Google yoki App Store qidiruvi |
  | `books` | Falaq kitobidan |
  | `event` | Tadbir yoki ko'rgazma |
  | `other` | Boshqa |

  Panel kodlarni o'zi o'ylab topmasin: `GET /admin/settings/survey` ni o'qib, o'shani tahrirlasin. Sozlama hali saqlanmagan bo'lsa ham server shu kodlarni qabul qiladi, shuning uchun **birinchi saqlashda ham** ular o'chirilmaydi — keraksizini `isActive: false` qiling.

**Hisobot** — `GET /admin/stats/demographics?from=&to=&source=`:

```json
{
  "total": 1200, "surveyed": 830,
  "ageGroups": [ { "key": "under18", "count": 40 }, { "key": "18-24", "count": 310 }, …, { "key": "unknown", "count": 370 } ],
  "gender":    [ { "key": "MALE", "count": 300 }, { "key": "FEMALE", "count": 480 }, { "key": "unknown", "count": 420 } ],
  "regions":   [ { "key": "UZ-TK", "name": { "uz": "Toshkent shahri", … }, "count": 400 }, …, { "key": "unknown", "name": null, "count": 210 } ],
  "heardFrom": [ { "key": "instagram", "name": { "uz": "Instagram", … }, "count": 350 }, … ]
}
```

- Davr — **ro'yxatdan o'tgan sana** bo'yicha, Toshkent vaqti; `to=2026-12-31` — 31-dekabr ham kiradi. `source` — kampaniya kodi (§2.33), `none` — havolasiz kelganlar. Shu ikkisi bilan "Instagram kampaniyasidan kelganlar qaysi yoshda" degan savolga javob olinadi.
- Yosh guruhlari: `under18`, `18-24`, `25-34`, `35-44`, `45-54`, `55plus`, `unknown` (tartib shu). Yosh = joriy yil − tug'ilgan yil (±1).
- Javob bermaganlar `unknown` da — foizni `total` ga bo'lib hisoblang, `surveyed` esa "so'rovnomani ko'rganlar" ulushi.
- `name: null` — ro'yxatdan topilmagan eski kod; panel kodning o'zini ko'rsatsin.

### 2.35. Kitob narxi formatlar bo'yicha (yangi, 2026-12-12)

Mobil shartnoma: `BACKEND_API.md` §3.31c. Taqdimot 3.1 (B5).

Kitob formasi (`POST/PATCH /admin/books`), faqat `accessType: PURCHASE` da:

| Maydon | Yorliq | Izoh |
|---|---|---|
| `price` | **Ikkalasi** narxi | Mavjud maydon, ma'nosi aniqlashtirildi: kitobning barcha formatlari. Eski ilovalar shu narxda sotadi. |
| `ebookPrice` | Faqat elektron | Bo'sh — alohida sotilmaydi. |
| `audioPrice` | Faqat audio | Bo'sh — alohida sotilmaydi. |

- Deploydan keyin hamma kitobda ikkala yangi maydon bo'sh — ya'ni hech narsa o'zgarmaydi, kitoblar avvalgidek butunligicha sotiladi. Formatlar bo'yicha sotish kitobma-kitob, narx qo'yilganda yoqiladi.
- Format narxi faqat kitobda o'sha **faol** nashr bo'lsa ishlaydi (audio narxi qo'yilgan-u, audio nashri yo'q yoki o'chirilgan bo'lsa — sotilmaydi). Panel nashri yo'q formatning maydonini o'chirib qo'ysin.
- Ikki formatli kitobda `ebookPrice` va `audioPrice` **birga** qo'yiladi yoki ikkalasi bo'sh — aks holda `400 catalog.format_prices_incomplete`. Sabab: bitta formatni olgan odam ikkinchisini faqat alohida ola oladi ("ikkalasi" unga yopiq), demak ikkinchisi ham sotuvda bo'lishi shart.
- `price` bo'sh, faqat format narxlari bo'lgan kitob ham mumkin — u holda faqat alohida formatlar sotiladi.
- `accessType` PURCHASE dan boshqasiga o'tkazilsa uchala narx ham tozalanadi.
- Sotuvlar ro'yxatida (`GET /admin/sales`) har xaridda `format`: `EBOOK | AUDIO | BOTH`, `null` — eski xarid (ikkala format).

### 2.36. Eksklyuziv davr — kitobni obunaga o'tkazish sanasi (yangi, 2026-12-12)

Taqdimot 3.2 (B6). Kitob formasida, faqat `accessType: PURCHASE` da: **"Obunaga o'tish sanasi"** (`subscriptionFrom`, ISO; bo'sh — o'tmaydi). Odatda nashr sanasi + 1 oy.

- Sana kelganda server kitobni o'zi `SUBSCRIPTION` ga o'tkazadi (har soat boshida, ya'ni ko'pi bilan bir soat kechikadi) va narxlarni tozalaydi. Kesh ham tozalanadi.
- O'tgan sana kiritilsa — saqlash zahoti o'tadi.
- Kitobni sotib olganlar o'z nusxasini saqlab qoladi (obunasiz ham ochadi).
- Sana o'tgandan keyin ham maydon qoladi ("qachon obunaga qo'shilgan"), keyingi tahrirlar uni o'chirmaydi. Kitobni qaytadan sotuvga chiqarish uchun `accessType: PURCHASE` va narxni yuboring — eski sana o'zi tozalanadi (yangi sana berilsa, o'sha qo'yiladi).
- Sana formati: `2027-01-15` yoki `2027-01-15T00:00:00+05:00`. Boshqa ko'rinish yoki mavjud bo'lmagan sana — `400`.
- Kitob obunaga o'tganda ochiq turgan to'lov sahifalari (Payme) endi to'lanmaydi — obunada bor kitob uchun pul yechilmaydi.
- **Deploy tartibi:** yangi maydon eski backendga yuborilsa `400` (noma'lum maydon) — panel bu maydonni backend deploy qilingandan keyin chiqarsin. B5 narx maydonlariga ham taalluqli.

### 2.37. Referal: do'stga sinov va "5 do'st → 90 kun" (yangi, 2026-12-12)

Taqdimot 3.5 (B11). `PUT /admin/settings/referral` ga yangi blok qo'shildi:

```json
"subscriptionProgram": {
  "enabled": false,
  "inviteeTrialDays": 3,
  "inviteeMaxAccountAgeDays": 7,
  "inviterRewardDays": 90,
  "friendsPerReward": 5
}
```

- `enabled` — faqat aniq `true` yoqadi. Chegaralar:

  | Maydon | Oraliq |
  |---|---|
  | sinov kunlari | 1–30 |
  | hisob yoshi | 1–90 kun |
  | mukofot kunlari | 1–365 |
  | do'stlar soni | 1–100 |

  Oraliqdan tashqari qiymat standartga tushadi.
- **Diqqat:** sozlama butun qiymatni almashtiradi. Panel blokni yuborganda boshqa `referral` maydonlarini ham yuborishi shart.
- Yong'oq mukofoti (`earnRules.INVITE`) o'zgarmaydi, ikkala dastur birga ishlaydi.
- Taklif qiluvchi 90 kunlik mukofotni **bir marta** oladi (2026-12-14 qarori). Keyingi pulli do'stlar uchun yana berilmaydi.
- Yoqishdan oldin: oferta bandi va ilova matnlari tayyor bo'lsin. Yoqilganda avval yig'ilgan pulli do'stlar ham hisobga olinadi va bosqichga yetganlar keyingi 5 daqiqada mukofot oladi.
- Berilgan mukofotlar `referral_subscription_rewards` jadvalida saqlanadi (bosqich, o'sha paytdagi do'stlar soni).

### 2.38. Mahsulot hisobotlari: faollik, voronka, retention, churn (yangi, 2026-12-12)

Taqdimot 3.8 (B14–B17).
- Hammasi faqat oddiy foydalanuvchilar (`USER`) bo'yicha.
- Kunlar Toshkent vaqtida.
- `from`/`to` faqat sana (`YYYY-MM-DD`), `to` ham kiradi. Davr ko'pi bilan 400 kun; mavjud bo'lmagan sana yoki undan uzun davr — `400`.
- Churn va retention'da `from` oy (yoki hafta dushanbasi) boshiga suriladi — birinchi qator chala chiqmaydi.

**`GET /admin/stats/active-users`** — DAU / WAU / MAU (standart: oxirgi 30 kun).
```json
{ "asOf": "2026-12-12", "dau": 189, "dauYesterday": 396, "wau": 1410, "mau": 4254,
  "stickiness": 0.0931,
  "readers": { "dau": 22, "wau": 55, "mau": 146 },
  "series": [{ "date": "2026-12-11", "active": 396, "readers": 30 }] }
```
- **Faol** — shu kuni ilovani ochgan (login yoki token yangilanishi).
- **O'quvchi** (`readers`) — shu kuni haqiqatan o'qigan yoki tinglagan (gamifikatsiya hisobi, kun 03:00 dan boshlanadi).
- `dau` — bugungi kun, u hali tugamagan. Taqqoslash uchun `dauYesterday` qulayroq.
- `stickiness` — kechagi DAU / MAU.
- Tarix migratsiyada 2026-06-30 dan tiklangan.

**`GET /admin/stats/funnel`** — davrda ro'yxatdan o'tganlar (standart: 30 kun).
```json
{ "from": "…", "to": "…", "steps": [
  { "key": "SIGNUP", "count": 2907, "rate": 1 },
  { "key": "FIRST_BOOK", "count": 71, "rate": 0.0244 },
  { "key": "TRIAL", "count": 0, "rate": 0 },
  { "key": "PAID", "count": 67, "rate": 0.023 } ] }
```
- `FIRST_BOOK` — kitob o'qishni yoki tinglashni boshlagan.
- `TRIAL` — sinov obunasi olgan. Hozircha bu faqat referal sinovi (B11).
- `PAID` — obuna, kitob yoki sovg'a uchun to'lagan. Qaytarilgan to'lovlar sanalmaydi.
- Bosqichlar bir-biridan mustaqil sanaladi: sinovsiz to'laganlar ham `PAID` da bor.

**`GET /admin/stats/retention?interval=week`** — kogorta ro'yxatdan o'tgan kun, hafta yoki oy bo'yicha (standart: hafta, 12 hafta).
```json
[{ "cohort": "2026-11-01", "size": 4098,
   "d1":  { "eligible": 4098, "retained": 668, "rate": 0.163 },
   "d7":  { "eligible": 4098, "retained": 249, "rate": 0.0608 },
   "d30": { "eligible": 2172, "retained": 77,  "rate": 0.0355 } }]
```
- `dN` — aynan N-kuni ilovani ochganlar.
- `eligible` — N-kuni to'liq o'tgan a'zolar. Shu sababli yangi kogorta noto'g'ri past ko'rinmaydi.
- Hech kim N-kunga yetmagan bo'lsa, `rate: null`. Panel uni "—" deb ko'rsatsin.

**`GET /admin/stats/churn`** — oyma-oy (standart: 6 oy).
```json
[{ "month": "2026-11", "ending": 177, "renewed": 17, "churned": 160, "pending": 0, "churnRate": 0.9040 }]
```
- `ending` — pulli obunasi shu oyda tugagan foydalanuvchilar.
- `renewed` — tugaganidan keyin 7 kun ichida (yoki muddatidan oldin) yangi pulli davr boshlaganlar.
- `pending` — 7 kunlik oyna hali yopilmagan.
- `churnRate = churned / (renewed + churned)`.

### 2.39. Top kitoblar va kategoriyalar — "Ma'lumot yo'q" tuzatildi (2026-12-14)

Taqdimot 3.8 (B19).

**Sabab.** Ikkala hisobot faqat kitob **xaridiga** tayanardi. Obuna modelida xarid deyarli yo'q: prodda 4 ta to'langan xarid bor va to'rttasi ham o'chirilgan test kitoblariga tegishli. Shuning uchun ro'yxat bo'sh chiqardi.

**Endi:** standart tartib `by=engagement` — o'qigan/tinglagan foydalanuvchilar soni. Har qatorda barcha ko'rsatkichlar keladi. `by` faqat tartibni tanlaydi.

```
GET /admin/stats/top-books?by=engagement&limit=10&from=2026-11-14&to=2026-12-14
→ [{ "bookId", "title", "readers": 273, "minutes": 12207, "completions": 80,
     "salesCount": 0, "revenue": 0, "avgRating": 4.61, "reviewCount": 119 }]

GET /admin/stats/top-categories?by=minutes&limit=10
→ [{ "categoryId", "name", "readers", "minutes", "completions", "salesCount", "revenue" }]
```

**Ko'rsatkichlar:**
- `readers` — o'qigan yoki tinglagan foydalanuvchilar (v2 sessiyalari va v1 progressi).
- `minutes` — tasdiqlangan o'qish/tinglash vaqti (v2).
- `completions` — kitobni tugatganlar (`finishedAt` bo'yicha; bir odam bir kitobni ikki formatda tugatsa ham 1 marta sanaladi).
- O'chirilgan kitoblar ikkala hisobotda ham sanalmaydi.
- `salesCount`, `revenue` — kitob xaridlari.

**`by` qiymatlari:**
- `engagement` (standart), `minutes`, `completions`, `sales`, `rating`.
- `reads` — eski nom, `engagement` bilan bir xil ishlaydi.
- `rating` — faqat kitoblar uchun: nashr qilingan va kamida 3 sharhli kitoblar.

**Davr:** `from`/`to` ixtiyoriy (`YYYY-MM-DD`, Toshkent vaqti, `to` ham kiradi). Berilmasa, butun davr olinadi.

**Panelga:** grafik va jadvalda `readers` va `minutes` ustunlarini ko'rsating. Eski `salesCount` va `revenue` ustunlari ham ishlayveradi.

### 2.40. Foydalanuvchi kartasida faollik va top o'quvchilar (yangi, 2026-12-14)

Taqdimot 3.8 (B18). Yong'oq, daraja, nishonlar va seriya muzlatishlari avvalgidek `GET /admin/users/:id/gamification` da qoladi. Bu bo'lim **o'qish faolligi** haqida.

**`GET /admin/users/:userId/activity?days=30`** — kartadagi "Faollik" bloki.
```json
{ "lastActiveDay": "2026-12-14", "appDays30": 27, "readingDays30": 20,
  "minutes": { "today": 146, "last7": 1084, "last30": 2841, "total": 2841 },
  "streak": { "current": 20, "best": 20 },
  "books": { "started": 10, "finished": 7, "inProgress": 3 },
  "recentBooks": [{ "bookId", "title", "format": "AUDIO", "percent": 83.54,
                    "lastReadAt", "finishedAt": null }],
  "series": [{ "date": "2026-12-14", "minutes": 146 }] }
```
- `lastActiveDay` va `appDays30` — ilovani ochgan kunlar (B14 bilan bir xil manba).
- `minutes` va `readingDays30` — o'qish/tinglash, ya'ni ilova "bugun N daqiqa" deb ko'rsatgan qiymat. Bu gamifikatsiya kuni (03:00 dan boshlanadi), faqat anti-cheat'dan o'tgan vaqt.
- Kitoblar v1 va v2 progressidan olinadi. Kitob ikkala formatda boshlangan bo'lsa, bir marta sanaladi.
- `recentBooks` — oxirgi 10 ta, har format alohida qator.
- `days` — 7 dan 180 gacha.

**`GET /admin/stats/top-readers?by=minutes&limit=20&from=&to=`** — standart: oxirgi 30 kun.
```json
[{ "userId", "fullName", "phone", "minutes": 2841, "booksFinished": 7,
   "readingDays": 20, "streakCurrent": 20 }]
```
- `by`: `minutes` (standart), `books` (davrda tugatilgan kitoblar), `days` (o'qigan kunlar).
- `limit` — 1 dan 100 gacha.
- Faqat `USER` rolidagi, o'chirilmagan foydalanuvchilar. Davrda umuman o'qimaganlar ro'yxatga chiqmaydi.
- Qatordan foydalanuvchi kartasiga o'tish uchun `userId` ishlatiladi.

### 2.32. Audit jurnali va rollar

- **Audit:** `id, actorAdminId, action, entityType, entityId, before jsonb, after jsonb, reason, ip, createdAt`. Filtrlar: admin, entity, sana. Eksport (CSV). O'chirib bo'lmaydi.
- **Rollar (Tavsiya):** `super_admin`, `content_editor` (kitob/muallif/banner/kolleksiya), `gamification_admin` (§2.2–2.16, §2.19), `moderator` (sharhlar, kitob so'rovlari, anti-cheat ko'rish), `support` (foydalanuvchi kartasini ko'rish, cheklangan amallar), `finance` (tariflar, promokodlar, to'lovlar, refund), `fulfillment` (yetkazib berish navbati).

---

## 3. Mobil ilova konfiguratsiyani qanday o'qiydi — `GET /app-config`

**Qoida:** ilovada hech qanday gamification konstantasi (yong'oq miqdori, chegaralar, variantlar, nomlar, matnlar, ranglar) hard-code qilinmaydi. Backend `GET /app-config` ni **ochiq settings kalitlaridan yig'adi** (o'z jadvali va nashr bosqichi yo'q; §3.1 jadvali). Har `PUT /admin/settings/:key` dan keyin `configVersion` oshadi. Ilova:
1. Ishga tushganda `GET /app-config` (`If-None-Match` bilan) → `304` bo'lsa keshdagi. Yordam ma'lumoti — alohida `GET /settings` (har ochilishda).
2. Oxirgi muvaffaqiyatli javob lokal keshlanadi (oflayn ishlash uchun); kesh bo'sh va tarmoq yo'q bo'lsa gamification bloklari ko'rsatilmaydi — ilovaga o'rnatilgan zaxira konfiguratsiya **yo'q** (hard-code taqiqi).
3. Har 1 soatda va ilova oldingi planga qaytganda qayta tekshiradi. Push orqali majburiy yangilash — keyinroq (v2 da yo'q).
4. Ko'p tilli maydonlar to'liq `{uz, uz-Cyrl, ru, en}` obyekt (bitta ETag barcha tillar uchun). Flatten tanlansa — ETag'ga til qo'shiladi va `Vary: x-lang`. `GET /settings` mavjud xatti-harakat bo'yicha `x-lang` bo'yicha flatten qiladi — ilova ikkalasini o'qiydi.
5. Shaxsiy qiymatlar (balans, seriya, progress) **bu yerda emas** — `GET /me/gamification`, `/me/badges`, `/me/rewards` va h.k.

Eslatma: v2 ilovasi (1.2.x) `app-config` ni hali o'qimaydi — gamification hozir UI + mock ma'lumot (`GamificationRepository`); quyidagi shartnoma ilova ulanganda ishlatiladi.

### 3.1. app-config bloki ↔ settings kaliti

Blok nomlari quyidagidek qoladi (admin panel kodi ularni allaqachon ishlatadi); 1:1 qayta nomlash yo'q. Backend app-config'ni kalitlardan yig'adi va faqat-server maydonlarni olib tashlaydi (`BACKEND_API.md §3.1` dan havola).

| Settings kaliti | `app-config` bloki | Ko'rinish (faqat-server maydonlar) |
|---|---|---|
| `featureFlags` | `featureFlags` | ochiq |
| `gamification` | `gamification.{timezone, dayBoundaryTime, currency}` | `lateEventStreakWindowHours` — faqat server |
| `antiCheat` | faqat `gamification.antiCheat.{ebookPageTurnWindowSec, minSecondsPerPage, heartbeatIntervalSec}` | qolgani faqat server (§2.4) |
| `earnRules` | `gamification.earnRules` (faqat `isActive`) | ochiq |
| `dailyGoal` | `goal` | `removedOptionMigration` — faqat server |
| `streak` | `streak` | ochiq |
| `levels`, `badges`, `yearlyChallenge`, `wrapped`, `leaderboards` | shu nomli blok | `wrapped.minActivityMinutes`, `wrapped.maxTopPercent`, `leaderboards.types[].minMinutesToAppear` — faqat server |
| `rewards` | `rewards.{road, streak, rules[]}` | `catalog` — faqat server |
| `giftBoxes` | `giftBoxes` (faqat `code/title/eyebrow`) | `contents` — faqat server |
| `avatars` | `avatars` + `frames` | ochiq |
| `celebrations` | `texts.celebrations` + `mascot` | ochiq |
| `referral` | `invites` (`rewardAcorns`, `inviteeMinMinutes` — `earnRules[INVITE]` dan hosila) | `sameDeviceBlocks` — faqat server |
| `prizes` | app-config'da yo'q — ilova `GET /leaderboards/prizes` dan oladi | — |
| `reviewTags` | `reviews.tags` | ochiq |
| `reviewSettings` | `reviews.{maxChars, ratingLabels, requireCompletion}` (`reviews.minCharsForReward` — `earnRules[REVIEW].params.minChars` dan hosila, saqlanmaydi) | ochiq |
| `reviewModeration` | — | butun kalit faqat server |
| `quoteCategories` | `highlightCategories` | ochiq |
| `homeSections` | `home` | ochiq (ilova hali o'qimaydi, §2.23) |
| `search` | `search.{genres, popularAuthors.limit}` | `normalization`, `synonyms`, `suggestions`, `popularAuthors.pinnedAuthorIds` — faqat server |
| `subscription` | `subscription` | ochiq |
| `paymentMethods` | `payments` | ochiq |
| `notificationTemplates` | `notifications.types` | `templates`, `limits` — faqat server |
| `support`, `contacts` | app-config'da yo'q — `GET /settings` → `data.support` / `data.contacts` | `support.faqHidden` — faqat admin |
| — (viloyatlar) | — (kelajakda `regions`) | **P2:** kalit hozir yo'q — kelajakdagi ochiq kalit `regions` → `app-config.regions`; ro'yxat va muddati — **Ochiq savol (egasi hal qiladi)** (§4 #10) |

**Javob namunasi** (barcha standart qiymatlar dizayndan va §4 qarorlaridan; matnlar qisqartirib faqat `uz` ko'rsatilgan):

```json
{
  "configVersion": 7,
  "generatedAt": "2026-10-14T09:00:00Z",
  "featureFlags": {
    "gamification.enabled": true, "gamification.dailyGoal": true, "gamification.streak": true,
    "gamification.levels": true, "gamification.badges": true, "gamification.stats": true,
    "gamification.yearlyChallenge": true, "gamification.rewards": true, "gamification.wrapped": false,
    "social.friends": true, "social.leaderboardGlobal": true, "social.prizes": true,
    "reader.highlightsSync": true, "book.formatSync": false, "search.bookRequests": false,
    "payments.promoCodes": false, "navigation.achievementsTab": true
  },
  "gamification": {
    "timezone": "Asia/Tashkent",
    "dayBoundaryTime": "03:00",
    "currency": { "name": { "uz": "yong'oq" }, "iconUrl": "https://cdn.falaq.uz/g/acorn.svg" },
    "earnRules": [
      { "code": "ACTIVE_MINUTE", "title": { "uz": "O'qish yoki tinglash" }, "amount": 1, "dailyCap": 60, "capUnit": "AMOUNT" },
      { "code": "CHAPTER_FINISHED", "title": { "uz": "Bobni tugatish" }, "amount": 5 },
      { "code": "DAILY_GOAL", "title": { "uz": "Kunlik maqsad" }, "amount": 10 },
      { "code": "STREAK_7", "title": { "uz": "Har 7 kunlik seriya" }, "amount": 30, "params": { "everyNDays": 7 } },
      { "code": "BOOK_FINISHED", "title": { "uz": "Kitobni tugatish" }, "amount": 50, "params": { "thresholdPercent": 95 } },
      { "code": "REVIEW", "title": { "uz": "Sharh yozish" }, "amount": 15, "params": { "minChars": 20, "requiresModeration": true } },
      { "code": "HIGHLIGHT", "title": { "uz": "Iqtibos saqlash" }, "amount": 2, "dailyCap": 10, "capUnit": "EVENTS" },
      { "code": "INVITE", "title": { "uz": "Do'st taklif qilish" }, "amount": 50, "params": { "inviteeMinMinutes": 10 } },
      { "code": "SUBSCRIPTION_PURCHASED", "title": { "uz": "Obuna bonusi" }, "amount": 100 }
    ],
    "antiCheat": { "ebookPageTurnWindowSec": 180, "minSecondsPerPage": 6, "heartbeatIntervalSec": 60 }
  },
  "goal": {
    "options": [
      { "minutes": 5,  "name": { "uz": "Yengil" },     "description": { "uz": "~35 sahifa haftasiga" } },
      { "minutes": 10, "name": { "uz": "Muntazam" },   "description": { "uz": "~70 sahifa haftasiga" } },
      { "minutes": 20, "name": { "uz": "Jiddiy" },     "description": { "uz": "~140 sahifa haftasiga" }, "isDefault": true },
      { "minutes": 30, "name": { "uz": "Ishtiyoqli" }, "description": { "uz": "~210 sahifa haftasiga" } }
    ],
    "changeAppliesFrom": "NEXT_DAY",
    "reminder": { "defaultEnabled": true, "defaultTime": "21:00", "skipIfGoalDone": true, "maxPerDay": 1 }
  },
  "streak": { "dayCountsWhen": "GOAL_MET", "freezeGrantWeekday": "MON", "freezeGrantAmount": 1, "freezeMaxStored": 2, "freezeAutoUse": true, "calendarMonthsBack": 12 },
  "levels": [
    { "number": 1, "code": "HAVASKOR",   "name": { "uz": "Havaskor" },   "minAcorns": 0 },
    { "number": 2, "code": "KITOBXON",   "name": { "uz": "Kitobxon" },   "minAcorns": 300 },
    { "number": 3, "code": "BILIMDON",   "name": { "uz": "Bilimdon" },   "minAcorns": 1500,
      "unlocks": [ { "type": "FRAME", "refId": "fr-gold", "title": { "uz": "Profil uchun oltin ramka" } }, { "type": "GIFT_BOX", "refId": "LEVEL_BOX", "title": { "uz": "Yangi sovg'a qutisi tayyor" } } ] },
    { "number": 4, "code": "DONISHMAND", "name": { "uz": "Donishmand" }, "minAcorns": 3000,
      "unlocks": [ { "type": "AVATAR", "refId": "av-level4", "title": { "uz": "2 ta yangi avatar" } }, { "type": "BADGE", "refId": "EARLY_ACCESS", "title": { "uz": "Erta kirish nishoni" } } ] },
    { "number": 5, "code": "ALLOMA",     "name": { "uz": "Alloma" },     "minAcorns": 15000,
      "unlocks": [ { "type": "AVATAR", "refId": "av-level5", "title": { "uz": "Maxsus poza avatari" } } ] }
  ],
  "badges": [
    { "code": "FIRST_STEP", "name": { "uz": "Ilk qadam" }, "description": { "uz": "Birinchi kitobni oching" }, "iconUrl": "https://cdn…/b/book.svg", "icon": "book", "style": "GOLD", "target": 1, "rewardAcorns": 20 },
    { "code": "NIGHT_READER", "name": { "uz": "Tungi kitobxon" }, "description": { "uz": "Soat 22:00 dan keyin 5 kecha o'qing" }, "iconUrl": "https://cdn…/b/moon.svg", "style": "BLUE", "target": 5, "rewardAcorns": 20 },
    { "code": "STREAK_30", "name": { "uz": "30 kun" }, "description": { "uz": "30 kunlik seriya" }, "iconUrl": "https://cdn…/b/flame.svg", "style": "GOLD", "target": 30, "rewardAcorns": 20 }
  ],
  "yearlyChallenge": { "year": 2026, "defaultTargetBooks": 24, "userCanChangeTarget": false, "title": { "uz": "{year} marafoni · {target} kitob" } },
  "rewards": {
    "road": [
      { "atAcorns": 300,   "rewardCode": "AVATARS_KITOBXON", "title": { "uz": "Kitobxon avatarlari" }, "subtitle": { "uz": "2 ta yangi maskot avatari" } },
      { "atAcorns": 700,   "rewardCode": "GOLD_TRIAL_3D",    "title": { "uz": "3 kunlik Gold sinovi" }, "subtitle": { "uz": "Audiokitoblarni bepul sinab ko'ring" } },
      { "atAcorns": 1000,  "rewardCode": "GIFT_BOX_ROAD",    "title": { "uz": "Sovg'a qutisi" }, "subtitle": { "uz": "Ichida tasodifiy sovg'a bor" } },
      { "atAcorns": 1500,  "rewardCode": "PROMO_10",         "title": { "uz": "Obunaga 10% chegirma" }, "subtitle": { "uz": "Istalgan tarif uchun promokod" } },
      { "atAcorns": 2500,  "rewardCode": "GOLD_7D",          "title": { "uz": "7 kun Gold bepul" }, "subtitle": { "uz": "Barcha audiokitoblar bir hafta" } },
      { "atAcorns": 5000,  "rewardCode": "PRINTED_BOOK",     "title": { "uz": "Falaq Nashr bosma kitobi" }, "subtitle": { "uz": "Tanlangan kitob uyingizga yetkaziladi" } },
      { "atAcorns": 15000, "rewardCode": "SIGNED_BOOK",      "title": { "uz": "Muallif imzosi bilan kitob" }, "subtitle": { "uz": "Alloma darajasi sovg'asi" } }
    ],
    "streak": [
      { "streakDays": 7,   "title": { "uz": "Muzlatgich" },   "giftBoxCode": "STREAK_7_BOX", "repeatable": true },
      { "streakDays": 30,  "title": { "uz": "50% chegirma" }, "rewardCode": "PROMO_50" },
      { "streakDays": 100, "title": { "uz": "1 oy Gold" },    "rewardCode": "GOLD_30D" }
    ],
    "rules": [ { "uz": "…" }, { "uz": "…" } ]
  },
  "giftBoxes": [
    { "code": "STREAK_7_BOX", "title": { "uz": "7 kunlik seriya sovg'asi" }, "eyebrow": { "uz": "7 KUNLIK SERIYA" } },
    { "code": "LEVEL_BOX",    "title": { "uz": "Yangi daraja sovg'asi" },    "eyebrow": { "uz": "YANGI DARAJA" } },
    { "code": "ROAD_BOX",     "title": { "uz": "Sovg'a qutisi" },            "eyebrow": { "uz": "SOVG'ALAR YO'LI" } }
  ],
  "wrapped": { "year": 2026, "availableFrom": "2026-12-20T00:00:00+05:00", "availableUntil": "2027-01-31T23:59:59+05:00",
    "cards": ["TOP_PERCENT", "BOOKS", "PAGES", "HOURS", "LONGEST_BOOK", "FAVORITE_CATEGORY", "LONGEST_STREAK"] },
  "avatars": [
    { "id": "av-olmaxon",  "name": { "uz": "Olmaxon" },  "imageUrl": "https://cdn…/av/olmaxon.png",  "unlockLevel": 1, "isDefault": true },
    { "id": "av-kitobxon", "name": { "uz": "Kitobxon" }, "imageUrl": "https://cdn…/av/kitobxon.png", "unlockLevel": 1 },
    { "id": "av-bogbon",   "name": { "uz": "Bog'bon" },  "imageUrl": "https://cdn…/av/bogbon.png",   "unlockLevel": 1 },
    { "id": "av-hayratda", "name": { "uz": "Hayratda" }, "imageUrl": "https://cdn…/av/hayratda.png", "unlockLevel": 3 }
  ],
  "frames": [ { "id": "fr-gold", "name": { "uz": "Oltin ramka" }, "imageUrl": "https://cdn…/fr/gold.png", "unlockLevel": 3 } ],
  "leaderboards": {
    "tabs": [
      { "scope": "friends", "periods": ["week", "month", "year"] },
      { "scope": "global",  "periods": ["week", "month", "year"] }
    ],
    "tieBreak": "FIRST_REACHED",
    "rules": [
      { "uz": "Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar." },
      { "uz": "Faqat haqiqiy o'qish vaqti hisoblanadi — fonda ochiq qoldirilgan kitob yong'oq bermaydi." },
      { "uz": "Ochkolar teng bo'lsa — birinchi yetib kelgan oldinda turadi." },
      { "uz": "Global reytingda ishtirok ixtiyoriy: Sozlamalarda ismni yashirish mumkin." },
      { "uz": "Sovrinlar namuna sifatida ko'rsatilgan — aniq ro'yxatni nashriyot tasdiqlaydi." }
    ]
  },
  "invites": { "rewardAcorns": 50, "inviteeMinMinutes": 10, "ctaLabel": { "uz": "Do'stni taklif qilish · +{amount}" } },
  "reviews": {
    "maxChars": 500, "minCharsForReward": 20,
    "tags": [
      { "code": "EASY_LANGUAGE", "name": { "uz": "Tili oson" }, "appliesTo": "ANY" },
      { "code": "USEFUL", "name": { "uz": "Foydali" }, "appliesTo": "ANY" },
      { "code": "MOVING", "name": { "uz": "Ta'sirli" }, "appliesTo": "ANY" },
      { "code": "FOR_FAMILY", "name": { "uz": "Oila uchun" }, "appliesTo": "ANY" },
      { "code": "NICE_VOICE", "name": { "uz": "Ovozi yoqimli" }, "appliesTo": "AUDIO" }
    ]
  },
  "highlightCategories": [
    { "code": "IMPORTANT", "index": 0, "name": { "uz": "Muhim" },   "bg": "#FFE07A", "fg": "#5C4300" },
    { "code": "IDEA",      "index": 1, "name": { "uz": "G'oya" },   "bg": "#9FD8A8", "fg": "#14532D" },
    { "code": "QUESTION",  "index": 2, "name": { "uz": "Savol" },   "bg": "#8EC2F5", "fg": "#0B3A6B" },
    { "code": "FAVORITE",  "index": 3, "name": { "uz": "Sevimli" }, "bg": "#F5A3C0", "fg": "#6B1235" },
    { "code": "MEMORIZE",  "index": 4, "name": { "uz": "Yodlash" }, "bg": "#C3ABE8", "fg": "#3B1E6E" }
  ],
  "notifications": {
    "types": [
      { "type": "NEW_BOOK", "name": { "uz": "Yangi kitoblar" }, "category": "NEWS", "defaultEnabled": true, "userConfigurable": true },
      { "type": "REMINDER", "name": { "uz": "O'qish eslatmasi" }, "subtitle": { "uz": "Har kuni {time}" }, "category": "ACHIEVEMENTS", "defaultEnabled": true, "userConfigurable": true },
      { "type": "ACHIEVEMENT", "name": { "uz": "Yutuqlar va sovg'alar" }, "subtitle": { "uz": "Seriya, daraja, sovg'a qutisi" }, "category": "ACHIEVEMENTS", "defaultEnabled": true, "userConfigurable": true },
      { "type": "PROMO", "name": { "uz": "Aksiyalar" }, "category": "NEWS", "defaultEnabled": false, "userConfigurable": true },
      { "type": "SUBSCRIPTION_EXPIRY", "name": { "uz": "Obuna muddati" }, "subtitle": { "uz": "Tugashidan {days} kun oldin" }, "params": { "days": 3 }, "category": "SYSTEM", "defaultEnabled": true, "userConfigurable": true },
      { "type": "REVIEW_REPLY", "name": { "uz": "Sharhimga javob" }, "category": "NEWS", "defaultEnabled": true, "userConfigurable": true }
    ]
  },
  "subscription": {
    "screenTitle": { "uz": "Falaq Obuna" }, "screenSubtitle": { "uz": "Kutubxonadagi barcha kitoblar — bitta obunada." },
    "perks": [
      { "title": { "uz": "Cheksiz kitoblar" }, "subtitle": { "uz": "Barcha e-kitoblar" } },
      { "title": { "uz": "Audiokitoblar" }, "subtitle": { "uz": "Gold tarifida" } },
      { "title": { "uz": "Reklamasiz" }, "subtitle": { "uz": "Oflayn ham" } }
    ],
    "goldUpsellText": { "uz": "Audiokitoblar ham qo'shiladi — oyiga {price} so'm" }
  },
  "payments": {
    "methods": [
      { "code": "PAYME", "name": { "uz": "Payme" }, "iconUrl": "…", "supportsAutoRenew": true }
    ]
  },
  "home": { "audioMaxDurationFilterSec": 3600 },
  "texts": {
    "celebrations": {
      "GOAL_REACHED": { "title": { "uz": "Kunlik maqsad bajarildi!" }, "body": { "uz": "Bugun {minutes} daqiqa o'qidingiz. Seriyangiz {streak} kunga yetdi — ofarin, {name}!" } },
      "LEVEL_UP": { "title": { "uz": "YANGI DARAJA" }, "body": { "uz": "{acorns} yong'oq to'pladingiz. {prev}dan {level}ga ko'tarildingiz!" } }
    },
    "modalOrder": ["GOAL_REACHED", "BADGE_UNLOCKED", "LEVEL_UP", "LEADERBOARD_WIN"]
  },
  "mascot": { "sleepyAfterTime": "20:00" }
}
```

Manba kalitlar (§3.1): `subscription` ← `subscription`; `payments` ← `paymentMethods`; `notifications.types` ← `notificationTemplates.types` (`templates`, `limits` — faqat server); `invites.rewardAcorns` / `inviteeMinMinutes` va `reviews.minCharsForReward` — `earnRules` dan hosila. Namunadagi `version` endi `configVersion` (`BACKEND_API.md §3.1` dagi `ETag` bilan bir xil manba).

**Ilova ekranlari ↔ konfiguratsiya bloki:**

| Ekran | `app-config` bloki | Shaxsiy ma'lumot endpointi |
|---|---|---|
| V2Home (maqsad vidjeti, `"+10"`) | `goal`, `gamification.earnRules`, `featureFlags` | `/me/gamification` |
| V2Goal | `goal` | `PUT /me/goal` |
| V2Achievements | `levels`, `badges`, `yearlyChallenge`, `invites` | `/me/gamification`, `/me/stats`, `/me/badges`, `/me/challenges/yearly`, `/leaderboards` |
| V2Profile, V2Avatar, V2EditProfile | `levels`, `avatars`, `frames` | `/users/me`, `/me/gamification` |
| V2Rewards, V2Gift | `rewards` | `/me/rewards` |
| V2Celebration, V2LevelUp, V2Badge, V2RateBook, V2ReaderEnd | `texts.celebrations` | `celebrations[]` |
| V2Leader*, V2LeaderPrizes | `leaderboards` | `/leaderboards`, `/leaderboards/prizes` |
| V2ReviewWrite, V2Reviews | `reviews` | `/books/:id/reviews` |
| V2ReaderSelect, V2Quotes | `highlightCategories` | `/books/:id/highlights` |
| V2NotifSettings, V2Notifs | `notifications.types` | `/notifications/preferences` |
| V2Subscription, V2Premium, V2Home upsell | `subscription` | `/subscriptions/plans`, `/subscriptions/me` |
| V2Payment | `payments`, `featureFlags.payments.promoCodes` | `/promo-codes/validate` |
| V2HomeAudio (`"1 soatgacha"`) | `home` (manba — `homeSections`; P2) | `GET /books?format=AUDIO` (ilova filtrlaydi) |
| V2NavBar (Yutuqlar tabi) | `featureFlags.navigation.achievementsTab` | — |

---

## 4. Qabul qilingan qarorlar

**Tamoyil (mahsulot egasi, 2026-10-14):** dizayn hozirgi backend bilan to'qnashsa — **dizayn backendga moslashtiriladi**; dizaynning o'zida ziddiyat bo'lsa — yakuniy dizayn (canvas 2-sahifa, `V2*`) ustun. Barcha raqamli qiymatlar admin'da o'zgaradi — quyidagilar faqat **boshlang'ich qiymatlar**.

1. **Ziddiyatli boshlang'ich qiymatlar:** Donishmand **3 000**; oltin ramka — **Bilimdon**; nishon nomi **"Tungi kitobxon"**; avatarlar yakuniy dizayn bo'yicha (3 ochiq, 2×3-daraja, 2×4-daraja, 1×5-daraja). "Kitob tugatildi" — **95%**.
2. **Gold · 3 oy narxi** — admin mavjud tariflar bo'limida kiritadi, ilova backenddan oladi. Avto-yangilash **yo'q** (qo'lda uzaytirish).
3. **Sovrinlar** — `prizes` kaliti: har `scope + period` uchun bitta shablon (`{month}`/`{year}`), admin tahrirlaydi; davr yopilganda snapshot olinadi; oylik nusxalash yo'q (2026-10-19 arxitekturasi).
4. **Jismoniy sovg'alar** — operator admin'dagi yetkazib berish navbati orqali bajaradi; faqat O'zbekiston; v2 da ombor hisobi yo'q (faqat ixtiyoriy `stockLimit`, §2.9.1; sovrinlardagi `quantity` — g'olibga dona soni).
5. **Sharh moderatsiyasi** — `POST` (hozirgi backend kabi darhol chiqadi, admin yashiradi). Yangi sharh `PENDING` holatida darhol ko'rinadi; `APPROVED` da +15; yashirish = `REJECTED` (sabab majburiy) — §2.20.
6. **Reytingda ism** — standart: ism + familiya bosh harfi (masalan "Madina A."); foydalanuvchi global reytingda yashirishi mumkin. Voyaga yetmaganlar uchun alohida siyosat v2 da yo'q.
7. **Qiymat o'zgarganda qayta hisoblash** — **yo'q**, yangi qiymat faqat keyingi hodisalarga ta'sir qiladi.
8. **Backfill** — **yo'q**, hamma noldan boshlaydi. Admin'da backfill tugmasi kerak emas.
9. **To'lov** — faqat **Payme**; Octobank qatori tayyor, lekin o'chiq. IAP / `storeProductIds` v2 da ishlatilmaydi.
10. **Region** — viloyatlar ro'yxati admin'da boshqariladi; profil maydoni ixtiyoriy. **P2 (2026-10-20):** settings kaliti hali yo'q — kelajakdagi ochiq kalit `regions` → `app-config.regions` (§3.1); ilovada maydon yo'q. Ro'yxat va muddati — **Ochiq savol (egasi hal qiladi)**.
11. **Reyting ochkosi** — faqat faollik yong'oqlari (o'qish/tinglash, bob/kitob tugatish, kunlik maqsad, seriya). Sharh, taklif, nishon, sovg'a, xarid bonuslari va admin tuzatishlari reytingga **kirmaydi**; har qoidada `countsForLeaderboard` almashtirgichi bor.

## 5. Ilova yozilgandan keyin qo'shilgan admin ekranlari (2026-10-15)

| # | Admin ekrani | Maydonlar | Ilova qayerdan o'qiydi |
|---|---|---|---|
| 1 | **Yordam va aloqa** | telefonlar (ro'yxat), email, Telegram, Instagram, sayt, ish vaqti (uz/uz-Cyrl/ru/en), FAQ (savol/javob uz/uz-Cyrl/ru/en, tartib, yoqish/o'chirish → yoqilganlari `faq` da ko'rsatish tartibida, o'chirilganlari `faqHidden` da — faqat admin uchun, ilova o'qimaydi) | `GET /api/v1/settings` → `data.support` (BACKEND_API §6.3). Settings kaliti `support` (`PUT /admin/settings/support`, saqlangan zahoti jonli). Ilovada **statik zaxira yo'q**: har ochilishda yangilanadi, oxirgi javob keshlanadi; `support` bo'lmasa `contacts` ko'rsatiladi. Ilova `contacts.socials[]` ni ham qo'shadi (faqat aynan bir xil satr takrorlanmaydi) — bir tarmoqni `support` va `contacts` da har xil yozmang (masalan `https://t.me/Falaqnashr_support_bot` ≠ `https://t.me/falaqnashr` → ikkita Telegram qatori). Telefon, email yoki havoladan kamida bittasi shart — faqat FAQ bo'lsa sahifa "yuklab bo'lmadi" holatini ko'rsatadi |
| 2 | **Kunlik maqsad** | variantlar (daqiqa + nom + izoh, uz/ru/en), standart variant, bajarilganda beriladigan yong'oq (`earnRules[DAILY_GOAL]` dan, faqat ko'rsatiladi; standart 10), eslatma standart vaqti (21:00), kuchga kirish qoidasi (standart: ertadan) | `app-config.goal` (settings kaliti `dailyGoal`) |
| 3 | **Seriya** | kun tugash vaqti (03:00, Asia/Tashkent — `gamification.dayBoundaryTime` dan, faqat ko'rsatiladi), muzlatgich: haftada 1 ta (dushanba), maksimum 2; kalendarda necha oy orqaga ko'rinadi = `streak.calendarMonthsBack` (standart 12) | `app-config.streak` (settings kaliti `streak`) |
| 4 | **Tariflar — qo'shimcha maydonlar** | `tier` (SILVER/GOLD), `periodMonths`, nishon matni ("Eng foydali" / "Tavsiya"), `isRecommended` — `PUT /admin/subscription-plans/:id/v2` (eski narx va chegirma % mavjud tarif formasida bor) | `GET /subscriptions/plans` |
| 5 | **To'lov provayderlari** | Payme (yoqilgan), Octobank (o'chiq, keyin) | settings kaliti `paymentMethods` (→ `app-config.payments`); v2 ilovasi ro'yxatni o'qimaydi (statik Payme) — backend o'chirilgan provayderda `503 PAYMENT_METHOD_DISABLED` (§2.26) |
| 6 | **Bildirishnoma turlari** | `ACHIEVEMENT`, `SUBSCRIPTION_EXPIRY` turlari, rasm (`imageUrl`, `POST /admin/uploads`), kategoriya | settings kaliti `notificationTemplates` (→ `app-config.notifications.types`); bildirishnomalar API. v2 ilovasi turlar ro'yxatini hozircha statik ko'rsatadi (§2.27) |

Ilovada birorta ham bu qiymat qattiq yozilmagan bo'lishi kerak — hammasi shu ekranlardan boshqariladi. (Izoh 2026-10-19: yuqorida "v2 ilovasi o'qimaydi" deb belgilanganlar — ilova yangilanishi bilan ulanadi; admin tomonda saqlash hozirdan shu kalitlarda.)

