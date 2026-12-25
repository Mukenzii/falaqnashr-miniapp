# Moderatsiya — admin API (v2): foydalanuvchi kartasi, anti-cheat, sharhlar, kitob so'rovlari, audit

> Auditoriya: backend dasturchi. Holat: 2026-10-20. Avval umumiy hujjatni o'qing: [`../ADMIN_API.md`](../ADMIN_API.md).
> Talablar: `falaq_nashr/docs/v2/ADMIN_PANEL.md` §1 (tamoyil 4 — audit, sabab majburiy), §2.17, §2.18, §2.20, §2.31, §2.32, §4 (qaror 5 — sharh `POST` rejimi; qaror 8 — backfill yo'q); `BACKEND_API.md` §3.5 (ledger), §3.22 (kitob so'rash), §3.24 (sharhlar), §4.4 (anti-cheat).
> Admin sahifalar: `src/features/moderation/` (UserGamificationPage, AntiCheatPage, ReviewTagsPage, BookRequestsPage, AuditLogPage) va mavjud `src/features/reviews/ReviewsPage.tsx`.
> Turlar (TS): `src/features/moderation/types.ts`; so'rovlar: `api.ts`; standartlar: `defaults.ts`; lokal mock (namuna javoblar): `mock.ts`.

---

## 0. Muhim: mavjud (v1) endpointlar o'zgarmaydi

Panel ertaga hozirgi backend bilan ishga tushadi. Quyidagi mavjud so'rovlar **aynan hozirgidek** yuboriladi (yo'l, parametrlar, tana o'zgarmagan):

| Mavjud endpoint | Qayerda | Izoh |
|---|---|---|
| `GET /admin/users?page&limit&search` | Foydalanuvchi kartasi → qidiruv | foydalanuvchini tanlash |
| `GET /reviews?bookId&page&limit` | Sharhlar | `status` parametri **faqat** javobda `status` maydoni paydo bo'lgandan keyin yuboriladi (§4.1) |
| `DELETE /reviews/:id`, `PUT/DELETE /reviews/:id/reply` | Sharhlar | o'zgarmagan |
| `GET /books/admin?page=1&limit=20&search&status=PUBLISHED` | Kitob so'rovlari → kitobga bog'lash | mavjud filtrlar |
| `GET /admin/admins?page=1&limit=100` | Audit → admin filtri | mavjud |

Bu hujjatdagi qolgan hammasi — **YANGI** endpointlar. Ular hali yo'q paytda (`404 / 405 / 501`) panel buzilmaydi: ro'yxat o'rnida “backend tayyor bo'lgach ishlaydi” bloki (kutilayotgan endpointlar ro'yxati bilan), amal tugmasi esa “Bu amal backend tayyor bo'lgach ishlaydi (…)” ogohlantirishini chiqaradi.

## 1. Umumiy shartnoma

`gamification-core.md` §1 bilan bir xil (envelope, auth, `400 + errors[]`, audit). Aniqliklar:

| | |
|---|---|
| Envelope | `{ success, statusCode, message, data, timestamp, path }` — misollarda faqat `data`. Yozish amallarida `message` admin'ga toast bo'lib chiqadi (o'zbekcha yozing, masalan “Yong'oq balansi yangilandi”). |
| Sahifalash | `?page=1&limit=20` (`limit` ≤ 100) → `{ items, meta: { total, page, limit, totalPages, hasNextPage, hasPrevPage } }`. Massiv qaytsa ham panel ishlaydi, lekin sahifalash yo'qoladi. |
| Sana filtrlari | `dateFrom`, `dateTo` — `YYYY-MM-DD`, **Asia/Tashkent** sanasi, ikkala chegara ham kiradi. |
| Bool query | `true` satri (`?flagged=true`); `false` yuborilmaydi (parametr umuman bo'lmaydi). |
| 404 ma'nosi | **Faqat** yozuv yo'q bo'lsa yoki endpoint yo'q bo'lsa. Panel `404/405/501` ni “endpoint hali yo'q” deb tushunadi — shuning uchun mavjud foydalanuvchining gamification profili hali yaratilmagan bo'lsa ham **`200` + nol qiymatlar** qaytaring (404 emas). |
| Validatsiya | `400` + `message` + `errors[]` (panel modal ichida ko'rsatadi, modal yopilmaydi). DTO `whitelist + forbidNonWhitelisted` bo'lishi mumkin — panel faqat shu hujjatdagi maydonlarni yuboradi. |
| `reason` | Majburiy joylarda: `trim`, **5–500** belgi. Audit jurnaliga yoziladi. |
| Ko'p tilli matn | Admin endpointlari i18n maydonlarni **to'liq obyekt** (`{ uz, uz-Cyrl?, ru?, en? }`) qaytarsin; panel satrni ham qabul qiladi. |
| Auth / rol | Admin JWT (`ADMIN`, `SUPER_ADMIN`). Audit jurnali — **faqat `SUPER_ADMIN`** (router ham shunday). Rollar (Tavsiya, §6.3): balans/seriya/nishon — `gamification_admin`; anti-cheat, sharh, kitob so'rovlari — `moderator`; ko'rish — `support`. |
| Audit | Har yozish amali `audit_logs` ga: `actorAdminId, action, entityType, entityId, entityLabel, before, after, reason, ip, userAgent, createdAt` (§6). `action`/`entityType` kodlari — §6.2. |

### 1.1. Yangi endpointlar ro'yxati

| Endpoint | Bo'lim |
|---|---|
| `GET /admin/users/:id/gamification` | §2.1 |
| `GET /admin/users/:id/acorns/ledger` | §2.2 |
| `POST /admin/users/:id/acorns/adjust` | §2.3 |
| `PUT /admin/users/:id/leaderboard-ban` | §2.4 |
| `PUT /admin/users/:id/streak` | §2.5 |
| `POST /admin/users/:id/streak/freezes` | §2.6 |
| `PUT /admin/users/:id/badges/:code` | §2.7 |
| `PUT /admin/users/:id/watch` | §2.8 |
| `GET /admin/activity/sessions`, `GET /admin/activity/sessions/:id` | §3.1, §3.2 |
| `POST /admin/activity/sessions/:id/dismiss`, `POST /admin/activity/sessions/:id/revoke` | §3.3, §3.4 |
| `GET /admin/anti-cheat/users`, `GET /admin/anti-cheat/summary` | §3.5, §3.6 |
| `GET /reviews` (kengaytirish, B), `PATCH /admin/reviews/:id/moderation` | §4 |
| `GET /admin/book-requests`, `GET/PATCH /admin/book-requests/:id`, `POST /admin/book-requests/:id/merge` | §5 |
| `GET /admin/audit-logs` | §6 |
| `GET/PUT /admin/settings/reviewTags`, `…/reviewSettings`, `…/reviewModeration` | §7 |

---

## 2. Foydalanuvchi gamification kartasi (§2.17)

Sahifa: Foydalanuvchilar va moderatsiya → **Foydalanuvchi kartasi**. Deep link: `/moderation/user-gamification?userId=<id>` (anti-cheat, sharhlar, kitob so'rovlaridan shu havola ochiladi).

### 2.1. `GET /admin/users/:id/gamification`

```json
{
  "userId": "8f6c2a1e-…",
  "user": { "id": "8f6c2a1e-…", "fullName": "Madina Aliyeva", "phone": "+998901234567", "email": null, "avatarUrl": null },
  "acorns": { "total": 1240, "leaderboardTotal": 980, "earnedToday": 12 },
  "level": {
    "number": 2, "code": "KITOBXON", "name": { "uz": "Kitobxon", "ru": "Книголюб" }, "minAcorns": 300,
    "nextLevel": { "number": 3, "name": { "uz": "Bilimdon" }, "minAcorns": 1500 },
    "acornsToNext": 260
  },
  "streak": { "current": 7, "best": 21, "freezesAvailable": 1, "freezesMax": 2, "lastDayKey": "2026-10-19" },
  "goal": { "minutes": 20, "pendingMinutes": 30, "pendingFrom": "2026-10-21", "reminderEnabled": true, "reminderTime": "21:00" },
  "totals": { "booksFinished": 12, "activeMinutes": 2460, "badgesUnlocked": 6, "badgesTotal": 12, "friendsCount": 4, "rewardsReady": 1 },
  "badges": [
    { "code": "FIRST_STEP", "name": { "uz": "Ilk qadam" }, "iconUrl": "https://cdn…/b/book.svg", "target": 1, "progressCurrent": 1, "unlockedAt": "2026-09-02T10:11:00Z", "source": "RULE", "isHidden": false },
    { "code": "NIGHT_READER", "name": { "uz": "Tungi kitobxon" }, "iconUrl": "https://cdn…/b/moon.svg", "target": 5, "progressCurrent": 3, "unlockedAt": null, "source": null, "isHidden": false }
  ],
  "leaderboardRanks": [
    { "scope": "GLOBAL", "period": "WEEK", "periodKey": "2026-W43", "rank": 154, "points": 320 },
    { "scope": "FRIENDS", "period": "WEEK", "periodKey": "2026-W43", "rank": 2, "points": 320 }
  ],
  "leaderboardBan": null,
  "watch": null,
  "antiCheat": { "openCases": 0, "confirmedCases": 0 },
  "startedAt": "2026-09-01T08:00:00Z"
}
```

| Maydon | Izoh |
|---|---|
| `user` | Foydalanuvchining qisqa ma'lumoti (panel qidiruvdan ham oladi; deep link uchun kerak). |
| `acorns.total` | `user_gamification.acornsTotal` (ledger yig'indisi). |
| `acorns.leaderboardTotal` | `countsForLeaderboard = true` yozuvlar yig'indisi (umrbod). Ixtiyoriy, `null` bo'lishi mumkin. |
| `acorns.earnedToday` | Bugungi (`dayKey`) musbat yozuvlar yig'indisi. Ixtiyoriy. |
| `level` | `levels` sozlamasidan hisoblangan joriy daraja; oxirgi darajada `nextLevel: null`, `acornsToNext: null`. |
| `streak` | `user_gamification` dan; `freezesMax` — `streak.freezeMaxStored` sozlamasi. |
| `goal` | `PUT /me/goal` holati (BACKEND_API §3.3). Maqsad hali tanlanmagan bo'lsa `minutes: null`. |
| `totals.activeMinutes` | Jami qabul qilingan o'qish+tinglash daqiqasi. |
| `badges` | **Barcha** faol nishon ta'riflari (yopiqlari ham, progress bilan) — panel shu ro'yxatdan nishon beradi/oladi. `source`: `RULE` (qoida bo'yicha) \| `ADMIN` (qo'lda, yong'oq avtomatik berilmaydi — §2.7) \| `PRIZE` (reyting sovrini) \| `null` (yopiq). `isHidden` — yashirin nishon (`totals.badgesTotal` ga ochilmaguncha kirmaydi). |
| `badges` va `totals.badgesTotal` **farqi** | `badges` massivi barcha faol ta'riflarni beradi, `badgesTotal` esa faqat **ko'rinadigan** nishonlarni sanaydi: `isHidden: true` nishon ochilmaguncha jamiga kirmaydi (foydalanuvchiga "16 dan 6 tasi" deb ko'rsatilsa, u topa olmaydigan nishonlarni qidirib yurardi). Shuning uchun `badges.length > badgesTotal` bo'lishi **normal** — stagingda 16 va 12 (4 ta yashirin). Arxivlangan (`isActive: false`) nishon esa faqat foydalanuvchida bor bo'lsa ikkisida ham ko'rinadi. |
| `leaderboardRanks` | **Yoqilgan** reyting turlari bo'yicha joriy davrdagi o'rin (`scope` × `period`, ≤ 6 yozuv; o'chirilgan tur ro'yxatda bo'lmaydi). Tartib ilovadagi `GET /leaderboard` bilan bir xil yo'ldan hisoblanadi. Reytingdan chetlatilgan, `HIDDEN` yoki `minMinutesToAppear` ga yetmagan foydalanuvchida `rank: null` — `points` esa baribir ko'rsatiladi. Yopilgan davr snapshot'i ishlatilmaydi: karta joriy holatni beradi. |
| `leaderboardBan` | §2.4 dagi obyekt yoki `null`. |
| `watch` | §2.8 dagi obyekt yoki `null`. |
| `antiCheat` | Shu foydalanuvchining `OPEN` va `CONFIRMED` sessiyalari soni (§3). `DISMISSED` sanalmaydi. |

Profil hali yaratilmagan (foydalanuvchi v2 da hali o'qimagan) bo'lsa: `200`, nol qiymatlar, `level` — 1-daraja, `startedAt: null`. Foydalanuvchi umuman yo'q bo'lsa — `404`.

### 2.2. `GET /admin/users/:id/acorns/ledger`

Query: `page`, `limit`, `ruleCode?` (bitta kod), `dateFrom?`, `dateTo?` (`createdAt` bo'yicha). Saralash: `createdAt DESC`.

```json
{
  "items": [
    {
      "id": "c1b0…", "ruleCode": "ADMIN_ADJUSTMENT", "title": { "uz": "Admin tuzatishi" }, "amount": -50,
      "dayKey": "2026-10-19", "refType": "ADMIN", "refId": null, "countsForLeaderboard": false,
      "admin": { "id": "a7…", "fullName": "Nilufar Saidova" }, "reason": "Ikki marta hisoblangan sessiya",
      "createdAt": "2026-10-19T09:12:00Z"
    },
    {
      "id": "c0f9…", "ruleCode": "DAILY_GOAL", "title": { "uz": "Kunlik maqsad" }, "amount": 10,
      "dayKey": "2026-10-18", "refType": null, "refId": null, "countsForLeaderboard": true,
      "admin": null, "reason": null, "createdAt": "2026-10-18T16:40:00Z"
    }
  ],
  "meta": { "total": 92, "page": 1, "limit": 20, "totalPages": 5, "hasNextPage": true, "hasPrevPage": false }
}
```

`ruleCode` qiymatlari — `earnRules` kodlari + **tizim kodlari** (BACKEND_API §3.5, D5): `ADMIN_ADJUSTMENT` (§2.3), `GIFT_ACORN_BONUS` (sovg'a qutisi / sovg'alar yo'lidagi yong'oq bonusi), `SESSION_REVERSAL` (§3.4). Eski `REWARD_BONUS` / `ANTI_CHEAT_REVOKE` nomlari ishlatilmaydi. `title` — yozuv paytidagi qoida nomi (ixtiyoriy; bo'lmasa panel koddan nom chiqaradi). Ixtiyoriy `reversesId` — faqat `SESSION_REVERSAL` da, qaytarilgan asl yozuv `id` si (panel hozir ko'rsatmaydi, lekin o'qiydi).

### 2.3. `POST /admin/users/:id/acorns/adjust`

```json
{
  "amount": -50,
  "reason": "Ikki marta hisoblangan sessiya",
  "notifyUser": false,
  "requestId": "2b4e6c0a-9d1f-4e7a-8c3b-5f2d1a0e9b77"
}
```
→
```json
{ "entry": { "id": "c1b0…", "ruleCode": "ADMIN_ADJUSTMENT", "amount": -50, "…": "LedgerEntry (§2.2)" }, "acornsTotal": 1190 }
```

| Qoida | |
|---|---|
| `amount` | butun son, `≠ 0`, `|amount| ≤ 100 000`. Musbat — qo'shish, manfiy — ayirish (BACKEND_API §3.5: manfiy faqat `ADMIN_ADJUSTMENT` va `SESSION_REVERSAL` da). |
| Balans | Natija `acornsTotal ≥ 0` bo'lishi shart, aks holda `400 "Balans manfiy bo'lib qolmaydi"`. |
| `reason` | majburiy, 5–500 (ledger `reason` + audit). |
| `countsForLeaderboard` | **Yuborilmaydi.** `ADMIN_ADJUSTMENT` reyting ochkosiga **hech qachon** kirmaydi (ADMIN_PANEL §2.17, BACKEND_API §3.5/§3.14 — Q4): ledger'da doim `false`; so'rovda kelsa ham e'tiborsiz. |
| `notifyUser` | `true` → foydalanuvchiga in-app/push (tur `SYSTEM`, matn — bildirishnoma shablonlaridan, Tavsiya). |
| `requestId` | uuid, takroriy bosish/retry'dan himoya: ledger `idempotencyKey = ADMIN:{requestId}` (unique). Takror kelsa — yangi yozuv **qo'shilmaydi**, birinchi natija `200` bilan qaytadi. |
| Ta'siri | Bitta tranzaksiyada: ledger yozuvi (`ruleCode: ADMIN_ADJUSTMENT`, `adminId`, `reason`), `acornsTotal`, daraja qayta hisoblanadi. Celebration chiqarilmaydi (Tavsiya). Sovg'alar yo'li chegarasi kesib o'tilsa — oddiy qoidalar bo'yicha. |
| Rol (Tavsiya) | `gamification_admin`; `|amount| > 1 000` — panel ikkinchi marta tasdiq so'raydi (ikki kishilik tasdiq keyin, §2.17 Tavsiya). |
| Audit | `ACORNS_ADJUST`, `entityType: USER`, `entityId: userId`, `before: { acornsTotal }`, `after: { acornsTotal, amount, notifyUser }`, `reason`. |

### 2.4. `PUT /admin/users/:id/leaderboard-ban`

```json
{ "global": true, "friends": false, "until": "2026-11-30", "reason": "24/7 faollik, avtoklikker tasdiqlandi" }
```
→ `LeaderboardBan | null`:
```json
{ "global": true, "friends": false, "until": "2026-11-30", "reason": "24/7 faollik, avtoklikker tasdiqlandi",
  "bannedAt": "2026-10-20T07:15:00Z", "bannedBy": { "id": "a7…", "fullName": "Sherzod Aliyev" } }
```

- `global`, `friends` — alohida (§2.17). **Ikkalasi `false` → cheklov olinadi**, javob `null` (`reason` baribir majburiy).
- `until` — `YYYY-MM-DD` (shu o'qish kuni oxirigacha, Asia/Tashkent, kun 03:00 da tugaydi) yoki `null` — muddatsiz. O'tmish sana → `400`. Muddat tugagach cheklov avtomatik yechiladi.
- Ta'siri: foydalanuvchi tanlangan reyting ro'yxatlarida ko'rinmaydi (boshqalarning o'rni siljiydi), yong'og'i va ochkosi saqlanadi; sovrin g'oliblari hisobiga kirmaydi.
- Audit: `LEADERBOARD_BAN` (yoki ikkalasi `false` bo'lsa `LEADERBOARD_UNBAN`), `before`/`after` — `{ global, friends, until }`.

### 2.5. `PUT /admin/users/:id/streak`

```json
{ "current": 14, "reason": "Ilova 1.2.0 sinxron xatosi tufayli uzilgan", "notifyUser": false }
```
→ `{ "current": 14, "best": 21, "freezesAvailable": 1, "freezesMax": 2, "lastDayKey": "2026-10-19" }`

- `current` — butun son 0–3650. `best = max(best, current)`.
- `streakLastDayKey` — oxirgi yopilgan o'qish kuniga qo'yilsin, toki bugungi kun seriyani darhol uzib yubormasin (texnik nosozlikni tiklash — §2.17).
- Audit: `STREAK_SET`, `before/after: { current, best }`.

### 2.6. `POST /admin/users/:id/streak/freezes`

```json
{ "count": 1, "reason": "Support murojaati: kasalxonada bo'lgan", "notifyUser": true }
```
→ yangilangan `streak` (§2.5 javobi).

- `count ≥ 1`; `freezesAvailable + count > freezesMax` → `400 "Muzlatgich 2 tadan oshmaydi"` (Q8 — maksimum barcha manbalarga tegishli).
- Audit: `FREEZE_GRANT`, `before/after: { freezesAvailable }`.

### 2.7. `PUT /admin/users/:id/badges/:code`

```json
{ "unlocked": true, "reason": "Nishon sharti bajarilgan, lekin xato tufayli berilmagan", "notifyUser": true }
```
→ `{ "code": "NIGHT_READER", "unlockedAt": "2026-10-20T07:20:00Z", "source": "ADMIN" }`

- Berish (`unlocked: true`): `user_badges.unlockedAt = now`, `source = ADMIN`. Nishonning `rewardAcorns` **avtomatik berilmaydi** (kerak bo'lsa admin §2.3 orqali qo'shadi). `notifyUser` → `BADGE_UNLOCKED` celebration/push (Tavsiya).
- Olib qo'yish (`unlocked: false`): `unlockedAt = null`; avval berilgan yong'oq qaytarilmaydi (ledger faqat qo'shiladi).
- Noma'lum `code` → `404`. Idempotent: bor holatni qayta yuborish → `200`.
- Audit: `BADGE_GRANT` / `BADGE_REVOKE`, `entityLabel` — “Ism · Nishon nomi”.

### 2.8. `PUT /admin/users/:id/watch`

```json
{ "watched": true, "reason": "Bir qurilmada 3 ta akkaunt" }
```
→ `{ "reason": "Bir qurilmada 3 ta akkaunt", "since": "2026-10-20T07:25:00Z", "by": { "id": "a7…", "fullName": "Sherzod Aliyev" } }` yoki `null` (`watched: false`).

- Anti-cheat kuzatuvi (§2.18 “foydalanuvchini kuzatuvga olish”): foydalanuvchiga **ko'rinmaydi**, hech narsani cheklamaydi; kuzatuvdagilar §3.5 ro'yxatida chiqadi (bayroqli sessiyasi bo'lmasa ham).
- Audit: `USER_WATCH` / `USER_UNWATCH`.

**Hozircha panelda yo'q (§2.17 dan, keyingi bosqich):** sovg'ani qo'lda berish/bekor qilish, promokodni qayta generatsiya, gamification'dan to'liq chetlatish, avatar/ismni majburan almashtirish, celebration tarixi.

---

## 3. Anti-cheat monitoring (§2.18)

Sahifa: **Anti-cheat monitoring** (tablar: Shubhali sessiyalar · Foydalanuvchilar). Foydalanuvchi kartasidagi “Sessiyalar” tabi ham §3.1 ni `userId` bilan chaqiradi.

### 3.1. `GET /admin/activity/sessions`

Query:

| Param | Tur | Izoh |
|---|---|---|
| `page`, `limit` | int | |
| `userId` | string | Foydalanuvchi kartasi — shu foydalanuvchining **barcha** sessiyalari |
| `flagged` | `true` | faqat `flags` bo'sh bo'lmaganlar (anti-cheat sahifasi doim yuboradi) |
| `reviewStatus` | `OPEN \| DISMISSED \| CONFIRMED` | standart filtr — `OPEN` |
| `flag` | string | bitta bayroq kodi (§3.7) |
| `format` | `EBOOK \| AUDIO` | |
| `dateFrom`, `dateTo` | `YYYY-MM-DD` | `startedAt` bo'yicha |
| `search` | string | foydalanuvchi ismi yoki telefoni (bo'shliqlarsiz solishtirish) |

Saralash: `startedAt DESC`.

```json
{
  "items": [
    {
      "id": "s-1",
      "user": { "id": "8f6c…", "fullName": "Bekzod Ergashev", "phone": "+998996789012" },
      "book": { "id": "b-4", "title": { "uz": "Ruhiyat ilmi" } },
      "format": "EBOOK",
      "deviceId": "dev-7f3a91c2",
      "startedAt": "2026-10-19T20:30:00Z",
      "endedAt": "2026-10-20T10:40:00Z",
      "rawSeconds": 51000,
      "acceptedSeconds": 10800,
      "pagesValid": 288,
      "acornsEarned": 70,
      "flags": [
        { "code": "BACKGROUND", "label": "Kitob fonda qolgan", "severity": "LOW", "kind": "REASON" }
      ],
      "reviewStatus": "OPEN",
      "reviewReason": null,
      "reviewedAt": null,
      "reviewedBy": null,
      "acornsRevoked": 0
    }
  ],
  "meta": { "total": 24, "page": 1, "limit": 20, "totalPages": 2, "hasNextPage": true, "hasPrevPage": false }
}
```

| Maydon | Izoh |
|---|---|
| `rawSeconds` / `acceptedSeconds` | `activity_sessions` dagi xom va anti-cheat'dan o'tgan soniyalar (BACKEND_API §4.8). |
| `acornsEarned` | Shu sessiyaga bog'langan ledger yozuvlari yig'indisi (`refType = SESSION`, `refId = id`). |
| `flags` | Avtomatik bayroqlar (§3.7), **obyekt ko'rinishida**: `{ code, label, severity, kind }`. Bo'sh massiv — bayroqsiz. |
| `reviewStatus` | Bayroqli sessiya yaratilganda `OPEN`; bayroqsiz sessiyada `null`. Admin qarori: `DISMISSED` (normal) / `CONFIRMED` (bekor qilingan). |
| `reviewedBy` | Qarorni qabul qilgan operator: `{ id, fullName }` yoki `null` (qaror hali chiqmagan). Ishdan ketgan admin ham ko'rinadi. |
| `acornsRevoked` | §3.4 da haqiqatda qaytarilgan miqdor. |

**Tavsiya** (gamification-core §5 bilan bir xil): `OPEN` sessiya ochkolari qaror chiqquncha reytingda vaqtincha hisoblanmaydi; `DISMISSED` → qaytadi; yong'oq avtomatik bekor **qilinmaydi**.

### 3.2. `GET /admin/activity/sessions/:id`

§3.1 dagi obyekt + `heartbeats` (`seq ASC`):

```json
{
  "id": "s-1", "…": "§3.1 maydonlari",
  "heartbeats": [
    { "seq": 1, "from": "2026-10-19T20:30:00Z", "to": "2026-10-19T20:31:00Z", "rawSeconds": 60, "acceptedSeconds": 60,
      "pageTurns": 3, "fastPageTurns": 0, "playingSeconds": null, "playbackRate": null, "foreground": true, "rejectReason": null },
    { "seq": 2, "from": "2026-10-19T20:31:00Z", "to": "2026-10-19T20:32:00Z", "rawSeconds": 60, "acceptedSeconds": 0,
      "pageTurns": 14, "fastPageTurns": 12, "playingSeconds": null, "playbackRate": null, "foreground": true, "rejectReason": "FAST_PAGE" }
  ]
}
```

- `activity_heartbeats` 30 kun saqlanadi (BACKEND_API §4.8) — eski sessiyada `heartbeats: []` (panel “ma'lumot saqlanmagan” deydi).
- E-kitob: `pageTurns`, `fastPageTurns`, `foreground`; audio: `playingSeconds`, `playbackRate`. Kerak bo'lmaganlari — `null`.
- `rejectReason` (§3.8) — oraliq to'liq yoki qisman rad etilgan bo'lsa.
- Panel grafigi: har oraliq uchun “qabul qilingan” va “rad etilgan” (`rawSeconds − acceptedSeconds`) soniyalar; 60 tadan ko'p bo'lsa panel o'zi guruhlaydi — server hammasini qaytaraversin (bitta sessiyada ≤ ~1 000 ta).

### 3.3. `POST /admin/activity/sessions/:id/dismiss` — “Normal deb belgilash”

```json
{ "reason": "Uzun audio sessiya, yo'lda tinglagan — normal" }
```
→ yangilangan sessiya (§3.1 obyekti).

- Faqat `reviewStatus = OPEN` → `DISMISSED`; boshqa holatda `400`. Yong'oqlar o'zgarmaydi; `reviewReason/reviewedAt/reviewedBy` to'ldiriladi.
- Audit: `SESSION_DISMISS`, `entityType: ACTIVITY_SESSION`, `entityLabel` — “Ism · Kitob”.

### 3.4. `POST /admin/activity/sessions/:id/revoke` — “Bekor qilish”

```json
{
  "reason": "Sahifalar 2–3 soniyada varaqlangan",
  "leaderboardBan": { "global": true, "friends": true, "until": null },
  "watchUser": true
}
```
→
```json
{ "session": { "…": "§3.1 obyekti, reviewStatus: CONFIRMED" }, "acornsRevoked": 70 }
```

| Qoida | |
|---|---|
| Holat | `CONFIRMED` bo'lmagan istalgan sessiya (bayroqsizini ham admin qo'lda bekor qila oladi). Allaqachon `CONFIRMED` → `400`. |
| Ledger | Shu sessiyaga bog'langan **har bir** yozuv (`refType = SESSION`, `refId`) o'z teskari yozuvi bilan qaytariladi (BACKEND_API §3.5, D5): `ruleCode: SESSION_REVERSAL`, `amount = −asl`, `reversesId` = asl yozuv `id`, `refType: SESSION`, `refId`, `adminId`, `reason`, `idempotencyKey = REVERSAL:{originalEntryId}`, **`countsForLeaderboard` — asl yozuvdan nusxa** (faollik ochkosi reytingdan ham ayriladi; yopilgan va tasdiqlangan davrga ta'sir qilmaydi). Balans 0 dan pastga tushmaydi — `acornsRevoked` haqiqiy qaytarilgan jami miqdor. |
| Statistika | `daily_activity.validSeconds/validMinutes` qayta hisoblanadi. **Tavsiya:** shu kun daqiqasi maqsaddan pastga tushsa, o'sha kunning `DAILY_GOAL` yozuvi ham shu teskari yozuvga qo'shilsin. Seriya avtomatik qayta hisoblanmaydi (admin kerak bo'lsa §2.5). |
| `leaderboardBan` | ixtiyoriy; berilsa — §2.4 dagi kabi (alohida audit yozuvi `LEADERBOARD_BAN`). |
| `watchUser` | `true` → §2.8 (alohida audit `USER_WATCH`). |
| Audit | `SESSION_REVOKE`, `before: { reviewStatus, acornsRevoked }`, `after: { reviewStatus: "CONFIRMED", acornsRevoked }`. |

### 3.5. `GET /admin/anti-cheat/users`

Query: `page`, `limit`, `search?`, `watched?=true` (faqat kuzatuvdagilar), `hasOpen?=true` (faqat ochiq holati borlar — panel standarti).
Ro'yxat: bayroqli sessiyasi bor foydalanuvchilar **∪** kuzatuvdagilar. Saralash: `openCases DESC, lastFlaggedAt DESC`.

```json
{
  "items": [
    {
      "user": { "id": "8f6c…", "fullName": "Gulnora Mirzayeva", "phone": "+998939012345" },
      "openCases": 4, "confirmedCases": 1, "dismissedCases": 3,
      "lastFlaggedAt": "2026-10-19T10:58:00Z",
      "topFlags": [
        { "code": "BACKGROUND", "label": "Kitob fonda qolgan", "severity": "LOW", "kind": "REASON" }
      ],
      "acornsTotal": 1827,
      "watched": false,
      "leaderboardBanned": false
    }
  ],
  "meta": { "total": 9, "page": 1, "limit": 20, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```

`topFlags` — eng ko'p uchragan ≤ 3 bayroq, `flags` bilan bir xil obyekt shaklida (§3.7). Kuzatuvga olish/chiqarish shu ro'yxatdan ham §2.8 orqali.

### 3.6. `GET /admin/anti-cheat/summary`

```json
{ "openCases": 24, "flaggedLast24h": 3, "confirmedLast30d": 5, "acornsRevokedLast30d": 270, "watchedUsers": 3 }
```
`flaggedLast24h` — oxirgi sutkada **signal** olgan sessiyalar
(`updated_at` bo'yicha; `kind: REASON` sanalmaydi). Hisob sabablari har
kuni yuzlab bo'ladi — prodda 810 sessiyada 238 ta `BACKGROUND` bor —
shuning uchun ularni sanash plitkani ma'nosiz qilardi.

Endpoint yo'q bo'lsa panel bu qatorni shunchaki ko'rsatmaydi. (§2.18 dagi DAU / o'rtacha daqiqa / emissiya dashboardi — keyingi bosqich, Tavsiya.)

### 3.7. Bayroq kodlari (`flags[]`)

`flags[]` da **ikki xil** yozuv bor va ularni aralashtirmaslik kerak.
Panel har bir element uchun `{ code, label, severity, kind }` oladi,
`kind` esa aynan shu farqni aytadi:

> **Shakl o'zgarishi (2026-11-15).** Ilgari sessiya ro'yxati (`§3.1`,
> `§3.2`) va anti-cheat foydalanuvchilari (`§3.5`) `flags` / `topFlags`
> ni **xom kod satrlari massivi** sifatida qaytarardi. Endi ular ham
> g'olib (`social.md` §8.3) va taklif (`§10`) ro'yxatlari bilan bir xil
> obyekt qaytaradi. Panel `flag` ni to'g'ridan-to'g'ri matn sifatida
> chizayotgan bo'lsa, `flag.label` ga o'tkazish kerak.


- **`SIGNAL`** — shubhali xatti-harakat belgisi, operator qarashi kerak
  bo'lgan narsa (§3.7.1);
- **`REASON`** — vaqt nega kesilganining oddiy hisob-kitob sababi
  (§3.7.2). Fonda qolgan kitob yoki ikkinchi qurilmada takrorlangan
  oraliq — normal hodisa, hech kimni ayblamaydi.

> **Server ham ajratadi (2026-11-17 dan).** Sessiyani operator
> navbatiga (`reviewStatus: OPEN`) **faqat `SIGNAL`** qo'yadi; sabab
> bayroqlari `flags` da ko'rinadi, lekin ish yaratmaydi. Shu bilan
> birga reyting g'olibini tasdiqlash va davrni e'lon qilish ham
> (`social.md` §8.4–8.5) faqat signal tufayli bloklanadi.
>
> Ilgari har qanday bayroq navbat ochardi, ya'ni navbat deyarli
> butunlay sababdan iborat edi: prodda 51 ta `OPEN` ishning hech
> birida haqiqiy signal yo'q edi va o'qish sessiyasi bo'lgan 13
> foydalanuvchidan 10 tasi "signalli" g'olib sanalardi. O'sha eski
> qatorlar migratsiya bilan yopildi (`review_status = NULL`);
> operator allaqachon qaror qilgan ishlar (`DISMISSED`,
> `CONFIRMED`) tegilmadi.
>
> Ajratish SQL tomonida `NOT (flags <@ REASON_CODES)` shaklida —
> "bayroqlarning hammasi ma'lum sabab emasmi". Demak **noma'lum
> kod signal deb qaraladi**: yangi qoida katalogga yozilmasa, u
> jimgina e'tiborsiz qolmaydi (§3.3).

#### 3.7.1. O'qish sessiyasi signallari (`kind: SIGNAL`)

> **Yozildi 2026-11-17.** Qoidalar `anti-cheat-signals.ts` da; sessiya
> yopilganda (ilovaning `end` i yoki idle-skaner — ikkalasi ham bitta
> joydan o'tadi) va heartbeat'da baholanadi. Signal **faqat bayroq**
> qo'yadi: yong'oq avtomatik olinmaydi, foydalanuvchi bloklanmaydi.

Qoidalar parametrlari — `antiCheat` sozlamasi (`gamification-core.md` §5).
`null` qiymat qoidani **o'chiradi**, boolean qoidalarda `false`.

| Kod | Panel nomi | `severity` | Sozlama | Qachon |
|---|---|---|---|---|
| `TOO_LONG` | Juda uzun sessiya | `MEDIUM` | `autoFlagRules.longSessionMinutes` | Sessiyaning devor-soat uzunligi chegaraga yetdi |
| `ROUND_THE_CLOCK` | 24/7 faollik | `HIGH` | `autoFlagRules.activeHoursPerDay` | Kun ichida shuncha **turli soatda** faollik bo'ldi |
| `FLAT_INTERVALS` | Juda tekis intervallar | `MEDIUM` | `autoFlagRules.uniformIntervals` | Kundagi sessiyalar uzunligi bir xil (pastdagi izoh) |
| `MULTI_ACCOUNT_DEVICE` | Bir qurilmada ko'p akkaunt | `HIGH` | `autoFlagRules.accountsPerDevice` | Shu `deviceId` da 30 kun ichida shuncha akkaunt faol bo'lgan |
| `CONCURRENT_DEVICES` | Bir vaqtda bir nechta qurilma | `MEDIUM` | `autoFlagRules.concurrentDevices` | Shu sessiya **boshqa qurilmadagi** sessiya bilan vaqt bo'yicha kesishdi |
| `FAST_PAGE_TURN_SHARE` | Sahifalarning ko'pi juda tez varaqlangan | `MEDIUM` | `autoFlagRules.fastPageTurnSharePercent` | Sessiyadagi varaqlashlarning shuncha foizi `minSecondsPerPage` dan tez edi |
| `DAILY_CAP` | Kunlik limitdan oshdi | `LOW` | `maxDailyMinutes` | Kunlik vaqt chegaradan oshdi (ortig'i hisoblanmadi) |
| `FUTURE_TIME` | Kelajak vaqt | `MEDIUM` | `maxClientClockSkewMin` | Mijoz vaqti serverdan 1 daqiqadan ko'p oldinda (chegaradan oshgani allaqachon rad etiladi) |
| `HIGH_PLAYBACK_RATE` | Yuqori tezlik | `LOW` | `autoFlagRules.playbackRateSignal` (**standart o'chiq**) | Heartbeat'da ijro tezligi shu chegaradan yuqori |

Jadvalda yo'q, lekin yoziladigan yana ikki signal:

- `OFFLINE_BACKFILL` (`MEDIUM`) — oflayn navbat jonli oqim yeta
  olmaydigan darajada orqadagi vaqtni yozdi (`maxOfflineBackfillDays`
  oynasi ichida). Sozlamasiz, har doim.
- `UNKNOWN_DEVICE` (`MEDIUM`) — sessiya foydalanuvchining ro'yxatdan
  o'tgan qurilmasidan (`devices`) ochilmagan yoki qurilma umuman
  aytilmagan. Sozlamasi — `autoFlagRules.unknownDevice` (standart
  `true`).

  **Nega kerak.** `deviceId` ni ilova o'zi yuboradi va u ixtiyoriy,
  ya'ni `MULTI_ACCOUNT_DEVICE` va `CONCURRENT_DEVICES` ni aylanib
  o'tish uchun har sessiyaga tasodifiy nom berish (yoki umuman
  bermaslik) yetarli bo'lardi — aynan o'sha ikkisi "bitta qurilmadan
  o'nlab akkaunt" naqshini tutadi. Ro'yxatdan o'tgan qurilma esa
  litsenziya olgan, ya'ni kontentni haqiqatan ochgan qurilma.
  Prodda tekshirildi (2026-11-18): 810 sessiyaning hammasida qurilma
  nomi bor va hammasi ro'yxatdan o'tgan qurilmaga mos, ya'ni halol
  ilovaga shovqin bermaydi.

**`FLAT_INTERVALS` nimani o'lchaydi.** Spetsifikatsiya "juda tekis
intervallar" deydi, lekin heartbeat oraliqlari **tuzilishi bo'yicha**
tekis: ilova har `heartbeatIntervalSec` da bir xil uzunlikdagi oraliq
yuboradi, ya'ni oraliqlar tekisligini tekshirish hamma foydalanuvchini
bayroqlab, navbatni aynan shu o'zgarish tozalayotgan shovqin bilan
to'ldirardi. Shuning uchun o'lchov **kundagi sessiya uzunliklari**
bo'yicha olinadi: skript bilan "o'qiyotgan" qurilma bir xil uzunlikdagi
sessiyalarni qaytaradi, odam esa yo'q. Shart: kamida 5 ta sessiya, har
biri ≥ 2 daqiqa, uzunliklar tarqalishi < 5%.

**`HIGH_PLAYBACK_RATE` nega standart o'chiq.** Spetsifikatsiya uni
`maxPlaybackRateCounted` ga bog'laydi, lekin o'sha sozlama boshqa
savolga javob beradi: "qancha tezlikkacha vaqtni sanaymiz" (standart
2×). Undan tez tinglagan odamning vaqti allaqachon **hisoblanmaydi**
(`PLAYBACK_TOO_FAST` sababi), ilova esa 4× gacha ruxsat beradi — ya'ni
2.5× oddiy foydalanuvchi tanlovi. O'sha chegarani signal sifatida
ishlatish har bir tez tinglovchiga operator ishi ochardi. Shuning uchun
signal uchun alohida sozlama bor (`autoFlagRules.playbackRateSignal`,
standart `null`); buzilgan mijozni tutish kerak bo'lsa admin qiymat
qo'yadi. Prodda hozir 2× dan tez tinglash umuman uchramaydi (810
sessiyada bitta ham `PLAYBACK_TOO_FAST` yo'q).

**Kun darajasidagi signallar kuniga bir marta.** `DAILY_CAP`,
`ROUND_THE_CLOCK`, `FLAT_INTERVALS`, `MULTI_ACCOUNT_DEVICE` va
`UNKNOWN_DEVICE` sessiyaga tegishli emas: bir marta rost bo'lsa,
o'sha kunning qolgan har sessiyasida ham rost bo'ladi. Har biriga
alohida ish ochilsa, uch kishilik planshet bitta kunda o'nlab ish
yasardi — navbat shovqini signallar bilan qaytib kelardi. Shuning
uchun kun ichida allaqachon qo'yilgan bo'lsa, qaytarilmaydi.
Sessiyaga tegishli signallar (`TOO_LONG`, `FAST_PAGE_TURN_SHARE`,
`CONCURRENT_DEVICES`, `FUTURE_TIME`) har sessiyada qaytadi.

**Kun oynasi sessiya boshlangan kun bo'yicha**, "hozir" bo'yicha emas:
oflayn navbat (§4.6) ikki kun oldingi sessiyani qayta o'ynashi mumkin.

**`FAST_PAGE_TURNS` va `FAST_PAGE_TURN_SHARE` farqi.** Birinchisi —
sabab (§3.7.2): bitta heartbeat'da tez varaqlangan sahifalar bo'lgani
va ular hisobga olinmagani. Ikkinchisi — signal: butun sessiyada
ularning **ulushi** chegaradan oshgani. Ulush uchun maxraj kerak,
shuning uchun sessiyada `pages_claimed` va `pages_fast` hisobchilari
saqlanadi (2026-11-17 migratsiyasi); eski sessiyalarda ikkisi ham nol,
ya'ni tarixiy qatorlar bayroqlanmaydi.

Takliflar yo'lida (`social.md` §10, §12) yana uchta `SIGNAL` bor:
`SAME_DEVICE` (`HIGH`), `MONTHLY_CAP` (`LOW`), `BURST_SIGNUPS` (`MEDIUM`).
Bu uchtasi, yuqoridagilardan farqli, **haqiqatan yoziladi** (`InviteFlag`).

#### 3.7.2. Hisob-kitob sabablari (`kind: REASON`)

`computeAcceptedSeconds` qaytaradigan sabablar — "vaqt nega kamaydi"
degan izoh. Hammasi `severity: LOW`, operator qarori talab qilmaydi.

| Kod | Panel nomi | Qachon |
|---|---|---|
| `EMPTY_INTERVAL` | Bo'sh oraliq | Oraliq uzunligi nol |
| `ALREADY_COUNTED` | Bu vaqt allaqachon hisoblangan | Butun oraliq boshqa qurilma yoki sessiyada sanalgan |
| `PARTIAL_OVERLAP` | Oraliqning bir qismi takrorlangan | Oraliqning faqat bir bo'lagi yangi edi |
| `BACKGROUND` | Kitob fonda qolgan | E-kitob fonda, `backgroundCounts: false` |
| `NO_PAGE_TURNS` | Varaqlash yo'q | Kitob ochiq, lekin oyna ichida sahifa o'tishi yo'q |
| `FAST_PAGE_TURNS` | Tez varaqlangan sahifalar tashlandi | `minSecondsPerPage` dan tez varaqlangan sahifalar hisobga olinmadi |
| `OUTSIDE_PAGE_TURN_WINDOW` | Varaqlash oynasidan tashqarida | Vaqt `ebookPageTurnWindowSec` oynasiga tushmadi |
| `NOT_PLAYING` | Audio ijro etilmagan | `audioRequiresPlaying: true`, ijro signali yo'q |
| `PLAYBACK_TOO_FAST` | Ijro tezligi chegaradan yuqori | `> maxPlaybackRateCounted` |
| `CLAMPED_TO_INTERVAL` | Da'vo qilingan vaqt oraliqqa qisqartirildi | Ilova oraliqdan uzun ijro da'vo qildi |

Bu kodlar §3.8 dagi `rejectReason` bilan **bir xil emas**: u yerdagilar
heartbeat javobida ilovaga qaytadi va boshqacha nomlanadi
(`NO_PAGE_TURN`, `OVERLAP`, `PLAYBACK_RATE`), bu yerdagilar esa
sessiya qatorida saqlanadi.

Yangi kod qo'shilsa panel uni xom kod ko'rinishida (`severity: MEDIUM`,
`kind: SIGNAL`) ko'rsatadi — buzilmaydi. `SIGNAL` ataylab: katalogga
yozilmagan yangi qoida "sabab" bo'lib jimgina e'tiborsiz qolmasligi kerak.

### 3.8. Heartbeat rad sabablari (`rejectReason`)

`NO_PAGE_TURN` (oxirgi 3 daqiqada varaqlanmagan) · `FAST_PAGE` (6 s dan tez) · `BACKGROUND` (ilova fonda) · `NOT_PLAYING` (audio ijro etilmagan) · `OVERLAP` (boshqa sessiya bilan ustma-ust) · `PLAYBACK_RATE` (tezlik > 2×) · `DAILY_CAP` · `CLOCK_SKEW` · `PREVIEW` (Q16).

---

## 4. Sharhlar moderatsiyasi (§2.20, qaror §4.5)

Mavjud **Sharhlar** sahifasi kengaytirildi; ro'yxat/o'chirish/javob o'zgarmagan.

**Holat modeli** (`reviews.status`): `PENDING → APPROVED | REJECTED`. Ko'rinish `reviewModeration.moderationMode` ga bog'liq (§7.3):

| `status` | `POST` (qaror, standart) | `PRE` |
|---|---|---|
| `PENDING` | ilovada ko'rinadi | ko'rinmaydi |
| `APPROVED` | ko'rinadi | ko'rinadi |
| `REJECTED` (yashirilgan) | ko'rinmaydi | ko'rinmaydi |

- Ko'rinmaydigan sharh `GET /books/:id/reviews` dan chiqariladi, `avgRating / reviewCount / summary` dan ham chiqariladi (qayta hisoblanadi). Muallifning o'zi o'z sharhini `status` bilan ko'radi (BACKEND_API §3.24).
- Foydalanuvchi sharhni tahrirlasa (`PUT /books/:id/reviews/my`) → `PENDING` (avto-moderatsiya qayta tekshiradi); berilgan +15 qayta berilmaydi.
- Mavjud ma'lumotlar (backfill yo'q, qaror 8): migratsiyada eski sharhlar `APPROVED` bo'lsin, ular uchun +15 berilmaydi.

### 4.1. `GET /reviews` (mavjud, B — javobga maydonlar)

Javobdagi har sharhga qo'shiladi:

```json
{
  "id": "r-1", "bookId": "b-1", "bookTitle": { "uz": "Binafsha shu'lasi 1" }, "userName": "Madina", "rating": 5,
  "text": "Juda ta'sirli kitob…", "createdAt": "2026-10-18T12:00:00Z", "adminReply": null,

  "userId": "8f6c…",
  "status": "PENDING",
  "moderationReason": null,
  "moderatedAt": null,
  "moderatedBy": null,
  "autoFlags": [],
  "tags": ["MOVING", "FOR_FAMILY"]
}
```

| Maydon | Izoh |
|---|---|
| `userId` | panel foydalanuvchi kartasiga havola qiladi |
| `status` | §4 jadvali |
| `moderationReason` | yashirish sababi (yoki tasdiq izohi); avto-moderatsiyada `AUTO: LINK` kabi |
| `moderatedBy` | `{ id, fullName }`; avto-moderatsiyada `null` |
| `autoFlags` | `BANNED_WORD \| LINK \| PHONE` |
| `tags` | `reviewTags` kodlari (§7.1) |

Yangi query param: **`status=PENDING|APPROVED|REJECTED`**. Panel uni **faqat** javobda `status` maydoni ko'rgandan keyin yuboradi — eski backend (va `forbidNonWhitelisted`) buzilmaydi. Saralash — hozirgidek (`createdAt DESC`).

### 4.2. `PATCH /admin/reviews/:id/moderation`

```json
{ "status": "REJECTED", "reason": "Reklama havolasi" }
```
```json
{ "status": "APPROVED" }
```
→ yangilangan sharh (kamida quyidagilar; panel ularni ro'yxatga qo'shadi):
```json
{ "id": "r-1", "status": "APPROVED", "moderationReason": null, "moderatedAt": "2026-10-20T08:00:00Z",
  "moderatedBy": { "id": "a7…", "fullName": "Nilufar Saidova" }, "rewardGranted": true }
```

| Qoida | |
|---|---|
| `status` | faqat `APPROVED` yoki `REJECTED`. Istalgan holatdan o'tish mumkin; bir xil holatni qayta yuborish → `200` (idempotent). |
| `reason` | `REJECTED` da majburiy (5–500); `APPROVED` da ixtiyoriy izoh. |
| Yashirish | `REJECTED` — sharh ilovada ko'rinmaydi va reytingga kirmaydi; `adminReply` saqlanadi. Panelda “Qayta ko'rsatish” = `APPROVED`. |
| +15 yong'oq | `APPROVED` bo'lganda, agar: shu foydalanuvchining shu kitobga **birinchi** sharhi, matn ≥ `earnRules[REVIEW].params.minChars` (20), avval berilmagan → ledger `REVIEW` (`idempotencyKey = REVIEW:{userId}:{bookId}`) + `REVIEW_APPROVED` celebration. Sharh o'chirilib qayta yozilsa yoki qayta tasdiqlansa — qayta berilmaydi. `rewardGranted` — shu so'rovda berildimi. |
| Audit | `REVIEW_APPROVE` / `REVIEW_REJECT`, `entityType: REVIEW`, `entityLabel` — kitob nomi, `before/after: { status, moderationReason }`. |

Panel: `PENDING` qatorda “Tasdiqlash”, istalgan qatorda “Yashirish”, `REJECTED` qatorda “Qayta ko'rsatish”. Endpoint yo'q bo'lsa — ogohlantirish, ro'yxat ishlashda davom etadi.

---

## 5. Kitob so'rovlari (§2.31)

Ilova: `POST /book-requests { "query": "Ruhiyat ilmi kitobi", "note": null }` (BACKEND_API §3.22, flag `search.bookRequests`).

**Guruhlash:** har so'rov `book_requests` qatori; guruh — `book_request_groups` (normallashtirilgan kalit **unique**). Normallashtirish: kichik harf, kirill → lotin transliteratsiya, apostrof variantlari (`'`, `ʻ`, `’`, `‘`, `` ` ``) bitta belgiga, tinish belgilari va ortiqcha bo'shliqlar olib tashlanadi. `requestCount` — guruhdagi **noyob foydalanuvchilar** soni (bir odam ikki marta so'rasa — 1). Guruh `query` — birinchi (yoki eng ko'p uchragan) yozilish.

### 5.1. `GET /admin/book-requests`

Query: `page`, `limit`, `status?` (`OPEN|PLANNED|PUBLISHED|REJECTED`; panel standarti `OPEN`), `search?` (guruh matni), `sort?` = `requests` (standart, `requestCount DESC`) | `recent` (`lastRequestedAt DESC`).

```json
{
  "items": [
    {
      "id": "g-2", "query": "Binafsha shu'lasi 3", "requestCount": 41,
      "firstRequestedAt": "2026-07-22T10:00:00Z", "lastRequestedAt": "2026-10-19T18:20:00Z",
      "status": "PLANNED", "book": null, "note": "2027-yil 1-chorak rejasida",
      "notifiedAt": null, "updatedAt": "2026-10-02T09:00:00Z"
    }
  ],
  "meta": { "total": 15, "page": 1, "limit": 20, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```
Ro'yxatda `requests` massivi **kerak emas**.

### 5.2. `GET /admin/book-requests/:id`

§5.1 obyekti + so'raganlar (`createdAt DESC`, ≤ 500):
```json
{
  "…": "§5.1 maydonlari",
  "requests": [
    { "id": "q-1", "user": { "id": "8f6c…", "fullName": "Madina Aliyeva", "phone": "+998901234567" },
      "query": "binafsha shulasi 3", "note": "Iltimos, audio variantini ham chiqaring", "createdAt": "2026-10-19T18:20:00Z" }
  ]
}
```

### 5.3. `PATCH /admin/book-requests/:id`

```json
{ "status": "PUBLISHED", "bookId": "b-5", "note": "Chiqdi" }
```
```json
{ "status": "PLANNED", "bookId": null, "note": "2027-yil rejasida" }
```
→ yangilangan guruh (§5.1 obyekti).

| Qoida | |
|---|---|
| `status` | `OPEN → PLANNED → PUBLISHED \| REJECTED` (orqaga ham mumkin, masalan `REJECTED → OPEN`). **`PUBLISHED` — yakuniy**: boshqa holatga o'tkazish `400` (`note` ni yangilash mumkin). |
| `bookId` | `PUBLISHED` da majburiy — mavjud va `PUBLISHED` holatdagi kitob (`400` aks holda). Boshqa holatlarda panel `null` yuboradi. |
| `note` | ixtiyoriy ichki izoh, ≤ 500; `null` — o'chirish. |
| Push | `PUBLISHED` ga **birinchi** o'tishda guruhdagi barcha noyob foydalanuvchilarga `BOOK_REQUEST_FULFILLED` (BACKEND_API §3.25, `data.bookId`) — bir marta; `notifiedAt` yoziladi (idempotent). `REJECTED` — xabar yo'q (Tavsiya). |
| Audit | `BOOK_REQUEST_STATUS`, `before/after: { status, bookId, note }`, `reason` = `note`. |

### 5.4. `POST /admin/book-requests/:id/merge`

Bir kitob haqidagi turli yozilgan guruhlarni bittaga qo'shish (`:id` — asosiy guruh; panel eng ko'p so'ralganini tanlaydi).
```json
{ "sourceIds": ["g-14", "g-15"] }
```
→ birlashgan guruh (§5.1 obyekti).

- `sourceIds` bo'sh yoki `:id` ni o'z ichiga olsa → `400`; `PUBLISHED` manba → `400`; topilmasa → `404`.
- Manbalarning `requests` qatorlari asosiy guruhga ko'chadi, `requestCount` noyob foydalanuvchilar bo'yicha qayta hisoblanadi, `first/lastRequestedAt` yangilanadi. Manba guruhlar o'chiriladi; ularning normallashtirilgan kalitlari asosiy guruhga **alias** bo'lib qolsin (kelgusi so'rovlar ham shu guruhga tushadi — Tavsiya).
- Audit: `BOOK_REQUEST_MERGE`, `before: { requestCount, sources: [{ id, query, requestCount }] }`, `after: { requestCount }`.

---

## 6. Audit jurnali va rollar (§2.32)

Sahifa: Tizim → **Audit jurnali** (faqat `SUPER_ADMIN`).

### 6.1. `GET /admin/audit-logs`

Query: `page`, `limit` (≤ 100), `actorId?`, `entityType?`, `entityId?`, `action?`, `dateFrom?`, `dateTo?` (`createdAt`), `search?` (`reason`, `entityLabel`, `entityId` ichidan, katta-kichik harfsiz). Saralash: `createdAt DESC`. `SUPER_ADMIN` dan boshqasiga `403`.

```json
{
  "items": [
    {
      "id": "al-1",
      "actor": { "id": "a1…", "fullName": "Dilshod Karimov", "email": "dilshod@falaq.uz", "role": "SUPER_ADMIN" },
      "action": "UPDATE",
      "entityType": "SETTING",
      "entityId": "levels",
      "entityLabel": "Darajalar",
      "before": [{ "code": "DONISHMAND", "minAcorns": 5000 }],
      "after": [{ "code": "DONISHMAND", "minAcorns": 3000 }],
      "reason": "Q1 qarori: Donishmand chegarasi 3 000",
      "ip": "84.54.70.12",
      "userAgent": "Mozilla/5.0 …",
      "createdAt": "2026-10-18T09:12:00Z"
    }
  ],
  "meta": { "total": 1520, "page": 1, "limit": 20, "totalPages": 76, "hasNextPage": true, "hasPrevPage": false }
}
```

- `actor: null` — tizim amali (masalan avto-moderatsiya, cron).
- `before` / `after` — o'zgargan yozuv yoki sozlama qiymatining **to'liq JSON nusxasi** (yaratishda `before: null`, o'chirishda `after: null`). Parol, token, maxfiy kalitlar yozilmaydi (mask). Panel farqni o'zi hisoblaydi: obyekt maydonlari bo'yicha, massivlar — elementda `code` yoki `id` bo'lsa shu kalit bo'yicha, aks holda indeks bo'yicha.
- `entityLabel` — odam o'qiydigan nom (sozlama kaliti nomi, kitob nomi, “Ism · Kitob”…); ixtiyoriy.
- **O'zgarmas:** update/delete endpointi yo'q; DB darajasida ham `UPDATE/DELETE` taqiqlansin (Tavsiya: alohida rol yoki trigger). Saqlash muddati — cheksiz (yoki kamida 3 yil).
- **CSV eksport** panelda yig'iladi: shu filtr bilan `limit=100` sahifalab, ≤ 5 000 yozuv. Server eksporti shart emas (keyin kerak bo'lsa: `GET /admin/audit-logs/export?…` → `text/csv`).
- Deep link: `/system/audit-log?entityType=USER&entityId=<userId>` (foydalanuvchi kartasidan).

### 6.2. `action` va `entityType` kodlari

Panel quyidagilarga nom beradi; boshqa kod kelsa — xom ko'rinishda ko'rsatadi.

| `entityType` | Ma'nosi | | `action` | Ma'nosi |
|---|---|---|---|---|
| `SETTING` | `/admin/settings/:key` (entityId = key) | | `CREATE`, `UPDATE`, `DELETE`, `PUBLISH` | umumiy CRUD |
| `USER` | foydalanuvchi (§2 amallari) | | `ACORNS_ADJUST` | §2.3 |
| `USER_GAMIFICATION` | gamification profili | | `LEADERBOARD_BAN`, `LEADERBOARD_UNBAN` | §2.4 |
| `ACORN_LEDGER` | ledger yozuvi | | `STREAK_SET`, `FREEZE_GRANT` | §2.5, §2.6 |
| `ACTIVITY_SESSION` | sessiya (§3) | | `BADGE_GRANT`, `BADGE_REVOKE` | §2.7 |
| `REVIEW` | sharh | | `USER_WATCH`, `USER_UNWATCH` | §2.8 |
| `BOOK_REQUEST` | kitob so'rovi guruhi | | `SESSION_DISMISS`, `SESSION_REVOKE` | §3.3, §3.4 |
| `BOOK`, `AUTHOR`, `CATEGORY`, `COLLECTION`, `BANNER` | katalog | | `REVIEW_APPROVE`, `REVIEW_REJECT` | §4.2 |
| `PLAN`, `SUBSCRIPTION`, `PROMO_CODE` | savdo | | `REVIEW_DELETE`, `REVIEW_REPLY` | mavjud v1 amallari (Tavsiya: ular ham yozilsin) |
| `PRIZE`, `LEADERBOARD_AWARD`, `DELIVERY` | sovrinlar | | `BOOK_REQUEST_STATUS`, `BOOK_REQUEST_MERGE` | §5.3, §5.4 |
| `NOTIFICATION`, `ADMIN` | boshqa | | `SUBSCRIPTION_GRANT`, `SUBSCRIPTION_REVOKE` | mavjud v1 (`/admin/users/:id/subscription`) |

**Tavsiya:** mavjud v1 yozish amallari ham (kitob/muallif/kategoriya/kolleksiya/banner/tarif CRUD, obuna berish/bekor qilish, sharhni o'chirish/javob, admin yaratish) shu jadvalga yozila boshlasin — panel ularni avtomatik ko'rsatadi.

### 6.3. Rollar

Panelda faqat ma'lumot (Audit → “Rollar” tab): hozir `ADMIN` va `SUPER_ADMIN`; §2.32 tavsiyasidagi `content_editor`, `gamification_admin`, `moderator`, `support`, `finance`, `fulfillment` — backend RBAC qo'shilgach rol berish UI'si qo'shiladi (hozir endpoint kerak emas).

---

## 7. Sozlama kalitlari (`GET/PUT /admin/settings/:key`)

Mexanizm — `gamification-core.md` §1 (butun `value` almashadi, `value: null` — hali saqlanmagan, har PUT audit `UPDATE / SETTING`). Admin sahifa: Foydalanuvchilar va moderatsiya → **Sharh teglari** (tablar: Teglar · Sharh sozlamalari · Moderatsiya).

| Key | Ilovaga | `app-config` yo'li |
|---|---|---|
| `reviewTags` | ochiq | `reviews.tags` — faqat `isActive: true`, `sortOrder` bo'yicha |
| `reviewSettings` | ochiq | `reviews.maxChars`, `reviews.ratingLabels`, `reviews.requireCompletion` |
| `reviewModeration` | **faqat server** | — |

`app-config.reviews.minCharsForReward` alohida saqlanmaydi — manba `earnRules[REVIEW].params.minChars` (gamification-core §2, ikkinchi manba bo'lmasin). Panel bu yerda faqat havola ko'rsatadi.

### 7.1. `reviewTags` — ochiq

Standart (`V2ReviewWrite: "NIMASI YOQDI?"`):
```json
[
  { "code": "EASY_LANGUAGE", "name": { "uz": "Tili oson", "uz-Cyrl": "Тили осон", "ru": "Простой язык", "en": "Easy to read" }, "appliesTo": "ANY", "sortOrder": 1, "isActive": true },
  { "code": "USEFUL", "name": { "uz": "Foydali", "uz-Cyrl": "Фойдали", "ru": "Полезная", "en": "Useful" }, "appliesTo": "ANY", "sortOrder": 2, "isActive": true },
  { "code": "MOVING", "name": { "uz": "Ta'sirli", "uz-Cyrl": "Таъсирли", "ru": "Трогательная", "en": "Moving" }, "appliesTo": "ANY", "sortOrder": 3, "isActive": true },
  { "code": "FOR_FAMILY", "name": { "uz": "Oila uchun", "uz-Cyrl": "Оила учун", "ru": "Для семьи", "en": "For family" }, "appliesTo": "ANY", "sortOrder": 4, "isActive": true },
  { "code": "NICE_VOICE", "name": { "uz": "Ovozi yoqimli", "uz-Cyrl": "Овози ёқимли", "ru": "Приятный голос", "en": "Pleasant voice" }, "appliesTo": "AUDIO", "sortOrder": 5, "isActive": true }
]
```

| Maydon | Tur | Validatsiya |
|---|---|---|
| `code` | string | `^[A-Z][A-Z0-9_]{1,39}$`, massiv ichida unique. **O'zgarmaydi** — panel saqlangan tegning kodini tahrirlashga bermaydi; o'chirish o'rniga `isActive: false` (§1 tamoyil 5). |
| `name` | i18n | `uz` majburiy |
| `appliesTo` | `ANY \| AUDIO \| EBOOK` | `AUDIO` — faqat kitobda audio edition bo'lsa ko'rsatiladi |
| `sortOrder` | int | 0–999 |
| `isActive` | bool | |

`PUT /books/:id/reviews/my { tags: [...] }` — faqat faol va kitob formatiga mos kodlar qabul qilinsin (`400` aks holda).

### 7.2. `reviewSettings` — ochiq

```json
{
  "maxChars": 500,
  "requireCompletion": false,
  "ratingLabels": {
    "1": { "uz": "Yoqmadi", "uz-Cyrl": "Ёқмади", "ru": "Не понравилась", "en": "Didn't like it" },
    "2": { "uz": "Unchalik emas", "uz-Cyrl": "Унчалик эмас", "ru": "Так себе", "en": "Not great" },
    "3": { "uz": "O'rtacha", "uz-Cyrl": "Ўртача", "ru": "Нормально", "en": "Okay" },
    "4": { "uz": "Yaxshi", "uz-Cyrl": "Яхши", "ru": "Хорошо", "en": "Good" },
    "5": { "uz": "Juda yaxshi", "uz-Cyrl": "Жуда яхши", "ru": "Отлично", "en": "Very good" }
  }
}
```

| Maydon | Tur | Validatsiya | Dalil |
|---|---|---|---|
| `maxChars` | int | 50–5 000 | `V2ReviewWrite: "47 / 500"`. Server ham tekshirsin (`text.length ≤ maxChars`). |
| `requireCompletion` | bool | — | Sharh qoldirish uchun kitobni tugatish shartmi. Standart **`false`**. Yoqilganda yangi sharh `403 REVIEW_NOT_ALLOWED` oladi (mavjudini tahrirlash doim mumkin). Ilova bayroqni `app-config.reviews.requireCompletion` dan o'qib baholash tugmasini yashiradi. **Do'konga chiqish oynasi uchun o'chiq**: eski ilova `chapterIndex` yubormaydi, ya'ni ko'p bobli audiokitobni tinglagan foydalanuvchi shartdan o'ta olmaydi — qarang `BACKEND_API.md §3.24`. |
| `ratingLabels["1".."5"]` | i18n | har birida `uz` majburiy | `"Juda yaxshi"` (5) — dizayn; 1–4 — Tavsiya |

### 7.3. `reviewModeration` — faqat server

```json
{
  "moderationMode": "POST",
  "autoModeration": { "enabled": false, "bannedWords": [], "hideLinks": true, "hidePhoneNumbers": true }
}
```

| Maydon | Tur | Izoh |
|---|---|---|
| `moderationMode` | `POST \| PRE` | Qaror: **`POST`** (mahsulot egasi tasdiqladi, 2026-11-13) — sharh darhol chiqadi, admin keraksizini keyin yashiradi. `PRE` — tasdiqlanguncha ko'rinmaydi: `PENDING` sharh faqat muallifning o'ziga ko'rinadi, `reviewCount`/`avgRating`/`summary` faqat `APPROVED` dan, +15 yong'oq tasdiqdan keyin; uni yoqish navbatni kuzatadigan odamni talab qiladi. Noma'lum qiymat standartga (`POST`) qaytadi — sozlamaning yo'qligi rejimni jimgina almashtirmasin.<br><br>**Tarix:** 2026-11-05 da standart `PRE` ga o'zgartirilib, bu yerga "mahsulot egasi qarori" deb yozilgan edi. Bunday qaror bo'lmagan — o'zgarish texnik mulohazadan kelib chiqqan va noto'g'ri nisbat berilgan. 2026-11-13 da mahsulot egasi spetsifikatsiyadagi `POST` ni tasdiqladi. |
| `autoModeration.enabled` | bool | Tavsiya; standart o'chiq |
| `autoModeration.bannedWords` | string[] | har biri 1–50 belgi, ≤ 500 ta; katta-kichik harf va lotin/kirill farqisiz solishtirish |
| `autoModeration.hideLinks` | bool | matnda URL bo'lsa |
| `autoModeration.hidePhoneNumbers` | bool | matnda telefon raqami bo'lsa |

Avto-moderatsiya (yaratish va tahrirda): mos kelsa → `status: REJECTED`, `moderationReason: "AUTO: BANNED_WORD"` (yoki `LINK`, `PHONE`), `autoFlags: [...]`, `moderatedBy: null`; audit `REVIEW_REJECT` (`actor: null`). Admin “Qayta ko'rsatish” bilan `APPROVED` qila oladi.

---

## 8. Panel xatti-harakati (backend uchun foydali)

- Ro'yxat/karta `404/405/501` → “backend tayyor bo'lgach ishlaydi” bloki (kutilayotgan endpointlar bilan). Boshqa xato → qizil xabar + “Qayta urinish”.
- Amal (modal) `404/405/501` → sariq ogohlantirish, modal yopiladi; `400` → `message`/`errors[]` modal ichida, modal ochiq qoladi.
- Balansga ta'sir qiluvchi amallarda ikki bosqich: sabab → tasdiq oynasi (“1 240 → 1 190”).
- Sharhlar sahifasi eski backendda: “Yashirish” bosilsa ogohlantirish chiqadi; holat ustuni va filtri faqat javobda `status` bo'lsa paydo bo'ladi.

## 9. Lokal sinov (mock)

`.env.dev` → `VITE_V2_MOCK=true`. `src/features/moderation/mock.ts` barcha yangi endpointlarga brauzer ichida javob beradi (localStorage): istalgan `userId` uchun barqaror karta/ledger, 35 ta bayroqli sessiya (heartbeat grafigi bilan), 15 ta so'rov guruhi, audit jurnali (mock amallari ham yoziladi). Mavjud `/admin/users`, `/reviews` va boshqalar haqiqiy backendga ketadi. Mock javoblari — shu hujjatdagi shakllarning ishlaydigan namunasi.
