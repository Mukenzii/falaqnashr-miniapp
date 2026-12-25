# Mobil jamoaga — 2026-11-05 dagi backend o'zgarishlari

> Oxirgi feedbackdan (2026-10-31) keyin stagingga chiqqan hammasi.
> Muhit: https://<STAGING_DOMEN> · `configVersion: 6`
>
> Har qatorda: **nima o'zgardi** va **sizdan nima talab qilinadi**.
> "Hech narsa" degani — ilova tegilmasa ham ishlaydi.

---

## 1. Ilovada o'zgartirish kerak bo'lishi mumkin

### `editions[].hasPreview` — probe so'rovlari kerak emas

`GET /books`, `GET /books/:id` javobidagi har bir nashrda yangi
`hasPreview: bool`. `true` bo'lsa `GET /books/:id/preview?format=…`
**200** qaytaradi (tayyor `PREVIEW` asset, qulflanmagan, kitob
nashr etilgan).

→ **Sizdan:** har kitob sahifasida ikki formatni alohida so'rov
bilan tekshirishni olib tashlasangiz bo'ladi. Stagingda hozir
`true` (demo namunalar yuklandi), prodda namunalar yuklanmaguncha
`false`.

### To'lov holati javobida `acornsAwarded`

`GET /payments/payme/orders/subscription/:id/status` →
`{ status, isPaid, acornsAwarded }`.

Obuna faollashganda server **100 yong'oq** beradi (bu son
`earnRules.SUBSCRIPTION_PURCHASED` dan va admin uni o'zgartiradi).

→ **Sizdan:** muvaffaqiyat ekranidagi sonni **javobdan** oling,
o'zingizda yozib qo'ymang. Mukofot navbat orqali beriladi, ya'ni
to'lovdan keyingi **birinchi** so'rovda hali `0` bo'lishi mumkin —
polling qilsangiz keladi (odatda 1 soniyagacha). Kitob xaridida
doim `0`.

### Qidiruvda mualliflarda `photoUrl`

`GET /search` → `authors[].photoUrl` qo'shildi. `null` bo'lsa
`initials` ni chizasiz (ilgaridek).

### Sharh: `status` yonida `moderationReason`

O'z sharhingizda (`isMyReview: true`) endi `moderationReason`
ham keladi — rad etilgan sharhning sababi.

→ **Sizdan:** `status: REJECTED` bo'lsa sababni ko'rsatsangiz
bo'ladi. Sharh egasining ro'yxatida **qoladi** (yo'qolmaydi) —
B5.2 savolingizga javob shu.

### Qidiruvdagi `ranges` — so'rovingiz bajarildi (B4)

`ranges` endi **faqat so'ralgan tildagi** sarlavhadan beriladi.
Moslik boshqa tildagi sarlavhada bo'lsa: `field: TITLE` qoladi
(ya'ni "Tavsifda: «…»" yozuvini ko'rsatmaysiz), `ranges: []`.
Belgilar xaritasi kerak bo'lmadi.

---

## 2. Xulq o'zgardi — ilova tegilmasa ham ishlaydi

### Do'stlar reytingi: hamma do'st (#29.2)

`GET /leaderboards?scope=friends` endi **ochko yig'magan do'stni
ham** qaytaradi: `points: 0`, ro'yxat oxirida, `rank` bilan.

`participants` — ro'yxatdagi hamma do'st (o'zi bilan). **Diqqat:**
bu sovrin shartidagi "ishtirokchi" bilan bir xil emas — sovrin
uchun ochko yig'gan va 10 daqiqadan o'tganlar sanaladi. Ya'ni
"4 ishtirokchi" ko'rinib, chempion berilmasligi mumkin.

### Sharh moderatsiyasi — oldindan (PRE)

Yangi sharh tasdiqlanmaguncha **faqat yozgan odamga** ko'rinadi;
`reviewCount`, `avgRating` va `/reviews/summary` faqat
`APPROVED` dan hisoblanadi; +15 yong'oq tasdiqdan keyin.

**Stagingda hozir:** ikki demo sharh tasdiqlanmagan, shuning uchun
katalogda baho `0.00`. Admin tasdiqlasa qaytadi.

### Yillik marafon — mini-marafon (A1/A2)

- Maqsad **4 kitob** (`app-config.yearlyChallenge.defaultTargetBooks`
  ham shu sonni beradi — sarlavhadagi `{target}` uchun).
- `expectedByToday` endi **launch kunidan** hisoblanadi, 1-yanvardan
  emas. Hozir stagingda `startDate` qo'yilmagan, shuning uchun
  kutilgan **har doim 0** — "19 ta ortda" boshqa chiqmaydi.
- Eski ilovada (v1) shu yil tugatilgan kitoblar **sanaladi**;
  yong'oq/nishon/seriya orqaga qarab berilmaydi.

### "Yil" reytingi tabi yo'qoldi

`app-config.leaderboards.tabs[].periods` endi `["week","month"]` —
yillik davr 2027 gacha o'chirilgan (mahsulot egasi qarori). Ilova
flagga bo'ysunadi, ya'ni hech narsa qilish kerak emas.

### "Yil yakuni" (Wrapped) — ma'lumotsiz karta kelmaydi

`cards[]` endi faqat **ma'lumoti bor** kartalarni o'z ichiga oladi
(0 kitob / 0 soat / sevimli turkum yo'q bo'lsa — o'sha karta
ro'yxatda bo'lmaydi). Kitoblar soni marafon bilan bir xil qoidada.

### OTP kodi — 5 xona

Prodda ham, stagingda ham endi **5** xona. Ilova uzunlikni
serverdan bilgani uchun o'zgartirish kerak emas.

### Daraja ochilishlari (`levels[].unlocks`)

3-darajadagi ramka endi `refId: "FRAME_GOLD"` bilan keladi — ramkani
katalog kodi bilan topasiz, tarjima qilingan nom bo'yicha emas.

### Yangi banner turlari stagingda bor

`PLAN`, `SUBSCRIPTION_PAGE`, `REWARDS`, `LEADERBOARD`,
`BOOK_LISTEN` — demo bannerlar qo'yildi, sinab ko'rsangiz bo'ladi
(turli `variant` va `audience` bilan).

---

## 3. §5 "server hali qabul qilmaydi" — **hammasi qabul qiladi**

Jonli tekshirildi (2026-11-05):

| So'rov | Holat |
|---|---|
| `GET /books?sort=` | ✅ 200. Qiymatlar: `newest`, `popular`, `rating`, `title`, `price_asc`, `price_desc` (`new` — `newest` ning eski nomi) |
| `GET /books?maxDurationSeconds=` | ✅ 200 — "1 soatgacha" chipini qaytarsangiz bo'ladi |
| `GET /books/popular?period=&format=&categoryId=&maxDurationSeconds=` | ✅ 200. `period`: `7d` \| `30d` \| `90d` \| `all` (`week`/`month`/`quarter` ham qabul qilinadi) |
| `GET /books/:id/reviews?sort=` | ✅ 200. Qiymatlar: `newest` (standart), `oldest`, `rating_high`, `rating_low` — `recent` **emas** |
| `GET /books/:id/reviews?rating=` | ✅ 200 (1–5) |
| `GET /books/recommended?categoryId=` | ✅ 200 — endi e'tiborsiz qolmaydi |

→ **Sizdan:** saralash va filtrlarni qurilmadan serverga
o'tkazsangiz bo'ladi.

> **Tuzatish (2026-11-07).** Yuqoridagi jadval 2026-11-05 da yozilganda
> `sort` ning oltita qiymati va `period` ning so'z bilan yozilgan
> shakllari **serverda yo'q edi** — faqat `sort=rating|new|popular` va
> `period=7d|30d|90d|all` ishlardi. Ilova jadvalga ishonib `sort=title`
> yuborgan va 400 olgan (mobil saralash hisoboti 2026-11-06 §1–2).
> Endi jadval to'g'ri: yetmagan qiymatlar qo'shildi, eski nomlar
> alias sifatida qoldirildi. `/books/popular` ham `categoryId` va
> `maxDurationSeconds` ni qabul qiladi (hisobot §3) — ikki hujjat
> bir-biriga mos kelmaganda yagona manba `BACKEND_API.md` §3.21.

---

## 4. §6 "hujjat ≠ server" — hammasi javob oldi

To'liq jadval: `BACKEND_API.md` **§7**. Qisqasi: ~20 banddan
ko'pchiligida **server to'g'ri** edi va hujjat tuzatildi; ikkitasi
server xatosi bo'lib chiqdi (`authors[].photoUrl`,
`match.snippet` ning Swagger turi) va tuzatildi; `acornsAwarded`
esa yo'q edi — qo'shildi.

`PUT /me/goal` bandi allaqachon tuzatilgan edi (#18): faqat
`minutes` majburiy.

---

## 5. Payme: karta saqlash, ilova ichida to'lov va avtomatik yangilash

> Bu **yangi katta blok** (2026-11-05). Ilgari Q12 qarori bo'yicha
> avtomatik yangilash yo'q edi — qaror **o'zgardi**.
>
> To'liq tafsilot: [`PAYME_SUBSCRIBE.md`](PAYME_SUBSCRIBE.md).

### ⚠️ Stagingda sinaganda pul HAQIQIY yechiladi

Payme bizning kassaga test kabinetini **yoqmadi** va "prodda, minimal
summa bilan sinang" dedi. Shuning uchun staging **haqiqiy kassaga**
ulangan (`checkout.paycom.uz`): karta ham, pul ham haqiqiy.

Himoya sifatida server **5 000 so'mdan** qimmat to'lovni rad etadi
(`400 PAYME_AMOUNT_OVER_TEST_LIMIT`) — chek yaratilishidan **oldin**.
Lekin 5 000 so'mgacha rostdan yechiladi.

Payme test kartalari (`8600 0691 9540 6311`, kod `666666`) **bizda
ishlamaydi** — ular faqat test kabinetida ishlaydi. Sinov uchun
haqiqiy karta kerak, pulini esa Payme kabinetidan qaytarib olish
mumkin.

Sinashni boshlashdan oldin adminkada **arzon tarif** (1 000 so'm)
bo'lishi kerak — hozirgi eng arzoni 20 000 so'm va u chegaradan
o'tmaydi. Backendga ayting, qo'yib beradi.

Checkout sahifasi (`POST /payments/payme/checkout`) **o'z o'rnida
qoladi**: karta saqlamagan odam uchun hamma narsa avvalgidek. Pastdagi
oqim uning **yonida** paydo bo'ldi.

### 5.1. Karta raqami bizning serverga tushmaydi

Ilova `cards.create` → `cards.get_verify_code` → `cards.verify`
zanjirini **Payme bilan to'g'ridan** bajaradi. Bu metodlar uchun
`X-Auth` da faqat kassa id'si kerak (maxfiy kalit emas):

```
GET /payments/payme/cards/config
→ { enabled, merchantId, apiUrl, maxCards }
```

`apiUrl` — Payme Subscribe API endpointi (prod:
`https://checkout.paycom.uz/api`, test: `checkout.test.paycom.uz/api`).
Qattiq yozib qo'ymang: muhitlar boshqacha.

So'rov shakli (Payme hujjati):

```jsonc
POST {apiUrl}
X-Auth: {merchantId}
{ "id": 1, "method": "cards.create",
  "params": { "card": { "number": "8600...", "expire": "0399" }, "save": true } }
```

keyin `cards.get_verify_code` → SMS → `cards.verify` (`{token, code}`).

**Test kartalari** (muddat 03/99, SMS kodi doim `666666`):
`8600 0691 9540 6311` — ishlaydi; `3333 3364 1580 4657` — muddati
o'tgan; `4444 4459 8745 9073` — bloklangan;
`8600 0609 2109 0842` — SMS ulanmagan.

### 5.2. Tasdiqlangan tokenni bizga yuborasiz

```
POST /payments/payme/cards   { "token": "<cards.verify dan>" }
→ { id, maskedNumber, expire, isDefault, isRecurrent, lastUsedAt, createdAt }
```

Server tokenni **o'zi qayta tekshiradi** (`cards.check`): tasdiqlanmagan
yoki takroriy to'lovga yopiq token saqlanmaydi. Idempotent — bir token
ikkinchi marta yuborilsa dubl yaratilmaydi.

| Endpoint | Nima |
|---|---|
| `GET /payments/payme/cards` | Ro'yxat, standart birinchi |
| `PATCH /payments/payme/cards/:id/default` | Standart kartani tanlash |
| `DELETE /payments/payme/cards/:id` | O'chirish (Payme tomonida ham) |

Token javoblarda **hech qachon** qaytmaydi. Ko'rsatish uchun
`maskedNumber` (`860006******6311`) va `expire`.

Xato kodlari: `PAYME_CARD_REQUIRED`, `PAYME_CARD_NOT_RECURRENT`,
`payme.card_not_verified`, `payme.card_token_invalid`,
`payme.card_limit_reached` (ko'pi bilan 5 karta).

### 5.3. Saqlangan karta bilan to'lash

```
POST /payments/payme/pay   { "type": "subscription", "orderId": "...",
                             "cardId": "...", "autoRenew": true }
→ { receiptId, state, isPaid, isPending }
```

- `cardId` berilmasa **standart karta** olinadi.
- Summa **serverdan** olinadi — yubormaysiz.
- Idempotent: takroriy so'rov yangi chek yaratmaydi.
- **`autoRenew: true`** (2026-11-07, sizning taklifingiz bo'yicha) —
  to'lov o'tgach avtomatik yangilash ham yoqiladi, shu to'lov
  kartasiga. Keyingi `PATCH /subscriptions/me/auto-renew` **kerak
  emas**: bayroq buyurtma faollashganda qo'yiladi, chekni fon ishi
  yakunlagan holatda ham. Ya'ni "to'lov `isPending` bo'lib qoldi,
  foydalanuvchi ekrandan chiqdi" holatida ham yoqiladi.
  Faqat `type: "subscription"` bilan; kitob xaridida **400**.

**`isPending: true` bo'lsa muvaffaqiyat ham, xato ham ko'rsatmang.**
Pul yechilayotgan bo'lishi mumkin, lekin natija hali ma'lum emas
(Payme javobi yo'qolgan yoki chek oraliq holatda). Holatni avvalgi
endpoint bilan polling qiling — checkout yo'lidagi bilan **aynan bir
xil**:

```
GET /payments/payme/orders/:type/:orderId/status
→ { status, isPaid, acornsAwarded }
```

**`402 PAYME_PAYMENT_DECLINED`** — to'lov rad etildi (mablag' yetarli
emas, karta bloklangan). Foydalanuvchiga boshqa karta taklif qiling.

**`400 PAYME_AMOUNT_OVER_TEST_LIMIT`** — faqat **sinov muhitida**:
Payme bizga test kabinetini yoqmagani uchun sinov haqiqiy kassada
bo'ladi va server summaga chegara qo'yadi. Shu xato chiqsa — tarif
narxi chegaradan baland, arzonroq sinov tarifi kerak. Prodda bu xato
bo'lmaydi.

Natija yo'qolib ketmaydi: chek bizda yozilgan va fon ishi holatni
so'rab oladi. "Obunani tiklash" tugmasi (`POST /subscriptions/restore`)
endi bu yo'lni ham qamraydi.

### 5.4. Avtomatik yangilash

```
PATCH /subscriptions/me/auto-renew   { "enabled": true, "cardId": "..." }
→ SubscriptionDto
```

- `cardId` berilmasa standart karta. Saqlangan karta bo'lmasa
  `400 PAYME_CARD_REQUIRED`.
- O'chirish: `{ "enabled": false }` yoki avvalgi
  `POST /subscriptions/cancel` — **ikkisi bir xil ishni qiladi**.
- `GET /subscriptions/me` javobida `autoRenew: boolean` **bor**
  (ilgari hujjatda "yo'q" deb yozilgan edi). Bayroq ko'pi bilan bitta
  elementda `true` bo'ladi.

Qanday ishlaydi: obuna muddati tugaydigan **kuni** soat 10:00 da
(Toshkent) kartadan **o'sha paytdagi** tarif narxi yechiladi va yangi
davr eski muddat **ustiga** qo'yiladi — birorta kun yo'qolmaydi.
To'lov o'tmasa uch kun urinadi, keyin o'chadi va xabar beradi.

### 5.5. Bildirishnomalar

| Kod | Qachon | O'chirish |
|---|---|---|
| `SUBSCRIPTION_RENEW_SOON` | 3 kun oldin | Foydalanuvchi o'chira oladi (`SUBSCRIPTION_EXPIRY` turi) |
| `SUBSCRIPTION_RENEWED` | Pul yechilib, obuna uzaytirilganda | **Yo'q** (`SYSTEM`) |
| `SUBSCRIPTION_RENEW_FAILED` | Urinishlar tugaganda | **Yo'q** (`SYSTEM`) |

Avtomatik yangilanadigan obunaga eski `SUBSCRIPTION_EXPIRY`
("tugaydi, uzaytiring") **yuborilmaydi** — qarama-qarshi bo'lardi.

**Yo'l-yo'lakay tuzatilgani:** oltita shablon
(`STREAK_MILESTONE`, `STREAK_RESET`, `FREEZE_USED`,
`REWARD_UNLOCKED`, `REVIEW_APPROVED`, `INVITE_ACCEPTED`) server
ro'yxatida yo'q bo'lgani uchun **hech qachon yetib bormagan** edi.
Endi ishlaydi — ya'ni ilovada bu xabarlar birinchi marta ko'rina
boshlaydi.

### 5.6. Ilovada matn o'zgaradi

To'lov ekranidagi `"Avtomatik yangilanmaydi — muddat tugagach obunani
o'zingiz uzaytirasiz."` matni endi **to'g'ri emas**.
`app-config.payments.methods[].supportsAutoRenew` Payme uchun `true`
bo'ldi — matnni shunga qarab ko'rsatsangiz bo'ladi.

---

## 6. Sizdan kutilayotgani

1. **5-bo'lim — eng katta ish:** karta saqlash ekrani, saqlangan karta
   bilan to'lov va avtomatik yangilash tugmasi. Jonli sinov uchun
   Payme test kartalari §5.1 da.
2. **1-bo'limdagi uchta maydonni** ulash: `hasPreview`,
   `acornsAwarded`, `moderationReason`.
3. **Sinab ko'rish:** AUDIO `percent` boblardan (sizning
   natijangiz bo'yicha ishlaydi), yangi moderatsiya oqimi, yangi
   banner turlari, do'stlar reytingi.
4. **`celebrations`, `goal.sheetTitle`, `chapterTitle`** —
   "kerak emas" deganingiz bo'yicha **qilinmadi**. Kerak bo'lib
   qolsa aytasiz.

Savol bo'lsa — `docs/v2/SAVOLLAR.md` (C2 bo'limi admin panel
uchun, lekin shablon o'zgaruvchilari sizga ham tegishli).

---

## 7. "Yil yakuni" — 2026-11-09 dagi uchta savolga javob

### 7.1. `reason` da faqat ikki qiymat bor

`WINDOW` va `ACTIVITY`, boshqasi yo'q. `available: true` bo'lsa
maydon umuman kelmaydi.

| `reason` | Qachon keladi |
|---|---|
| `WINDOW` | Bugun `availableFrom` dan oldin **yoki** `availableUntil` dan keyin |
| `WINDOW`, lekin sanalarsiz | So'ralgan `?year=` sozlamadagi yil emas (masalan `?year=2025`) |
| `ACTIVITY` | Oyna ochiq, lekin yillik valid daqiqa `minActivityMinutes` (standart 60) dan kam |

**`gamification.wrapped` flagi endpointga ta'sir qilmaydi.** Flag
o'chiq bo'lsa ham `GET /me/wrapped` xuddi shunday javob beradi —
kirish nuqtasini yashirish faqat ilovada. Bu ataylab: flag
"ekranni ko'rsatish/ko'rsatmaslik" qarori, serverda esa yashiradigan
narsa yo'q.

**Siz topgan muammo bor:** `availableUntil` o'tib ketganda ham
`reason: WINDOW` keladi, `availableFrom` esa o'tmishda qoladi —
ilova "Yil yakuni 20-dekabrdan ochiladi" deb yozib turardi.
Shuning uchun javobga **`availableUntil`** qo'shildi (`available:
false` bo'lgan ikki holatda ham):

```json
{ "year": 2026, "available": false,
  "availableFrom": "2026-12-20", "availableUntil": "2027-01-31",
  "reason": "WINDOW" }
```

→ **Sizdan:** bugungi sana `availableUntil` dan katta bo'lsa
"oyna yopildi" matnini ko'rsating, aks holda ilgaridek
"`availableFrom` dan ochiladi". Yangi `reason` qiymati
**qo'shilmadi** — hozirgi `switch` ingiz buzilmaydi.

Ikki ogohlantirish:

1. **Boshqa yil so'ralsa sanalar umuman kelmaydi.** `?year=2025`
   da `availableFrom`/`availableUntil` yo'q, chunki ular
   sozlamadagi yilga (`2026`) tegishli edi — aks holda ilova
   "2025 yakuni 20-dekabrdan ochiladi" deb yozardi. Shu holatda
   sanaga tayanmang.
2. **Format bu yerda `app-config` dagidan boshqa.** Bu endpointda
   `"2027-01-31"` (sana), `app-config.wrapped.availableUntil` da
   esa `"2027-01-31T23:59:59+05:00"` (ISO). Bitta parser ikkisiga
   yaramaydi — `availableFrom` da ham shunday edi.

### 7.2. `TOP_PERCENT` yomon foizda yuborilmaydi — bajarildi

`wrapped.maxTopPercent` sozlamasi qo'shildi (standart **50**,
oraliq 1–100, admin panelda o'zgaradi, faqat server).
`topPercent > maxTopPercent` bo'lsa `TOP_PERCENT` kodi `cards`
ga **qo'shilmaydi** — nol kartalar bilan bir xil qoida.

`topPercent` qiymatining o'zi javobda qoladi (xuddi
`longestBook: null` yuborilgani kabi) — siz `cards` ga qarasangiz
bas, ilovada o'zgartirish kerak emas. Aytganingizdek 67% va 100%
endi karta bermaydi.

Kartani butunlay o'chirish kerak bo'lsa — bu `maxTopPercent` emas,
`cards[].isEnabled` orqali (ikkisi alohida qaror).

### 7.3. `longestBook.minutes` qo'shildi

```json
"longestBook": { "bookId": "…", "title": {…}, "coverUrl": "…",
                 "hours": 14, "minutes": 842, "days": 9 }
```

Siz "1 soatdan kam bo'lsa `0`" deb o'ylagan ekansiz — aslida
`hours` **yaxlitlanardi** (`Math.round`), ya'ni 45 daqiqa `1`
chiqar, `0` esa faqat yarim soatdan kam bo'lganda bo'lardi.
Endi **pastga yaxlitlanadi** (`Math.floor`), ya'ni taxminingiz
to'g'ri bo'ldi: `hours === 0` ⇔ bir soatdan kam. Shunda `hours`
va `minutes` bir-biriga qarama-qarshi kelmaydi (ilgari 100 daqiqa
`hours: 2` + `minutes: 100` bo'lib chiqardi).

→ **Sizdan:** `hours === 0` bo'lsa `minutes` dan "45 daqiqa · 4
kun" chizing. Maydon **doim** bor: `minutes` siz yozilgan eski
kesh "eskirgan" deb belgilanadi va qayta hisoblanadi, shuning
uchun "0 daqiqa" holati chiqmaydi.

Diqqat: bu **faqat `longestBook.hours`** ga tegishli. Yuqoridagi
yillik umumiy `hours` ilgaridek yaxlitlanadi — u yerda muammo
yo'q, `minActivityMinutes` 60 daqiqadan kamini to'sadi.

Yuqoridagi yillik umumiy `hours` ga tegilmadi — unda bu muammo
yo'q, `minActivityMinutes` allaqachon 60 daqiqadan kamini
to'sadi.
