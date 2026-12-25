# Falaq Nashr v2 — Admin API (master hujjat)

> **Holat: 2026-10-20.** Branch: `ali-feature/version2-admin` (admin panel). Til — o'zbekcha (lotin), texnik atamalar inglizcha.
> **Auditoriya:** backend dasturchi — **birinchi shu hujjatni o'qing**. Bu yerda umumiy qoidalar, barcha settings kalitlari reyestri, barcha yangi endpointlar indeksi va qurish tartibi. Tafsilotlar (har maydon, validatsiya, JSON namunalar) — `docs/v2-api/` dagi 6 ta bo'lim hujjatida (§7).
> Talablar (o'qish uchun): `falaq_nashr/docs/v2/ADMIN_PANEL.md` (§1 tamoyillar, §3 app-config namunasi, §3.1 kalit ↔ blok), `falaq_nashr/docs/v2/BACKEND_API.md` (mobil API, ledger, app-config).
> Admin kodi: `src/lib/v2/settings.ts` (settings hujjati), `src/lib/v2/upload.ts`, `src/components/v2/*` (`SettingsDocPage`, `BackendPending`), `src/router/v2pages.ts` (ekranlar ro'yxati), `src/api/v2mock.ts` + `src/features/*/mock*.ts` (lokal mock).

**Qabul qilingan qarorlar (shu hujjat va bo'lim hujjatlari bo'yicha):**

| # | Qaror |
|---|---|
| D1 | `earnRules` saqlashda ham, app-config'da ham **massiv** (`code` barqaror). `earnRules[BOOK_FINISHED].params.thresholdPercent` yozuvi — massivdagi `code = BOOK_FINISHED` element. |
| D2 | Iqtibos turkumi ranglari hamma joyda `bg` / `fg` (admin saqlashi = app-config shakli). Eski `bgColor`/`fgColor` panelda faqat o'qiladi. |
| D3 | Gold taklifi matni — **bitta manba** `subscription.goldUpsellText`. `homeSections.GOLD_UPSELL` da matn yo'q. |
| D4 | Settings hujjatlari backendda JSON sifatida **so'zma-so'z** saqlanadi (sxema egasi — admin). Saqlanmagan kalit: `200 { key, value: null }`. REST endpointlar — oddiy DTO (panel faqat ma'lum maydonlarni yuboradi). |
| D5 | Tizim ledger kodlari: `ADMIN_ADJUSTMENT`, `GIFT_ACORN_BONUS`, `SESSION_REVERSAL` (`REWARD_BONUS` / `ANTI_CHEAT_REVOKE` emas). Reversal `countsForLeaderboard` ni asl yozuvdan nusxalaydi. |
| D6 | Bayram modal tartibi = ilova tartibi: `GOAL_REACHED → BADGE_UNLOCKED → LEVEL_UP → LEADERBOARD_WIN`; `BOOK_FINISHED` — alohida ekran. |
| D7 | Yig'ma konfiguratsiya versiyasi maydoni — `configVersion`. |
| D8 | Do'stlar haftalik sovrini faqat shart bajarilsa: `prizes` dagi FRIENDS jadvalida `autoAward: { minParticipants, minPoints, minMinutes }` (Tavsiya 3 / 50 / 10). `minMinutes` — ishtirokchi deb hisoblanish uchun eng kam valid daqiqa; reytingdagi `minMinutesToAppear` dan **mustaqil** (#29.2 da do'stlar uchun u 0 ga tushdi). |
| D9 | Egasi hal qiladigan savollar — §6. |

---

## 1. Umumiy kelishuvlar

### 1.1. Envelope

Hozirgi backend bilan bir xil: `{ success, statusCode, message, data, timestamp, path }`. Hujjatlardagi namunalar — faqat `data`. Yozish amallarida `message` panelda toast bo'lib chiqadi — o'zbekcha yozing (“Yong'oq balansi yangilandi”).

### 1.2. Auth va rollar

- Admin JWT (`Authorization: Bearer …`, 401 da panel bir marta `/auth/refresh` qiladi). Rollar hozir: **`ADMIN`**, **`SUPER_ADMIN`**.
- `SUPER_ADMIN` faqat: `GET /admin/audit-logs` (boshqasiga `403`), mavjud Adminlar bo'limi.
- ADMIN_PANEL §2.32 dagi rollar (`gamification_admin`, `moderator`, `support`, `finance`, `fulfillment`, `content_editor`) — **Tavsiya**, keyinroq. Panel rollarni hozir ajratmaydi; backend RBAC qo'shsa panel `403` ni xato sifatida ko'rsatadi.

### 1.3. Til va ko'p tilli matn

- Panel har so'rovga `x-lang` (`uz` standart) yuboradi. **Admin endpointlari i18n maydonlarni to'liq obyekt** qaytarsin (yassilamasin) — panel tahrirlaydi.
- Ko'p tilli matn: `{ "uz": "…", "uz-Cyrl"?: "…", "ru"?: "…", "en"?: "…" }`. **`uz` majburiy**, qolganlari ixtiyoriy (ilova `uz` ga tushadi). Panel bo'sh tarjimani yubormaydi; bo'sh ixtiyoriy matn — `null`.
- **`uz` va `en` maydonida kirill harfi bo'lmasligi kerak** — `400`, `validation.isLatinScript` (2026-11-07). Tekshiruv `LocalizedTextDto` / `LocalizedTextMax` orqali keladigan maydonlarga tegishli; `PUT /admin/settings/:key` dagi `value` **sxemasiz** (qaror D4), shuning uchun sozlamalar ichidagi ko'p tilli matnlar tekshirilmaydi. Ikki maydon o'rni almashtirilsa, ilova lotin yozuvini tanlagan foydalanuvchiga ham, rus tilidagiga ham o'qilmaydigan matn ko'rsatardi (mobil hisoboti 2026-11-05 §1.3: banner `subtitle.uz` da kirill matn chiqqan). Tekshiruv **bir tomonlama**: `uz-Cyrl` da lotin harfi bo'lishi xato **emas** — brend, nom yoki tirnoqqa olingan atama kirill matnda ham lotin yozuvida qoladi ("Falaq Pro", "iOS"). Avtomatik transliteratsiya qilib qo'yilmaydi: u `uz-Cyrl` ni ham jimgina "to'g'rilab" yuborar va admin nimani xato yozganini bilmasdi.
- Shablon o'zgaruvchilari `{name}` ko'rinishida; har maydon uchun ruxsat etilganlar bo'lim hujjatida. Kim render qilishi (backend yoki ilova) — o'sha yerda.
- Ommaviy `GET /settings` hozirgidek `x-lang` bo'yicha yassilaydi (`support` — xom i18n, §2). `GET /app-config` — to'liq i18n obyektlar, bitta ETag (ADMIN_PANEL §3 band 4).
- Vaqt: `HH:mm` va `YYYY-MM-DD` — **Asia/Tashkent**; to'liq vaqt — ISO 8601. Kun chegarasi — `gamification.dayBoundaryTime` (03:00).

### 1.4. Sahifalash va query

- `?page=1&limit=20` (`limit` ≤ 100) → `{ items: [...], meta: { total, page, limit, totalPages, hasNextPage, hasPrevPage } }`.
- Bo'sh natija — `200` + `items: []` (**404 emas**).
- Sana filtrlari `dateFrom`, `dateTo` — `YYYY-MM-DD`, ikkala chegara kiradi. Bool query — faqat `true` yuboriladi (`?flagged=true`).

### 1.5. Javob kodlari — panel nimaga tayanadi

| Kod | Panel ma'nosi | Backendga talab |
|---|---|---|
| `200/201` | muvaffaqiyat | — |
| `400` (yoki `422`) | validatsiya / biznes xato: `message` + `errors[]` modal ichida ko'rsatiladi, modal yopilmaydi | xabar o'zbekcha va tushunarli bo'lsin (“X → Y o'tishi mumkin emas”) |
| `403` | ruxsat yo'q | — |
| **`404` / `405` / `501`** | **“endpoint hali qurilmagan”** → `BackendPending` bloki (§5) | shuning uchun **mavjud endpointda** “ma'lumot yo'q” holati `404` bo'lmasin: foydalanuvchining gamification profili hali yo'q → `200` + nol qiymatlar; Wrapped hali hisoblanmagan → `200` + `null` maydonlar; entity v2 meta saqlanmagan → `200`, `data: null`; ro'yxat bo'sh → `items: []`. `404` faqat **yozuvning o'zi yo'q** bo'lsa (foydalanuvchi, kitob, tarif id'si) |
| `409` | takroriy qiymat (“Bu qiymat allaqachon mavjud”) | promokod `code`, faol tarif `tier + periodMonths`, turkumda kitob bor (DELETE) |
| `413` | fayl katta | `POST /admin/uploads` |

### 1.6. Settings kalitlari — saqlash qoidalari (D4)

- **O'qish:** `GET /admin/settings/:key` → `data: { "key": "streak", "value": {…} }`. Hech saqlanmagan kalit → **`200 { key, value: null }`** (backend o'zi ham shu holatda bo'lim hujjatidagi standart JSON'ni ishlatadi; seed qilish tavsiya). Panel `404` ga ham chidaydi (§5).
- **Yozish:** `PUT /admin/settings/:key` ← `{ "value": … }` — **butun qiymat almashadi** (PATCH emas), saqlangan zahoti **jonli**. Javob — saqlangan `{ key, value }`. v2 da qoralama → nashr va `effectiveFrom` **yo'q**.
- **So'zma-so'z saqlash:** qiymat JSON (jsonb) sifatida saqlanadi; sxema egasi — admin panel. Backend **faqat o'zi ishlatadigan maydonlarni** tekshiradi (§2 dagi invariantlar va bo'lim hujjatlaridagi qoidalar → `400 { errors[] }`, hech narsa saqlanmaydi), **noma'lum maydonni olib tashlamaydi va rad etmaydi**. Kalit-allowlist bo'lsa — §2 dagi 28 kalit qo'shilsin.
- **Saqlashdagi invariantlar** (ADMIN_PANEL §1 band 10): foydalanuvchi yozuvlari havola qiladigan ro'yxatlarda (`earnRules`, `badges`, `rewards`, `giftBoxes`, `avatars`, `quoteCategories`, `reviewTags`) avval saqlangan `code` yo'qolmaydi (o'chirish o'rniga `isActive: false`); `quoteCategories[].index` o'zgarmaydi; havolalar (`rewardCode`, `boxCode`, `badgeCode`, `frameCode`, `avatarCodes[]`) mavjud kodga ishora qiladi; `earnRules[BOOK_FINISHED].params.thresholdPercent ≥ 95`.
- **Har PUT:** audit yozuvi (§1.7) va **ochiq** kalit bo'lsa `configVersion++` → `GET /app-config` `ETag` yangilanadi (D7). `prizes` ham — `GET /leaderboards/prizes` keshi uchun.
- **Qayta hisoblash yo'q:** yangi qiymat faqat keyingi hodisalarga ta'sir qiladi; ledger yozuvlari o'z vaqtidagi qiymat bilan qoladi.
- **Kalit hujjatida holat/hisoblagich saqlanmaydi** (berilganlar soni, egalar, snapshotlar) — ular server jadvallarida, panel REST orqali o'qiydi (§3).
- **Ochiq / faqat-server:** ommaviy javobga faqat §2 dagi “ochiq” maydonlar proyeksiya qilinadi. Faqat-server kalit (`antiCheat`, `reviewModeration`) va maydonlar hech qachon ommaviy javobga chiqmaydi. Yangi kalit avtomatik ochiq bo'lmaydi.

### 1.7. Audit (ADMIN_PANEL §1 band 4, §2.32)

- Har yozish amali (settings PUT, REST POST/PUT/PATCH/DELETE) → `audit_logs`: `actorAdminId, action, entityType, entityId, entityLabel, before jsonb, after jsonb, reason, ip, userAgent, createdAt`. **Kim, qachon, eski → yangi, sabab.**
- Settings: `action: UPDATE` (birinchi saqlashda `CREATE`), `entityType: SETTING`, `entityId: <key>`, `before`/`after` — butun `value`.
- **Sabab majburiy** (`reason`, trim, 5–500 belgi) — foydalanuvchi balansi yoki huquqiga ta'sir qiluvchi barcha qo'lda amallarda: yong'oq tuzatish, seriya o'rnatish, muzlatgich berish, nishon berish/olish, reytingdan chetlatish, kuzatuv, sessiyani bekor qilish/normal deb belgilash, taklifni rad etish, g'olibni rad etish/qayta ko'rib chiqish (signalli tasdiqda izoh), sharhni yashirish, yetkazib berishni bekor qilish.
- Jurnal **o'zgarmas** (update/delete yo'q). `action`/`entityType` kodlari ro'yxati — `moderation.md` §6.2, `social.md` §13.

### 1.8. Rasm yuklash — `POST /admin/uploads`

- `multipart/form-data`: `file` (majburiy), `folder` (ixtiyoriy). Panel yuboradigan `folder` qiymatlari: `gamification`, `levels`, `badges`, `rewards`, `gift-boxes`, `avatars`, `frames`, `notifications`, `payments`, `subscription`.
- Javob: `data: { "url": "https://cdn…/v2/badges/9f2c….svg", "name"?, "size"?, "mimeType"? }`. Hujjatga faqat `url` yoziladi.
- Formatlar: PNG, WebP, SVG, JPEG (papkaga xos cheklovlar — `gamification-catalog.md` §8). Panel ≤ 2 MB tekshiradi; server ham cheklasin (`413`), MIME tekshirsin; SVG tozalash — Tavsiya.
- URL **doimiy va ochiq** (R2/CDN, muddatli imzo emas). Eski fayl darhol o'chirilmaydi.

### 1.9. Belgilashlar

- **Kodlar o'zgarmaydi.** Har ta'rifda barqaror `code`; nom/rasm o'zgarsa ham `code` qoladi; o'chirish o'rniga `isActive: false` (istisno — `levels`).
- **Tizim ledger kodlari (D5)** — `earnRules` da yo'q: `ADMIN_ADJUSTMENT` (reytingga **hech qachon** kirmaydi; so'rovdagi `countsForLeaderboard` e'tiborsiz), `GIFT_ACORN_BONUS` (sovg'a qutisi / sovg'alar yo'lidagi `ACORN_BONUS`, reytingga kirmaydi), `SESSION_REVERSAL` (anti-cheat: har asl yozuvga bittadan, `amount = −asl`, `reversesId`, `countsForLeaderboard` — asl yozuvdan). Reyting sovrinidagi yong'oq — mavjud `LEADERBOARD_PRIZE`.
- **Reyting `scope`/`period`:** settings hujjatlari va `/admin/...` javoblarida katta harf (`FRIENDS`, `WEEK`); ilova API'sida (`app-config`, `GET /leaderboards`) kichik harf (`friends`, `week`) — backend proyeksiyada o'giradi.
- **“Tavsiya”** — dizaynda yo'q, taklif qilingan qiymat/qoida; admin o'zgartiradi.

---

## 2. Settings kalitlari reyestri

Jami **28 kalit** (`contacts` — mavjud v1, o'zgarmaydi; qolgan 27 — yangi). Admin ekrani — panel menyusidagi yo'l. “Ochiq” — token'siz ommaviy javobga chiqadi (ko'rsatilgan maydonlar bilan). Bo'lim hujjati linklari — `docs/v2-api/`.

| # | Kalit | Admin ekrani (menyu) | Ko'rinish | Ilova qayerdan o'qiydi | Hujjat |
|---|---|---|---|---|---|
| 1 | `contacts` (v1) | Ilova → Yordam va aloqa → Kontaktlar | ochiq | `GET /settings` → `data.contacts` (`x-lang` bo'yicha yassi; o'zgarmaydi) | — |
| 2 | `support` | Ilova → Yordam va aloqa → Yordam sahifasi | ochiq, `faqHidden` — faqat admin | `GET /settings` → `data.support` (xom i18n) | [commerce §2](v2-api/commerce-notifications-support.md) |
| 3 | `featureFlags` | Gamification → Feature flaglar | ochiq | `app-config.featureFlags` | [core §3](v2-api/gamification-core.md) |
| 4 | `gamification` | Gamification → Umumiy va anti-cheat → Umumiy | ochiq; `lateEventStreakWindowHours` — server | `app-config.gamification.{timezone, dayBoundaryTime, currency}` | [core §4](v2-api/gamification-core.md) |
| 5 | `antiCheat` | Gamification → Umumiy va anti-cheat → Anti-cheat | **server**; 3 maslahat maydoni ochiq | `app-config.gamification.antiCheat` | [core §5](v2-api/gamification-core.md) |
| 6 | `earnRules` | Gamification → Yong'oq qoidalari | ochiq (faqat `isActive`) | `app-config.gamification.earnRules`; hosilalar `invites.*`, `reviews.minCharsForReward` | [core §6](v2-api/gamification-core.md) |
| 7 | `dailyGoal` | Gamification → Kunlik maqsad | ochiq; `removedOptionMigration` — server | `app-config.goal` | [core §7](v2-api/gamification-core.md) |
| 8 | `streak` | Gamification → Seriya va muzlatgich | ochiq | `app-config.streak` | [core §8](v2-api/gamification-core.md) |
| 9 | `levels` | Gamification → Darajalar | ochiq | `app-config.levels` | [catalog §3](v2-api/gamification-catalog.md) |
| 10 | `badges` | Gamification → Nishonlar | ochiq (`isActive && !isHidden`) | `app-config.badges` | [catalog §4](v2-api/gamification-catalog.md) |
| 11 | `rewards` | Gamification → Sovg'alar | `road`, `streak`, `rules` — ochiq; `catalog` — server | `app-config.rewards` | [catalog §5](v2-api/gamification-catalog.md) |
| 12 | `giftBoxes` | Gamification → Sovg'a qutilari | `code, title, eyebrow, iconUrl` — ochiq; `contents`, trigger — server | `app-config.giftBoxes` | [catalog §6](v2-api/gamification-catalog.md) |
| 13 | `avatars` | Gamification → Avatarlar va ramkalar | ochiq | `app-config.avatars`, `app-config.frames` | [catalog §7](v2-api/gamification-catalog.md) |
| 14 | `yearlyChallenge` | Gamification → Yillik marafon | ochiq; `completionBadgeCode` — server | `app-config.yearlyChallenge` | [social §2](v2-api/social.md) |
| 15 | `wrapped` | Gamification → Yil yakuni | ochiq; `minActivityMinutes`, `maxTopPercent` — server | `app-config.wrapped` | [social §3](v2-api/social.md) |
| 16 | `celebrations` | Gamification → Bayram va maskot matnlari | ochiq | `app-config.texts.celebrations`, `texts.modalOrder`, `mascot` | [core §9](v2-api/gamification-core.md) |
| 17 | `leaderboards` | Reyting va sovrinlar → Reytinglar | qisman (pastda) | `app-config.leaderboards` + `GET /leaderboards` | [social §4](v2-api/social.md) |
| 18 | `prizes` | Reyting va sovrinlar → Sovrinlar | app-config'da yo'q | `GET /leaderboards/prizes` (render qilingan) | [social §5](v2-api/social.md) |
| 19 | `referral` | Reyting va sovrinlar → Do'stlar va taklif | qisman; `sameDeviceBlocks`, `inviteLinkBase` — server | `app-config.invites` + `POST /me/invites` (`shareText`) | [social §6](v2-api/social.md) |
| 20 | `reviewTags` | Foydalanuvchilar → Sharh teglari → Teglar | ochiq (faqat `isActive`) | `app-config.reviews.tags` | [moderation §7.1](v2-api/moderation.md) |
| 21 | `reviewSettings` | Foydalanuvchilar → Sharh teglari → Sharh sozlamalari | ochiq | `app-config.reviews.{maxChars, ratingLabels}` | [moderation §7.2](v2-api/moderation.md) |
| 22 | `reviewModeration` | Foydalanuvchilar → Sharh teglari → Moderatsiya | **server** | — | [moderation §7.3](v2-api/moderation.md) |
| 23 | `quoteCategories` | Katalog → Iqtibos turkumlari | ochiq (arxivdagilar ham) | `app-config.highlightCategories` | [content §2](v2-api/content.md) |
| 24 | `search` | Katalog → Qidiruv sozlamalari | qisman: `genres`, `popularAuthors.limit` — ochiq | `app-config.search`; server: `GET /search`, `/search/suggestions`, `/authors?sort=popular` | [content §3](v2-api/content.md) |
| 25 | `homeSections` | Ilova → Asosiy sahifa bo'limlari | ochiq (ilova hali o'qimaydi) | `app-config.home` | [content §4](v2-api/content.md) |
| 26 | `notificationTemplates` | Ilova → Bildirishnoma shablonlari | `types` — ochiq; `templates`, `limits` — server | `app-config.notifications.types` | [commerce §4](v2-api/commerce-notifications-support.md) |
| 27 | `subscription` | Savdo → Obuna tariflari → Obuna ekrani va darajalar | ochiq | `app-config.subscription` + `GET /subscriptions/plans` ga embed | [commerce §5](v2-api/commerce-notifications-support.md) |
| 28 | `paymentMethods` | Savdo → To'lov usullari | ochiq (yoqilganlari) | `app-config.payments` | [commerce §3](v2-api/commerce-notifications-support.md) |

“Ochiq” kalitlar ilovaga asosan **`GET /app-config`** orqali boradi (ETag + `configVersion`, BACKEND_API §3.1). `GET /settings` oq ro'yxati — faqat `contacts`, `support`. (`app-config` qurilguncha vaqtincha boshqa ochiq kalitni `GET /settings` ga qo'shish mumkin — xuddi shu proyeksiya bilan.)

### 2.1. Maydon proyeksiyasi: kalit → app-config

Saqlangan shakl app-config bloki bilan **bir xil** (“bir xil”) bo'lsa backend faqat filtrlab/faqat-server maydonlarni olib tashlab uzatadi. Nomlar farq qiladigan joylar **qalin**.

| Kalit / maydon | app-config / ommaviy yo'l | Qoida |
|---|---|---|
| `featureFlags` | `featureFlags` | bir xil (tekis obyekt, kalitda nuqta) |
| `gamification.{timezone, dayBoundaryTime, currency{name, iconUrl}}` | `gamification.{timezone, dayBoundaryTime, currency{name, iconUrl}}` | bir xil. ADMIN_PANEL §2.2 dagi `currencyName` / `currencyIconUrl` — saqlashda allaqachon `currency{}`. `lateEventStreakWindowHours` tashlanadi |
| `antiCheat.{ebookPageTurnWindowSec, minSecondsPerPage, heartbeatIntervalSec}` | **`gamification.antiCheat.{…}`** | faqat shu 3 maydon; qolgani server |
| `earnRules[]` | **`gamification.earnRules[]`** | element shakli bir xil; `isActive: false` lar tashlanadi |
| `earnRules[INVITE].amount` / `.params.inviteeMinMinutes` / `.isActive` | **`invites.rewardAcorns`** / **`invites.inviteeMinMinutes`** / `invites.isActive` | hosila — yagona manba `earnRules` (`referral` da yo'q) |
| `earnRules[REVIEW].params.minChars` | **`reviews.minCharsForReward`** | hosila — `reviewSettings` da yo'q |
| `earnRules[DAILY_GOAL].amount` | `gamification.earnRules[]` (+ shaxsiy `/me/gamification.today.goalRewardAcorns`) | `dailyGoal` da mukofot maydoni yo'q |
| `dailyGoal.{options, changeAppliesFrom, reminder{defaultEnabled, defaultTime, skipIfGoalDone, maxPerDay}, sheetTitle, sheetSubtitle}` | **`goal.{…}`** (yuqori daraja) | nomlar bir xil. ADMIN_PANEL §2.5 dagi `goalChangeAppliesFrom` → `changeAppliesFrom`, `reminderDefault*` → `reminder.*`. `removedOptionMigration` tashlanadi. `goal`/`streak` — `gamification` ichida **emas** |
| `streak` | `streak` (yuqori daraja) | bir xil |
| `levels[]` | `levels[]` | bir xil, hammasi (arxiv yo'q). Havolalar — `code` (`FRAME_GOLD`, `OLMAXON`), §3 namunasidagi `fr-gold`/`av-…` id'lari emas |
| `badges[]` | `badges[]` | `isActive && !isHidden` |
| `rewards.{road[], streak[], rules[]}` | `rewards.{road, streak, rules}` | `isActive` lar; `catalog` tashlanadi. ADMIN_PANEL'dagi `rulesText` → **`rules: i18n[]`** |
| `giftBoxes[]` | `giftBoxes[]` | `isActive`; `pick(code, title, eyebrow, iconUrl)` |
| `avatars.avatars[]` / `avatars.frames[]` | **`avatars[]`** / **`frames[]`** | `isActive`; identifikator — `code` (ilova `PATCH /users/me { avatarId, frameId }` da shu kodni yuboradi) |
| `yearlyChallenge` | `yearlyChallenge` | `completionBadgeCode` tashlanadi |
| `wrapped` | `wrapped` | `minActivityMinutes`, `maxTopPercent` tashlanadi; **`cards[{code, isEnabled}]` → `cards: [code]`** (yoqilganlari, tartib bilan); `availableFrom/Until` saqlashda `YYYY-MM-DD` → app-config'da ISO (`T00:00:00+05:00` / `T23:59:59+05:00`) |
| `celebrations.events` | **`texts.celebrations`** | bir xil ichki shakl |
| `celebrations.modalOrder` | **`texts.modalOrder`** | D6: `["GOAL_REACHED","BADGE_UNLOCKED","LEVEL_UP","LEADERBOARD_WIN"]` |
| `celebrations.mascot` | **`mascot`** (yuqori daraja) | `{ sleepyAfterTime }` |
| `leaderboards.types[]` | **`leaderboards.tabs[{scope, periods[]}]`** | `isEnabled` turlardan yig'iladi, **kichik harf** (`friends`, `week`) |
| `leaderboards.{tieBreak, nameFormat, globalParticipationDefault, allowUserHideName, rules[], disclaimer}` | `leaderboards.{…}` | bir xil. `topListSize`, `minMinutesToAppear`, `nextTarget`, `rowSubtitleMode`, `prizeBanner`, `weekStartsOn`, `resetTime`, `anonymousNameTemplate` — server (`GET /leaderboards` javobini yig'ishda) |
| `prizes.tables[]` | `GET /leaderboards/prizes` | backend joriy davr uchun render qiladi; `autoAward`, `rewards[]` ilovaga kerak emas |
| `referral.{inviteeBonusAcorns, ctaLabel, bannerTitle, bannerHint}` | `invites.{…}` | `shareText` → `POST /me/invites` da render; `sameDeviceBlocks`, `inviteLinkBase` — server |
| `reviewTags[]` | **`reviews.tags[]`** | `isActive`, `sortOrder` bo'yicha |
| `reviewSettings.{maxChars, ratingLabels}` | **`reviews.{maxChars, ratingLabels}`** | bir xil |
| `quoteCategories.categories[]` | **`highlightCategories[]`** | element shakli bir xil (`code, index, name, bg, fg, iconKey, sortOrder, isActive`, D2); arxivdagilar ham |
| `search.genres.{categoryIds, limit, showCounts}`, `search.popularAuthors.limit` | `search.{genres{…}, popularAuthors{limit}}` | `mode = AUTO` bo'lsa `categoryIds: []`; `normalization`, `synonyms`, `suggestions`, `popularAuthors.{pinnedAuthorIds, autoFill}` — server |
| `homeSections` | **`home`** | bir xil (`enabled: false` bo'limlarni tashlash mumkin); `GOLD_UPSELL` matni — `subscription.goldUpsellText` (D3) |
| `subscription` | `subscription` | bir xil; `tiers[]`/`comparison[]` dan `GET /subscriptions/plans` ga embed (`tierName`, `tagline`, `comparison`) |
| `paymentMethods.{methods[], defaultMethod}` | **`payments.{methods[], defaultMethod}`** | `isEnabled`, `sortOrder` bo'yicha; element `pick(code, name, iconUrl, supportsAutoRenew)` |
| `notificationTemplates.types[]` | **`notifications.types[]`** | `userConfigurable` lar, `sortOrder` bo'yicha (standartda 7 ta, `LICENSE_EXPIRY` bilan); `templates`, `limits` — server |
| `support` | `GET /settings` → `data.support` | `faqHidden` tashlanadi; xom i18n |

Namuna uchun to'liq app-config: ADMIN_PANEL §3 (eslatma: u yerdagi `highlightCategories[].bgColor/fgColor` → `bg/fg` (D2), `texts.modalOrder` → D6 tartibi).

---

## 3. REST endpointlar indeksi

Panel chaqiradigan **barcha yangi** endpointlar (kod: `src/features/**/api*.ts`, `promoApi.ts`, `yearly.api.ts`, `catalog.hooks.ts`, `lib/v2/*`; mock: `src/features/*/mock*.ts`). Jami **62 qator**: 3 umumiy + 59 bo'lim endpointi. Ustuvorlik — backend uchun: **P0** — birinchi (barcha settings ekranlari shunga bog'liq), **P1** — v2 ishga tushishi uchun kerak, **P2** — keyinroq / Tavsiya (panel endpointsiz ham ishlaydi).

### 3.1. Umumiy

| Method | Path | Ekran | Hujjat | P |
|---|---|---|---|---|
| GET | `/admin/settings/:key` | barcha settings ekranlari (§2) | §1.6 | P0 (mavjud — 28 kalitga umumlashtirish) |
| PUT | `/admin/settings/:key` | — | §1.6 | P0 |
| POST | `/admin/uploads` | barcha rasm maydonlari | §1.8, [catalog §8](v2-api/gamification-catalog.md) | P0 |

### 3.2. Kontent — [content.md](v2-api/content.md)

| Method | Path | Ekran | § | P |
|---|---|---|---|---|
| GET | `/admin/banners/:id/v2-meta` | Ilova → Bannerlar → tahrir (v2 bo'limi) | §5 | P1 |
| PUT | `/admin/banners/:id/v2-meta` | 〃 | §5 | P1 |
| GET | `/admin/books/:id/v2-meta` | Katalog → Kitoblar → tahrir → «v2 ma'lumotlar» | §6 | P1 |
| PUT | `/admin/books/:id/v2-meta` | 〃 | §6 | P1 |
| GET | `/admin/books/:id/chapter-map` | 〃 → bob ↔ bet ↔ audio jadvali | §7 | P1 |
| PUT | `/admin/books/:id/chapter-map` | 〃 | §7 | P1 |
| GET | `/admin/series` | Katalog → Kitoblar → «Turkumlar» | §8 | P1 |
| POST | `/admin/series` | 〃 | §8 | P1 |
| GET | `/admin/series/:id` | 〃 (ixtiyoriy — panel ro'yxatdan oladi) | §8 | P2 |
| PATCH | `/admin/series/:id` | 〃 | §8 | P1 |
| DELETE | `/admin/series/:id` | 〃 (`409` — kitob bor) | §8 | P1 |
| GET | `/admin/authors/:id/stats` | Katalog → Mualliflar → tahrir | §9 | P2 |
| GET | `/admin/search/queries` | Katalog → Qidiruv sozlamalari (hisobot) | §10 | P2 |

### 3.3. Gamification katalogi — [gamification-catalog.md](v2-api/gamification-catalog.md)

| Method | Path | Ekran | § | P |
|---|---|---|---|---|
| GET | `/admin/gamification/badges/stats` | Gamification → Nishonlar (egalar, kamyoblik %) | §4 | P2 |

### 3.4. Reyting, sovrinlar, taklif, Wrapped — [social.md](v2-api/social.md)

| Method | Path | Ekran | § | P |
|---|---|---|---|---|
| GET | `/admin/leaderboards/current` | Reyting va sovrinlar → Reytinglar (joriy global reyting) | §7 | P1 |
| GET | `/admin/leaderboard-periods` | Reyting va sovrinlar → G'oliblarni tasdiqlash | §8.2 | P1 |
| GET | `/admin/leaderboard-periods/:id/winners` | 〃 | §8.3 | P1 |
| POST | `/admin/leaderboard-winners/:id/approve` | 〃 (signal bo'lsa `note` majburiy) | §8.4 | P1 |
| POST | `/admin/leaderboard-winners/:id/reject` | 〃 (`reason`) | §8.4 | P1 |
| POST | `/admin/leaderboard-winners/:id/reset` | 〃 (`reason`) | §8.4 | P1 |
| POST | `/admin/leaderboard-periods/:id/announce` | 〃 | §8.5 | P1 |
| GET | `/admin/fulfillments` | Reyting va sovrinlar → Yetkazib berish | §9.3 | P1 |
| POST | `/admin/fulfillments/:id/status` | 〃 | §9.4 | P1 |
| PATCH | `/admin/fulfillments/:id` | 〃 | §9.5 | P1 |
| POST | `/admin/fulfillments/:id/retry` | 〃 | §9.6 | P1 |
| GET | `/admin/invites` | Reyting va sovrinlar → Do'stlar va taklif | §10.1 | P1 |
| POST | `/admin/invites/:id/reject` | 〃 (`reason`, balansga ta'sir) | §10.2 | P1 |
| GET | `/admin/wrapped/status` | Gamification → Yil yakuni | §11.1 | P2 |
| POST | `/admin/wrapped/recompute` | 〃 | §11.2 | P2 |

### 3.5. Moderatsiya, foydalanuvchi kartasi, audit — [moderation.md](v2-api/moderation.md)

| Method | Path | Ekran | § | P |
|---|---|---|---|---|
| GET | `/admin/users/:id/gamification` | Foydalanuvchilar → Foydalanuvchi kartasi | §2.1 | P1 |
| GET | `/admin/users/:id/acorns/ledger` | 〃 → Ledger | §2.2 | P1 |
| POST | `/admin/users/:id/acorns/adjust` | 〃 (`reason`, `requestId`) | §2.3 | P1 |
| PUT | `/admin/users/:id/leaderboard-ban` | 〃 | §2.4 | P1 |
| PUT | `/admin/users/:id/streak` | 〃 | §2.5 | P1 |
| POST | `/admin/users/:id/streak/freezes` | 〃 | §2.6 | P1 |
| PUT | `/admin/users/:id/badges/:code` | 〃 | §2.7 | P1 |
| PUT | `/admin/users/:id/watch` | 〃, Anti-cheat → Foydalanuvchilar | §2.8 | P1 |
| GET | `/admin/activity/sessions` | Foydalanuvchilar → Anti-cheat monitoring; kartadagi «Sessiyalar» | §3.1 | P1 |
| GET | `/admin/activity/sessions/:id` | 〃 (heartbeat grafigi) | §3.2 | P1 |
| POST | `/admin/activity/sessions/:id/dismiss` | 〃 | §3.3 | P1 |
| POST | `/admin/activity/sessions/:id/revoke` | 〃 (`SESSION_REVERSAL`) | §3.4 | P1 |
| GET | `/admin/anti-cheat/users` | Anti-cheat monitoring → Foydalanuvchilar | §3.5 | P1 |
| GET | `/admin/anti-cheat/summary` | 〃 (yuqori qator; yo'q bo'lsa yashiriladi) | §3.6 | P2 |
| PATCH | `/admin/reviews/:id/moderation` | Foydalanuvchilar → Sharhlar | §4.2 | P1 |
| GET | `/admin/book-requests` | Foydalanuvchilar → Kitob so'rovlari | §5.1 | P2 |
| GET | `/admin/book-requests/:id` | 〃 | §5.2 | P2 |
| PATCH | `/admin/book-requests/:id` | 〃 | §5.3 | P2 |
| POST | `/admin/book-requests/:id/merge` | 〃 | §5.4 | P2 |
| GET | `/admin/audit-logs` | Tizim → Audit jurnali (`SUPER_ADMIN`) | §6.1 | P1 (yozish — hamma joyda P0) |

### 3.6. Savdo va bildirishnomalar — [commerce-notifications-support.md](v2-api/commerce-notifications-support.md)

| Method | Path | Ekran | § | P |
|---|---|---|---|---|
| GET | `/admin/subscription-plans/v2` | Savdo → Obuna tariflari (jadval, «v2» tugmasi) | §6.1 | P1 |
| PUT | `/admin/subscription-plans/:id/v2` | 〃 (`409` — faol `tier + periodMonths` band) | §6.2 | P1 |
| GET | `/admin/promo-codes` | Savdo → Promokodlar | §7.2 | P2 |
| POST | `/admin/promo-codes` | 〃 | §7.2 | P2 |
| GET | `/admin/promo-codes/:id` | 〃 (ixtiyoriy) | §7.2 | P2 |
| PATCH | `/admin/promo-codes/:id` | 〃 | §7.2 | P2 |
| DELETE | `/admin/promo-codes/:id` | 〃 (soft-delete) | §7.2 | P2 |
| POST | `/admin/promo-codes/generate` | 〃 → ommaviy generatsiya | §7.3 | P2 |
| GET | `/admin/promo-codes/:id/redemptions` | 〃 → foydalanishlar | §7.4 | P2 |
| POST | `/admin/notifications/send` | Ilova → Bildirishnomalar → «Kengaytirilgan (v2)» | §8 | P1 |

**Tarif v2 — yo'llarga diqqat:** `GET` faqat **ro'yxat** shaklida bor
(`/admin/subscription-plans/v2`) va unda **v2 maydonlari saqlangan**
tariflar qaytadi; saqlanmagani ro'yxatda bo'lmaydi (panel ular uchun
o'z taxminini taklif sifatida ko'rsatadi). Bitta tarifni olish uchun
`GET /admin/subscription-plans/:id/v2` **yo'q** — bu yo'l `404`
qaytaradi (admin panel hisoboti, 2026-11-15).

**Promokod `status`** — javobda doim keladigan, **hisoblanadigan**
maydon (bazada saqlanmaydi). Shu tartibda tekshiriladi, birinchi mos
kelgani olinadi: `DISABLED` (`isActive = false`) → `EXPIRED`
(`validUntil` o'tgan) → `EXHAUSTED` (`redemptionsCount >=
maxRedemptions`) → `SCHEDULED` (`validFrom` hali kelmagan) →
`ACTIVE` (qolgan holatda). Kodni ishlatish ham shu tartibda rad
etiladi (`promo.not_active`, `promo.expired`, `promo.exhausted`,
`promo.not_started`).

### 3.7. Mavjud (v1) endpointlar

**So'rovi o'zgarmaydi** — panel aynan hozirgidek yuboradi (yangi maydon qo'shilmaydi): kitob/muallif/kategoriya/kolleksiya/banner CRUD, `POST/PATCH /subscription-plans`, `POST /notifications/broadcast`, `GET/PUT /admin/settings/contacts`, `GET /admin/users`, `DELETE /admin/users/:id/subscription`, `GET /books/admin`, `GET /admin/admins`, `DELETE /reviews/:id`, `PUT/DELETE /reviews/:id/reply`, `/editions/:id/{assets,toc,process,upload-url,preview-access}`. v1 **javoblariga** yangi maydon qo'shish xavfsiz (panel e'tiborsiz qoldiradi).

**Javobi kengayadigan** v1 endpointlar:

| Endpoint | Nima qo'shiladi | Hujjat | P |
|---|---|---|---|
| `GET /settings` (ommaviy) | `data.support` (xom i18n, `faqHidden` siz) — **ilova tayyor** | [commerce §2.2](v2-api/commerce-notifications-support.md) | P0 |
| `GET /reviews` (admin ro'yxati) | har sharhga `userId, status, moderationReason, moderatedAt, moderatedBy, autoFlags, tags`; yangi query `status=PENDING\|APPROVED\|REJECTED` (panel faqat javobda `status` ko'rgach yuboradi) | [moderation §4.1](v2-api/moderation.md) | P1 |
| `GET /banners/admin` | ixtiyoriy: v2 meta maydonlari | [content §5](v2-api/content.md) | P2 |
| `GET /subscription-plans` | ixtiyoriy: `tier, periodMonths, badge, isRecommended` (panel hozir `/admin/subscription-plans/v2` dan oladi) | [commerce §0, §6](v2-api/commerce-notifications-support.md) | P2 |

Mobil tomondagi yangi/kengaygan endpointlar (`GET /app-config`, `GET /leaderboards`, `/leaderboards/prizes`, `GET /subscriptions/plans`, `GET /banners`, `GET /books/:id`, `/books/:id/chapters`, `/sync-map`, `POST /me/invites` …) — BACKEND_API.md da; ular shu settings kalitlari va REST ma'lumotlaridan yig'iladi (§2.1).

---

## 4. Backend uchun tavsiya etilgan tartib

Maqsad — panel ekranma-ekran “jonlanadi”; har qadamdan keyin admin haqiqiy ma'lumot bilan ishlay boshlaydi.

1. **Settings store'ni umumlashtirish (P0).** Mavjud `contacts` mexanizmi: istalgan §2 kaliti uchun `GET` (saqlanmagan → `200 { key, value: null }`) va `PUT` (jsonb, so'zma-so'z, D4), audit `SETTING`, ochiq kalitda `configVersion++`. Bu bitta qadam bilan **27 ta yangi kalitning barcha ekranlari** jonlanadi (Gamification, Reyting sozlamalari, Sharh teglari, Iqtibos turkumlari, Qidiruv, Asosiy sahifa, Bildirishnoma shablonlari, Obuna ekrani, To'lov usullari, Yordam sahifasi). Avval bo'lim hujjatlaridagi minimal server validatsiyasi + §1.6 invariantlari, keyin qolgani.
2. **`POST /admin/uploads` (P0)** — nishon/avatar/daraja/sovg'a/bildirishnoma rasmlari.
3. **`GET /settings` → `data.support` (P0)** — ilova allaqachon o'qiydi.
4. **Audit yozish (P0)** — 1-qadamdan boshlab har yozish amalida; keyin `GET /admin/audit-logs` (P1).
5. **`GET /app-config` (P1, mobil)** — §2.1 proyeksiyasi bilan, `ETag` = `configVersion`. Ilova ulanishi bilan admin o'zgarishlari ilovada ko'rinadi.
6. **Kontent v2 (P1):** kitob `v2-meta`, `chapter-map`, `series`; banner `v2-meta`; `subscription-plans/:id/v2`. Ommaviy `GET /books/:id`, `/banners`, `/subscriptions/plans` ga shu maydonlar.
7. **Gamification yadrosi (P1):** ledger (D5 kodlari), qoidalar dvigateli (`earnRules`, `dailyGoal`, `streak`, `antiCheat`) → keyin `GET /admin/users/:id/gamification`, `acorns/ledger`, `acorns/adjust`, `streak`, `streak/freezes`, `badges/:code`, `leaderboard-ban`, `watch`.
8. **Anti-cheat (P1):** `activity/sessions` (+`:id`, `dismiss`, `revoke`), `anti-cheat/users`.
9. **Sharh moderatsiyasi (P1):** `GET /reviews` kengaytmasi, `PATCH /admin/reviews/:id/moderation`.
10. **Reyting va sovrinlar (P1):** davr yopish/snapshot → `leaderboard-periods`, `winners`, approve/reject/reset, `announce`; `leaderboards/current`; `fulfillments`; `invites`. FRIENDS uchun `autoAward` sharti (D8).
11. **Bildirishnomalar (P1):** `POST /admin/notifications/send`; avtomatik push'lar `notificationTemplates.templates/limits` dan.
12. **P2:** promokodlar (ilovada flag `payments.promoCodes` o'chiq), kitob so'rovlari (ilovada P2), `wrapped/status|recompute` (dekabrgacha), `gamification/badges/stats`, `anti-cheat/summary`, `authors/:id/stats`, `search/queries`.

---

## 5. Panel backend'siz qanday ishlaydi

- **Deploy tartibi:** panel backend yangilanishidan **oldin** chiqadi. Mavjud v1 oqimlar (kitob, banner, tarif, broadcast, kontaktlar, sharhlar ro'yxati) o'zgarmagan payload bilan ishlayveradi (§3.7).
- **REST endpoint yo'q** (`404/405/501`): ro'yxat/karta o'rnida **`BackendPending`** bloki — “Bu bo'lim backend tayyor bo'lgach ishlaydi” + kutilayotgan endpointlar ro'yxati. Amal tugmasi (modal) — sariq ogohlantirish, modal yopiladi. Backend endpointni qo'shgach sahifa **kod o'zgarishisiz** ishlay boshlaydi. Boshqa xato — qizil xabar + “Qayta urinish”.
- **Settings kaliti** (`src/lib/v2/settings.ts → useSettingDoc`):
  - `GET` → `200 { value: null }` yoki `404`: forma **dizayndagi standart qiymatlar** bilan ochiladi (“hali saqlanmagan” belgisi); birinchi “Saqlash” (`PUT`) kalitni yaratadi.
  - `GET` va `PUT` **ikkalasi** `404/405/501` → shundagina `BackendPending`.
  - Saqlangan qiymat standartlar bilan birlashtiriladi (keyin qo'shilgan maydonlar standartdan to'ladi) — shuning uchun eski hujjatlar buzilmaydi.
- **Kengaygan javoblar:** panel yangi maydonni faqat javobda ko'rgandan keyin ishlatadi (masalan `GET /reviews` da `status` paydo bo'lmaguncha `status` query yuborilmaydi, “Holat” ustuni yashirin).
- **Lokal sinov:** `.env.dev` → `VITE_V2_MOCK=true`. Barcha yangi endpointlar brauzer ichida (localStorage) javob beradi (`src/api/v2mock.ts`, `src/features/*/mock*.ts`); qolgan so'rovlar haqiqiy backendga ketadi. Mock javoblari — bo'lim hujjatlaridagi shakllarning ishlaydigan namunasi. Production build'da mock yuklanmaydi.

---

## 6. Ochiq savollar (mahsulot egasi hal qiladi)

| # | Savol | Hozirgi holat / backend standarti |
|---|---|---|
| 1 | **Q18 — 2026 yillik marafon va “Yil kitobxoni 2026” reytingi** launchdan (oktabr oxiri) hisoblanadimi yoki 2027 dan yoqiladimi? | Admin seed'lari: `featureFlags["gamification.yearlyChallenge"] = true`, `leaderboards.types[period=YEAR].isEnabled = true`; BACKEND_API tavsiyasi — `false`. Backend qiymatni hard-code qilmaydi — faqat flag / `isEnabled` ni o'qiydi; admin bir bosishda o'zgartiradi. |
| 2 | **Gold faol paytda Silver sotib olish** — (a) Silver Gold tugagach boshlanadi (`SCHEDULED`) yoki (b) rad etiladi? | Qaror kelguncha: **`409 { code: DOWNGRADE_NOT_ALLOWED }`** (BACKEND_API §3.30). Admin panelda maydon yo'q. |
| 3 | **2-daraja avatarlari:** dizaynda “+2 maskot avatari” (va yo'ldagi 300 “Kitobxon avatarlari”), boshqa joyda “3 ta avatar boshidan ochiq”. | Standart: `KITOBXON`, `BOGBON` boshidan ochiq, `AVATARS_KITOBXON` sovg'asi amalda hech narsa ochmaydi; nashriyot ikkalasini `unlockType: "REWARD"` qilsa 300 yong'oq sovg'asi ochadi ([catalog §2 band 8](v2-api/gamification-catalog.md)). |
| 4 | ~~**Viloyatlar ro'yxati (P2):** qachon va qaysi shaklda?~~ | **Hal qilindi (2026-10-29):** ochiq kalit **`regions`** → `app-config.regions`; kod **ISO 3166-2:UZ** + ko'p tilli nom, 14 ta hudud. Panel va ilova faqat **kodni** yuboradi (`shipping.regionCode`), javoblarda `regionCode` + `regionName`. Panel o'z ro'yxatini (`social/form.ts → UZ_REGIONS`) `app-config.regions` ga almashtiradi. Reyting `subtitle` hali regionsiz (`REGION_*` turlari bilan birga qo'shiladi). |
| 5 | `NEW_BOOK` avtomatik shablonining standart matni (dizayndagi “Yangi audio kitob”) — mosmi? | Admin tahrirlaydi ([commerce §9 band 8](v2-api/commerce-notifications-support.md)). |
| 6 | ADMIN_PANEL §2.19 jadvalidagi qo'shimcha bayram shablonlari (`STREAK_MILESTONE`, `GIFT_READY`, `REWARD_UNLOCKED`, `REVIEW_APPROVED`, `INVITE_QUALIFIED`, `STREAK_RESET`, `FREEZE_USED`) | Admin `celebrations.events` da hozir 7 ta hodisa (`GOAL_REACHED`, `LEVEL_UP`, `BADGE_UNLOCKED`, `BOOK_FINISHED`, `SESSION_END`, `LEADERBOARD_WIN`, `GIFT_OPENED`). Qolganlari panelga keyingi qadamda qo'shiladi; backend `events` dagi noma'lum kalitlarni saqlaydi (D4). Panelga qo'shish va matn manbai (`celebrations` yoki `notificationTemplates.templates`) — kelishiladi. |
| 7 | Avtomatik shablon `code` ↔ bildirishnoma `subtype` (`NEW_AUDIO_EDITION`, `BOOK_REQUEST_FULFILLED` — `type: NEW_BOOK`, ADMIN_PANEL §2.27) | Tavsiya: backend shablon `code` ni `subtype` sifatida yozadi (alohida maydon panelda yo'q). |

Keyingi bosqich (v2 da yo'q, qaror qabul qilingan): qoralama → nashr / `effectiveFrom`; feature flag segment rollout; RBAC rollari; ikki kishilik tasdiq; `GET /admin/notifications/sent`; server CSV eksporti.

---

## 7. Bo'lim hujjatlari (`docs/v2-api/`)

| Hujjat | Mazmuni |
|---|---|
| [gamification-core.md](v2-api/gamification-core.md) | `featureFlags`, `gamification`, `antiCheat`, `earnRules` (D1, tizim kodlari D5), `dailyGoal`, `streak`, `celebrations` (+`modalOrder`, D6) — maydonlar, validatsiya, app-config yig'ish. |
| [gamification-catalog.md](v2-api/gamification-catalog.md) | `levels`, `badges`, `rewards`, `giftBoxes`, `avatars` — kross-havolalar, kodlar qoidasi, `badges/stats`, `POST /admin/uploads` tafsiloti. |
| [social.md](v2-api/social.md) | `yearlyChallenge`, `wrapped`, `leaderboards`, `prizes` (+`autoAward`, D8), `referral`; g'oliblarni tasdiqlash, yetkazib berish navbati, takliflar, Wrapped qayta hisoblash, signallar, audit kodlari. |
| [moderation.md](v2-api/moderation.md) | Foydalanuvchi gamification kartasi (ledger, tuzatish, seriya, nishon, chetlatish, kuzatuv), anti-cheat sessiyalari (`SESSION_REVERSAL`), sharh moderatsiyasi va kalitlari, kitob so'rovlari, audit jurnali. |
| [content.md](v2-api/content.md) | `quoteCategories` (`bg`/`fg`, D2), `search`, `homeSections` (D3), banner/kitob `v2-meta`, `chapter-map`, turkumlar, muallif statistikasi, qidiruv hisoboti. |
| [commerce-notifications-support.md](v2-api/commerce-notifications-support.md) | `support` (+ilova parseri), `paymentMethods`, `notificationTemplates`, `subscription` (`goldUpsellText` — yagona manba), tariflar v2, promokodlar, kengaytirilgan yuborish. |
