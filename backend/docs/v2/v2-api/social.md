# Reyting, sovrinlar, taklif, marafon va yil yakuni — admin API (v2)

> Auditoriya: backend dasturchi. Holat: 2026-10-20. Avval umumiy hujjatni o'qing: [`../ADMIN_API.md`](../ADMIN_API.md).
> Talablar: `falaq_nashr/docs/v2/ADMIN_PANEL.md` §2.12–2.16 (+ §2.18 signallar), §3, §4 (3, 4, 6, 11); `BACKEND_API.md` §3.9, §3.13–3.16, §4.6–4.8, §5 (Q4–Q7, Q10, Q17).
> Admin kodi: `src/features/social/` (`LeaderboardsPage`, `PrizesPage`, `WinnersPage`, `DeliveriesPage`, `ReferralPage`, `types.ts`, `defaults.ts`, `form.ts`, `api.ts`, `components.tsx`, `mock.ts`), `src/features/gamification/` (`YearlyChallengePage`, `WrappedPage`, `yearly.defaults.ts`, `yearly.api.ts`).
> Quyidagi standart JSON'lar `defaults.ts` / `yearly.defaults.ts` dan generatsiya qilingan (qisqalik uchun faqat `uz`; admin “Standart qiymatlar” bosganda `ru` / `en` / kirill ham yoziladi). Lokal sinov: `VITE_V2_MOCK=true` — barcha endpointlar `mock.ts` da brauzer ichida ishlaydi.

---

## 0. Umumiy shartnoma

`gamification-core.md` §1 bilan bir xil (envelope, auth, audit, `configVersion++`). Aniqliklar:

| | |
|---|---|
| Sozlama hujjati | `GET /admin/settings/:key` → `data: { "key": "prizes", "value": {…} }`. `PUT /admin/settings/:key` ← `{ "value": … }` — **butun qiymat almashadi**. Javob: saqlangan `{ key, value }`. |
| Hali saqlanmagan kalit | **`200` + `value: null`** (404 emas!). Backend o'zi ham shu hujjatdagi standart JSON'ni ishlatadi (seed qilish tavsiya etiladi). |
| Ro'yxat endpointlari | `?page=1&limit=20` → `{ items, meta: { total, page, limit, totalPages, hasNextPage, hasPrevPage } }`. Bo'sh natija — `200` + `items: []` (**404 emas**: `404/405/501` admin uchun “endpoint hali yo'q” degani). |
| Xatolar | `400` (yoki `422`) + `message` + `errors[]`. **Admin faqat 400/422 xabarini ko'rsatadi** — noto'g'ri holat o'tishi, sabab yo'qligi kabi biznes xatolar ham `400` + tushunarli o'zbekcha `message` bo'lsin (`409` da admin umumiy “Bu qiymat allaqachon mavjud” chiqaradi). |
| Ko'p tilli matn | `{ "uz", "uz-Cyrl"?, "ru"?, "en"? }` — faqat `uz` majburiy; bo'sh tarjimalar yuborilmaydi; bo'sh ixtiyoriy matn — `null`. |
| Shablon | `{name}` ko'rinishidagi o'zgaruvchilar. Har maydon uchun ruxsat etilgan ro'yxat quyida; admin noma'lum o'zgaruvchi va juft bo'lmagan qavsni saqlatmaydi (server ham tekshirsin). Kim render qilishi — har maydonda yozilgan (backend yoki ilova). |
| Sana / vaqt | `YYYY-MM-DD` — Asia/Tashkent kuni; `HH:mm` — Asia/Tashkent; to'liq vaqt — ISO 8601. |
| Noma'lum maydonlar | Backend hujjatni so'zma-so'z saqlaydi, noma'lum maydonni olib tashlamaydi va rad etmaydi (D4, `ADMIN_API.md` §1.6). Admin tomoni: `yearlyChallenge`, `wrapped`, `leaderboards`, `referral` — yuqori darajadagi noma'lum maydonni saqlab qaytaradi; `prizes` — **to'liq ma'lum shaklni** yozadi (jadval/o'rin/sovrin ichidagi noma'lum maydon qaytarilmaydi). REST endpointlar (§7–§11) — oddiy DTO. |
| Audit | Har PUT/POST/PATCH — audit jurnaliga (`before`/`after`, ADMIN_PANEL §2.32). Sabab majburiy amallar — §13. |
| Rol (Tavsiya, §2.32) | sozlamalar va g'oliblar — `gamification_admin`; yetkazib berish — `fulfillment`; takliflar — `moderator`; hammasi — `super_admin`. Admin panel hozir rollarni ajratmaydi (ADMIN/SUPER_ADMIN). |

| Kalit | Admin sahifa | Ilovaga | Ilova qayerdan o'qiydi |
|---|---|---|---|
| `yearlyChallenge` | Gamification → Yillik marafon | ochiq (1 maydon faqat server) | `app-config.yearlyChallenge` |
| `wrapped` | Gamification → Yil yakuni | ochiq (1 maydon faqat server) | `app-config.wrapped` |
| `leaderboards` | Reyting → Reytinglar | ochiq (qisman) | `app-config.leaderboards` + `GET /leaderboards` javobi |
| `prizes` | Reyting → Sovrinlar | `GET /leaderboards/prizes` orqali (render qilingan) | — (app-config'da emas) |
| `referral` | Reyting → Do'stlar va taklif | ochiq (qisman) | `app-config.invites` + `POST /me/invites` javobi |

| Yangi REST endpoint | Bo'lim |
|---|---|
| `GET /admin/leaderboards/current` | §7 |
| `GET /admin/leaderboard-periods`, `GET /admin/leaderboard-periods/:id/winners` | §8 |
| `POST /admin/leaderboard-winners/:id/approve` · `/reject` · `/reset` | §8.4 |
| `POST /admin/leaderboard-periods/:id/announce` | §8.5 |
| `GET /admin/fulfillments`, `POST /admin/fulfillments/:id/status`, `PATCH /admin/fulfillments/:id`, `POST /admin/fulfillments/:id/retry` | §9 |
| `GET /admin/invites`, `POST /admin/invites/:id/reject` | §10 |
| `GET /admin/wrapped/status`, `POST /admin/wrapped/recompute` | §11 |

---

## 1. `GET /app-config` va ilova javoblarini yig'ish

```js
yearlyChallenge = omit(settings.yearlyChallenge, ['completionBadgeCode'])
wrapped = {
  ...omit(settings.wrapped, ['minActivityMinutes', 'maxTopPercent', 'cards']),  // sanalar → ISO (+05:00), §3
  cards: settings.wrapped.cards.filter((c) => c.isEnabled).map((c) => c.code),   // tartib = ko'rsatish tartibi
}
leaderboards = {
  // Saqlashda FRIENDS/GLOBAL, WEEK/MONTH/YEAR (katta harf); ilova API'sida — kichik harf (ADMIN_PANEL §2.14, §3).
  tabs: ['FRIENDS', 'GLOBAL']
    .map((scope) => ({
      scope: scope.toLowerCase(),
      periods: types.filter((t) => t.scope === scope && t.isEnabled).map((t) => t.period.toLowerCase()),
    }))
    .filter((t) => t.periods.length),
  tieBreak, nameFormat, globalParticipationDefault, allowUserHideName,
  rules, disclaimer,                         // settings.leaderboards dan (render shart emas)
}
const INVITE = earnRules.find((r) => r.code === 'INVITE')       // earnRules — massiv (D1)
invites = {
  rewardAcorns:      INVITE.amount,                              // yagona manba — earnRules (§6)
  inviteeMinMinutes: INVITE.params.inviteeMinMinutes,
  isActive:          INVITE.isActive,                            // false → ilova "+50" ni ko'rsatmaydi
  inviteeBonusAcorns, ctaLabel, bannerTitle, bannerHint,         // settings.referral dan
}
```

- Feature flaglar baribir ustun: `gamification.yearlyChallenge`, `gamification.wrapped`, `social.friends`, `social.leaderboardGlobal`, `social.prizes` (`gamification-core.md` §3).
- Ochiq kalit saqlanganda `configVersion++` (`prizes` ham — `GET /leaderboards/prizes` keshini yangilash uchun).

---

## 2. `yearlyChallenge` — yillik marafon (ochiq)

ADMIN_PANEL §2.12, BACKEND_API §3.9, qaror Q10 (maqsad hammaga bir xil).

```json
{
  "year": 2026,
  "title": {"uz":"{year} marafoni · {target} kitob"},
  "defaultTargetBooks": 24,
  "userCanChangeTarget": false,
  "targetOptions": [12,24,36,52],
  "countsAudio": true,
  "completionBadgeCode": "MARATHONER",
  "targetsByYear": {"2026": 4},
  "startDate": null
}
```

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `year` | int | 2024–2100 | Faol marafon yili. `yearly_challenges` foydalanuvchi progressi yil bo'yicha alohida. Hisob oynasi **har doim kalendar yil** (`{year}-01-01` … `{year}-12-31`) — boshlanish/tugash sanasi sozlanmaydi. |
| `title` | i18n shablon | `uz` majburiy; `{year}`, `{target}` | **Ilova** render qiladi (`{target}` — foydalanuvchi maqsadi). |
| `defaultTargetBooks` | int | 1–365 | Hammaga bir xil maqsad. |
| `userCanChangeTarget` | bool | — | v2 ilovada tanlash ekrani yo'q (Q10) — `false` qolishi kerak; kelajak uchun. |
| `targetOptions` | int[] | 1–365, takrorsiz, o'sish; `userCanChangeTarget=true` bo'lsa ≥ 1 ta va `defaultTargetBooks` ni o'z ichiga oladi | Tanlov variantlari. |
| `countsAudio` | bool | — | `true` — tinglab tugatilgan kitob ham hisoblanadi (“o'qish va tinglash”). |
| `completionBadgeCode` | string | `^[A-Za-z0-9_.-]{2,64}$`, nishonlar katalogida bo'lsin | **Faqat server.** `finishedBooks ≥ target` → shu nishon. |
| `targetsByYear` | `{ "YYYY": int }` | yil 4 raqam, maqsad 1–365 | Yil bo'yicha maqsad: `{"2026": 4}` — mini-marafon. Ro'yxatda yo'q yil `defaultTargetBooks` ni oladi, ya'ni 2027-yil 1-yanvarda o'zi 24 ga qaytadi. **Faqat server** (`app-config` da `defaultTargetBooks` o'rniga shu yilning qiymati keladi). |
| `startDate` | `YYYY-MM-DD` \| `null` | sana shakli | **v2 launch kuni.** Ikki narsaga ta'sir qiladi: "ortda/oldinda" hisobi shundan boshlanadi (yoki ro'yxatdan o'tgan kundan — qaysi biri keyin) va eski (v1) o'qishlar shu kungacha sanaladi. `null` — reja ishlamaydi (kutilgan 0) va eski o'qishlar sanalmaydi. **Faqat server.** |

- “Kitob tugatildi” — `earnRules[BOOK_FINISHED].params.thresholdPercent` (95%, Q3).
- `GET /me/challenges/yearly?year=` — `targetBooks = defaultTargetBooks` (Q10), `expectedByToday`, `aheadBy` (BACKEND_API §3.9) shu oyna bo'yicha.
- **Yil almashishi avtomatik:** server `max(sozlamadagi year, joriy yil)` ni oladi (`effectiveYear`), ya'ni admin 1-yanvarda hech narsa qilmasa ham marafon yangi yilga o'tadi va o'sha yilning maqsadini (`targetsByYear` da yo'q bo'lsa — `defaultTargetBooks`) ishlatadi. Sanalarni qo'lda yangilash kerak emas.

---

## 3. `wrapped` — yil yakuni (ochiq)

ADMIN_PANEL §2.13, BACKEND_API §3.16, qaror Q17 (rasmni ilova chizadi).

```json
{
  "year": 2026,
  "availableFrom": "2026-12-20",
  "availableUntil": "2027-01-31",
  "minActivityMinutes": 60,
  "maxTopPercent": 50,
  "cards": [
    {"code":"TOP_PERCENT","isEnabled":true},
    {"code":"BOOKS","isEnabled":true},
    {"code":"PAGES","isEnabled":true},
    {"code":"HOURS","isEnabled":true},
    {"code":"LONGEST_BOOK","isEnabled":true},
    {"code":"FAVORITE_CATEGORY","isEnabled":true},
    {"code":"LONGEST_STREAK","isEnabled":true}
  ],
  "texts": {
    "title": {"uz":"Yil yakuni · {year}"},
    "overline": {"uz":"{name}, SIZNING YILINGIZ"},
    "topPercent": {"uz":"Siz o'quvchilarning eng faol {percent}% idasiz"},
    "shareText": {"uz":"Mening {year} yilim — Falaq Nashr'da {books} ta kitob o'qidim! {link}"}
  }
}
```

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `year` | int | 2024–2100 | Qaysi yil yakuni. |
| `availableFrom`, `availableUntil` | `YYYY-MM-DD` | `from ≤ until`; `from` yili = `year` yoki `year + 1` | Ochilish oynasi (Asia/Tashkent, `from` 00:00 — `until` 23:59). app-config'da ISO: `availableFrom + "T00:00:00+05:00"`, `availableUntil + "T23:59:59+05:00"` (ADMIN_PANEL §3 namunasi). |
| `minActivityMinutes` | int | 0–100 000 | **Faqat server.** Yil davomida shundan kam valid daqiqa → `available: false`. |
| `maxTopPercent` | int | 1–100 | **Faqat server.** `topPercent` shundan katta bo'lsa `TOP_PERCENT` kartasi `cards` ga qo'shilmaydi (maqtov bo'lmagan foiz ko'rsatilmaydi). 100 — chegara yo'q. Kartani butunlay o'chirish uchun `cards[].isEnabled` ishlatiladi. |
| `cards[]` | `{ code, isEnabled }` | 7 ta kod, har biri bir marta; kamida 1 tasi yoqilgan | Kartalar tartibi va tanlovi. app-config'ga faqat yoqilgan kodlar tartib bilan (§1). |
| `texts.title` | i18n shablon | `{year}` | “Yil yakuni · 2026” |
| `texts.overline` | i18n shablon | `{name}`, `{year}` | “ALI, SIZNING YILINGIZ” (ilova katta harfda ko'rsatadi) |
| `texts.topPercent` | i18n shablon | `{percent}` | TOP_PERCENT kartasi |
| `texts.shareText` | i18n shablon | `{year}`, `{books}`, `{pages}`, `{hours}`, `{link}` | Ulashish matni |

Karta kodlari: `TOP_PERCENT` · `BOOKS` · `PAGES` · `HOURS` · `LONGEST_BOOK` · `FAVORITE_CATEGORY` · `LONGEST_STREAK` (`GET /me/wrapped` maydonlariga mos).

- Matnlarni **ilova** render qiladi (statistika va ism o'zida bor).
- `GET /me/wrapped?year=` → oyna yopiq yoki `minActivityMinutes` dan kam bo'lsa `{ "available": false, "availableFrom": "2026-12-20", "availableUntil": "2027-01-31", "reason": … }` (BACKEND_API §3.16). `gamification.wrapped` flagi o'chiq bo'lsa ilova umuman ko'rsatmaydi — **endpoint flagni tekshirmaydi**, kirish nuqtasini yashirish ilovada.
- Statistika oldindan (dekabr oxiri cron) hisoblanadi; qo'lda qayta hisoblash — §11.

---

## 4. `leaderboards` — reyting turlari va qoidalar (ochiq, qisman)

ADMIN_PANEL §2.14, BACKEND_API §3.14, qarorlar §4.6, §4.11, Q4–Q6.

```json
{
  "types": [
    {
      "scope": "FRIENDS",
      "period": "WEEK",
      "isEnabled": true,
      "topListSize": 50,
      "minMinutesToAppear": 0,
      "nextTarget": {"mode":"NEXT_USER","value":null},
      "rowSubtitleMode": "AUTO",
      "prizeBanner": {"isEnabled":true,"eyebrow":null,"text":{"uz":"Hafta g'olibiga «Do'stlar chempioni» nishoni"}}
    },
    { "scope": "FRIENDS", "period": "MONTH", "isEnabled": true, "topListSize": 50, "minMinutesToAppear": 0,
      "nextTarget": {"mode":"NEXT_USER","value":null}, "rowSubtitleMode": "AUTO",
      "prizeBanner": {"isEnabled":false,"eyebrow":null,"text":null} },
    { "scope": "FRIENDS", "period": "YEAR", "isEnabled": true, "topListSize": 50, "minMinutesToAppear": 0,
      "nextTarget": {"mode":"NEXT_USER","value":null}, "rowSubtitleMode": "AUTO",
      "prizeBanner": {"isEnabled":false,"eyebrow":null,"text":null} },
    { "scope": "GLOBAL", "period": "WEEK", "isEnabled": true, "topListSize": 50, "minMinutesToAppear": 10,
      "nextTarget": {"mode":"TOP_N","value":100}, "rowSubtitleMode": "AUTO",
      "prizeBanner": {"isEnabled":false,"eyebrow":null,"text":null} },
    {
      "scope": "GLOBAL",
      "period": "MONTH",
      "isEnabled": true,
      "topListSize": 50,
      "minMinutesToAppear": 10,
      "nextTarget": {"mode":"TOP_N","value":1000},
      "rowSubtitleMode": "AUTO",
      "prizeBanner": {
        "isEnabled": true,
        "eyebrow": {"uz":"{MONTH} SOVRINI"},
        "text": {"uz":"1-o'ringa 1 yillik Gold obuna + imzoli kitoblar to'plami"}
      }
    },
    {
      "scope": "GLOBAL",
      "period": "YEAR",
      "isEnabled": true,
      "topListSize": 50,
      "minMinutesToAppear": 10,
      "nextTarget": {"mode":"TOP_PERCENT","value":10},
      "rowSubtitleMode": "AUTO",
      "prizeBanner": {
        "isEnabled": true,
        "eyebrow": {"uz":"{year} · YIL KITOBXONI"},
        "text": {"uz":"Muallif bilan uchrashuv + 1 yillik Gold + nashriyot kitoblari"}
      }
    }
  ],
  "weekStartsOn": "MON",
  "resetTime": "03:00",
  "tieBreak": "FIRST_REACHED",
  "nameFormat": "FIRST_NAME_LAST_INITIAL",
  "globalParticipationDefault": "PUBLIC",
  "allowUserHideName": true,
  "anonymousNameTemplate": {"uz":"Kitobxon #{n}"},
  "rules": [
    {"uz":"Ochko — shu davrda yig'ilgan yong'oq: o'qish, tinglash, kitob tugatish va seriyalar."},
    {"uz":"Faqat haqiqiy o'qish vaqti hisoblanadi — fonda ochiq qoldirilgan kitob yong'oq bermaydi."},
    {"uz":"Ochkolar teng bo'lsa — birinchi yetib kelgan oldinda turadi."},
    {"uz":"Global reytingda ishtirok ixtiyoriy: Sozlamalarda ismni yashirish mumkin."}
  ],
  "disclaimer": {"uz":"Sovrinlar namuna sifatida ko'rsatilgan — aniq ro'yxatni nashriyot tasdiqlaydi."}
}
```

### 4.1. Reyting turi (`types[]`, aynan 6 ta: FRIENDS|GLOBAL × WEEK|MONTH|YEAR)

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `scope`, `period` | enum | juftlik takrorlanmaydi | — |
| `isEnabled` | bool | — | O'chiq tur ilova tablarida chiqmaydi (§1 `tabs`) va ilova uni so'ramaydi; so'ralsa — bo'sh `items`. Ochko baribir yig'iladi (keyin yoqilsa davr to'liq bo'ladi). |
| `topListSize` | int | 5–500 | **Faqat server.** `GET /leaderboards` `items` uzunligi (“o'zim” qatori alohida). |
| `minMinutesToAppear` | int | 0–600 | **Faqat server.** Davrda shundan kam valid daqiqasi bor foydalanuvchi ro'yxatda ko'rinmaydi (o'zi `me` da o'z o'rnini ko'radi). Standart: **GLOBAL — 10, FRIENDS — 0** (#29.2: do'stlar ro'yxatida hamma do'st ko'rinadi, aks holda yangi do'st hech qayerda ko'rinmasdi — ilovada alohida do'stlar ro'yxati yo'q). Sovrin sharti bu sondan **o'qilmaydi**: `prizes.tables[].autoAward.minMinutes`. |
| `nextTarget.mode` | enum | FRIENDS: `NEXT_USER` \| `NONE`; GLOBAL: `NEXT_USER` \| `TOP_N` \| `TOP_PERCENT` \| `NONE` | `me.nextTarget` qanday hisoblanadi. |
| `nextTarget.value` | int \| null | TOP_N: 1–1 000 000; TOP_PERCENT: 1–99; boshqalarida `null` | N yoki foiz. |
| `rowSubtitleMode` | enum | `AUTO` \| `REGION_STREAK` \| `REGION_BOOKS` \| `YESTERDAY_MINUTES` \| `NONE` | `items[].subtitle`. |
| `prizeBanner.isEnabled` | bool | — | Ro'yxat ustidagi banner. |
| `prizeBanner.eyebrow` | i18n shablon \| null | `{year}`, `{month}`, `{MONTH}`, `{week}` | Ustki kichik satr (`"OKTABR SOVRINI"`). |
| `prizeBanner.text` | i18n shablon \| null | `isEnabled=true` bo'lsa `uz` majburiy; o'zgaruvchilar xuddi shu | Banner matni. |

`GET /leaderboards?scope=&period=` javobini yig'ish (BACKEND_API §3.14, mobil `GamLeaderboard`):

- `prizeBanner` — `isEnabled` bo'lsa `{ eyebrow, text, prizesUrl }`; `eyebrow`/`text` **backend** joriy davr uchun render qiladi (har tilda o'z oy nomi: §4.3). `prizesUrl` = `"/leaderboards/prizes?period=month"` — faqat `prizes` da shu `scope+period` uchun yoqilgan jadval bo'lsa, aks holda `null`.
- `me.nextTarget`: `NEXT_USER` → bitta yuqoridagi foydalanuvchigacha (`{ type: "USER", userName, pointsNeeded }`; 1-o'rinda — `null`); `TOP_N` → N-o'rindagi ochkogacha (`{ type: "TOP_N", value, pointsNeeded }`; allaqachon Top N ichida bo'lsa → `NEXT_USER` mantig'i); `TOP_PERCENT` → ishtirokchilarning `value`% chegarasigacha; `NONE` → maydon yo'q.
- `items[].subtitle` (`AUTO`, Tavsiya): GLOBAL — `"{region} · {streak} kun seriya"` (seriya ≥ 7) aks holda `"{region} · {books} ta kitob"`; FRIENDS — `"Kecha {m} daqiqa o'qidi"` (kecha > 0) aks holda `"{streak} kun seriya"`; region bo'sh bo'lsa faqat statistika (Q6). `REGION_STREAK` / `REGION_BOOKS` / `YESTERDAY_MINUTES` — faqat shu shakl; `NONE` — `null`.

### 4.2. Umumiy maydonlar

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `weekStartsOn` | `MON` \| `SUN` | — | **Faqat server.** Hafta chegarasi (Q5: dushanba). |
| `resetTime` | `HH:mm` | — | **Faqat server.** Davr almashish vaqti (Asia/Tashkent). `gamification.dayBoundaryTime` (03:00) bilan bir xil bo'lishi kerak. Oy — 1-sana, yil — 1-yanvar, shu vaqtda. |
| `tieBreak` | `FIRST_REACHED` \| `MORE_MINUTES` | — | Teng ochkoda: shu ochkoga birinchi yetgan (`firstReachedAt`) yoki davrda ko'proq valid daqiqa (keyin `firstReachedAt`). |
| `nameFormat` | `FIRST_NAME_LAST_INITIAL` \| `FIRST_NAME` \| `FULL_NAME` | — | `displayName`: “Madina A.” (qaror §4.6) / “Madina” / “Madina Abdullayeva”. |
| `globalParticipationDefault` | `PUBLIC` \| `ANONYMOUS` \| `HIDDEN` | — | Yangi foydalanuvchining `leaderboardVisibility` standarti. |
| `allowUserHideName` | bool | — | `false` → ilova Sozlamalardagi tanlovni yashiradi. Allaqachon tanlangan `ANONYMOUS` / `HIDDEN` **hurmat qilinadi** (maxfiylik). |
| `anonymousNameTemplate` | i18n shablon | `uz` majburiy; `{n}` | `ANONYMOUS` → `"Kitobxon #4821"`; `{n}` — foydalanuvchiga **doimiy** biriktirilgan raqam (har so'rovda o'zgarmasin). Backend render qiladi. |
| `rules[]` | i18n[] | ≥ 1, har birida `uz` | “Sovrinlar va qoidalar” ekrani; `GET /leaderboards/prizes` `rules` ham shundan. |
| `disclaimer` | i18n \| null | — | Pastki izoh; `GET /leaderboards/prizes` `disclaimer`. |

- **Ochko** = davrdagi `countsForLeaderboard = true` ledger yozuvlari yig'indisi (§4.11, Q4). Qaysi qoidalar kirishi — `earnRules`.
- `HIDDEN` — global reytingda yo'q, do'stlar reytingida ism bilan (Q5). `leaderboardBan` (`moderation.md` §2.4) — ro'yxatdan chiqariladi, sovrin olmaydi.

### 4.3. Davr shablon o'zgaruvchilari (banner va sovrinlar)

| O'zgaruvchi | Qiymat | Misol (uz) |
|---|---|---|
| `{year}` | davr yili (WEEK — ISO hafta yili) | `2026` |
| `{month}` | oy nomi (shu tilda) | `Oktabr` |
| `{MONTH}` | oy nomi katta harflarda | `OKTABR` |
| `{week}` | ISO hafta raqami | `42` |

Oy nomlari: uz — Yanvar … Dekabr; uz-Cyrl — Январь … Декабрь; ru — Январь … Декабрь; en — January … December. Davr kalitlari: hafta `2026-W42` (ISO), oy `2026-10`, yil `2026`.

---

## 5. `prizes` — sovrin jadvallari (shablon)

ADMIN_PANEL §2.15.1, BACKEND_API §3.15, qaror §4.3 (har `scope + period` uchun **bitta shablon**, har yangi davrga avtomatik qo'llanadi; oylik nusxalash yo'q), §4.4 (jismoniy sovg'alar — operator navbati, faqat O'zbekiston, ombor hisobi yo'q — faqat `quantity`).

```json
{
  "tables": [
    {
      "scope": "GLOBAL",
      "period": "MONTH",
      "isEnabled": true,
      "title": {"uz":"Oylik musobaqa · {month}"},
      "subtitle": {"uz":"Har oy 1-sanada yangidan boshlanadi"},
      "requiresReview": true,
      "reviewDeadlineDays": 3,
      "tiers": [
        {
          "rankFrom": 1, "rankTo": 1, "kind": "GOLD",
          "title": {"uz":"1 yillik Gold obuna"},
          "subtitle": {"uz":"+ imzoli kitoblar to'plami (uyga yetkazib beriladi)"},
          "rewards": [
            {"type":"SUBSCRIPTION_GRANT","tier":"GOLD","days":365},
            {"type":"PHYSICAL_ITEM","title":{"uz":"Imzoli kitoblar to'plami"},"quantity":1,"requiresAddress":true}
          ]
        },
        {
          "rankFrom": 2, "rankTo": 2, "kind": "GOLD",
          "title": {"uz":"3 oylik Gold obuna"}, "subtitle": {"uz":"+ «Oy kumushi» nishoni"},
          "rewards": [{"type":"SUBSCRIPTION_GRANT","tier":"GOLD","days":90},{"type":"BADGE","badgeCode":"MONTH_SILVER"}]
        },
        {
          "rankFrom": 3, "rankTo": 3, "kind": "GOLD",
          "title": {"uz":"1 oylik Gold obuna"}, "subtitle": {"uz":"+ «Oy bronzasi» nishoni"},
          "rewards": [{"type":"SUBSCRIPTION_GRANT","tier":"GOLD","days":30},{"type":"BADGE","badgeCode":"MONTH_BRONZE"}]
        },
        {
          "rankFrom": 4, "rankTo": 10, "kind": "ACORNS",
          "title": {"uz":"1 000 bonus yong'oq"}, "subtitle": {"uz":"+ «Top 10» profil ramkasi"},
          "rewards": [{"type":"ACORN_BONUS","amount":1000},{"type":"PROFILE_FRAME","frameId":"fr-top10"}]
        }
      ]
    },
    {
      "scope": "GLOBAL",
      "period": "YEAR",
      "isEnabled": true,
      "title": {"uz":"Yillik · «Yil kitobxoni {year}»"},
      "subtitle": {"uz":"G'oliblar 1-yanvarda e'lon qilinadi"},
      "requiresReview": true,
      "reviewDeadlineDays": 3,
      "tiers": [
        {
          "rankFrom": 1, "rankTo": 1, "kind": "MEETING",
          "title": {"uz":"Muallif bilan uchrashuv, 1 yillik Gold, nashriyot kitoblari to'plami"}, "subtitle": null,
          "rewards": [
            {"type":"PHYSICAL_ITEM","title":{"uz":"Muallif bilan uchrashuv"},"quantity":1,"requiresAddress":false},
            {"type":"SUBSCRIPTION_GRANT","tier":"GOLD","days":365},
            {"type":"PHYSICAL_ITEM","title":{"uz":"Nashriyot kitoblari to'plami"},"quantity":1,"requiresAddress":true}
          ]
        },
        {
          "rankFrom": 2, "rankTo": 3, "kind": "GOLD",
          "title": {"uz":"6 oylik Gold + imzoli kitob"}, "subtitle": null,
          "rewards": [
            {"type":"SUBSCRIPTION_GRANT","tier":"GOLD","days":180},
            {"type":"PHYSICAL_ITEM","title":{"uz":"Imzoli kitob"},"quantity":1,"requiresAddress":true}
          ]
        },
        {
          "topN": 100, "kind": "BADGE",
          "title": {"uz":"Maxsus «Alloma {year}» nishoni va ramka"}, "subtitle": null,
          "rewards": [{"type":"BADGE","badgeCode":"ALLOMA_2026"},{"type":"PROFILE_FRAME","frameId":"fr-alloma-2026"}]
        }
      ]
    },
    {
      "scope": "FRIENDS",
      "period": "WEEK",
      "isEnabled": true,
      "title": {"uz":"Haftalik · Do'stlar chempioni"},
      "subtitle": {"uz":"Har dushanba 03:00 da yangidan boshlanadi"},
      "requiresReview": false,
      "reviewDeadlineDays": 3,
      "autoAward": { "minParticipants": 3, "minPoints": 50, "minMinutes": 10 },
      "tiers": [
        {
          "rankFrom": 1, "rankTo": 1, "kind": "BADGE",
          "title": {"uz":"«Do'stlar chempioni» nishoni"}, "subtitle": null,
          "rewards": [{"type":"BADGE","badgeCode":"FRIENDS_CHAMPION"}]
        }
      ]
    }
  ]
}
```

### 5.1. Jadval (`tables[]`)

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `scope`, `period` | enum | juftlik takrorlanmaydi | Qaysi reyting uchun. Admin istalgan 6 kombinatsiyadan qo'shishi mumkin. |
| `isEnabled` | bool | yoqilgan bo'lsa ≥ 1 `tiers` | O'chiq — sovrin yo'q, `prizesUrl: null`, davr yopilganda g'olib yaratilmaydi. |
| `title` | i18n shablon | `uz` majburiy; §4.3 o'zgaruvchilari | “Oylik musobaqa · Oktabr”. **Backend** render qiladi. |
| `subtitle` | i18n shablon \| null | xuddi shu | |
| `requiresReview` | bool | — | `true` → davr yopilgach §8 ko'rib chiqish; `false` → avtomatik e'lon (§5.4). |
| `reviewDeadlineDays` | int | 1–30 | `closedAt + N kun` dan keyin ham `IN_REVIEW` bo'lsa adminlarga eslatma (§8.6). |
| `autoAward` | `{ minParticipants, minPoints, minMinutes }` | **faqat `scope = FRIENDS`** jadvalda (majburiy; GLOBAL da yuborilmaydi). `minParticipants` 2–100, `minPoints` 0–100 000, `minMinutes` 0–600. Standart (Tavsiya): `3` / `50` / `10` | Do'stlar sovrini avtomatik beriladigan shart (D8): davr yopilganda guruhda **ochko yig'gan va** `minMinutes` dan o'tgan ishtirokchilar soni — o'zi bilan — `≥ minParticipants` **va** g'olib ochkosi `≥ minPoints`. Aks holda o'sha guruhda g'olib yo'q, sovrin berilmaydi. |

### 5.2. O'rin (`tiers[]`)

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `rankFrom`, `rankTo` | int | 1 ≤ from ≤ to ≤ 100 000; oddiy oraliqlar **kesishmaydi** | O'rinlar oralig'i (`2–3`). |
| `topN` | int | ≥ 1, jadvalda takrorlanmaydi | `rankFrom/rankTo` o'rniga. **Qo'shimcha** (kumulyativ): 1..N o'rindagi hammaga, oddiy oraliq sovrinlariga qo'shib beriladi (“Top 100 — «Alloma 2026» nishoni”: 1–3-o'rinlar ham oladi). |
| `kind` | `GOLD` \| `ACORNS` \| `BADGE` \| `BOOK` \| `MEETING` | — | Ilovadagi ikonka (mobil `PrizeKind`). |
| `title` | i18n shablon | `uz` majburiy; §4.3 | Ilova ro'yxatidagi asosiy matn. Backend render qiladi. |
| `subtitle` | i18n shablon \| null | | Qo'shimcha satr. |
| `rewards[]` | §5.3 | ≥ 1 | G'olibga aynan nima beriladi. |

Bitta oraliqda faqat bitta yozuv bo'lishi shart (`rankFrom/rankTo` YOKI `topN`) — admin boshqasini yubormaydi.

### 5.3. Sovrin turlari (`rewards[]`) — admin faqat turga tegishli maydonlarni yuboradi

| `type` | Maydonlar | Validatsiya | Berilishi |
|---|---|---|---|
| `SUBSCRIPTION_GRANT` | `tier` (`GOLD`\|`SILVER`), `days` | days 1–3650 | Mavjud obunaga kunlar qo'shiladi (yo'q bo'lsa yangisi). Foydalanuvchi “Sovg'ani olish” bosganda (BACKEND_API §3.15, “Bosganingizda darhol faollashadi”). |
| `ACORN_BONUS` | `amount` | 1–100 000 | Ledger `LEADERBOARD_PRIZE`, `countsForLeaderboard: false` (keyingi davrni buzmasin). Avtomatik. |
| `BADGE` | `badgeCode` | kod formati; katalogda bo'lsin | Avtomatik. |
| `PROFILE_FRAME` | `frameId` | kod formati; katalogda bo'lsin | Avtomatik. |
| `PROMO_CODE` | `percent`, `validDays` | 1–100, 1–365 | Shaxsiy promokod generatsiya (claim'da). |
| `PHYSICAL_ITEM` | `title` (i18n), `quantity`, `requiresAddress` | `uz` majburiy; quantity 1–1000 | Yetkazib berish navbatiga (§9). `requiresAddress: false` — masalan “Muallif bilan uchrashuv”: faqat kontakt, operator bog'lanadi. |
| `REWARD_REF` | `rewardCode` | kod formati; sovg'alar katalogida (§2.9) bo'lsin | Katalogdagi sovg'a; jismoniy bo'lsa — §9. |

Kod formati: `^[A-Za-z0-9_.-]{2,64}$`.

### 5.4. Shablon va davrlar (qaror §4.3)

- Hujjat — **joriy shablon**: har yangi davr (hafta/oy/yil) boshlanganda o'sha davr uchun avtomatik ishlatiladi — har oy qayta kiritish shart emas.
- Tahrir **hali yopilmagan joriy davrga darhol** ta'sir qiladi (ilova yangi sovrinlarni ko'radi) va keyingilarga ham. Yopilgan davrlar o'zgarmaydi: davr yopilishida jadval **render qilingan nusxasi** (snapshot) `PeriodReview.tiers` ga yoziladi va g'oliblar/sovrinlar shu nusxadan beriladi.
- `GET /leaderboards/prizes?period=month|year|week[&scope=]` (mobil `GamPrizeTable`): joriy davr uchun render qilingan `{ period, periodKey, title, subtitle, tiers: [{ rankFrom, rankTo | topN, kind, title, subtitle }], rules, disclaimer }`. `scope` berilmasa: `month`/`year` → GLOBAL, `week` → FRIENDS. `rules`, `disclaimer` — `leaderboards` dan. `rewards[]` ilovaga kerak emas (berilsa ham zarar yo'q).
- `requiresReview: false` — davr yopilishi bilan avtomatik e'lon (§8.5 effektlari, admin ishtirokisiz). **Tavsiya:** `HIGH` darajali ochiq anti-cheat signali bor g'olib o'tkazib yuboriladi va audit/log'ga yoziladi.
- **FRIENDS** reytingi har foydalanuvchi uchun nisbiy: haftalik chempion = o'zi + do'stlari orasida 1-o'rin. Sovrin faqat `autoAward` sharti bajarilsa (standart: guruhda ≥ 3 ishtirokchi — o'zi bilan, **ochko yig'gan** va `autoAward.minMinutes` = 10 daqiqadan o'tgan — va g'olibda ≥ 50 ochko). **Diqqat:** `GET /leaderboards` dagi `participants` boshqa narsani sanaydi — do'stlar reytingida u ro'yxatdagi hamma do'stni (ochkosiz ham, #29.2) hisoblaydi. Ya'ni foydalanuvchi "4 ishtirokchi" ko'rib, chempion esa berilmasligi mumkin: sovrin sharti #29.2 dan oldingiday qoldi (ro'yxatni ochish sovrinni yumshatmaydi). Ko'rsatish chegarasi (`minMinutesToAppear`, do'stlarda 0) sovringa ta'sir qilmaydi: aks holda 2 daqiqa o'qigan odam ishtirokchi sanalar va eng ko'p ochkoli bo'lsa 1-o'rinni egallab, haqiqiy nomzodni chempion bo'lishdan to'sardi. Har bir do'stlar guruhi o'z chempioniga ega — shuning uchun admin ko'rib chiqishi yo'q (standart `requiresReview: false`, faqat nishon). Teng ochkoda — `leaderboards.tieBreak`.

---

## 6. `referral` — do'stlar va taklif (ochiq, qisman)

ADMIN_PANEL §2.16, BACKEND_API §3.13, qaror Q7 (do'st faqat taklif havolasi/kodi orqali).

```json
{
  "inviteeBonusAcorns": 0,
  "sameDeviceBlocks": true,
  "inviteLinkBase": "https://falaqnashr.uz/i/",
  "shareText": {"uz":"Falaq Nashr'da birga o'qiylik! {link}"},
  "ctaLabel": {"uz":"Do'stni taklif qilish · +{amount}"},
  "bannerTitle": {"uz":"Do'st taklif qiling · +{amount}"},
  "bannerHint": {"uz":"Do'stingiz {minutes} daqiqa o'qisa, +{amount} yong'oq olasiz"}
}
```

**Mukofot miqdori, shart va oylik limit bu kalitda EMAS.** Yagona manba — `earnRules` dagi `INVITE` qoidasi (`gamification-core.md` §2: “ikkinchi manba bo'lmasin”): `amount` (+50), `params.inviteeMinMinutes` (10), `params.monthlyCap` (10, `null` — cheksiz), `isActive`. ADMIN_PANEL §2.16 dagi `inviteRewardAcorns` / `inviteeQualifyMinutes` / `monthlyRewardedInvitesCap` — shu maydonlar. Admin “Do'stlar va taklif” sahifasi ularni faqat ko'rsatadi (tahrir — Yong'oq qoidalari).

| Maydon | Tur | Validatsiya | Ma'nosi |
|---|---|---|---|
| `inviteeBonusAcorns` | int | 0–10 000 | Do'st shartni bajarganda **unga** ham beriladi (0 — yo'q). Ledger: `INVITE` (`refType: INVITE`), `countsForLeaderboard: false`. |
| `sameDeviceBlocks` | bool | — | **Faqat server.** Taklif qilinganning `deviceId` si taklif qiluvchinikiga mos yoki qurilmada boshqa akkaunt bor → mukofot yo'q, taklifga `SAME_DEVICE` signali. |
| `inviteLinkBase` | url | `https://`, `/` bilan tugaydi | **Faqat server.** `link = inviteLinkBase + code`. App Links / AASA shu yo'lga sozlansin. |
| `shareText` | i18n shablon | `uz` majburiy; `{link}`, `{code}`, `{amount}` | **Backend** `POST /me/invites` javobida render qiladi (mobil `GamInvite.shareText`). |
| `ctaLabel` | i18n shablon | `{amount}` | Yutuqlar: “Do'stni taklif qilish · +50”. Ilova render qiladi. |
| `bannerTitle` | i18n shablon | `{amount}` | Do'stlar reytingi banneri. Ilova render qiladi. |
| `bannerHint` | i18n shablon | `{amount}`, `{minutes}` | Banner izohi (ilovadagi hard-code “10 daqiqa” o'rniga). Ilova render qiladi. |

Server qoidalari (BACKEND_API §3.13):
- Statuslar: `JOINED` (kod bilan ro'yxatdan o'tdi, do'stlik yaratildi) → `QUALIFIED` (≥ `inviteeMinMinutes` valid daqiqa) → `REWARDED` (ledger `INVITE:{inviteeId}`) | `REJECTED` (admin, §10).
- `QUALIFIED` bo'lsa ham mukofot berilmasligi mumkin: `monthlyCap` to'lgan (taklif qiluvchi uchun kalendar oyi, Asia/Tashkent; `REJECTED` lar hisobga kirmaydi) → `MONTHLY_CAP` signali; `sameDeviceBlocks` → `SAME_DEVICE`.
- `INVITE` qoidasi `isActive: false` → yangi mukofot yo'q (do'stlik baribir yaratiladi).

---

## 7. Joriy reyting — `GET /admin/leaderboards/current` (faqat o'qish)

Reytinglar sahifasining pastki qismi: ilovadagi **global** reyting qanday ko'rinishini tekshirish. FRIENDS — nisbiy, bu yerda yo'q.

Query: `period` = `WEEK` \| `MONTH` \| `YEAR` (majburiy), `page`, `limit` (≤ 100), `search` (ism, telefon, `displayName`).

```json
{
  "period": "MONTH",
  "periodKey": "2026-10",
  "startsAt": "2026-10-01T03:00:00+05:00",
  "endsAt": "2026-11-01T03:00:00+05:00",
  "participants": 18400,
  "items": [
    {
      "rank": 1,
      "userId": "u-1001",
      "displayName": "Dilnoza K.",
      "fullName": "Dilnoza Karimova",
      "phone": "+998901234567",
      "regionCode": "UZ-TK", "regionName": "Toshkent shahri",
      "points": 4120,
      "minutes": 3402,
      "visibility": "PUBLIC",
      "flags": [{ "code": "FAST_PAGE_TURNS", "label": "Tez varaqlash ulushi 41%", "severity": "MEDIUM" }]
    }
  ],
  "meta": { "total": 18400, "page": 1, "limit": 20, "totalPages": 920, "hasNextPage": true, "hasPrevPage": false }
}
```

- Tartib va tarkib **ilovadagi bilan bir xil**: `HIDDEN`, `leaderboardBan`, `minMinutesToAppear` dan kamlar chiqmaydi; `rank` — ommaviy o'rin; `displayName` — boshqalar ko'radigan ism (`nameFormat` / anonim shablon). `fullName`, `phone` — faqat admin uchun.
- `flags` — shu davrdagi ochiq anti-cheat signallari (§12).

---

## 8. G'oliblarni ko'rib chiqish (§2.15.2)

### 8.1. Jarayon

1. Davr yopiladi (`resetTime`, Asia/Tashkent) → reyting **muzlatiladi** (snapshot: o'rin, ochko, `firstReachedAt`). Kechikkan hodisalar yopilgan davrga qo'shilmaydi (BACKEND_API §4.6).
2. `isEnabled && requiresReview` jadvali bor har GLOBAL `scope+period` uchun `PeriodReview` yaratiladi (`status: IN_REVIEW`, jadvalning render qilingan nusxasi bilan) va avtomatik anti-cheat tekshiruvi signallarni yozadi. Jadvalda `requiresReview: false` bo'lsa (yoki jadval umuman yo'q) davr **`CLOSED`** bo'ladi — reyting muzlatilgan, lekin ko'rib chiqiladigan narsa yo'q. Standart sozlamada haftalik jadval shunday, shuning uchun amalda barcha `WEEK` davrlari `CLOSED`, `MONTH` lari esa `IN_REVIEW` bo'lib turadi.
3. Admin har nomzodni tasdiqlaydi / rad etadi (§8.4). Rad etilsa keyingi ishtirokchi o'ringa ko'tariladi.
4. “Hammasini tasdiqlash va e'lon qilish” (§8.5) → sovrinlar, `LEADERBOARD_WIN` bayram oynasi va push.

### 8.2. `GET /admin/leaderboard-periods`

Query: `status` = `CLOSED` \| `IN_REVIEW` \| `ANNOUNCED` (yo'q — hammasi), `scope`, `period`, `page`, `limit`. Tartib: `closedAt` kamayish.

Uchta holat: **`CLOSED`** — yopilgan, ko'rib chiqish talab qilinmaydi (§8.1); **`IN_REVIEW`** — g'oliblar ko'rilmoqda; **`ANNOUNCED`** — e'lon qilingan va sovrinlar berilgan.

```json
{
  "items": [
    {
      "id": "lp-2026-09",
      "scope": "GLOBAL",
      "period": "MONTH",
      "periodKey": "2026-09",
      "startsAt": "2026-09-01T03:00:00+05:00",
      "endsAt": "2026-10-01T03:00:00+05:00",
      "closedAt": "2026-10-01T03:00:00+05:00",
      "status": "IN_REVIEW",
      "participants": 18400,
      "tiers": [
        { "rankFrom": 1, "rankTo": 1, "kind": "GOLD", "title": { "uz": "1 yillik Gold obuna" }, "subtitle": { "uz": "+ imzoli kitoblar to'plami (uyga yetkazib beriladi)" },
          "rewards": [ { "type": "SUBSCRIPTION_GRANT", "tier": "GOLD", "days": 365 }, { "type": "PHYSICAL_ITEM", "title": { "uz": "Imzoli kitoblar to'plami" }, "quantity": 1, "requiresAddress": true } ] }
      ],
      "counts": { "candidates": 10, "pending": 9, "approved": 1, "rejected": 0, "flaggedPending": 3 },
      "reviewDeadline": "2026-10-04T03:00:00+05:00",
      "announcedAt": null,
      "announcedBy": null
    }
  ],
  "meta": { "total": 3, "page": 1, "limit": 10, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```

- `tiers` — davr yopilgandagi nusxa (§5.4), sarlavhalar render qilingan.
- `counts` — **ko'rinadigan** nomzodlar bo'yicha (§8.3); `flaggedPending` — signal bor va hali `PENDING`. `announcedBy` — `{ id, fullName }` yoki `null` (avtomatik e'lon, §8.5 — "tizim").
- **`title` yuborilmaydi** (2026-11-15): davr nomini panel `scope + period + periodKey` dan tuzadi. Serverda tuzilsa, u faqat bir tilda bo'lar yoki i18n obyekt talab qilardi, panelda esa tarjima allaqachon bor. `periodKey` formati qat'iy va shu uchun yetarli: `WEEK` → `2026-W42` (ISO hafta), `MONTH` → `2026-10`, `YEAR` → `2026`.

### 8.3. `GET /admin/leaderboard-periods/:id/winners`

Query: `status` = `PENDING` \| `APPROVED` \| `REJECTED`, `flagged=true` (faqat signallilar), `page`, `limit`. Tartib: `snapshotRank` o'sish.

```json
{
  "items": [
    {
      "id": "wc-lp-2026-09-2",
      "periodId": "lp-2026-09",
      "rank": 2,
      "snapshotRank": 2,
      "user": {
        "id": "u-1007", "fullName": "Malika Yusupova", "displayName": "Malika Y.", "phone": "+998901234567",
        "avatarUrl": null, "regionCode": "UZ-BU", "regionName": "Buxoro",
        "registeredAt": "2026-09-25T08:12:00Z"
      },
      "points": 3870,
      "minutes": 3173,
      "activeDays": 27,
      "sessions": 96,
      "devices": 4,
      "accountAgeDays": 6,
      "flags": [
        { "code": "MULTI_ACCOUNT_DEVICE", "label": "Bir qurilmada ko'p akkaunt", "severity": "HIGH", "kind": "SIGNAL" },
        { "code": "BACKGROUND", "label": "Kitob fonda qolgan", "severity": "LOW", "kind": "REASON" }
      ],
      "tier": { "rankFrom": 2, "rankTo": 2, "kind": "GOLD", "title": { "uz": "3 oylik Gold obuna" } },
      "status": "PENDING",
      "reason": null,
      "decidedBy": null,
      "decidedAt": null
    }
  ],
  "meta": { "total": 10, "page": 1, "limit": 20, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```

O'rin qoidalari:
- `rank` = snapshot tartibida `REJECTED` larsiz qayta raqamlangan o'rin; `REJECTED` → `rank: null`. Admin rad etsa pastdagilar bir o'ringa ko'tariladi.
- Ro'yxat = `rank ≤ maxPrizeRank` bo'lgan nomzodlar + rad etilganlar (`maxPrizeRank` — eng katta `rankTo` / `topN`). Rad etilgandan keyin yangi nomzod (masalan 11-o'rindagi) ro'yxatga **qo'shiladi** — backend snapshotdan zaxira olib turadi.
- `tier` — `rank` ga mos asosiy o'rin (oddiy oraliq, bo'lmasa `topN`). `topN` o'rinlar e'londa qo'shimcha qo'llanadi (§5.2).
- `APPROVED` qarori o'rin o'zgarsa ham saqlanadi (tasdiq — shaxsning halolligi; sovrin e'lon paytidagi `rank` bo'yicha).
- `decidedBy` — qarorni qabul qilgan operator: `{ id, fullName }` yoki `null` (hali qaror yo'q, yoki avtomatik tasdiq §8.5). Ishdan ketgan admin ham ko'rinadi.
- `flags[]` da `kind` bor: `SIGNAL` — shubha belgisi, `REASON` — vaqt kesilishining hisob sababi (`moderation.md` §3.7). **Izoh majburiyligi va e'lon blokirovkasi faqat `SIGNAL` ga tegishli bo'lishi kerak** — hozir server ikkisini ajratmaydi (§12).
- Faollik maydonlari — **shu davr** bo'yicha (`activeDays` — valid faollik kunlari, `sessions` — qabul qilingan sessiyalar, `devices` — davrda ishlatilgan qurilmalar); `accountAgeDays` — davr yopilgan paytdagi akkaunt yoshi (kun). Panel < 14 kun va > 3 qurilmani ajratib ko'rsatadi.

### 8.4. Qarorlar (faqat `IN_REVIEW` davrda)

| Endpoint | Body | Shart | Natija |
|---|---|---|---|
| `POST /admin/leaderboard-winners/:id/approve` | `{ "note"?: string }` | `PENDING`; **signal bo'lsa `note` majburiy** (≥ 5 belgi) | `APPROVED`, `reason = note` |
| `POST /admin/leaderboard-winners/:id/reject` | `{ "reason": string }` | `PENDING`; `reason` majburiy (≥ 5) | `REJECTED`, o'rinlar qayta hisoblanadi |
| `POST /admin/leaderboard-winners/:id/reset` | `{ "reason": string }` | `APPROVED` \| `REJECTED`; `reason` majburiy | yana `PENDING` (`reason`, `decidedBy` tozalanadi; rad etilgan bo'lsa o'rinlar qayta hisoblanadi) |

Javob: yangilangan `WinnerCandidate`. Xatolar (`400` + `message`): davr e'lon qilingan, holat mos emas, sabab/izoh yo'q. Har biri audit (§13). Foydalanuvchiga xabar yuborilmaydi; butunlay chetlatish — `PUT /admin/users/:id/leaderboard-ban` (`moderation.md` §2.4).

### 8.5. `POST /admin/leaderboard-periods/:id/announce`

Body: `{ "approvePending": true }`. Javob: `{ "approvedNow": 8, "awardsCreated": 10, "notified": 10 }`.

Tekshiruv (`400` + `message`): davr `IN_REVIEW` emas (“allaqachon e'lon qilingan”); ko'rinadigan nomzodlar orasida **signalli `PENDING`** bor (avval alohida qaror kerak); e'lon qilinadigan g'olib yo'q.

Effektlar (bitta tranzaksiya, idempotent — ikkinchi chaqiruv `400`):
1. Qolgan `PENDING` (signalsiz) → `APPROVED` (`decidedBy` = e'lon qilgan admin).
2. Har `APPROVED` va `rank ≤ maxPrizeRank` g'olibga `leaderboard_awards` (`status: PENDING_CLAIM`, sovrinlar — asosiy o'rin + mos `topN` o'rinlar nusxasi).
3. `BADGE`, `PROFILE_FRAME`, `ACORN_BONUS` — darhol beriladi (BACKEND_API §3.15 p.6). `SUBSCRIPTION_GRANT`, `PROMO_CODE` — foydalanuvchi “Sovg'ani olish” bosganda; berishda xato bo'lsa §9 navbatiga `kind: DIGITAL, status: FAILED` yozuvi.
4. `PHYSICAL_ITEM` (va jismoniy `REWARD_REF`) — §9 navbatiga `source: PRIZE, status: PENDING_CLAIM` yozuvi (operator darhol ko'radi; `claimDeadline` — Tavsiya 30 kun).
5. `LEADERBOARD_WIN` celebration (matnlar — `celebrations.events.LEADERBOARD_WIN`, `gamification-core.md` §9) va push `ACHIEVEMENT` (“Oy g'olibi — siz!”).
6. Davr → `ANNOUNCED`, `announcedAt`, `announcedBy`. Audit `LEADERBOARD_ANNOUNCE` (`after`: g'oliblar ro'yxati).

### 8.6. Muddat eslatmasi (Tavsiya)

`IN_REVIEW` va `now > closedAt + reviewDeadlineDays` → kuniga bir marta adminlarga eslatma (panelda `reviewDeadline` qizil “Muddati o'tgan” bo'lib ko'rinadi). Yillik davr 1-yanvar 03:00 da yopiladi — “G'oliblar 1-yanvarda e'lon qilinadi” matni uchun e'lonni shu kuni qilish kerak.

---

## 9. Yetkazib berish navbati (§2.15.3)

Reyting sovrinlari (`source: PRIZE`) va “Sovg'alar yo'li” (`source: ROAD`) jismoniy sovg'alari + avtomatik berilmay qolgan raqamli sovg'alar. Faqat O'zbekiston; ombor hisobi yo'q (faqat `quantity`).

### 9.1. Obyekt

```json
{
  "id": "ff-3",
  "kind": "PHYSICAL",
  "source": "ROAD",
  "sourceLabel": "Sovg'alar yo'li · 5 000 yong'oq",
  "user": { "id": "u-1004", "fullName": "Bekzod Rahimov", "phone": "+998901234567" },
  "item": { "title": { "uz": "Falaq Nashr bosma kitobi" }, "quantity": 1, "rewardType": "PHYSICAL_ITEM", "requiresAddress": true },
  "status": "PENDING_FULFILLMENT",
  "shipping": {
    "fullName": "Bekzod Rahimov", "phone": "+998901234567",
    "regionCode": "UZ-SA", "regionName": "Samarqand",
    "district": "Samarqand shahri", "address": "Registon ko'chasi, 12-uy", "comment": "Kitob: «Binafsha shu'lasi 1»"
  },
  "trackingNumber": null,
  "carrier": null,
  "operatorNote": null,
  "failureReason": null,
  "claimDeadline": null,
  "history": [
    { "status": "PENDING_CLAIM", "at": "2026-10-14T09:00:00Z", "by": null, "note": "5 000 yong'oqqa yetdi" },
    { "status": "PENDING_FULFILLMENT", "at": "2026-10-15T11:20:00Z", "by": null, "note": "Foydalanuvchi manzil kiritdi" }
  ],
  "createdAt": "2026-10-14T09:00:00Z",
  "updatedAt": "2026-10-15T11:20:00Z"
}
```

- `sourceLabel` — tayyor qisqa matn (`"Global · Oy · 2026-09 · 1-o'rin"`, `"Sovg'alar yo'li · 5 000 yong'oq"`).
- `shipping.region` — viloyat nomi (14 ta: Toshkent shahri, Toshkent viloyati, Qoraqalpog'iston Respublikasi, Andijon, Buxoro, Farg'ona, Jizzax, Xorazm, Namangan, Navoiy, Qashqadaryo, Samarqand, Sirdaryo, Surxondaryo). `phone` — `+998XXXXXXXXX`. `requiresAddress: false` bo'lsa `region`/`address` bo'sh satr bo'lishi mumkin.
- `history[].by` — admin `{ id, fullName }`; `null` — foydalanuvchi yoki tizim.

### 9.2. Holatlar va o'tishlar

| Hozirgi | Keyingi | Kim / qanday | Shart |
|---|---|---|---|
| `PENDING_CLAIM` | `PENDING_FULFILLMENT` | foydalanuvchi (`POST /me/leaderboard-awards/:id/claim`, `/me/rewards/...`) yoki operator (§9.4, `shipping` bilan) | `shipping` to'liq (`requiresAddress` → `region` + `address` majburiy; `fullName`, `phone` doim) |
| `PENDING_CLAIM` | `CANCELLED` | operator | `reason` majburiy (masalan muddatida manzil kiritilmadi) |
| `PENDING_FULFILLMENT` | `SHIPPED` | operator | `trackingNumber`, `carrier` ixtiyoriy |
| `PENDING_FULFILLMENT` | `DELIVERED` | operator | qo'lda topshirildi / tadbir o'tdi (`requiresAddress: false`) |
| `PENDING_FULFILLMENT` | `CANCELLED` | operator | `reason` majburiy |
| `SHIPPED` | `DELIVERED` | operator | — |
| `SHIPPED` | `CANCELLED` | operator | `reason` majburiy (yo'qoldi / qaytdi) |
| `FAILED` | `DELIVERED` | `POST …/retry` | raqamli sovg'a qayta berildi |
| `FAILED` | `CANCELLED` | operator | `reason` majburiy |

`DELIVERED`, `CANCELLED` — yakuniy. Boshqa o'tish → `400` (“X → Y o'tishi mumkin emas”). Har o'tish `history` ga yoziladi va audit (`FULFILLMENT_STATUS`). Foydalanuvchi ilovada holatni ko'radi (`GET /me/rewards`, awards); **Tavsiya:** `SHIPPED` da push (“Sovg'angiz yo'lda”, kuzatuv raqami bilan).

### 9.3. `GET /admin/fulfillments`

Query: `status` — vergul bilan bir nechta (`PENDING_FULFILLMENT,FAILED` — panelning “Navbat” filtri), `source` = `PRIZE` \| `ROAD`, `kind` = `PHYSICAL` \| `DIGITAL` (ixtiyoriy), `search` (foydalanuvchi ismi/telefoni, `shipping.phone`, `trackingNumber`, sovg'a nomi), `page`, `limit`. Tartib: `createdAt` o'sish (**FIFO** — eng eski birinchi).

### 9.4. `POST /admin/fulfillments/:id/status`

```json
{ "status": "SHIPPED", "trackingNumber": "UZP-4471-2290", "carrier": "O'zbekiston pochtasi", "note": "Ixtiyoriy izoh" }
{ "status": "CANCELLED", "reason": "Foydalanuvchi muddatida manzil kiritmadi" }
{ "status": "PENDING_FULFILLMENT", "note": "Manzil operator tomonidan kiritildi",
  "shipping": { "fullName": "…", "phone": "+998901234567", "regionCode": "UZ-SA",
    "regionName": "Samarqand", "district": null, "address": "…", "comment": null } }
{ "status": "DELIVERED" }
```

Javob: yangilangan `Fulfillment`. `note` / `reason` → `history[].note`.

### 9.5. `PATCH /admin/fulfillments/:id`

`{ "shipping"?: ShippingInfo, "operatorNote"?: string | null, "trackingNumber"?: string | null, "carrier"?: string | null }` — holat o'zgarmaydi. `shipping` faqat `PENDING_CLAIM` / `PENDING_FULFILLMENT` / `SHIPPED` da (validatsiya §9.2 dagi kabi). `operatorNote` — faqat adminlar ko'radi. Audit `FULFILLMENT_UPDATE` (`before`/`after`).

### 9.6. `POST /admin/fulfillments/:id/retry`

Faqat `kind: DIGITAL, status: FAILED`. Backend sovg'ani (obuna, promokod, …) qayta beradi → `DELIVERED`, `failureReason: null`; yana xato → `FAILED` + yangi `failureReason` (javob `200`, admin holatni ko'radi). Audit `FULFILLMENT_RETRY`.

---

## 10. Takliflar moderatsiyasi (§2.16)

### 10.1. `GET /admin/invites`

Query: `status` = `JOINED` \| `QUALIFIED` \| `REWARDED` \| `REJECTED`, `flagged=true`, `search` (kod, taklif qiluvchi/qilingan ismi va telefoni), `page`, `limit`. Tartib: `createdAt` kamayish.

```json
{
  "items": [
    {
      "id": "inv-7",
      "code": "SHAK7",
      "inviter": { "id": "u-1012", "fullName": "Aziz Mirzayev", "phone": "+998901234567" },
      "invitee": { "id": "u-1027", "fullName": "Muxlisa Haydarova", "phone": "+998931234567", "registeredAt": "2026-09-28T10:00:00Z" },
      "status": "REWARDED",
      "inviteeMinutes": 10,
      "rewardAcorns": 50,
      "flags": [
        { "code": "BURST_SIGNUPS", "label": "1 soatda 6 ta taklif", "severity": "MEDIUM" },
        { "code": "SAME_DEVICE", "label": "Taklif qiluvchi bilan bir qurilma", "severity": "HIGH" }
      ],
      "reason": null,
      "createdAt": "2026-09-28T10:00:00Z",
      "qualifiedAt": "2026-10-05T09:00:00Z",
      "rewardedAt": "2026-10-05T09:00:00Z",
      "rejectedAt": null
    }
  ],
  "meta": { "total": 1, "page": 1, "limit": 20, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
}
```

`inviteeMinutes` — do'stning jami valid daqiqasi; `rewardAcorns` — berilgan (yoki berilib, keyin qaytarilgan) miqdor, `null` — berilmagan.

### 10.2. `POST /admin/invites/:id/reject`

Body: `{ "reason": "O'z-o'zini taklif qilish" }` (majburiy, ≥ 5 belgi). Holat `JOINED` \| `QUALIFIED` \| `REWARDED` → `REJECTED` (`REJECTED` → `400`).

- `REWARDED` bo'lsa **teskari ledger yozuvi**: taklif qiluvchidan `-rewardAcorns` (va do'stdan `-inviteeBonusAcorns`, agar berilgan bo'lsa); `ruleCode: INVITE`, `refType: INVITE`, `refId: inviteId`, `adminId`, `reason`, `idempotencyKey = INVITE_REVERSAL:{inviteId}`, `countsForLeaderboard: false`. Balans 0 dan pastga tushmaydi (`moderation.md` §3 dagi kabi).
- `JOINED` / `QUALIFIED` — keyinchalik ham mukofot berilmaydi.
- Do'stlik o'zgarmaydi; rad etilgan taklif oylik limitga kirmaydi.
- Audit `INVITE_REJECT` (`before`/`after` holat, `reason`, qaytarilgan miqdor). Javob: yangilangan `InviteRow`.

---

## 11. Yil yakuni: qayta hisoblash (§2.13 `recomputeNow`)

### 11.1. `GET /admin/wrapped/status?year=2026`

```json
{
  "year": 2026,
  "state": "IDLE",
  "lastRunAt": "2026-12-19T22:00:00Z",
  "lastRunBy": "Alibek",
  "computedUsers": 18400,
  "eligibleUsers": 12950,
  "error": null
}
```

`state`: `IDLE` \| `QUEUED` \| `RUNNING` \| `FAILED`. `lastRunBy` — admin ismi, cron bo'lsa `null`. `eligibleUsers` — `minActivityMinutes` dan o'tganlar (Wrapped'ni ko'radiganlar). Hech hisoblanmagan bo'lsa `lastRunAt`, `computedUsers`, `eligibleUsers` — `null` (`200`, 404 emas). Panel `QUEUED`/`RUNNING` da har 3 soniyada so'raydi.

### 11.2. `POST /admin/wrapped/recompute`

Body: `{ "year": 2026 }` → javob: yangi holat (`state: QUEUED`). Allaqachon `QUEUED`/`RUNNING` → `400` (“Hisoblash allaqachon ketmoqda”). Saqlangan `wrapped` sozlamasi ishlatiladi. Audit `WRAPPED_RECOMPUTE` (sabab shart emas).

---

## 12. Signallar (`flags[]`)

Format — obyekt: `{ "code": "ROUND_THE_CLOCK", "label": "24/7 faollik", "severity": "LOW" | "MEDIUM" | "HIGH", "kind": "SIGNAL" | "REASON" }`. To'rtta maydon ham **doim** keladi; `label` — katalogdagi qat'iy nom (tafsilotli, raqamli matn emas), `kind` — yozuv turi (`moderation.md` §3.7).

| Kod | Panel nomi | Daraja | `kind` | Qayerda |
|---|---|---|---|---|
| `TOO_LONG`, `ROUND_THE_CLOCK`, `FLAT_INTERVALS`, `MULTI_ACCOUNT_DEVICE`, `CONCURRENT_DEVICES`, `DAILY_CAP`, `FUTURE_TIME`, `HIGH_PLAYBACK_RATE` | `moderation.md` §3.7.1 | `ROUND_THE_CLOCK`, `MULTI_ACCOUNT_DEVICE` — HIGH; `DAILY_CAP`, `HIGH_PLAYBACK_RATE` — LOW; qolgani — MEDIUM | `SIGNAL` | §7, §8 — **hali yozilmagan**, server qaytarmaydi |
| `EMPTY_INTERVAL`, `ALREADY_COUNTED`, `PARTIAL_OVERLAP`, `BACKGROUND`, `NO_PAGE_TURNS`, `FAST_PAGE_TURNS`, `OUTSIDE_PAGE_TURN_WINDOW`, `NOT_PLAYING`, `PLAYBACK_TOO_FAST`, `CLAMPED_TO_INTERVAL` | `moderation.md` §3.7.2 | LOW | `REASON` | §7, §8 — amalda `flags[]` da **faqat shular** keladi |
| `SAME_DEVICE` | Taklif qiluvchi bilan bir qurilma | HIGH | `SIGNAL` | §10 |
| `MONTHLY_CAP` | Oylik limitdan oshgan | LOW | `SIGNAL` | §10 |
| `BURST_SIGNUPS` | Qisqa vaqtda ko'p taklif | MEDIUM | `SIGNAL` | §10 (Tavsiya: 1 soatda ≥ 5) |

Noma'lum kod ham ko'rsatiladi (xom kod, MEDIUM, `SIGNAL`).

**`NEW_ACCOUNT`** (akkaunt yoshi < 14 kun) ro'yxatdan olib tashlandi (2026-11-15): u faqat **Tavsiya** edi va hech qachon yozilmagan — server bu kodni qaytarmaydi. Akkaunt yoshi `winners[].accountAgeDays` da keladi, panel 14 kundan kichikni o'zi ajratib ko'rsatadi (§8.3).

G'olib uchun **har qanday** bayroq bo'lsa tasdiqlashda izoh majburiy va e'lon bloklanadi (§8.4–8.5). Bu `kind` ni hisobga olmaydi, ya'ni `BACKGROUND` kabi oddiy sabab ham izoh talab qiladi. Signal qoidalari hali yozilmagani uchun amalda **faqat shunday** bo'ladi: prodda o'qish sessiyasi bo'lgan 13 foydalanuvchidan 10 tasi sabab-bayroq ko'tarib turibdi, ya'ni sovrinlar ishga tushsa e'lon har bir nomzodga qo'lda izoh yozilmaguncha bloklanadi. Ajratish rejada (`moderation.md` §3.7).

---

## 13. Audit (ADMIN_PANEL §1.4, §2.32)

| Amal (`action`) | `entityType` / `entityId` | `reason` | `before` → `after` |
|---|---|---|---|
| `UPDATE` (yangi kalitda `CREATE`) | `SETTING` / `yearlyChallenge` \| `wrapped` \| `leaderboards` \| `prizes` \| `referral` | — | butun `value` (barcha settings kalitlari uchun bir xil — `moderation.md` §6.2) |
| `LEADERBOARD_WINNER_APPROVE` | `LEADERBOARD_WINNER` / id | signal bo'lsa **majburiy** (`note`) | `status` |
| `LEADERBOARD_WINNER_REJECT` | `LEADERBOARD_WINNER` / id | **majburiy** | `status`, `rank` |
| `LEADERBOARD_WINNER_RESET` | `LEADERBOARD_WINNER` / id | **majburiy** | `status` |
| `LEADERBOARD_ANNOUNCE` | `LEADERBOARD_PERIOD` / id | — | `status`, g'oliblar va sovrinlar |
| `FULFILLMENT_STATUS` | `FULFILLMENT` / id | `CANCELLED` da **majburiy** | `status`, `trackingNumber`, `shipping` |
| `FULFILLMENT_UPDATE` | `FULFILLMENT` / id | — | o'zgargan maydonlar |
| `FULFILLMENT_RETRY` | `FULFILLMENT` / id | — | `status`, `failureReason` |
| `INVITE_REJECT` | `INVITE` / id | **majburiy** (balansga ta'sir) | `status`, qaytarilgan yong'oq |
| `WRAPPED_RECOMPUTE` | `WRAPPED` / year | — | `state` |

---

## 14. Qarorlar va ochiq savollar

1. **Taklif mukofoti — yagona manba `earnRules.INVITE`** (`amount`, `params.inviteeMinMinutes`, `params.monthlyCap`, `isActive`), `gamification-core.md` §2 bilan bir xil. `referral` da faqat `inviteeBonusAcorns`, `sameDeviceBlocks`, havola va matnlar.
2. `weekStartsOn`, `resetTime` — har tur uchun emas, **umumiy** (barcha davrlar bir chegarada almashadi, Q5).
3. Sovrinlar — har `scope+period` uchun **bitta shablon**, har davrga avtomatik (qaror §4.3). Bitta kelajak oy uchun alohida sovrin (override) v2 da yo'q — admin o'sha oy boshlanganda shablonni o'zgartiradi.
4. ADMIN_PANEL §2.15.1 dagi `announceAt` o'rniga: e'lon — admin “E'lon qilish” bosganda (`requiresReview`) yoki davr yopilishi bilan (avtomatik); `reviewDeadlineDays` — eslatma muddati.
5. `topN` o'rinlar **kumulyativ** (oddiy oraliq sovrinlariga qo'shimcha). Oddiy oraliqlar kesishmaydi.
6. Qo'shimchalar: `nextTarget.mode = NONE`, `rowSubtitleMode = AUTO` (§4.1 qoidasi — Tavsiya), Wrapped `texts` — 4 ta shablon (sarlavha, ustki satr, “eng faol”, ulashish), `referral.bannerTitle` / `bannerHint` (ilovadagi hard-code “10 daqiqa” o'rniga).
7. Jismoniy reyting sovrinlari navbatga e'lon paytida `PENDING_CLAIM` bilan tushadi (operator kim manzil kiritmaganini ko'radi va telefon orqali o'zi kiritishi mumkin).
8. FRIENDS reytingi uchun admin ko'rib chiqishi yo'q (nisbiy, ko'p guruh) — faqat avtomatik nishon (§5.4), **`autoAward` sharti bilan** (D8: `minParticipants` 3, `minPoints` 50 — Tavsiya, admin o'zgartiradi).
10. Ilova API'sida (`app-config.leaderboards.tabs`, `GET /leaderboards?scope=&period=`) `scope`/`period` — **kichik harf** (`friends`, `week`); sozlama hujjatlari va `/admin/...` javoblarida — katta harf (`FRIENDS`, `WEEK`). Backend proyeksiyada o'giradi.
9. Admin panel rollarni (`fulfillment`, `moderator`) hozir ajratmaydi — backend rol tekshiruvini qo'shsa panel `403` ni “topilmadi” deb ko'rsatadi.
