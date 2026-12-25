# Gamification yadrosi — admin sozlamalari API (v2)

> Auditoriya: backend dasturchi. Holat: 2026-10-20. Avval umumiy hujjatni o'qing: [`../ADMIN_API.md`](../ADMIN_API.md) (kalitlar reyestri, umumiy qoidalar, endpointlar indeksi).
> Talablar: `falaq_nashr/docs/v2/ADMIN_PANEL.md` §2.1–2.6, §2.19, §3, §4, §5; `BACKEND_API.md` §3.1–3.5, §4.3–4.4, §5.
> Admin sahifalar: `src/features/gamification/` (FeatureFlags, GeneralSettings, EarnRules, DailyGoal, Streak, Celebrations).
> Standart qiymatlar va dalillari: `src/features/gamification/core.defaults.ts`. Quyidagi JSON namunalar shu fayldan generatsiya qilingan — admin “Saqlash” bosganda aynan shu yuboriladi.

---

## 1. Umumiy shartnoma

| | |
|---|---|
| O'qish | `GET /admin/settings/:key` → `data: { "key": "streak", "value": {…} }`. Hali saqlanmagan bo'lsa **`200` + `value: null`** — admin dizayn standartlarini ko'rsatadi va “Saqlash”dan keyin yozadi. (Panel `404` ga ham chidaydi: formani standartlar bilan ochadi, birinchi `PUT` kalitni yaratadi.) |
| Yozish | `PUT /admin/settings/:key`, body `{ "value": … }` — **butun qiymat almashadi** (PATCH emas). Javob: saqlangan `{ key, value }`. |
| Endpoint yo'q | `GET` va `PUT` ikkalasi `404 / 405 / 501` → admin sahifa “backend tayyor bo'lgach ishlaydi” holatida turadi (frontend kodi o'zgarmaydi). |
| Auth | Admin JWT. Rol (Tavsiya, §2.32): `gamification_admin` yoki `super_admin`. |
| Validatsiya | Har bo'limdagi qoidalar serverda ham tekshirilsin → `400` + `errors[]`. Admin panel ham tekshiradi, lekin serverga yagona ishonch. |
| Saqlash (D4) | Hujjat JSON sifatida **so'zma-so'z** saqlanadi: sxema egasi — admin panel. Backend faqat o'ziga kerak maydonlarni tekshiradi, **noma'lum maydonlarni olib tashlamaydi va rad etmaydi** (`ADMIN_API.md` §1.6). |
| Ko'p tilli matn | `{ "uz": "…", "uz-Cyrl"?: "…", "ru"?: "…", "en"?: "…" }` — `uz` majburiy, bo'sh tarjimalar yuborilmaydi (ilova `uz` ga tushadi). Ixtiyoriy matn maydoni butunlay bo'sh bo'lsa — `null`. |
| Vaqt | `"HH:mm"` satr; mintaqa — `gamification.timezone` (Asia/Tashkent). |
| Har PUT | Audit yozuvi (kim, qachon, eski → yangi qiymat); `configVersion++` → `GET /app-config` ETag yangilanadi. |
| Qayta hisoblash | Yo'q (qaror §4.7): yangi qiymat faqat keyingi hodisalarga ta'sir qiladi, ledger yozuvlari o'z vaqtidagi qiymat bilan qoladi. |

| Key | Admin sahifa | Ilovaga | `app-config` yo'li |
|---|---|---|---|
| `featureFlags` | Feature flaglar | ochiq | `featureFlags` |
| `gamification` | Umumiy va anti-cheat → Umumiy | ochiq (1 maydon faqat server) | `gamification.{timezone, dayBoundaryTime, currency}` |
| `antiCheat` | Umumiy va anti-cheat → Anti-cheat | **faqat server** (3 maydon — maslahat) | `gamification.antiCheat` |
| `earnRules` | Yong'oq qoidalari | ochiq | `gamification.earnRules` |
| `dailyGoal` | Kunlik maqsad | ochiq (1 maydon faqat server) | `goal` |
| `streak` | Seriya va muzlatgich | ochiq | `streak` |
| `celebrations` | Bayram va maskot matnlari | ochiq | `texts.celebrations`, `texts.modalOrder`, `mascot` |

“Ochiq” — ilova token'siz o'qiydi: `GET /app-config` (tavsiya, BACKEND_API §3.1) yoki vaqtincha `GET /settings` javobiga shu kalitlar qo'shiladi (hozirgi `contacts` kabi).

## 2. `GET /app-config` ni yig'ish

Saqlangan qiymat shakli app-config bloki bilan bir xil — backend o'zgartirmasdan uzatadi, faqat server maydonlarini olib tashlaydi:

```js
featureFlags       = settings.featureFlags
gamification       = {
  ...omit(settings.gamification, ['lateEventStreakWindowHours']),
  earnRules: settings.earnRules.filter((r) => r.isActive),
  antiCheat: pick(settings.antiCheat, ['ebookPageTurnWindowSec', 'minSecondsPerPage', 'heartbeatIntervalSec']),
}
goal               = omit(settings.dailyGoal, ['removedOptionMigration'])  // options — sortOrder bo'yicha
streak             = settings.streak
texts.celebrations = settings.celebrations.events
texts.modalOrder   = settings.celebrations.modalOrder
mascot             = settings.celebrations.mascot
```

Kalit hali saqlanmagan bo'lsa (`value: null`) — shu hujjatdagi standart JSON ishlatiladi (seed qilish tavsiya etiladi).

`earnRules[CODE]` yozuvi — **massivdagi `code = CODE` bo'lgan element** (D1: `earnRules` saqlashda ham, app-config'da ham massiv; obyekt-xarita emas).

**Hujjatlardagi nomuvofiqliklar** (hal qilingan):
- `goal` va `streak` — app-config'da **yuqori darajadagi** bloklar (ADMIN_PANEL §3 namunasi va §3.1 jadvali); `gamification.goal` / `gamification.streak` emas.
- ADMIN_PANEL §3 namunasidagi `BOOK_FINISHED.params.thresholdPercent: 90` va BACKEND_API §4.3/5 dagi `bookFinishedPercent (90)` eskirgan: qaror **95%** (§4.1, Q3). Manba — `earnRules[BOOK_FINISHED].params.thresholdPercent`.
- §2.2 dagi `currencyName` / `currencyIconUrl` → §3 shakli `currency: { name, iconUrl }`. §2.5 dagi `goalChangeAppliesFrom`, `reminderDefault*` → `changeAppliesFrom`, `reminder: {…}`.
- §3 dagi `invites.rewardAcorns` / `invites.inviteeMinMinutes` va `reviews.minCharsForReward` — `earnRules` dagi INVITE va REVIEW qoidalaridan olinsin (ikkinchi manba bo'lmasin).

---

## 3. `featureFlags` — ochiq

```json
{
  "gamification.enabled": true,
  "gamification.dailyGoal": true,
  "gamification.streak": true,
  "gamification.levels": true,
  "gamification.badges": true,
  "gamification.stats": true,
  "gamification.yearlyChallenge": true,
  "gamification.rewards": true,
  "gamification.wrapped": false,
  "social.friends": true,
  "social.leaderboardGlobal": true,
  "social.prizes": true,
  "reader.highlightsSync": true,
  "book.formatSync": false,
  "search.bookRequests": true,
  "payments.promoCodes": true,
  "navigation.achievementsTab": true
}
```

- **Tekis obyekt**, kalitlarda nuqta bor (ichma-ich emas). Har qiymat `boolean`; yo'q kalit → standart.
- Ta'siri — ADMIN_PANEL §2.1 jadvali. `gamification.enabled = false`: ilova Yutuqlar tabi, Home vidjeti, Profil daraja kartasini yashiradi; server yong'oq hisoblashni **to'xtatmaydi**.
- Segment rollout (§2.1 “Ixtiyoriy”) qilinmadi: ilova platforma/versiya header'ini yubormaydi (faqat `x-lang`, `Authorization`), segmentli app-config esa foydalanuvchiga xos bo'lib global ETag keshini buzadi. Kerak bo'lsa keyin alohida kalit bilan.

## 4. `gamification` — ochiq

```json
{
  "timezone": "Asia/Tashkent",
  "dayBoundaryTime": "03:00",
  "currency": { "name": { "uz": "yong'oq", "ru": "орешки", "en": "acorns" }, "iconUrl": null },
  "lateEventStreakWindowHours": 72
}
```

| Maydon | Tur | Validatsiya | Ishlatilishi |
|---|---|---|---|
| `timezone` | string | IANA nomi | `dayKey` hisobi |
| `dayBoundaryTime` | `"HH:mm"` | 00:00–06:00 | `dayKey = date(toTz(occurredAt) − dayBoundaryTime)`; muzlatgich berish va haftalik reyting davri shu chegarada (Q5) |
| `currency.name` | i18n | `uz` majburiy | ilovadagi barcha “+N yong'oq” |
| `currency.iconUrl` | string \| null | URL (`POST /admin/uploads` natijasi) | `null` → ilova o'z ikonkasi |
| `lateEventStreakWindowHours` | int | 0–168 | **faqat server** (BACKEND_API §4.6), app-config'ga chiqmaydi |

## 5. `antiCheat` — faqat server

```json
{
  "ebookPageTurnWindowSec": 180,
  "minSecondsPerPage": 6,
  "heartbeatIntervalSec": 60,
  "audioRequiresPlaying": true,
  "backgroundCounts": false,
  "maxPlaybackRateCounted": 2,
  "maxDailyMinutes": 960,
  "maxClientClockSkewMin": 5,
  "maxOfflineEventAgeDays": 30,
  "previewCounts": false,
  "autoFlagRules": {
    "longSessionMinutes": 360,
    "activeHoursPerDay": 20,
    "fastPageTurnSharePercent": 50,
    "uniformIntervals": true,
    "accountsPerDevice": 3,
    "concurrentDevices": true
  }
}
```

| Maydon | Tur | Validatsiya | Qoida (BACKEND_API §4.4) |
|---|---|---|---|
| `ebookPageTurnWindowSec` | int | 30–900 | **ilovaga maslahat**. E-kitob daqiqasi oxirgi N s ichida sahifa o'tishi bo'lsagina |
| `minSecondsPerPage` | int | 0–60 | **ilovaga maslahat**. Bundan tez varaqlangan sahifa hisoblanmaydi |
| `heartbeatIntervalSec` | int | 15–300 | **ilovaga maslahat** (ADMIN_PANEL §3 namunasidan; §2.4 jadvalida yo'q edi) |
| `audioRequiresPlaying` | bool | — | audio faqat `playingSeconds` bo'yicha |
| `backgroundCounts` | bool | — | `foreground=false` → e-kitob 0 |
| `maxPlaybackRateCounted` | number | 1–4 | bundan tez ijro hisoblanmaydi |
| `maxDailyMinutes` | int | 60–1440 | oshgani hisoblanmaydi, sessiya `flagged` |
| `maxClientClockSkewMin` | int | 0–60 | hodisa vaqti server vaqtidan shuncha oldinda → rad |
| `maxOfflineEventAgeDays` | int | 1–90 | bundan eski hodisa → rad |
| `previewCounts` | bool | — | Q16: preview hisoblanmaydi |
| `autoFlagRules.*` | int \| null, bool | `longSessionMinutes` 30–1440, `activeHoursPerDay` 1–24, `fastPageTurnSharePercent` 1–100, `accountsPerDevice` 2–50, `playbackRateSignal` 1–10 (kasr bo'lishi mumkin, standart `null`); `null` — qoida o'chiq. `uniformIntervals`/`concurrentDevices`/`unknownDevice` — bool, `false` yoki `null` o'chiq. Kasr va oraliqdan chiqqan qiymat standart bilan almashadi | **Yozildi 2026-11-17.** Har kalit bitta bayroq kodini beradi: `longSessionMinutes`→`TOO_LONG`, `activeHoursPerDay`→`ROUND_THE_CLOCK`, `fastPageTurnSharePercent`→`FAST_PAGE_TURN_SHARE`, `uniformIntervals`→`FLAT_INTERVALS`, `accountsPerDevice`→`MULTI_ACCOUNT_DEVICE`, `concurrentDevices`→`CONCURRENT_DEVICES`, `unknownDevice`→`UNKNOWN_DEVICE`, `playbackRateSignal`→`HIGH_PLAYBACK_RATE`. Bayroq → §2.18 monitoring ro'yxati va operator navbati; yong'oq avtomatik bekor **qilinmaydi**. Semantika va chegaralar — `moderation.md` §3.7.1 |

## 6. `earnRules` — ochiq

Massiv; tartib — admin ko'rsatgan tartib. Kodlar o'zgarmaydi; admin qo'shmaydi/o'chirmaydi (faqat tahrir, o'chirish o'rniga `isActive: false`).

```json
[
  {
    "code": "ACTIVE_MINUTE",
    "title": { "uz": "O'qish yoki tinglash", "en": "Reading or listening" },
    "description": { "uz": "Har faol daqiqa uchun · kuniga 60 tagacha", "en": "Per active minute · up to 60 a day" },
    "amount": 1,
    "dailyCap": 60,
    "capUnit": "AMOUNT",
    "params": {},
    "countsForLeaderboard": true,
    "isActive": true
  },
  {
    "code": "CHAPTER_FINISHED",
    "title": { "uz": "Bobni tugatish", "en": "Finishing a chapter" },
    "description": { "uz": "Bob tugatilganda (e-kitob yoki audio)", "en": "Chapter finished (e-book or audio)" },
    "amount": 5,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": {},
    "countsForLeaderboard": true,
    "isActive": true
  },
  {
    "code": "DAILY_GOAL",
    "title": { "uz": "Kunlik maqsad", "en": "Daily goal" },
    "description": { "uz": "Kunlik maqsad bajarilganda", "en": "Daily goal reached" },
    "amount": 10,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": {},
    "countsForLeaderboard": true,
    "isActive": true
  },
  {
    "code": "STREAK_7",
    "title": { "uz": "Har 7 kunlik seriya", "en": "Every 7-day streak" },
    "description": { "uz": "Har 7-chi ketma-ket maqsad kunida", "en": "Every 7th consecutive goal day" },
    "amount": 30,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": { "everyNDays": 7 },
    "countsForLeaderboard": true,
    "isActive": true
  },
  {
    "code": "BOOK_FINISHED",
    "title": { "uz": "Kitobni tugatish", "en": "Finishing a book" },
    "description": {
      "uz": "Kitob tugatilganda (≥ 95% o'qilgan yoki tinglangan)",
      "en": "Book finished (≥ 95% read or heard)"
    },
    "amount": 50,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": { "thresholdPercent": 95 },
    "countsForLeaderboard": true,
    "isActive": true
  },
  {
    "code": "REVIEW",
    "title": { "uz": "Sharh yozish", "en": "Writing a review" },
    "description": { "uz": "Har kitobga birinchi sharh, ≥ 20 belgi", "en": "First review per book, ≥ 20 characters" },
    "amount": 15,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": { "minChars": 20, "requiresModeration": true },
    "countsForLeaderboard": false,
    "isActive": true
  },
  {
    "code": "HIGHLIGHT",
    "title": { "uz": "Iqtibos saqlash", "en": "Saving a highlight" },
    "description": { "uz": "Iqtibos saqlanganda · kuniga 10 tagacha", "en": "Highlight saved · up to 10 a day" },
    "amount": 2,
    "dailyCap": 10,
    "capUnit": "EVENTS",
    "params": {},
    "countsForLeaderboard": false,
    "isActive": true
  },
  {
    "code": "INVITE",
    "title": { "uz": "Do'st taklif qilish", "en": "Inviting a friend" },
    "description": { "uz": "Do'st qo'shilib, 10 daqiqa o'qisa", "en": "Friend joins and reads 10 min" },
    "amount": 50,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": { "inviteeMinMinutes": 10, "monthlyCap": 10 },
    "countsForLeaderboard": false,
    "isActive": true
  },
  {
    "code": "BADGE_UNLOCKED",
    "title": { "uz": "Nishon olish", "en": "Unlocking a badge" },
    "description": { "uz": "Yangi nishon ochilganda", "en": "New badge unlocked" },
    "amount": 20,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": {},
    "countsForLeaderboard": false,
    "isActive": true
  },
  {
    "code": "SUBSCRIPTION_PURCHASED",
    "title": { "uz": "Obuna sotib olish", "en": "Buying a subscription" },
    "description": { "uz": "Pullik obuna to'lovi uchun bonus", "en": "Bonus for a paid subscription" },
    "amount": 100,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": {},
    "countsForLeaderboard": false,
    "isActive": true
  },
  {
    "code": "LEADERBOARD_PRIZE",
    "title": { "uz": "Reyting bonusi", "en": "Leaderboard bonus" },
    "description": { "uz": "Reytingda sovrinli o'rin uchun", "en": "For a prize place on the leaderboard" },
    "amount": 1000,
    "dailyCap": null,
    "capUnit": "AMOUNT",
    "params": {},
    "countsForLeaderboard": false,
    "isActive": true
  }
]
```

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `code` | string | unique, o'zgarmaydi | ledger `ruleCode` |
| `title` | i18n | `uz` majburiy | ilovadagi “Qoidalar” ro'yxati |
| `description` | i18n \| null | to'ldirilsa `uz` majburiy | shu ro'yxatdagi izoh |
| `amount` | int | 0–10 000 | beriladigan yong'oq. `BADGE_UNLOCKED` / `LEADERBOARD_PRIZE`: nishon (`rewardAcorns`) / sovrin ta'rifidagi miqdor ustun, bu — fallback |
| `dailyCap` | int \| null | `null` yoki 1–100 000 | `null` — cheksiz. Admin faqat ACTIVE_MINUTE, CHAPTER_FINISHED, BOOK_FINISHED, REVIEW, HIGHLIGHT, INVITE da beradi |
| `capUnit` | `AMOUNT` \| `EVENTS` | — | `AMOUNT`: kunlik shu qoidadan yong'oq yig'indisi ≤ cap; `EVENTS`: mukofotlangan hodisalar soni ≤ cap |
| `params.everyNDays` | int | 1–365 | STREAK_7: seriya % N == 0 kuni |
| `params.thresholdPercent` | int | 50–100 | BOOK_FINISHED: edition progress ≥ N% birinchi marta |
| `params.minChars` | int | 1–1000 | REVIEW: matn uzunligi ≥ N |
| `params.requiresModeration` | bool | — | REVIEW: yong'oq moderatsiyadan keyin (`REVIEW_APPROVED`) |
| `params.inviteeMinMinutes` | int | 1–600 | INVITE: do'stning jami valid daqiqasi ≥ N |
| `params.monthlyCap` | int \| null | `null` yoki 1–1000 | INVITE: oyiga ko'pi bilan N ta mukofot (Tavsiya) |
| `countsForLeaderboard` | bool | — | ledger yozuviga nusxalanadi (§4.11: faqat faollik — standartda birinchi 5 qoida) |
| `isActive` | bool | — | `false`: yong'oq berilmaydi, app-config'ga chiqmaydi |

- O'zgarmas shartlar (idempotency, BACKEND_API §3.5/§4.3): CHAPTER_FINISHED — bob uchun 1 marta; BOOK_FINISHED — kitobga 1 marta (formatdan qat'i nazar); REVIEW — kitobga 1 marta; DAILY_GOAL — kuniga 1 marta; SUBSCRIPTION_PURCHASED — faqat pullik to'lov.
- Backend yangi kod qo'shsa — admin panel uni ro'yxat oxirida ko'rsatadi va tahrirlashga beradi.
- **Tizim ledger kodlari** `earnRules` da **yo'q** (tahrirlanmaydi, BACKEND_API §3.5): `ADMIN_ADJUSTMENT` (qo'lda tuzatish, reytingga hech qachon kirmaydi), `GIFT_ACORN_BONUS` (sovg'a qutisi / sovg'alar yo'lidagi `ACORN_BONUS`, reytingga kirmaydi), `SESSION_REVERSAL` (anti-cheat bekor qilishi; `countsForLeaderboard` asl yozuvdan nusxalanadi). Eski `REWARD_BONUS` / `ANTI_CHEAT_REVOKE` nomlari ishlatilmaydi.
- Ilova: Home “Bajarsangiz +10” (DAILY_GOAL), ReaderEnd “+5” (CHAPTER_FINISHED), RateBook “+50” (BOOK_FINISHED), kitob sahifasi “+15” (REVIEW), taklif “+50” (INVITE), PaySuccess “+100” (SUBSCRIPTION_PURCHASED).

## 7. `dailyGoal` — ochiq

```json
{
  "options": [
    {
      "minutes": 5,
      "name": { "uz": "Yengil", "ru": "Лёгкий", "en": "Easy" },
      "description": { "uz": "~35 sahifa haftasiga", "ru": "~35 страниц в неделю", "en": "~35 pages a week" },
      "isDefault": false,
      "sortOrder": 1
    },
    {
      "minutes": 10,
      "name": { "uz": "Muntazam", "ru": "Регулярный", "en": "Regular" },
      "description": { "uz": "~70 sahifa haftasiga", "ru": "~70 страниц в неделю", "en": "~70 pages a week" },
      "isDefault": false,
      "sortOrder": 2
    },
    {
      "minutes": 20,
      "name": { "uz": "Jiddiy", "ru": "Серьёзный", "en": "Serious" },
      "description": { "uz": "~140 sahifa haftasiga", "ru": "~140 страниц в неделю", "en": "~140 pages a week" },
      "isDefault": true,
      "sortOrder": 3
    },
    {
      "minutes": 30,
      "name": { "uz": "Ishtiyoqli", "ru": "Увлечённый", "en": "Passionate" },
      "description": { "uz": "~210 sahifa haftasiga", "ru": "~210 страниц в неделю", "en": "~210 pages a week" },
      "isDefault": false,
      "sortOrder": 4
    }
  ],
  "changeAppliesFrom": "NEXT_DAY",
  "reminder": { "defaultEnabled": true, "defaultTime": "21:00", "skipIfGoalDone": true, "maxPerDay": 1 },
  "sheetTitle": { "uz": "Kunlik maqsadingiz", "ru": "Ваша дневная цель", "en": "Your daily goal" },
  "sheetSubtitle": {
    "uz": "Kuniga qancha vaqt ajrata olasiz? Keyin o'zgartirsa bo'ladi.",
    "ru": "Сколько времени вы готовы уделять в день? Это можно изменить позже.",
    "en": "How much time can you set aside each day? You can change it later."
  },
  "removedOptionMigration": "NEAREST"
}
```

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `options` | massiv | 2–6 ta | V2Goal kartochkalari, `sortOrder` bo'yicha |
| `options[].minutes` | int | 1–240, unique | `PUT /me/goal` faqat shu qiymatlarni qabul qiladi (aks holda 400) |
| `options[].name` | i18n | `uz` majburiy | “Jiddiy” |
| `options[].description` | i18n \| null | to'ldirilsa `uz` majburiy | “~140 sahifa haftasiga” |
| `options[].isDefault` | bool | **aynan bittasi** `true` | yangi foydalanuvchi maqsadi |
| `options[].sortOrder` | int | 1..n (admin qayta raqamlaydi) | tartib |
| `changeAppliesFrom` | `NEXT_DAY` \| `IMMEDIATE` | — | `NEXT_DAY`: `pendingMinutes` / `pendingFrom` = ertangi `dayKey`. Birinchi tanlov har doim darhol |
| `reminder.defaultEnabled` | bool | — | yangi foydalanuvchining `reminderEnabled` |
| `reminder.defaultTime` | `"HH:mm"` | — | yangi foydalanuvchining `reminderTime` |
| `reminder.skipIfGoalDone` | bool | — | maqsad bajarilgan bo'lsa push yuborilmaydi |
| `reminder.maxPerDay` | int | 1–5 | kuniga eslatma push'lari chegarasi (`REMINDER` turi o'chiq bo'lsa — umuman yo'q) |
| `sheetTitle` | i18n | `uz` majburiy | V2Goal sarlavhasi |
| `sheetSubtitle` | i18n \| null | to'ldirilsa `uz` majburiy | V2Goal izohi |
| `removedOptionMigration` | `NEAREST` \| `DEFAULT` | — | **faqat server**: variant olib tashlansa, uni tanlaganlar eng yaqin daqiqaga (teng bo'lsa — kichigi) yoki standart variantga ko'chiriladi |

- Maqsad mukofoti bu yerda emas: yagona manba — `earnRules[DAILY_GOAL].amount` (`/me/gamification.today.goalRewardAcorns`). “Kunlik maqsad” admin sahifasi uni faqat ko'rsatadi (ADMIN_PANEL §5.2).

## 8. `streak` — ochiq

```json
{
  "dayCountsWhen": "GOAL_MET",
  "freezeGrantWeekday": "MON",
  "freezeGrantAmount": 1,
  "freezeMaxStored": 2,
  "freezeAutoUse": true,
  "rewardFreezesRespectCap": true,
  "frozenDayExtendsStreak": false,
  "showBestStreakOnLoss": true,
  "calendarMonthsBack": 12
}
```

| Maydon | Tur | Validatsiya | Ma'nosi (BACKEND_API §3.4) |
|---|---|---|---|
| `dayCountsWhen` | `GOAL_MET` \| `ANY_ACTIVITY` | — | `GOAL_MET`: `validMinutes ≥ goalMinutesSnapshot`; `ANY_ACTIVITY`: `validMinutes ≥ 1` (Tavsiya) |
| `freezeGrantWeekday` | `MON`…`SUN` \| `NONE` | — | shu kuni, kun chegarasida beriladi; `NONE` — berilmaydi |
| `freezeGrantAmount` | int | 0–3, `≤ freezeMaxStored` (`NONE` bo'lmasa) | haftalik berish |
| `freezeMaxStored` | int | 0–10 | zaxira chegarasi (`freezesMax`) |
| `freezeAutoUse` | bool | — | bajarilmagan kun yopilganda avtomatik ishlatish (v2 ilovasida qo'lda ishlatish yo'q) |
| `rewardFreezesRespectCap` | bool | — | Q8: sovg'adan kelgani ham `freezeMaxStored` ga bo'ysunadi |
| `frozenDayExtendsStreak` | bool | — | `false`: `FROZEN` kun seriyani saqlaydi, +1 qo'shmaydi (STREAK_7 hisobiga ham kirmaydi) |
| `showBestStreakOnLoss` | bool | — | ilova: `STREAK_RESET` banner'ida `bestStreak` |
| `calendarMonthsBack` | int | 1–60 | ADMIN_PANEL §5.3 (Tavsiya 12): `GET /me/streak/calendar` javobidagi `firstMonth = max(foydalanuvchining birinchi faol oyi, joriy oy − (N−1))`; undan oldingi oy so'ralmaydi |

- Kun tugash vaqti va mintaqa — `gamification` kalitida (“Seriya” sahifasi ularni faqat ko'rsatadi).

## 9. `celebrations` — ochiq

```json
{
  "events": {
    "GOAL_REACHED": {
      "title": { "uz": "Kunlik maqsad bajarildi!", "ru": "Дневная цель выполнена!", "en": "Daily goal reached!" },
      "body": {
        "uz": "Bugun {minutes} daqiqa o'qidingiz. Seriyangiz {streak} kunga yetdi — ofarin, {name}!",
        "ru": "Сегодня вы читали {minutes} мин. Ваша серия — {streak} дн. Браво, {name}!",
        "en": "You read {minutes} minutes today. Your streak is now {streak} days — well done, {name}!"
      }
    },
    "LEVEL_UP": {
      "title": { "uz": "YANGI DARAJA", "ru": "НОВЫЙ УРОВЕНЬ", "en": "NEW LEVEL" },
      "body": {
        "uz": "{acorns} yong'oq to'pladingiz. {prev}dan {level}ga ko'tarildingiz!",
        "ru": "Вы собрали {acorns} орешков и поднялись с уровня {prev} до {level}!",
        "en": "You've collected {acorns} acorns and moved up from {prev} to {level}!"
      }
    },
    "BADGE_UNLOCKED": {
      "title": { "uz": "YANGI NISHON", "ru": "НОВЫЙ ЗНАЧОК", "en": "NEW BADGE" },
      "body": {
        "uz": "O'quvchilarning atigi {rarity}% ida bor.",
        "ru": "Есть лишь у {rarity}% читателей.",
        "en": "Only {rarity}% of readers have it."
      }
    },
    "BOOK_FINISHED": {
      "title": { "uz": "KITOB TUGATILDI", "ru": "КНИГА ПРОЧИТАНА", "en": "BOOK FINISHED" },
      "subtitle": { "uz": "Tabriklaymiz, {name}!", "ru": "Поздравляем, {name}!", "en": "Congratulations, {name}!" },
      "body": {
        "uz": "Bu yil tugatgan {n}-kitobingiz. {pages} bet · {days} kun.",
        "ru": "Ваша {n}-я книга в этом году. {pages} стр. · {days} дн.",
        "en": "Your book #{n} this year. {pages} pages · {days} days."
      }
    },
    "SESSION_END": {
      "title": { "uz": "Zo'r o'qidingiz!", "ru": "Отличное чтение!", "en": "Great reading!" },
      "body": {
        "uz": "Bugungi maqsadga atigi {left} daqiqa qoldi. Yana bir bet o'qiysizmi?",
        "ru": "До цели на сегодня осталось всего {left} мин. Прочитаете ещё страницу?",
        "en": "Only {left} min left to today's goal. Read one more page?"
      },
      "bodyGoalDone": {
        "uz": "Bugungi maqsad bajarildi! Ertaga ham shu ruhda davom eting.",
        "ru": "Цель на сегодня выполнена! Продолжайте в том же духе завтра.",
        "en": "Today's goal is done! Keep it up tomorrow."
      }
    },
    "LEADERBOARD_WIN": {
      "title": { "uz": "Oy g'olibi — siz!", "ru": "Победитель месяца — вы!", "en": "Winner of the month — you!" },
      "titleWeek": {
        "uz": "Hafta g'olibi — siz!",
        "ru": "Победитель недели — вы!",
        "en": "Winner of the week — you!"
      },
      "titleYear": { "uz": "Yil kitobxoni — siz!", "ru": "Читатель года — вы!", "en": "Reader of the year — you!" },
      "titlePlace": {
        "uz": "{rank}-o'rin — tabriklaymiz!",
        "ru": "{rank}-е место — поздравляем!",
        "en": "Place {rank} — congratulations!"
      },
      "body": {
        "uz": "{points} yong'oq bilan {participants} kitobxon orasida birinchi bo'ldingiz. Tabriklaymiz, {name}!",
        "ru": "С {points} орешками вы стали первым среди {participants} читателей. Поздравляем, {name}!",
        "en": "With {points} acorns you came first among {participants} readers. Congratulations, {name}!"
      },
      "bodyPlace": {
        "uz": "{points} yong'oq bilan {participants} kitobxon orasida {rank}-o'rinni egalladingiz. Tabriklaymiz, {name}!",
        "ru": "С {points} орешками вы заняли {rank}-е место среди {participants} читателей. Поздравляем, {name}!",
        "en": "With {points} acorns you took place {rank} among {participants} readers. Congratulations, {name}!"
      }
    },
    "GIFT_OPENED": { "title": { "uz": "SIZ YUTDINGIZ", "ru": "ВЫ ВЫИГРАЛИ", "en": "YOU WON" } }
  },
  "modalOrder": ["GOAL_REACHED", "BADGE_UNLOCKED", "LEVEL_UP", "LEADERBOARD_WIN"],
  "mascot": { "sleepyAfterTime": "20:00" }
}
```

| Hodisa | Maydonlar (`*` majburiy) | O'zgaruvchilar | Ekran |
|---|---|---|---|
| `GOAL_REACHED` | `title*`, `body` | `minutes`, `streak`, `name` | V2Celebration |
| `LEVEL_UP` | `title*` (ustki yozuv), `body` | `acorns`, `prev`, `level` | V2LevelUp |
| `BADGE_UNLOCKED` | `title*`, `body` (nishon tavsifidan keyingi qator) | `rarity` | V2Badge |
| `BOOK_FINISHED` | `title*` (ustki yozuv), `subtitle`, `body` | `name`, `n`, `pages`, `days` | V2RateBook |
| `SESSION_END` | `title*`, `body` (maqsad bajarilmagan), `bodyGoalDone` | `left` | V2ReaderEnd |
| `LEADERBOARD_WIN` | `title*` (oy g'olibi), `titleWeek`, `titleYear`, `titlePlace` (2-o'rin va pastroq), `body` (1-o'rin), `bodyPlace` | `points`, `participants`, `name`, `rank` | V2LeaderWin |
| `GIFT_OPENED` | `title*` | — | V2Gift |

- Validatsiya: majburiy maydonda `uz`; ixtiyoriy maydon `null` yoki `uz` li matn; matndagi `{x}` faqat shu hodisaning o'zgaruvchilari (barcha tillarda); `mascot.sleepyAfterTime` — `"HH:mm"`.
- O'zgaruvchilarni **ilova** almashtiradi; server celebration payload'ida qiymatlarni beradi (BACKEND_API §3.10), matnni emas.
- Ilova fallback'i: `titleWeek` / `titleYear` / `titlePlace` bo'sh → `title`; `bodyPlace` bo'sh → `body`; `bodyGoalDone` bo'sh → qator ko'rsatilmaydi. §2.19 jadvalidan tashqari variantlar (hafta/yil/o'rin, `bodyGoalDone`) — ilovaning hozirgi matnlaridan.
- `modalOrder` (D6) — bir vaqtda bir nechta bayram bo'lsa modal oynalar ketma-ketligi = **ilovadagi tartib**: `GOAL_REACHED → BADGE_UNLOCKED → LEVEL_UP → LEADERBOARD_WIN`. `BOOK_FINISHED` bu navbatda emas — o'z ekrani (V2RateBook) bilan alohida chiqadi; `SESSION_END` / `GIFT_OPENED` — modal emas, natija matni. v2 da admin'da faqat ko'rsatiladi (tahrir yo'q) va har saqlashda shu qiymat yoziladi; app-config: `texts.modalOrder`. ADMIN_PANEL §2.19 dagi eski `BOOK_FINISHED, LEVEL_UP, GOAL_REACHED, …` tartibi bekor.
- `mascot.sleepyAfterTime` (Tavsiya): maqsad bajarilmagan va mahalliy vaqt ≥ shu vaqt bo'lsa maskot “Uyquda” pozasida. Yangi app-config bloki — `mascot`.

---

## 10. Keyingi bosqich

- Qoralama → nashr (draft / publish) va `effectiveFrom` (ADMIN_PANEL §1.2): hozir `PUT` darhol jonli.
- Feature flag segment rollout — §3 dagi sabab bilan qoldirildi.
- Lokal sinov: admin panel `VITE_V2_MOCK=true` bilan bu kalitlarni brauzerda (localStorage) saqlaydi — backend kerak emas.
