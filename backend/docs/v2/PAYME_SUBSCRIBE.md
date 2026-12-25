# Payme Subscribe API — saqlangan karta, ilova ichida to'lov, avtomatik yangilash

> Holat: **kod tayyor, stagingda jonli tekshirilgan** (2026-11-06).
> Prodga chiqish `PROD_MIGRATSIYA.md` bo'yicha.
>
> Bu hujjat Subscribe API integratsiyasining yagona manbai. Mobil
> jamoaga qisqa ko'rinishi — `MOBILGA_OZGARISHLAR.md` §5, adminkaga —
> `ADMINKAGA_OZGARISHLAR.md` §3c.

## 1. Payme'ning ikki protokoli

| | Merchant API (ilgaridan bor) | Subscribe API (yangi) |
|---|---|---|
| Kim kimga murojaat qiladi | **Payme → biz** (JSON-RPC webhook) | **Biz → Payme** (`POST {apiUrl}`) |
| Foydalanuvchi qayerda to'laydi | Payme checkout **sahifasida** | **Ilova ichida**, saqlangan karta bilan |
| Karta saqlanadimi | yo'q | **ha** (token) |
| Avtomatik yangilash | mumkin emas | **mumkin** |
| Holat qanday bilinadi | Payme webhook yuboradi | **biz so'rab olamiz** (`receipts.check`) |

Ikkisi **birga** ishlaydi: checkout sahifasi o'z o'rnida qoladi (karta
saqlamagan yoki boshqa usulni tanlagan foydalanuvchi uchun), yangi yo'l
uning yonida paydo bo'ldi. Natijani kuzatish **ikkisida ham bir xil**
endpoint orqali: `GET /payments/payme/orders/:type/:orderId/status`.

Jadvallar ham alohida: `payme_transactions` (Merchant API) va
`payme_receipts` (Subscribe API). Sababi — holat raqamlari **boshqa
ma'noni** bildiradi (Merchant API da 1/2/−1/−2, Subscribe API da 0…50).
Bitta ustunda saqlash "holat 2" ni ikki xil o'qishga olib kelardi.

## 2. Arxitektura qarori: karta raqami serverga tushmaydi

```
   ILOVA                         PAYME                        BIZNING SERVER
     │                             │                                 │
     │ cards.create (PAN, expire)  │                                 │
     │ X-Auth: {merchant_id}       │                                 │
     ├────────────────────────────►│                                 │
     │         token (verify:false)│                                 │
     │◄────────────────────────────┤                                 │
     │ cards.get_verify_code       │                                 │
     ├────────────────────────────►│  SMS ──► foydalanuvchi          │
     │ cards.verify (token, code)  │                                 │
     ├────────────────────────────►│                                 │
     │          token (verify:true)│                                 │
     │◄────────────────────────────┤                                 │
     │                                                               │
     │ POST /payments/payme/cards  { token }                         │
     ├──────────────────────────────────────────────────────────────►│
     │                             │  cards.check (X-Auth: id:kalit) │
     │                             │◄────────────────────────────────┤
     │                             │   verify / recurrent tasdiqlandi│
     │                             ├────────────────────────────────►│
     │                 saqlangan karta (maskalangan raqam)           │
     │◄──────────────────────────────────────────────────────────────┤
```

Nega shunday: `cards.create`, `cards.get_verify_code` va `cards.verify`
uchun `X-Auth` da **faqat `merchant_id`** kerak (maxfiy kalit emas),
ya'ni ilova bu chaqiruvlarni o'zi qila oladi. Shunda:

- **karta raqami (PAN) va SMS kodi bizning serverdan butunlay chetda
  qoladi** — PCI-DSS doirasi kengaymaydi, loglarda PAN paydo bo'lish
  xavfi yo'q;
- bizga faqat **token** keladi.

**Lekin ilovaning so'ziga ishonilmaydi.** `POST /payments/payme/cards`
tokenni `cards.check` bilan (server tomoni, kalit bilan) **qaytadan
tekshiradi** va ikki shartni talab qiladi:

| Shart | Nega |
|---|---|
| `verify: true` | OTP bilan tasdiqlanmagan karta |
| `recurrent: true` | takroriy to'lovlarga yopiq karta bilan avtomatik yangilash ishlamaydi |

Aks holda foydalanuvchi "karta qo'shildi" ekranini ko'rib turar, to'lov
paytida esa yiqilardi. Jonli tekshirilgan: soxta token `400 Karta
tokeni yaroqsiz` bilan rad etiladi.

## 3. Endpointlar

| Metod | Yo'l | Nima |
|---|---|---|
| `GET` | `/payments/payme/cards/config` | Kassa id'si va Subscribe API endpointi — ilova `cards.create` ni o'zi chaqirishi uchun. **Kassa kaliti qaytmaydi.** |
| `POST` | `/payments/payme/cards` | Tasdiqlangan tokenni saqlash. Idempotent. |
| `GET` | `/payments/payme/cards` | Ro'yxat, standart birinchi |
| `PATCH` | `/payments/payme/cards/:id/default` | Standart kartani tanlash |
| `DELETE` | `/payments/payme/cards/:id` | O'chirish (Payme tomonida ham, `cards.remove`) |
| `POST` | `/payments/payme/pay` | Saqlangan karta bilan to'lash (`autoRenew?`) |
| `PATCH` | `/subscriptions/me/auto-renew` | Avtomatik yangilashni yoqish/o'chirish |
| `GET` | `/payments/payme/orders/:type/:orderId/status` | Holat polling (**ikki yo'l uchun ham bir xil**) |
| `POST` | `/subscriptions/restore` | Tiklash — endi **ikki protokolni ham** qamraydi |

O'chirish `POST /subscriptions/cancel` bilan ham ishlaydi: ikkisi bir
xil ishni qiladi (eski shartnoma saqlanib qolgan).

### Xato kodlari

| Kod | HTTP | Ma'nosi |
|---|---|---|
| `PAYME_CARD_REQUIRED` | 400 | Saqlangan karta yo'q — avval karta qo'shilishi kerak |
| `PAYME_CARD_NOT_RECURRENT` | 400 | Karta takroriy to'lovlarga yopiq |
| `PAYME_PAYMENT_DECLINED` | **402** | To'lov rad etildi — boshqa karta taklif qilinadi |
| `PAYME_AMOUNT_OVER_TEST_LIMIT` | 400 | Faqat sinov muhitida: summa chegaradan oshdi (§8) |
| `NOTIFICATION_*`, `DOWNGRADE_NOT_ALLOWED` | — | avvalgidek |

Qolganlari i18n kalitlari bilan: `payme.card_not_verified`,
`payme.card_token_invalid`, `payme.card_limit_reached` (ko'pi bilan
**5** karta), `payme.not_configured` (503), `payme.unavailable` (503),
`payme.auto_renew_subscription_only` (400 — `autoRenew: true` kitob
xaridida yuborilgan).

## 4. To'lov oqimi va `isPending`

```
POST /payments/payme/pay { type, orderId, cardId?, autoRenew? }
  → { receiptId, state, isPaid, isPending }
```

- `cardId` berilmasa **standart karta** olinadi.
- **Summa serverda** buyurtmadan olinadi — mijoz yubormaydi.
- Idempotent: takroriy so'rov yangi chek yaratmaydi.
- `autoRenew: true` — to'lov o'tgach avtomatik yangilash ham
  yoqiladi (pastda).

### `autoRenew: true` — nega alohida `PATCH` dan yaxshi

Ilgari ilova ikki qadam qilardi: `pay`, keyin to'lov tasdiqlangach
`PATCH /subscriptions/me/auto-renew`. To'lov `isPending` bo'lib
qolsa (pul yechilayotgan, natija hali noma'lum) va foydalanuvchi
ekrandan chiqib ketsa, **ikkinchi qadam bajarilmasdan qolardi**:
pul yechiladi, avtomatik yangilash esa yoqilmaydi va buni hech kim
sezmaydi (mobil taklifi 2026-11-07 §2a).

Niyat **chekda** saqlanadi (`payme_receipts.autoRenewRequested`,
migratsiya `1798500000000`), so'rov doirasida emas. Sabab aynan
yuqoridagi holat: chekni **fon ishi** (`settleByReceiptId`)
yakunlashi mumkin, va bayroq o'sha yo'lda ham qo'yilishi kerak.

- Bayroq buyurtma faollashtirilgandan **keyin** qo'yiladi:
  `setAutoRenew` uni amal qilayotgan **to'langan** obunaga
  biriktiradi, ya'ni obuna hali `PENDING` bo'lsa mos qator
  topilmasdi.
- Pul yechiladigan karta — **shu to'lovda ishlatilgani**
  (`receipt.cardId`), standart karta emas.
- Faqat `type = subscription`. Kitob xaridida `autoRenew: true`
  yuborilsa **400** (`payme.auto_renew_subscription_only`) —
  jimgina e'tiborsiz qoldirilsa ilova "yoqildi" deb ko'rsatardi.
- **Bayroq yoqilmasa to'lov buzilmaydi.** Bu yerdagi nosozlik
  xavfsiz tomon: keyin pul yechilmaydi va foydalanuvchi uni bir
  bosishda yoqadi. Xato ko'tarilsa esa faollashtirish uzilib,
  to'langan buyurtma faollashmasdan qolardi — pul ketgan, obuna
  yo'q.
- Karta o'chirilgan bo'lsa (`cardId = null`, `ON DELETE SET NULL`)
  bayroq qo'yilmaydi: yechib olinadigan karta yo'q, ya'ni
  "yechiladi" degan va'da yolg'on bo'lardi.

`PATCH /subscriptions/me/auto-renew` o'z o'rnida qoladi — mavjud
obunada bayroqni yoqish/o'chirish va kartani almashtirish uchun.

Server ichidagi tartib **ataylab** shunday:

1. Payme'da chek yaratiladi (`receipts.create`) — bu **pul yechmaydi**;
2. chek **bizda** yoziladi;
3. holat so'rash ishi navbatga qo'yiladi (kechiktirilgan);
4. **keyin** to'lov qilinadi (`receipts.pay`).

Uchinchi qadam — sug'urta: shundan keyingi **har qanday** nosozlik
(javob yo'qolishi, jarayonning qayta ishga tushishi, bazadagi uzilish)
tuzatiladi, chunki chek id'si bizda va holatini qayta so'rash mumkin.
Teskari tartibda "pul yechildi, obuna faollashmadi" holati jimgina
qolib ketardi.

**`isPending: true` bo'lsa ilova muvaffaqiyat ham, xato ham
ko'rsatmasligi kerak.** Bu holat uch sababdan chiqadi: chek oraliq
holatda (1/2/3), `receipts.pay` javobi yo'qolgan, yoki pul yechilgan-u
buyurtma hali faollashmagan. Uchalasida ham javob bir xil — **holatni
polling qiling**.

`receipts.pay` javobi yo'qolsa **xato berilmaydi**: pul yechilgan
bo'lishi mumkin va "to'lov amalga oshmadi" deyish foydalanuvchini
ikkinchi marta to'lashga undardi.

### Chek holatlari (Payme)

| Holat | Ma'nosi | Biz nima qilamiz |
|---|---|---|
| 0 | yaratildi, tasdiq kutilmoqda | `isPending` |
| 1, 2, 3 | tekshirish / pul yechish / yopish | `isPending`, holat so'ralади |
| **4** | **to'landi** | buyurtma faollashtiriladi |
| 5, 6 | ushlab turilgan (hold) | ishlatilmaydi, `isPending` |
| 20, 21, 30 | pauza / bekor navbati / yopish navbati | `isPending` |
| **50** | **bekor qilindi** | `402 PAYME_PAYMENT_DECLINED` |

Payme xato kodlari rasmiy hujjatda **ro'yxatlanmagan**, shuning uchun
kod ularga qarab shartli mantiq qurmaydi. `receipts.pay` xato qaytarsa
chek holati **o'ylab topilmaydi** — `receipts.check` bilan haqiqiy
holat so'raladi. Aks holda "xato kelsa pul yechilmagan" degan asossiz
xulosa chekni navbat va tiklash ro'yxatidan chiqarib yuborardi, bu esa
aynan modul qarshi kurashadigan holat.

## 5. Avtomatik yangilash

Kunlik skaner **10:00 (Asia/Tashkent)** da uch ish qiladi:

1. **Eslatma** — `reminderDays` (standart 3) kun oldin
   `SUBSCRIPTION_RENEW_SOON`;
2. **Kartasi yo'qlar** — bayroq o'chiriladi va xabar beriladi, pul
   yechishga urinilmaydi;
3. **Muddati tugaydiganlar** — saqlangan kartadan **o'sha paytdagi**
   tarif narxi yechiladi.

Yangilanish **yangi qator** sifatida yoziladi (narx, formatlar va
muddat snapshot'i saqlanadi), muddat esa eski muddat **ustiga**
qo'yiladi — birorta kun yo'qolmaydi. Skaner tugash **kuni ichida**
ishlaydi, tugaganidan keyin emas: aks holda 03:00 da tugaydigan obuna
10:00 gacha kirishsiz qolardi.

### `autoRenew` bayrog'i qayerda yashaydi

Bayroq **bitta** qatorda turadi va har faollashtirishda **oxirgi**
qatorga ko'chadi. Ko'chish `activateByProvider` ichida, faollashtirish
bilan **bir tranzaksiyada** bo'ladi — skanerda emas.

Nega bu muhim: jadvalda `ACTIVE` ni `EXPIRED` ga o'tkazadigan avtomatik
ish **yo'q**, ya'ni muddati o'tgan qator `ACTIVE` bo'lib qoladi. Bayroq
o'sha yerda qolsa, skaner uni **har kuni** qayta yangilaganday bo'lib,
pul yechaverardi. Yangilanishni skanerdan **boshqa** yo'l ham
faollashtirishi mumkin (chek holatini so'rash ishi yoki "Obunani
tiklash"), shuning uchun bayroqni skaner emas, faollashtirishning o'zi
ko'chiradi.

Shu sababdan qo'lda uzaytirish ham bayroqni yangi qatorga ko'chiradi:
aks holda muddat tugaganda skaner eskisini olib **yana bir davr** sotib
olardi.

### Qaysi kartadan yechiladi va u qachon uziladi

`renewCardId` — avtomatik yangilash yoqilganda tanlangan karta. U
`isDefault` dan **alohida** ustun, lekin ikkisi quyidagicha bog'langan
(qaror, 2026-11-06):

| Foydalanuvchi amali | `renewCardId` ga ta'siri |
|---|---|
| `PATCH /cards/:id/default` — asosiy kartani almashtirish | **yangi kartaga ko'chadi** (`moveAutoRenewCard`) |
| `DELETE /cards/:id` — uzaytirish kartasini o'chirish | **bayroq darhol o'chadi** (`disableAutoRenewForCard`) |
| `DELETE /cards/:id` — boshqa kartani o'chirish | tegilmaydi |

Nega ikkisi farqli: o'chirish — "bu kartadan yechmang" degan ongli
signal, shuning uchun boshqa kartaga jimgina o'tish rozilikni buzardi.
Asosiy kartani almashtirish esa aksincha — "endi shu kartadan" degani.

**Ikkisi doim teng emas.** `PATCH /subscriptions/me/auto-renew` da
`cardId` ni aniq berish mumkin, ya'ni foydalanuvchi asosiy karta A
bo'lsa ham uzaytirishni B ga yoqa oladi. Jadvaldagi birinchi qator
**asosiy kartaning o'zgarishini** bildiradi: A allaqachon asosiy
bo'lsa, "A ni asosiy qil" hech narsani ko'chirmaydi (o'zgarish yo'q).
Shu sababdan ilova qaysi karta yechilishini `renewCard` dan o'qishi
kerak, `isDefault` dan **emas**.

Ko'chirish **faqat mavjud va jonli tanlovni** oladi: `renewCardId`
bo'sh yoki o'chirilgan kartaga ishora qilsa, asosiy kartani
almashtirish bayroqni **qurollantirmaydi**. Aks holda kartasini
o'chirgan odam yangi karta qo'shib uni asosiy qilganda skaner pul
yechib ketardi — holbuki o'chirish aynan "yechmang" degani edi.
Bazadagi eski shunday qatorlar `1798400000000` migratsiyasi bilan
tozalanadi.

`DELETE /cards/:id` javobi `void` — ilova bayroq o'chganini bilish
uchun `GET /subscriptions/me` ni qayta so'rashi kerak.

Ikkala yangilash ham karta o'zgarishi bilan **bitta tranzaksiyada**
bajariladi: aks holda yarim yo'lda yiqilsa `renewCardId` o'chirilgan
kartaga ishora qilib qolardi.

Ilgari bayroq karta o'chirilganda **darhol o'chmasdi** — skaner uni
faqat obuna tugash kuni `findAutoRenewWithoutCard` bilan ushlardi va
oradagi kunlarda ilova "avtomatik uzaytirish yoqilgan" deb ko'rsatardi
(mobil hisoboti 2026-11-06 §3.2). Skanerdagi o'sha yo'l **qoladi**:
karta boshqa sabab bilan yo'qolishi mumkin (admin aralashuvi, eski
ma'lumot).

`GET /subscriptions/me` javobida karta **ko'rinadi** (mobil so'rovi
§2.1) — ilova "20-dekabr kuni •• 6311 kartasidan yechiladi" deb yozishi
uchun:

```jsonc
{
  "autoRenew": true,
  "renewCard": { "id": "…", "maskedNumber": "860006******6311" }
}
```

`autoRenew: false` bo'lsa `renewCard` doim `null`. Token hech qachon
chiqmaydi.

### Urinishlar va to'xtash

| Vaziyat | Natija |
|---|---|
| To'lov rad etildi | `renewAttempts` oshadi, bayroq qoladi, **xabar yuborilmaydi** |
| `maxAttempts` ga yetdi (standart 3: muddat kuni + ikki kun) | bayroq o'chadi, `SUBSCRIPTION_RENEW_FAILED` |
| Karta o'chirilgan | pul yechilmaydi, bayroq o'chadi, xabar |
| Tarif `isActive: false` yoki o'chirilgan | pul yechilmaydi, bayroq o'chadi, xabar |
| Natija noma'lum (`isPending`) | **xato emas**: bayroq qoladi, ertangi yurish davom ettiradi |

Muvaffaqiyatsizlik xabari **faqat oxirida** yuboriladi — har kungi
"to'lov amalga oshmadi" uchta bildirishnoma bo'lib, foydalanuvchini
bezdirardi.

### Bildirishnomalar

| Kod | Turi | O'chirib bo'ladimi | `deepLink` |
|---|---|---|---|
| `SUBSCRIPTION_RENEW_SOON` | `SUBSCRIPTION_EXPIRY` | **ha** — oddiy eslatma | `falaq://subscription` |
| `SUBSCRIPTION_RENEWED` | `SYSTEM` | **yo'q** — kartadan pul yechilgani haqida | `falaq://subscription` |
| `SUBSCRIPTION_RENEW_FAILED` | `SYSTEM` | **yo'q** — kirish yo'qolishi haqida | `falaq://payment-cards` |

`RENEW_FAILED` kartalar sahifasiga olib boradi: xabar kartadan pul
yechib bo'lmagani haqida, ya'ni foydalanuvchi qiladigan ish o'sha
yerda. Uchtasi ham avval `deepLink: ''` bilan tushgan edi — bosilganda
hech qayerga o'tmasdi (migratsiya `1798300000000`).

O'zgaruvchilar: `{plan}` (ko'p tilli), `{date}`, `{amount}` va
`SUBSCRIPTION_RENEW_SOON` da `{days}`.

Avtomatik yangilanadigan obunaga eski `SUBSCRIPTION_EXPIRY`
("tugaydi, uzaytiring") **yuborilmaydi** — qarama-qarshi bo'lardi.
Lekin rubilnik (`isEnabled: false`) o'chirilgan bo'lsa **yuboriladi**:
o'shanda yangilanish ham bo'lmaydi, ya'ni odam kirishni jimgina
yo'qotmasligi kerak.

## 6. Baza: jadvallar va butunlik cheklovlari

| Jadval / ustun | Nima |
|---|---|
| `payme_cards` | Saqlangan kartalar. **PAN yo'q**: shifrlangan token, maskalangan raqam, muddat |
| `payme_receipts` | Subscribe API cheklari, buyurtmaga bog'langan |
| `user_subscriptions.renewCardId` | Pul yechiladigan karta (FK, `ON DELETE SET NULL`) |
| `user_subscriptions.renewAttempts` | Ketma-ket muvaffaqiyatsiz urinishlar |
| `user_subscriptions.renewedFromId` | Bu qator qaysi obunani yangilayotgani |

Beshta **partial unique** indeks — **butunlik** cheklovi, nafaqat
tezlik. Hammasi entity metadata'sida ham e'lon qilingan, aks holda
`DB_SYNCHRONIZE=true` ularni tushirib yuborardi:

| Indeks | Nimani to'sadi |
|---|---|
| `UQ_payme_cards_token` | Bir foydalanuvchida bir token ikki marta |
| `UQ_payme_cards_default` | Bir foydalanuvchida ikki standart karta — avto-yangilash qaysi birini olishini bilmasdi |
| `UQ_payme_receipts_receipt` | Bir chek ikki marta yozilishi (ikki marta faollashtirish) |
| `UQ_payme_receipts_live_order` | **Bir buyurtmaga ikkinchi tirik chek** — ikki parallel so'rov ikki marta pul yechardi |
| `UQ_user_subscriptions_live_renewal` | **Bir obunaga ikkinchi tirik yangilanish** — bir davr uchun ikki marta pul |

Oxirgi ikkitasi muhim: "o'qib, keyin yozish" tekshiruvi parallel
so'rovni **ushlamaydi** (ikkisi ham "yo'q" deb o'qiydi). Yagona
ishonchli hakam — baza cheklovi, va u `receipts.pay` dan **oldin**
ishlaydi, ya'ni mag'lub so'rov pul yechishga yetib bormaydi.

## 7. Xavfsizlik

- **Karta tokeni — to'lov huquqi** (parol kuchida): u bilan kartadan
  pul yechish mumkin. Shuning uchun bazada **AES-256-GCM** bilan
  shifrlangan holda yotadi.
- Kalit **alohida** (`PAYME_CARD_KEK`), kontent kalitidan ajratilgan:
  birining oqishi ikkinchisini ochmaydi. KEK dan HKDF bilan **ikki**
  kalit ajratiladi — shifrlash va barmoq izi uchun.
- Barmoq izi **HMAC** (nafaqat SHA-256): dubl kartani aniqlash uchun
  kerak, lekin kalitsiz uni biror tokenga moslashtirib bo'lmaydi.
  Shifrlangan ustun bo'yicha qidirib bo'lmaydi — har yozuvda IV
  tasodifiy.
- Token **hech qachon** javobga, logga yoki `failure` ustuniga
  tushmaydi (testda qotirilgan).
- Egalik har endpointda `userId` bilan cheklangan; mijozdan kelgan
  `cardId` doim `findOwned` orqali o'tadi.
- Kalit yoki KEK sozlanmagan bo'lsa karta saqlash **o'chiq** (503) —
  ochiq saqlashga tushmaydi.

Ikki mustaqil xavfsizlik ko'rib chiqishi o'tkazilgan (1- va 2-bosqich),
topilgan nuqsonlar tuzatilgan.

## 8. Muhit o'zgaruvchilari

| O'zgaruvchi | Majburiy | Izoh |
|---|---|---|
| `PAYME_MERCHANT_ID` | prodda ha | Kassa id'si. Maxfiy emas — checkout URL ichida ham ketadi |
| `PAYME_SUBSCRIBE_URL` | yo'q | Standart: `https://checkout.paycom.uz/api`. Test: `checkout.test.paycom.uz/api` |
| `PAYME_SUBSCRIBE_KEY` | yo'q | Kassa kalit-paroli. Bo'sh bo'lsa `PAYME_KEY` ishlatiladi |
| `PAYME_CARD_KEK` | karta uchun ha | `openssl rand -base64 32`. Noto'g'ri uzunlikda **ilova ko'tarilmaydi** |
| `PAYME_MAX_CHARGE_SOM` | yo'q | **Sinov tasmasi** (§9). Prodda **berilmaydi** |

**`PAYME_CARD_KEK` haqida uch narsa:** prod va stagingda
boshqa-boshqa bo'lishi kerak; kalit almashtirilsa saqlangan tokenlar
ochilmaydi va avtomatik yangilash to'xtaydi (foydalanuvchilar kartani
qayta qo'shadi, pul yo'qolmaydi); bazaga hech qachon tushmaydi.

### Sozlamani tekshirish

```bash
npm run payme:check
```

Pul harakatisiz: `cards.check` yaroqsiz token bilan (kassa id'sini
tekshiradi) va `receipts.check` mavjud bo'lmagan chek bilan (kalitni
tekshiradi). Ilovaning **haqiqiy klientini** ishlatadi, ya'ni
`.env` → Joi → `configuration` → klient zanjiri ham tekshiriladi.

Kalit noto'g'ri bo'lsa `-32504 invalid_key`, kassa id'si noto'g'ri
bo'lsa `-32504 invalid_id` chiqadi. Ikkisi boshqa-boshqa muammo.

## 9. Sinov: Payme test kabineti bizda **yo'q**

Payme bizning kassaga test kabinetini yoqmadi (2026-11-06) va "prodda,
minimal summa bilan sinang" dedi. Ya'ni **sinov haqiqiy kassada va
haqiqiy kartada** bo'ladi.

"Kichik summa bilan sinaymiz" degan kelishuv umidga tayanadi —
jadvalda esa 20 000 … 300 000 so'mlik tariflar turadi. Shuning uchun
chegara **kodda**:

`PAYME_MAX_CHARGE_SOM` berilgan bo'lsa, server summasi kattaroq
buyurtmani **chek yaratilishidan oldin** rad etadi
(`400 PAYME_AMOUNT_OVER_TEST_LIMIT`) — Payme tomonida ham hech narsa
qolmaydi. Tekshiruv `resolveOwnedPendingOrder` ichida, ya'ni **uchala**
yo'l ham undan o'tadi: checkout sahifasi, saqlangan karta bilan to'lov
va avtomatik yangilash.

### Stagingdagi hozirgi holat

| | Qiymat |
|---|---|
| Endpoint | `https://checkout.paycom.uz/api` — **PROD** |
| Kassa | `6ae9cfdf9fbdd6f55e884184` — **haqiqiy** |
| `PAYME_MAX_CHARGE_SOM` | **5000** |
| `PAYME_CARD_KEK` | o'rnatilgan (stagingga xos) |
| `npm run payme:check` | ✓ id, ✓ kalit |

⚠️ **Stagingda ham pul haqiqiy.** Chegara 5 000 so'mda, lekin
5 000 so'mgacha rostdan yechiladi.

### Sinash tartibi

1. **Arzon tarif kerak.** Hozirgi eng arzoni 20 000 so'm, ya'ni
   chegaradan o'tmaydi. Adminkada stagingdagi bitta tarif narxini
   vaqtincha **1 000 so'm** qilib qo'yish eng oson yo'l — yangi tarif
   yaratish "har tier + davr uchun bitta faol tarif" validatsiyasiga
   uriladi.
2. Ilovada karta qo'shish → OTP → `POST /payments/payme/cards`.
3. Obuna buyurtmasi → `POST /payments/payme/pay { autoRenew: true }`.
4. Holatni polling → obuna faollashadi va bayroq o'z-o'zidan qo'yiladi
   (alohida `PATCH` shart emas).
6. Sinov to'lovini Payme kabinetidan qaytarib olish.

Payme test kartalari (muddat `03/99`, SMS kodi doim `666666`) **faqat
test kabinetida** ishlaydi — bizda ishlamaydi.

## 10. Hali noaniq qolgan narsalar

| Savol | Holat |
|---|---|
| `receipts.pay` Merchant API webhookimizni ham chaqiradimi? | **Hujjatda yozilmagan**, Payme javob bermagan. Kod ikki yo'l ham bitta buyurtmani ikki marta faollashtirmasligi uchun idempotent. Birinchi sinov to'lovidan keyin prod loglariga qarash kerak: chaqirsa, u Payme kabinetidagi manzilga (ya'ni **prodga**) ketadi va prod stagingdagi buyurtmani bilmaydi |
| Payme xato kodlari ro'yxati | Rasmiy hujjatda **yo'q**. Kod kodga qarab shartli mantiq qurmaydi |
| OTP amal qilish muddati, urinish chegarasi | Hujjatda yo'q (`cards.get_verify_code` javobidagi `wait` — 60000, birligi aytilmagan) |
| Kassada karta saqlash yoqilmagan | `cards.create` (`save: true`) → `-31303 "Сохранение карт невозможно"` (`cards_cannot_be_saved`). Kassa `6ae9cfdf9fbdd6f55e884184`. Payme qo'llab-quvvatlashidan **рекуррентные платежи** ni yoqishni so'rash kerak — **yoqilmaguncha hech kim karta qo'sha olmaydi** va ilova "Payme sahifasi orqali to'lang" deb ko'rsatadi (2026-11-06, mobil aniqlagan) |

## 11. Operatorga eslatmalar

- Prodga chiqishda `PAYME_MAX_CHARGE_SOM` **berilmaydi** — aks holda
  haqiqiy xaridlar rad etilardi.
- Avtomatik yangilash **yoqilgan holda** keladi
  (`subscription.autoRenew.isEnabled: true`), lekin hech kimdan pul
  yechilmaydi: har bir mavjud obunada `autoRenew: false` va uni
  foydalanuvchi o'zi yoqadi.
- Eski `autoRenew = true` bayroqlari migratsiya bilan tozalanadi
  (`ClearLegacyAutoRenew1798200000000`) — ularni eski mock `confirm()`
  qo'yib ketgan va egalari hech narsa yoqmagan.
- Kunlik skaner `pm2` jarayoni bilan ishga tushadi va Redis'da
  `bull:payme:repeat:renewal-scan` sifatida ro'yxatdan o'tadi. Vaqt
  zonasi aniq berilgan (`Asia/Tashkent`).
- `payme_cards` va `payme_receipts` jadvallari bo'sh holda keladi.

## 12. Kod qayerda

| Fayl | Nima |
|---|---|
| `subscribe/payme-subscribe.client.ts` | Transport: HTTP, JSON-RPC, timeout, xato aylantirish |
| `subscribe/card-token.cipher.ts` | Token shifrlash (AES-256-GCM, HKDF) |
| `subscribe/payme-cards.service.ts` | Karta seyfi |
| `subscribe/payme-pay.service.ts` | Chek hayot tsikli va fulfillment |
| `subscribe/subscription-renewal.service.ts` | Kunlik skaner |
| `subscribe/payme.processor.ts` | Fon ishlari (chek holati, skaner) |
| `payme-order.service.ts` | Buyurtma yechish, egalik, summa chegarasi |
| `src/cli/payme-check.ts` | `npm run payme:check` |

Jonli baza testlari (`npm run test:db`): `payme-cards.e2e.spec.ts`,
`payme-pay.e2e.spec.ts`, `subscription-renewal.e2e.spec.ts` — aynan
mock ushlamaydigan narsalarni qoplaydi (partial unique cheklovlar,
bayroqning ko'chishi, parallel to'lov poygasi).
