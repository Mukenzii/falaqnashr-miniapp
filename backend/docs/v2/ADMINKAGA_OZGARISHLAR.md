# Admin panel jamoasiga — 2026-11-05 dagi backend o'zgarishlari

> Muhit: https://<STAGING_DOMEN> · API: `/api/v1`
>
> Har qatorda: **nima o'zgardi** va **panelda nima qilish kerak**.

---

## 1. Yangi endpoint

### `GET /admin/notifications/template-vars`

Har bir bildirishnoma shabloni uchun **server to'ldiradigan**
o'zgaruvchilar ro'yxati.

```json
{
  "global": ["name"],
  "templates": [
    { "code": "REMINDER_GOAL",
      "vars": ["left","goalMinutes","minutesToday","bookTitle","chapter","bookId"],
      "allowed": ["name","left","goalMinutes","minutesToday","bookTitle","chapter","bookId"] },
    { "code": "GIFT_READY", "vars": ["title"], "allowed": ["name","title"] },
    { "code": "NEW_BOOK", "vars": ["bookTitle","bookId"], "allowed": ["bookTitle","bookId"] },
    { "code": "APP_UPDATE", "vars": [], "allowed": [] }
  ]
}
```

- `allowed` — shu kodda yozilishi mumkin bo'lgan **hamma** nom
  (`global` qo'shilgan holda). Shablon tahrirlash formasida
  shundan ko'rsatma/avtotoʻldirish qilsangiz bo'ladi.
- `allowed: []` — bu shablonda o'zgaruvchi **ishlatilmaydi**
  (`APP_UPDATE`: server versiya raqamini bilmaydi).

→ **Panelda:** o'zgaruvchilar ro'yxatini o'zingizda saqlamang —
shu endpointdan oling. (Siz so'raganingizdek, tekshirish ham
serverda, pastga qarang.)

---

## 2. Server endi tekshiradi — panel nimani kutishi kerak

### Shablon saqlashda

`PUT /admin/settings/notificationTemplates` — matnda ruxsat
etilmagan `{x}` bo'lsa **400** va xabarda ruxsat etilganlar
ro'yxati:

```
NEW_BOOK: noma'lum o'zgaruvchi — {title}. Ruxsat etilganlari: {bookTitle}, {bookId}
```

Tekshiruv `title`, `body`, `eyebrow`, `deepLink`, `actions[]`
(yorliq va havola) va `meta[]` ni qamraydi — ya'ni
`falaq://book/{bookld}` kabi xato yozilgan havola ham ushlanadi.

### Yuborish formasida (`POST /admin/notifications/send`)

Bu yo'lda server **faqat kitob** o'zgaruvchilarini to'ldiradi:

| Shart | Natija |
|---|---|
| `{bookTitle}` / `{bookId}` + kitob biriktirilgan (`refId`) + tur kitob havolasini ko'taradi | ✅ to'ldiriladi (matnda, `deepLink` da, tugma va chiplarda) |
| Kitob biriktirilmagan | **400** `NOTIFICATION_PLACEHOLDER_NOT_SUPPORTED` |
| Tur `SYSTEM` / `ACHIEVEMENT` / `SUBSCRIPTION_EXPIRY` | **400** (bu turlar kitob havolasini ko'tarmaydi) |
| Kitob bazada yo'q | **400** `NOTIFICATION_BOOK_NOT_FOUND` |
| Boshqa nom (`{title}`, `{name}`…) | **400** |

`{name}` bu formada **ishlamaydi**: tarqatma til bo'yicha
guruhlab, bitta yozuv bilan ketadi.

Uzun matndan qo'rqmang: sarlavha 200, eyebrow 100 belgiga
qisqartiriladi va bu **o'zgaruvchi qo'yilgandan keyin** bo'ladi.

→ **Panelda:** formada "kitob biriktirish" maydoni o'zgaruvchi
ishlatilganda majburiy bo'lsin, xato kodlarini matn bilan
ko'rsatsangiz yaxshi.

---

## 3. Sozlamalardagi yangi maydonlar (admin tahrirlaydi)

| Kalit | Yangi maydon | Nima qiladi |
|---|---|---|
| `yearlyChallenge` | `targetsByYear` (`{"2026": 4}`) | Yil bo'yicha maqsad. Ro'yxatda yo'q yil `defaultTargetBooks` (24) ni oladi — 2027-yil 1-yanvarda o'zi 24 ga qaytadi. |
| `yearlyChallenge` | `startDate` (`"YYYY-MM-DD"` yoki `null`) | **v2 launch kuni.** "Ortda/oldinda" hisobi shundan boshlanadi va eski (v1) o'qishlar shu kungacha sanaladi. `null` — reja ishlamaydi (kutilgan 0) va eski o'qishlar sanalmaydi. **Prodga chiqishda yoziladi.** |
| `prizes.tables[]` | `autoAward.minMinutes` (10) | Do'stlar sovrini uchun "ishtirokchi" deb hisoblanish chegarasi. Reytingdagi `minMinutesToAppear` dan **mustaqil**. |

**O'zgargan standartlar:**

| Kalit | Edi | Bo'ldi | Nega |
|---|---|---|---|
| `reviewModeration.moderationMode` | `POST` | ~~`PRE`~~ → **`POST`** | **2026-11-13 da bekor qilindi:** standart `POST` ga qaytarildi (sharh darhol ko'rinadi). `PRE` ga o'tish 2026-11-05 da xato kiritilgan edi — mahsulot egasi bunday qarorni qabul qilmagan. Hozir prodda ham, stagingda ham `POST`. Batafsil: `moderation.md` §7.3. |
| `leaderboards.types[]` `YEAR` | `isEnabled: true` | **`false`** | "Yil kitobxoni 2026" o'chirildi (mahsulot egasi). 2027-yil 1-yanvarda **siz yoqasiz** — ikkala `YEAR` turini `isEnabled: true` qilib. |
| `leaderboards.types[]` FRIENDS `minMinutesToAppear` | 10 | **0** | Do'stlar ro'yxatida hamma do'st ko'rinishi uchun. GLOBAL da 10 qoladi. |
| `avatars` `KITOBXON`, `BOGBON` | `DEFAULT` | **`LEVEL` / 2** | 2-darajada ochiladi (dizayn va mukofotlar yo'li shuni va'da qiladi). |
| `yearlyChallenge.defaultTargetBooks` ko'rinishi | 24 | **4** (2026 uchun) | `app-config` **amaldagi** maqsadni beradi, ya'ni mobil karta "24 kitob" deb yozib, progressni `/4` bo'yicha chizmaydi. |

---

## 3b. `yearlyChallenge.startsAt` / `endsAt` — **olib tashlandi**

Savolingizga javob: **ha, panelda ham olib tashlang.**

- Server bu ikki maydonni **o'qimaydi**: hisob oynasi har doim
  kalendar yil (`{year}-01-01` … `{year}-12-31`). Parser ularni
  tushirib yuboradi.
- **Lekin yuborilgani zararsiz emas edi:** `PUT /admin/settings/:key`
  qiymatni **butunlay** saqlaydi, `app-config` esa yaqinginagacha
  saqlangan maydonlarni o'zi bilan olib chiqardi — ya'ni
  `startsAt`/`endsAt` **mobilga chiqib ketardi** va ilova oynani
  shundan hisoblashi mumkin edi. Siz to'g'ri sezgansiz.
- 2026-11-05 da proyeksiya **oq ro'yxatga** o'tkazildi: endi
  `app-config.yearlyChallenge` da faqat `year`, `title`,
  `defaultTargetBooks`, `userCanChangeTarget`, `targetOptions`,
  `countsAudio` bo'ladi. Eski maydon saqlanib qolgan bo'lsa ham
  ilovaga chiqmaydi.
- Hujjatlar tuzatildi (`v2-api/social.md` §2, `ADMIN_PANEL.md`
  §2.12) — eski qatorlar "olib tashlandi" deb belgilandi.

**Yil almashishi uchun ham hech narsa qilish kerak emas:** server
`max(sozlamadagi year, joriy yil)` ni oladi, ya'ni 1-yanvarda
marafon o'zi yangi yilga o'tadi va o'sha yilning maqsadini
ishlatadi (`targetsByYear` da yo'q bo'lsa — `defaultTargetBooks`,
ya'ni 24).

**O'rniga ikki yangi maydon** (3-bo'limdagi jadvalda):
`targetsByYear` va `startDate`. Ikkisi ham **faqat server** —
`app-config` ga chiqmaydi, lekin panelda tahrirlanadi.

---

## 3c. Avtomatik yangilash — **yangi**, Q12 qarori bekor qilindi

Mahsulot qarori o'zgardi: v2 da obuna **avtomatik yangilanadi**.
Foydalanuvchi kartani ilovada bir marta saqlaydi (karta raqami bizning
serverga **tushmaydi** — ilova Payme bilan to'g'ridan ishlaydi), keyin
muddat tugaydigan kuni kartadan **o'sha paytdagi** tarif narxi
yechiladi.

### Yangi sozlama bloki: `subscription.autoRenew`

| Maydon | Standart | Nima qiladi |
|---|---|---|
| `isEnabled` | `true` | **Rubilnik.** `false` — hech kimdan pul yechilmaydi va eslatma ketmaydi; o'shanda avtomatik obunachilar oddiy "obunangiz tugayapti" ogohlantirishini oladi (ya'ni jimgina kirishni yo'qotmaydi). |
| `reminderDays` | `3` | Necha kun oldin "yangilanadi" deb eslatiladi. |
| `maxAttempts` | `3` | Ketma-ket urinishlar (muddat kuni + ikki kun). Chegarada bayroq o'chadi va xabar beriladi. |

→ **Panelda:** shu uchta maydon uchun forma. `isEnabled` ni o'chirish —
pulga tegadigan amal, tasdiq oynasi qo'ysangiz yaxshi.

### `paymentMethods` → `PAYME.supportsAutoRenew` endi `true`

Ilova "avtomatik yangilanadi" yozuvini shundan biladi. `OCTOBANK` da
`false` qoladi — integratsiyasi yo'q.

### Uchta yangi bildirishnoma shabloni

| Kod | Turi | O'chirish | Matn haqida |
|---|---|---|---|
| `SUBSCRIPTION_RENEW_SOON` | `SUBSCRIPTION_EXPIRY` | Foydalanuvchi o'chira oladi | "{days} kundan keyin yangilanadi, {amount} so'm yechiladi" |
| `SUBSCRIPTION_RENEWED` | `SYSTEM` | **Yo'q** | Kartadan pul yechilgani haqidagi xabarni jim qilib qo'yish mumkin emas |
| `SUBSCRIPTION_RENEW_FAILED` | `SYSTEM` | **Yo'q** | Kirish huquqi yo'qolishi haqida |

O'zgaruvchilari: `{plan}`, `{date}`, `{amount}`, `SUBSCRIPTION_RENEW_SOON`
da `{days}`. Har doimgidek `GET /admin/notifications/template-vars` dan
oling — matnni saqlashda server tekshiradi.

**Diqqat:** avtomatik yangilanadigan obunaga eski `SUBSCRIPTION_EXPIRY`
("tugaydi, uzaytiring") **yuborilmaydi**. Ikkisi bir odamga ketsa
qarama-qarshi bo'lardi.

### Yo'l-yo'lakay topilgan xato: oltita shablon ishlamagan

`STREAK_MILESTONE`, `STREAK_RESET`, `FREEZE_USED`, `REWARD_UNLOCKED`,
`REVIEW_APPROVED`, `INVITE_ACCEPTED` — bu shablonlar sozlamada bor,
kod ularni **yuboradi**, lekin server ro'yxatida yo'q bo'lgani uchun
**hech qachon yetib bormagan**: noma'lum kod jimgina tashlanardi.
Tuzatildi. Ya'ni panelda tahrirlagan matnlaringiz endi haqiqatan
ishlaydi — matnlarni bir ko'rib chiqsangiz yaxshi bo'lardi.

### Stagingda sinash uchun arzon tarif kerak

Payme test kabinetini yoqmadi, ya'ni sinov **haqiqiy kassada** bo'ladi.
Server himoya sifatida stagingda **5 000 so'mdan** qimmat to'lovni rad
etadi. Hozirgi eng arzon tarif 20 000 so'm — ya'ni mobil jamoa hech
narsani to'lay olmaydi.

**Iltimos:** stagingdagi bitta tarifning narxini vaqtincha **1 000
so'm** qilib qo'ying (masalan *Silver · 1 oy*). Yangi tarif yaratish
ishlamaydi: "har tier uchun har `periodMonths` dan ko'pi bilan bitta
faol tarif" validatsiyasiga uriladi. Stagingdagi narx tijoriy ma'noga
ega emas.

Prodda bu chegara **yo'q** — haqiqiy narxlar o'z holida ishlaydi.

### Tarif narxini o'zgartirish

Avtomatik yangilashda **o'sha paytdagi** narx olinadi, xarid vaqtidagi
narx emas. Ya'ni narxni oshirsangiz, keyingi yangilanishda yangi narx
yechiladi. Tarifni `isActive: false` qilsangiz yoki o'chirsangiz —
yangilash **to'xtaydi** (endi sotilmaydigan mahsulot uchun pul
yechilmaydi) va foydalanuvchiga xabar beriladi.

---

## 4. Diqqat talab qiladigan ikki narsa

### `moderationReason` foydalanuvchiga ko'rinadi

Sharhni rad etganda yozgan sabab **muallifga ko'rsatiladi**
(`GET /books/:id/reviews` da o'z sharhi bilan birga). Ichki yozuv
emas — moderator uchun forma yonida eslatma qo'ysangiz yaxshi
bo'lardi ("Bu matnni sharh egasi o'qiydi").

### Sozlama saqlashdagi xatolar ro'yxat bo'lib keladi

`PUT /admin/settings/:key` → **400**, `message` **massiv**:
har bir buzilgan invariant alohida qator. Panelda hammasini
ko'rsatsangiz, admin bir urinishda tuzatadi.

---

## 5. Stagingda sinash uchun

- **Demo bannerlar** barcha v2 maqsadlari bilan qo'yildi:
  `PLAN`, `SUBSCRIPTION_PAGE`, `REWARDS`, `LEADERBOARD`,
  `BOOK_LISTEN` (`npm run seed:banners-v2`, faqat staging/dev).
- **Ikki demo sharh tasdiqlanmagan** holatda turibdi — panelda
  tasdiqlab, katalogdagi bahoning qaytishini ko'rsangiz bo'ladi.
  (Rejim `POST` ga qaytarilgani uchun yangi sharhlar darhol
  ko'rinadi; moderatsiya navbati faqat avtomatik filtrga ilingan
  sharhlar uchun ishlaydi.)
- **Marafon:** `yearlyChallenge.startDate` ga sana qo'ysangiz,
  reja va eski o'qishlar hisobi ishlaydi.

---

## 6. Ma'lumotnoma

| Hujjat | Nima bor |
|---|---|
| `ADMIN_PANEL.md` | Har bir sozlama kaliti, maydonlar va qiymat chegaralari |
| `ADMIN_API.md` | Admin endpointlari, qarorlar (D-raqamlari) |
| `v2-api/moderation.md` | Sharh moderatsiyasi (§7.3), `moderationMode` |
| `v2-api/commerce-notifications-support.md` | Shablonlar va o'zgaruvchilar jadvali (§8) |
| `SAVOLLAR.md` → **C2** | Shablon o'zgaruvchilari bo'yicha to'liq javob |
| `PAYME_SUBSCRIBE.md` | Payme Subscribe API: karta, to'lov, avtomatik yangilash — to'liq |
| `BACKEND_API.md` → **§6.5, §7** | Mahsulot qarorlari va "hujjat ≠ server" tasdiqlari |
