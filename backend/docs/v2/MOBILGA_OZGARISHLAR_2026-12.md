# Mobil ilovaga: dekabr o'zgarishlari (2026-12-12 … 14)

Taqdimotdagi yangi funksiyalarning backend qismi tayyor va **stagingda**
ishlab turibdi (`https://<STAGING_DOMEN>/api/v1`). Bu hujjat — mobil
dasturchi uchun qisqa yo'riqnoma: ilovada nima qilinadi, qaysi endpoint,
qanday xato keladi. To'liq shartnoma `BACKEND_API.md` dagi ko'rsatilgan
bo'limlarda.

**Umumiy qoidalar:**

- Hamma o'zgarish **qo'shimcha**: yangi maydonlar ixtiyoriy, eski ilova
  ularsiz avvalgidek ishlaydi. Shuning uchun har bir funksiyani alohida,
  istalgan tartibda chiqarish mumkin.
- Yangi so'rov maydonlarini (`onDeviceLimit`, `format`, `offline`, `source`,
  `promoCode`) faqat **backend prodga chiqqandan keyin** yuboring. Eski
  serverga yuborilsa `400` (noma'lum maydon) qaytadi.
- Xato kodlari javobning `code` maydonida keladi, matn esa `message` da,
  so'ralgan tilda (`?lang=` yoki `x-lang`).
- ⚠️ Staging **haqiqiy Payme kassasiga** ulangan: har bir to'lov haqiqiy
  pul. Kichik summali tarif yoki kitob bilan sinang.

## Ro'yxat

| #   | Funksiya                              | Ustuvorlik | Ilovada ish | Bo'lim |
| --- | ------------------------------------- | ---------- | ----------- | ------ |
| 1   | Qurilmalar soni to'ldi (2 ta)         | P0         | o'rtacha    | §1     |
| 2   | Yangi tariflar va kirish narxi        | P0         | kichik      | §2     |
| 3   | Promokod                              | P0         | o'rtacha    | §3     |
| 4   | Kitob formati bo'yicha narx           | P0         | o'rtacha    | §4     |
| 5   | Trafik manbasi (kampaniya havolasi)   | P0         | kichik      | §5     |
| 6   | Referal: sinov va 90 kun              | P1         | o'rtacha    | §6     |
| 7   | Sovg'a obuna                          | P1         | katta       | §7     |
| 8   | Ro'yxatdan keyingi so'rovnoma         | P1         | o'rtacha    | §8     |
| 9   | Audioni oflayn tinglash faqat obunada | P1         | kichik      | §9     |
| 10  | Eksklyuziv kitob keyin obunaga o'tadi | P1         | juda kichik | §10    |

---

## 1. Qurilmalar soni to'ldi (B9 / M12)

Bitta akkaunt — ko'pi bilan **2 qurilma**. Batafsil: `BACKEND_API.md` §3.33a.

**Ilovada:**

1. Login so'rovlariga (`POST /auth/otp/verify`, `/auth/google`,
   `/auth/apple`) `"onDeviceLimit": "ASK"` va `deviceId` qo'shing.
   Ikkalasi bo'lmasa, server eski usulda eng eski qurilmani o'zi chiqaradi.
2. `409` va `code: "DEVICE_LIMIT"` kelsa, "Qurilmalar soni to'ldi" oynasini
   oching. Ro'yxat `details.devices[]` dan olinadi (`model`, `platform`,
   `lastSeenAt`). Foydalanuvchi chiqariladigan qurilmani tanlaydi.
3. Tanlov bilan yuboring:
   ```
   POST /auth/device-limit/resolve
   { "ticket": "<details.ticket>", "signOutSessionIds": ["<sessionId>"] }
   → 200 — oddiy login javobi ({ user, tokens })
   ```

   - OTP qayta so'ralmaydi.
   - Chipta 5 daqiqa amal qiladi (`ticketExpiresIn`) va bir martalik.
     Eskirgan bo'lsa `401` keladi: login ekraniga qayting.
   - Yana `409 DEVICE_LIMIT` kelsa, oynani yangi ro'yxat va chipta bilan
     qayta ko'rsating.
4. Oyna yopilsa, hech narsa o'zgarmaydi.
5. Chiqarilgan qurilma keyingi refreshda `401` va `code: "SESSION_REPLACED"`
   oladi: "Akkauntingizga boshqa qurilmadan kirildi" deb ko'rsating.

**503 `auth.login_busy` (yangi):** login, `POST /auth/refresh` va
`/auth/device-limit/resolve` bitta foydalanuvchi bo'yicha navbat bilan
bajariladi. Kamdan-kam hollarda (server qayta ishga tushganda) `503`
qaytishi mumkin. Bu **sessiya o'ldi degani emas**.

- **Refresh'da 503:** 1–2 soniyadan keyin shu so'rovni qaytaring.
  Foydalanuvchini tizimdan chiqarmang, chiqarish faqat `401` da.
- **Login yoki resolve'da 503:** OTP kodi va chipta allaqachon
  ishlatilgan, shuning uchun aynan shu so'rovni qaytarib bo'lmaydi.
  "Qayta urinib ko'ring" deb login boshiga qaytaring: OTP qayta
  so'raladi.

**"Mening qurilmalarim":**

- `GET /devices` elementlarida `current`, `signedIn` va `model` qo'shildi.
- `POST /devices` ga `model` yuboring ("iPhone 13", "Samsung A54"),
  shunda ro'yxatda tushunarli nom chiqadi.
- Qurilmani chiqarish avvalgidek `DELETE /devices/:id`.

**Stagingda sinash:** bitta raqam bilan uchta qurilma yoki emulyatordan
kiring. Uchinchisida oyna chiqishi kerak.

## 2. Yangi tariflar va kirish narxi (B3, B4 / M7, M8)

Tariflar endi ikkita: **oylik** va **yillik**, ikkalasida ham audio va
elektron bor. Silver/Gold yo'q. Batafsil: `BACKEND_API.md` §3.30.

- Narxlarni ilovaga yozmang, hammasi `GET /subscriptions/plans` dan keladi.
  Tartib `sortOrder` dan, "Tavsiya" belgisi `isRecommended` dan olinadi.
- **Token bilan** so'ralsa, har tarifda `introPrice` va `introEndsAt` keladi
  (ro'yxatdan o'tgandan keyin 3 kun ichida yillik arzonroq).
  - Sanoqni ("chegirma 2 kun 5 soatdan keyin tugaydi") `introEndsAt` dan
    hisoblang.
  - Ikkalasi `null` bo'lsa, oddiy narxni ko'rsating.
- Narxni ilova yubormaydi. `POST /subscriptions/subscribe` javobidagi
  `amount` — Payme'ga ketadigan haqiqiy summa. To'lov ekranida **shuni**
  ko'rsating.
- Eski obunachilar muddati tugaguncha eski tarifda qoladi. Avtomatik
  yangilanish esa yangi tarifga o'tadi; buni server o'zi bajaradi.

## 3. Promokod (B1)

Promokod obunada ham, kitob xaridida ham ishlaydi. Chegirma **faqat
birinchi to'lovga** beriladi. Batafsil: `BACKEND_API.md` §3.31.

1. Foydalanuvchi kodni kiritgach, uni tekshiring:
   ```
   POST /promo-codes/validate { "code": "FALAQ10", "planId": "…" }
   # kitob uchun: { "code": "…", "bookId": "…", "format": "EBOOK" }
   → { "valid": true, "discountPercent": 10, "discountAmount": 30000, "finalPrice": 269999, … }
   → 400 + message — xatoni maydon ostida ko'rsating
   ```
2. Buyurtmaga kodni qo'shing:
   - obuna: `POST /subscriptions/subscribe { planId, promoCode }`;
   - kitob: `POST /purchases { bookId, format, promoCode }`.
3. Kod yaroqsiz bo'lsa, buyurtma **yaratilmaydi** (`400`). Ilova jimgina
   to'liq narxga o'tib ketmasin, xatoni ko'rsatsin.
4. To'lov ekranidagi "Jami" — javobdagi `amount`.

Flag: `GET /app-config` → `featureFlags["payments.promoCodes"]`. Promokod
maydoni faqat `true` bo'lganda ko'rsatiladi. Stagingda u **yoqilgan**.

## 4. Kitob formati bo'yicha narx (B5 / M9)

Kitobni elektron, audio yoki ikkalasini birga sotib olish mumkin. Batafsil:
`BACKEND_API.md` §3.31c.

- `GET /books/:id` → `price` (ikkalasi), `ebookPrice`, `audioPrice`.
  - Qiymat `null` bo'lsa, o'sha variant sotilmaydi. Tugmasini ko'rsatmang.
- Xarid: `POST /purchases { bookId, format: "EBOOK" | "AUDIO" | "BOTH" }`.
  `format` berilmasa `BOTH` deb olinadi.
- Kirish format bo'yicha beriladi: elektron variantni olgan odam audioni
  ocholmaydi.
- `GET /purchases/me` dagi `format` dan foydalanuvchida nima borligini
  bilib oling va faqat **yetishmayotgan** formatni taklif qiling.
  - Ikkinchi format o'z narxida sotiladi.
  - Bor formatni yana sotib olishga urinilsa `400` keladi
    (`purchase.buy_missing_format`).
- Eski xaridlar (`format: null`) ikkala formatni ham ochadi.

## 5. Trafik manbasi (kampaniya havolasi)

Foydalanuvchi qaysi reklamadan kelganini bilish uchun. Batafsil:
`BACKEND_API.md` §3.31a.

1. Havola `https://falaqnashr.uz/ochish?manba=instagram-dekabr` shaklida
   keladi. Bu mavjud universal havola, yangi yo'l kerak emas.
   `manba` qiymatini (u bo'lmasa `utm_source` ni) saqlab qo'ying.
2. Ixtiyoriy qadam: `GET /traffic-sources/instagram-dekabr`. Bu so'rov
   kirishsiz ishlaydi. Javobda `promoCode` bo'lsa, uni promokod maydoniga
   oldindan qo'yib qo'ying.
3. Ro'yxatdan o'tishda `"source": "instagram-dekabr"` ni yuboring:
   `POST /auth/request-otp`, `/auth/google` yoki `/auth/apple`.
   - Noto'g'ri qiymat jimgina tashlanadi, ro'yxatdan o'tish to'xtamaydi.

## 6. Referal: do'stga sinov, taklif qilganga 90 kun (B11 / M14)

Hozirgi yong'oq mukofoti saqlanadi, bu dastur uning **ustiga** qo'shiladi.
Batafsil: `BACKEND_API.md` §3.13.

- **Do'st (kod kirituvchi):** `POST /invites/redeem` javobida
  `trial: { days: 3, expiresAt }` yoki `trial: null` keladi.
  - `trial` bo'lsa, "Sizga 3 kunlik obuna berildi" deb ko'rsating.
  - Sinov faqat yangi hisobga beriladi (7 kungacha, avval obunasi
    bo'lmagan, boshqa qurilmada).
- **Taklif qiluvchi:** `POST /me/invites` (taklif kodi ekrani) → `subscriptionProgram`:
  ```json
  {
    "enabled": true,
    "paidFriends": 2,
    "friendsPerReward": 5,
    "progress": 2,
    "rewardsEarned": 0,
    "completed": false,
    "inviterRewardDays": 90,
    "inviteeTrialDays": 3
  }
  ```

  - Hisoblagich: "`progress` / `friendsPerReward` do'st obuna oldi".
  - `completed: true` — 90 kun berib bo'lingan. Mukofot **bir marta**
    beriladi, keyin hisoblagich 5/5 da qoladi: "Mukofot olindi" deb
    ko'rsating.
  - `enabled: false` bo'lsa, blokni yashiring.
- Shartlar matni uchun: `GET /app-config` → `invites.subscriptionProgram`.
- Mukofot berilganda bildirishnoma (`ACHIEVEMENT`) server tomonidan
  yuboriladi.
- Eksklyuziv (sotuvdagi) kitoblarni sinov va mukofot obunasi ochmaydi.

## 7. Sovg'a obuna (B13 / M16)

Batafsil: `BACKEND_API.md` §3.31e.

**Sovg'a qilish:**

1. `POST /gifts { planId, recipientPhone?, message? }` → `{ id, code, amount, status: "PENDING" }`.
2. To'lov odatdagi Payme yo'li bilan: `POST /payments/payme/checkout
{ type: "gift", orderId: id }`, keyin holatni avvalgidek so'rab turing.
   - Saqlangan karta bilan to'lash ham ishlaydi.
   - Promokod va kirish narxi sovg'aga qo'llanmaydi.
3. To'langandan keyin `code` ni ulashing: havola yoki matn
   (`K7QM-2XRP-9HTA`).
4. `GET /gifts/sent` — yuborilgan sovg'alar va holati.

**Sovg'ani qabul qilish:**

- `GET /gifts/:code` — sovg'a kartasi: tarif, jo'natuvchi, tabrik,
  `availability`, `canRedeem`.
- `GET /gifts/received` — shu raqamga atalgan va hali olinmagan sovg'alar.
  Ilova ochilganda tekshirib, "Sizga sovg'a bor" deb ko'rsating.
- `POST /gifts/redeem { code }` → `{ plan, startsAt, expiresAt }`.
- Xatolar:
  - `400`: `gift.redeemed`, `gift.expired`, `gift.refunded`;
  - `403`: `gift.wrong_recipient`;
  - `404`: `gift.not_found`.
- **Kelishish kerak:** sovg'a havolasining manzili va uni ilova ochishi
  (universal link). Backend kodni qabul qiladi, havola formatini mobil
  bilan birga tanlaymiz.

## 8. Ro'yxatdan keyingi so'rovnoma (B12 / M15)

Batafsil: `BACKEND_API.md` §3.31b.

- **Qachon ko'rsatiladi:** `GET /users/me` → `surveyCompletedAt === null`
  va `GET /app-config` → `survey.enabled === true`. Bir marta ko'rsatiladi,
  mavjud foydalanuvchilarga ham.
- **Yuborish:**
  `POST /users/me/survey { birthYear, gender, regionCode, heardFrom }`.
  - Hamma maydon ixtiyoriy.
  - "O'tkazib yuborish" bosilsa, bo'sh `{}` yuboring: so'rovnoma boshqa
    chiqmaydi.
- **Maydon qiymatlari:**
  - `gender` — `MALE` yoki `FEMALE`.
  - `regionCode` — `app-config.regions` dan.
  - `heardFrom` — `app-config.survey.heardFromOptions[].code` dan
    (variantlar adminkadan keladi, ilovaga yozmang).
- **Xatolar:** `400` — `survey.invalid_birth_year`, `auth.unknown_region`
  yoki `survey.unknown_heard_from`.

## 9. Audioni oflayn tinglash faqat obunada (B8 / M11)

Batafsil: `BACKEND_API.md` §3.34a.

- Yuklab olish tugmasi bosilganda `POST /books/:id/content` ga
  `"offline": true` qo'shing.
- `403` va `code: "OFFLINE_REQUIRES_SUBSCRIPTION"` kelsa, "Obuna bilan
  oflayn tinglang" deb obuna ekraniga yo'naltiring.
- Onlayn tinglash bepul kitobda hammaga ochiq. Faqat litsenziya qisqa
  (`expiresAt` taxminan 1 soat). Muddat tugagach, avvalgidek qayta
  `POST .../content` chaqiring.
- Tugmani oldindan yashirish ham mumkin: kitob `accessType: FREE`, audio
  format va audioni qamraydigan faol obuna yo'q.

## 10. Eksklyuziv kitob keyin obunaga o'tadi (B6)

- `GET /books/:id` → `subscriptionFrom` (sana yoki `null`). Kitob
  `accessType: PURCHASE` va sana kelajakda bo'lsa, "15-yanvardan obunada
  ham" yozuvini ko'rsatish mumkin.
- Sana kelganda server kitobni o'zi obunaga o'tkazadi (`accessType:
SUBSCRIPTION`). Ilovada alohida mantiq kerak emas.
- Kitobni sotib olganlar unga muddatsiz kiraveradi.

---

## Stagingda sinash

- **Manzil:** `https://<STAGING_DOMEN>/api/v1`. Test raqam va OTP
  bo'yicha qoidalar: `STAGING_MOBILE.md`.
- **Yoqilgan sozlamalar:** `payments.promoCodes` va
  `referral.subscriptionProgram.enabled`. Sinov promokodi kerak bo'lsa,
  adminkadan yaratiladi yoki backend jamoasidan so'rang.
- **To'lovlar haqiqiy pul** (Payme prod kassasi).

## Savollar

Javob shakli hujjatdan farq qilsa yoki xato kodi tushunarsiz bo'lsa,
endpoint, so'rov va javobni yuboring. Bunday holatda server tuzatiladi,
ilovada chetlab o'tish yozilmaydi.
