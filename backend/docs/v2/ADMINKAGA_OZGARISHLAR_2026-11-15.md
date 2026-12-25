# Admin panel jamoasiga — 2026-11-15 dagi backend o'zgarishlari

> Staging: https://<STAGING_DOMEN> · API: `/api/v1` · commit `06e9e69`
>
> 2026-11-15 dagi hisobotingizdagi **9 savolga javob** va shu bo'yicha
> kiritilgan o'zgarishlar. Prod va staging ikkisi ham shu commitda.
>
> Oldingi topshiriq: `ADMINKAGA_OZGARISHLAR.md` (2026-11-05).

---

## 0. Panelda nima qilish kerak — qisqa ro'yxat

| # | Nima | Majburiymi |
|---|---|---|
| 1 | `flags` va `topFlags` ni `flag.label` orqali chizish (endi obyekt) | **Ha** — aks holda `[object Object]` chiqadi |
| 2 | `reviewedBy`, `decidedBy`, `announcedBy` ni `.fullName` orqali o'qish | **Ha** — endi obyekt |
| 3 | Anti-cheat navbatini `kind` bo'yicha filtrlash | Tavsiya — navbat shovqinini kamaytiradi |
| 4 | `GET /admin/subscription-plans/:id/v2` chaqiruvini olib tashlash | **Ha** — bunday yo'l yo'q |
| 5 | Davr nomini `scope + period + periodKey` dan tuzish | Ha — `title` yuborilmaydi |
| 6 | `yearlyChallenge.startsAt` / `endsAt` maydonlarini formadan olib tashlash | Ha — server o'qimaydi |

---

## 1. Shakl o'zgarishi — `flags` va `topFlags`

**Buzuvchi o'zgarish.** Ilgari xom kod satrlari massivi kelardi:

```json
"flags": ["BACKGROUND", "NO_PAGE_TURNS"]
```

Endi g'olib (`social.md` §8.3) va taklif (`§10`) ro'yxatlari bilan **bir xil**
obyekt keladi:

```json
"flags": [
  { "code": "BACKGROUND", "label": "Kitob fonda qolgan", "severity": "LOW", "kind": "REASON" }
]
```

Tegadigan joylar:

| Endpoint | Maydon |
|---|---|
| `GET /admin/activity/sessions` (§3.1) | `flags` |
| `GET /admin/activity/sessions/:id` (§3.2) | `flags` |
| `GET /admin/anti-cheat/users` (§3.5) | `topFlags` |

Sababi: siz aytgan "label maydoniga kodning o'zi qaytyapti" muammosi aynan
shu yerdan edi — g'olib ro'yxati obyekt qaytarardi, sessiya ro'yxati esa
xom satr, ya'ni bir xil ma'lumot ikki xil shaklda kelardi.

To'rtta maydon **doim** keladi: `code`, `label`, `severity`, `kind`.

---

## 2. "Amalni kim qilgani" — obyekt bo'ldi

| Maydon | Qayerda | Ilgari | Endi |
|---|---|---|---|
| `reviewedBy` | anti-cheat sessiyasi (§3.1, §3.2) | `"a7f3…"` | `{ id, fullName }` |
| `decidedBy` | reyting g'olibi (`social.md` §8.3) | `"a7f3…"` | `{ id, fullName }` |
| `announcedBy` | davr (`social.md` §8.2) | `"a7f3…"` | `{ id, fullName }` |

`watch.by` va `bannedBy` allaqachon shu shaklda edi — ularda o'zgarish yo'q.
Agar ularda hamon ID satri ko'rsangiz, xom JSON va endpoint nomini
yuboring: kodda ikkisini ham `{ id, fullName }` quradigan bitta joy bor.

**Qoidalar:**

- `null` — qaror hali chiqmagan, yoki amal **avtomatik** bajarilgan
  (`social.md` §8.5 dagi avtomatik e'lon). Panelda "tizim" deb ko'rsatsa
  bo'ladi.
- Ishdan ketgan (yumshoq o'chirilgan) admin ham ko'rinadi — qaror egasiz
  qolmasligi kerak.
- Admin qatori umuman topilmasa `{ id, fullName: null }` keladi, `null`
  **emas**: haqiqiy operatorning qarori "tizim qildi" bo'lib ko'rinmasligi
  uchun. Ya'ni `fullName` bo'sh bo'lsa panel ID ko'rsatsin.

---

## 3. Bayroq kodlari — ikki xil, aralashtirmaslik kerak

`flags[]` da **ikki turdagi** yozuv bor va `kind` aynan shu farqni aytadi.

### 3.1. `kind: "REASON"` — hisob-kitob sabablari

"Vaqt nega kamaydi" degan izoh. Hech kimni ayblamaydi, operator qarori
talab qilmaydi. Hammasi `severity: "LOW"`.

| Kod | `label` |
|---|---|
| `EMPTY_INTERVAL` | Bo'sh oraliq |
| `ALREADY_COUNTED` | Bu vaqt allaqachon hisoblangan |
| `PARTIAL_OVERLAP` | Oraliqning bir qismi takrorlangan |
| `BACKGROUND` | Kitob fonda qolgan |
| `NO_PAGE_TURNS` | Varaqlash yo'q |
| `FAST_PAGE_TURNS` | Tez varaqlangan sahifalar tashlandi |
| `OUTSIDE_PAGE_TURN_WINDOW` | Varaqlash oynasidan tashqarida |
| `NOT_PLAYING` | Audio ijro etilmagan |
| `PLAYBACK_TOO_FAST` | Ijro tezligi chegaradan yuqori |
| `CLAMPED_TO_INTERVAL` | Da'vo qilingan vaqt oraliqqa qisqartirildi |

Siz uchratgan beshta kod (`NO_PAGE_TURNS`, `PARTIAL_OVERLAP`,
`BACKGROUND`, `ALREADY_COUNTED`, `CLAMPED_TO_INTERVAL`) — hammasi shu
toifadan. Katalogda yo'q edi, shuning uchun `label` da kodning o'zi
qaytardi. Endi nomlari bor.

### 3.2. `kind: "SIGNAL"` — shubha belgilari

| Kod | `label` | `severity` |
|---|---|---|
| `ROUND_THE_CLOCK` | 24/7 faollik | HIGH |
| `MULTI_ACCOUNT_DEVICE` | Bir qurilmada ko'p akkaunt | HIGH |
| `TOO_LONG` | Juda uzun sessiya | MEDIUM |
| `FLAT_INTERVALS` | Juda tekis intervallar | MEDIUM |
| `CONCURRENT_DEVICES` | Bir vaqtda bir nechta qurilma | MEDIUM |
| `FUTURE_TIME` | Kelajak vaqt | MEDIUM |
| `DAILY_CAP` | Kunlik limitdan oshdi | LOW |
| `HIGH_PLAYBACK_RATE` | Yuqori tezlik | LOW |
| `SAME_DEVICE` | Taklif qiluvchi bilan bir qurilma | HIGH |
| `MONTHLY_CAP` | Oylik limitdan oshgan | LOW |
| `BURST_SIGNUPS` | Qisqa vaqtda ko'p taklif | MEDIUM |

> **Bajarildi 2026-11-17.** O'qish sessiyasiga tegishli to'qqizta qoida
> ham yozildi, ya'ni anti-cheat sahifasi endi haqiqiy shubha signalini
> ko'rsatadi. Jadvalga yana ikkita kod qo'shildi:
> `FAST_PAGE_TURN_SHARE` (`MEDIUM`, "sahifalarning ko'pi juda tez
> varaqlangan"), `OFFLINE_BACKFILL` (`MEDIUM`, "oflayn navbat orqadagi
> vaqtni yozdi") va `UNKNOWN_DEVICE` (`MEDIUM`, "ro'yxatdan o'tmagan
> qurilma").
>
> **Panel uchun ikki muhim o'zgarish:**
>
> 1. Operator navbatini (`reviewStatus: OPEN`) endi **faqat signal**
>    ochadi. Ilgari har qanday bayroq ochardi, shuning uchun navbat
>    deyarli butunlay §3.1 dagi sabablardan iborat edi (prodda 51 ta
>    `OPEN` ishning birortasida ham signal yo'q edi). Eski qatorlar
>    migratsiya bilan yopildi — operator qaror qilganlari tegilmadi.
> 2. Reyting g'olibi va davr e'loni ham faqat signal tufayli
>    bloklanadi (`social.md` §8.4–8.5).
>
> Chegaralar `antiCheat.autoFlagRules` da, `null` qoidani o'chiradi.
> Semantika — `moderation.md` §3.7.1 (ayniqsa `FLAT_INTERVALS`:
> heartbeat oraliqlari tabiatan tekis bo'lgani uchun o'lchov kundagi
> **sessiya uzunliklari** bo'yicha olinadi).
>
> Oxirgi uchtasi (`SAME_DEVICE`, `MONTHLY_CAP`, `BURST_SIGNUPS`) —
> **takliflar** yo'lida, ular avvaldan yozilgan.

### 3.3. Noma'lum kod

Katalogda yo'q kod ham ko'rsatiladi: `label` = kodning o'zi,
`severity: "MEDIUM"`, `kind: "SIGNAL"`. `SIGNAL` ataylab — yangi qoida
qo'shilib katalogga yozilmasa, u "sabab" bo'lib jimgina e'tiborsiz
qolmasligi kerak. Panel buzilmaydi.

### 3.4. Navbat haqida ogohlantirish

Server hozir `SIGNAL` va `REASON` ni **ajratmaydi**: har qanday bayroq
sessiyani `reviewStatus: "OPEN"` ga qo'yadi. Signal qoidalari yozilmagani
uchun amalda butun navbat sabablardan iborat bo'ladi — prodda 51 ta `OPEN`
ishning birortasida haqiqiy signal yo'q edi.

Shuning uchun navbatni `kind === "SIGNAL"` bo'yicha filtrlash tugmasi
qo'ying. Serverda ajratish alohida ish sifatida rejada.

Ikkinchi oqibati g'oliblar tomonida: tasdiqlashda izoh majburiyligi va
davr e'loni blokirovkasi `flags` bo'sh emasligiga tayanadi, ya'ni oddiy
sabab ham g'olibni "signalli" qiladi. Reyting sovrinlari ishga tushganda
buni hisobga oling.

---

## 4. Qolgan savollarga javob

### 4.1. Foydalanuvchi kartasi — `leaderboardRanks` va `antiCheat`

> **Bajarildi 2026-11-17.** Beshtasi ham kartada bor; qo'shimchasiga
> `badges[].isHidden` ham qaytadi. Shakl — `moderation.md` §2.1.

Ilgari hujjatda bor (`moderation.md` §2.1), serverda esa yo'q edi:

- `leaderboardRanks` — **yoqilgan** turlar bo'yicha joriy davrdagi o'rin
  (`scope` × `period`, ≤ 6 yozuv). Tartib ilovadagi `GET /leaderboard`
  bilan bir xil yo'ldan hisoblanadi, ya'ni operator foydalanuvchi
  ko'rayotgan o'rinni ko'radi. Chetlatilgan yoki `HIDDEN` odamda
  `rank: null`, `points` esa qoladi.
- `antiCheat` — `{ openCases, confirmedCases }`; `DISMISSED` sanalmaydi.
- `badges[].source` — `RULE` / `ADMIN` / `PRIZE` / `null` (yopiq).
  `ADMIN` da yong'oq avtomatik berilmagan (§2.7), panel shu farqni
  ko'rsatishi mumkin.
- `badges[].isHidden` — yashirin nishon; `totals.badgesTotal` bilan
  farqni shu tushuntiradi (§4.2).
- `totals.friendsCount`, `totals.rewardsReady` — kutayotgan sovg'a
  muddati o'tgan bo'lsa sanalmaydi (ilovadagi qoida bilan bir xil).

Kesh qo'yilmadi: reyting o'rni ≤ 6 ta yig'ma so'rov va karta kuniga bir
necha marta ochiladi. Kesh ikkinchi haqiqat manbai bo'lib, operator
"eski o'rin"ni ko'rishiga olib kelardi.

### 4.2. Nishonlar 16, `badgesTotal` 12 — bu normal

`badges` massivi **barcha faol** ta'riflarni beradi (operator qo'lda nishon
berishi uchun), `badgesTotal` esa faqat **ko'rinadigan** nishonlarni
sanaydi: `isHidden: true` nishon ochilmaguncha jamiga kirmaydi.

Sababi mahsulotga tegishli: foydalanuvchiga "16 dan 6 tasi" deb
ko'rsatilsa, u topa olmaydigan 4 ta nishonni qidirib yurardi.

Stagingda aniq shunday: 12 ta oddiy + 4 ta yashirin = 16, `badgesTotal`
esa 12. Ya'ni `badges.length > badgesTotal` kutilgan holat.

Arxivlangan (`isActive: false`) nishon esa faqat foydalanuvchida bor bo'lsa
ikkisida ham ko'rinadi.

### 4.3. Reyting davrlari — `CLOSED`

To'g'ri taxmin qildingiz: `CLOSED` = yopilgan, lekin **ko'rib chiqish
talab qilinmaydi**. Sovrin jadvalida `requiresReview: false` bo'lsa (yoki
jadval yo'q) davr shu holatga tushadi.

Standart sozlamada haftalik jadval shunday, shuning uchun amalda:

- `WEEK` davrlari → `CLOSED`
- `MONTH` davrlari → `IN_REVIEW`

`status` filtri uchta qiymatni qabul qiladi: `CLOSED`, `IN_REVIEW`,
`ANNOUNCED`.

### 4.4. Davr `title` — yuborilmaydi, panel o'zi tuzadi

Hujjat misolidan olib tashlandi (u yerda xato turgan edi). Nomni panel
tuzsin: serverda tuzilsa u bitta tilda qolar yoki i18n obyekt talab
qilardi, panelda esa tarjima allaqachon bor.

`periodKey` formati qat'iy va shuning uchun yetarli:

| `period` | `periodKey` |
|---|---|
| `WEEK` | `2026-W42` (ISO hafta) |
| `MONTH` | `2026-10` |
| `YEAR` | `2026` |

### 4.5. Muddat eslatmasi (§8.6) — ishlamaydi

`reviewDeadline` ustuni to'ldiriladi (panel qizil "Muddati o'tgan"
chizishi uchun), lekin **kunlik eslatma yuboradigan ish yozilmagan** —
hujjatda u "Tavsiya" deb belgilangan edi.

Stagingdagi to'rtta oylik davr (`2026-07` … `2026-10`) rostdan muddati
o'tgan holatda turibdi, ya'ni ko'rganingiz to'g'ri. Uchtasida nol
ishtirokchi, bittasida 3 ta — e'lon qilinmagan sovrin yo'q.

### 4.6. Audit jurnali — `entityLabel`

Tuzatildi. `USER` turidagi oltita amaldan faqat nishon berish yorliq
yozardi, qolgan beshtasi bo'sh qoldirardi:

`ACORNS_ADJUST` · `STREAK_SET` · `FREEZE_GRANT` ·
`LEADERBOARD_BAN` / `LEADERBOARD_UNBAN` · `USER_WATCH` / `USER_UNWATCH`

Endi hammasida `entityLabel` bor: ism, ism yo'q bo'lsa telefon, u ham
yo'q bo'lsa ID — bo'sh qolmaydi.

### 4.7. Promokod `status`

Doimiy maydon, javobda **doim** keladi. Bazada saqlanmaydi — har so'rovda
hisoblanadi. Shu tartibda tekshiriladi, birinchi mos kelgani olinadi:

| Qiymat | Sharti |
|---|---|
| `DISABLED` | `isActive = false` |
| `EXPIRED` | `validUntil` o'tgan |
| `EXHAUSTED` | `redemptionsCount >= maxRedemptions` |
| `SCHEDULED` | `validFrom` hali kelmagan |
| `ACTIVE` | qolgan holatda |

Kodni ishlatish ham shu tartibda rad etiladi: `promo.not_active`,
`promo.expired`, `promo.exhausted`, `promo.not_started`.

### 4.8. Tarif v2 — yo'l boshqa

`GET /admin/subscription-plans/:id/v2` **yo'q va rejada ham bo'lmagan** —
`404` to'g'ri javob. Ikkitasi bor:

```
GET /api/v1/admin/subscription-plans/v2        → v2 maydonlari SAQLANGAN tariflar ro'yxati
PUT /api/v1/admin/subscription-plans/:id/v2    → saqlash
```

`GET` da **saqlanmagan tarif ro'yxatda bo'lmaydi** — bu ataylab: panel
ular uchun o'z taxminini taklif sifatida ko'rsatadi (Gold = `formats` da
`AUDIO` bor, muddat `periodDays` dan).

Bitta tarifni alohida olish kerak bo'lsa ayting — qo'shib beramiz.

### 4.9. Bildirishnoma logidagi `yurish BOTH`

Bu `channels` **emas**, shu yurishning yetkazish rejimi. Bitta satrda
ikkisi yonma-yon chiqadi:

```
Admin yuborish (segment LEVEL, channels PUSH_AND_IN_APP, yurish BOTH): 845 foydalanuvchiga yetkazildi
```

| Maydon | Ma'nosi |
|---|---|
| `channels` | `data.push` bo'yicha: `PUSH_AND_IN_APP` yoki `IN_APP_ONLY`. Push haqiqatan yuborilishini **shu** belgilaydi |
| `yurish` | `BOTH` — in-app + push hozir; `IN_APP` — jim soat (in-app darhol, push oraliq tugagach alohida ish bilan); `PUSH` — o'sha kechiktirilgan push yurishi |

Ya'ni `yurish BOTH` = "bu yurishda in-app ham, push ham ketdi".

### 4.10. `yearlyChallenge.startsAt` / `endsAt`

Hujjatlardan butunlay o'chirildi (`ADMIN_PANEL.md`, `social.md`). Ilgari
ular chizilgan qator sifatida "olib tashlandi" izohi bilan turgan edi —
ko'rib bo'lganingizdan keyin olib tashlandi.

Hisob oynasi **har doim kalendar yil**: `{year}-01-01` … `{year}-12-31`.
Sozlanmaydi, panel yuborsa ham e'tiborsiz qoladi.

---

## 5. Hali yo'q yoki ulanmagan

| Nima | Holat |
|---|---|
| O'qish sessiyasi signal qoidalari (`autoFlagRules`, 9 ta) | **bajarildi 2026-11-17** (+ `FAST_PAGE_TURN_SHARE`, `OFFLINE_BACKFILL`; navbatni faqat signal ochadi) — §3.2 |
| `SIGNAL` / `REASON` ni serverda ajratish | rejada — §3.4 |
| Davr muddati eslatmasi (§8.6) | yozilmagan — §4.5 |
| Karta: `leaderboardRanks`, `antiCheat`, `badges[].source`, `totals.friendsCount`, `totals.rewardsReady` | **bajarildi 2026-11-17** (+ `badges[].isHidden`) — §4.1 |
| Sovg'a obunasi tushumga qo'shilib ketishi | **tuzatildi 2026-11-26** — `GET /admin/sales` da `?source=payment` default bo'ldi (sovg'a qatorida `amount: 0`, qiymati `giftValue` da), grafikdagi summa faqat `source = PAYMENT` va sana `createdAt` bo'yicha, qaytarilgan obuna (`CANCELLED`) tushumdan chiqdi. Batafsil: `FRONTEND_REACT.md` → "Trend grafiklari" va "Ro'yxatlar" |
| Statistika endpointlari (§2.18) | shakli hal qilinmagan |
| Viloyat bo'yicha reyting (`REGION_*`) | yo'q |
| Promokod to'lovga ulanishi | adminka ishlaydi, `subscribe`/`purchases` `promoCode` ni qabul qilmaydi |
| Push (FCM) stagingda | ataylab o'chiq — staging prod foydalanuvchilariga xabar yubormasin |

---

## 6. Ma'lumotnoma

| Hujjat | Nima bor |
|---|---|
| `v2-api/moderation.md` → **§3.7** | Bayroq kodlari, `kind`, `severity`, shakl o'zgarishi |
| `v2-api/moderation.md` → **§2.1** | Foydalanuvchi kartasi, nishonlar sonining farqi |
| `v2-api/social.md` → **§8.1–8.3, §12** | Davr holatlari, `periodKey`, g'olib maydonlari, bayroqlar |
| `ADMIN_API.md` → **§3.6** | Promokod `status`, tarif v2 yo'llari |
| `STAGING_ADMIN.md` → **§8, §9** | Ochiq kamchiliklar va e'tibor beriladigan joylar |
| `ADMIN_PANEL.md` | Har bir sozlama kaliti va qiymat chegaralari |
| `ADMINKAGA_OZGARISHLAR.md` | Oldingi topshiriq (2026-11-05) |
