# Admin panelga: dekabr o'zgarishlari (2026-12-12 … 14)

Taqdimotdagi yangi funksiyalarning backend qismi tayyor va **stagingda**
ishlab turibdi. Bu hujjat — admin panel dasturchisi uchun qisqa ro'yxat:
qaysi ekran qo'shiladi, qaysi formaga maydon qo'shiladi. To'liq shartnoma
`ADMIN_PANEL.md` dagi ko'rsatilgan bo'limlarda, endpointlar Swagger'da
(`/api/docs`). Stagingga kirish: `STAGING_ADMIN.md`.

**Umumiy qoidalar:**

- Hamma o'zgarish qo'shimcha: eski panel buzilmaydi. Har bir bandni
  alohida chiqarish mumkin.
- Yangi **so'rov** maydonlarini (kitob formasi, tarif formasi, promokod)
  faqat backend prodga chiqqandan keyin yuboring. Eski server noma'lum
  maydonga `400` qaytaradi.
- `PUT /admin/settings/:key` **butun qiymatni almashtiradi**. Blokni
  saqlaganda o'sha kalitning boshqa maydonlarini ham yuboring, aks holda
  ular o'chib ketadi.

## Ro'yxat

| #   | Nima                                                         | Ish turi                                  | Ustuvorlik | Bo'lim |
| --- | ------------------------------------------------------------ | ----------------------------------------- | ---------- | ------ |
| 1   | Ikki tarifga o'tish: kirish narxi, voris tarif               | tarif formasi + 3 maydon                  | P0         | §2.24a |
| 2   | Promokod: eng kam yakuniy narx                               | promokod formasi + 1 maydon               | P0         | §2.25  |
| 3   | Trafik manbalari (kampaniya havolalari)                      | **yangi ekran** + foydalanuvchilar filtri | P0         | §2.33  |
| 4   | Kitob narxi formatlar bo'yicha                               | kitob formasi + 2 maydon                  | P0         | §2.35  |
| 5   | Mahsulot hisobotlari: DAU/WAU/MAU, voronka, retention, churn | **yangi ekran** (grafiklar)               | P0         | §2.38  |
| 6   | Top kitoblar va kategoriyalar — yangi tartiblash             | mavjud vidjet                             | P0         | §2.39  |
| 7   | So'rovnoma sozlamasi va demografiya hisoboti                 | sozlama + **yangi hisobot**               | P1         | §2.34  |
| 8   | Eksklyuziv davr: obunaga o'tish sanasi                       | kitob formasi + 1 maydon                  | P1         | §2.36  |
| 9   | Referal: sinov va "5 do'st → 90 kun"                         | sozlama bloki                             | P1         | §2.37  |
| 10  | Foydalanuvchi kartasida faollik; top o'quvchilar             | karta bloki + **yangi ro'yxat**           | P1         | §2.40  |

---

## 1. Ikki tarifga o'tish (§2.24a)

Tarif formasiga uchta maydon qo'shiladi:

- **Kirish narxi** (`introPrice`) va **oyna, soat** (`introWindowHours`).
  Ikkalasi birga to'ldiriladi yoki birga bo'sh qoladi. Misol: yillik
  159 999, 72 soat.
- **O'rnini bosuvchi tarif** (`successorPlanId`) — tanlash ro'yxati.
  Sotuvdan olingan tarif obunachilarining avtomatik yangilanishi shu
  tarifga o'tadi.

Prodda o'tish tartibi (4 qadam) §2.24a da yozilgan. Uni admin
bajaradi, panel faqat maydonlarni beradi.

## 2. Promokod: eng kam yakuniy narx (§2.25)

- Promokod formasiga `minFinalAmount` (so'm, bo'sh — chegara yo'q)
  qo'shiladi.
- Chegirma narxni shu chegaradan pastga tushirmaydi. Qaror: yillik uchun
  **120 000**.
- Promokodning ilovada ko'rinishi `featureFlags["payments.promoCodes"]`
  bilan yoqiladi. Stagingda yoqilgan.

## 3. Trafik manbalari (§2.33)

- **Yangi ekran** `/admin/traffic-sources`: kampaniyalar ro'yxati, tayyor
  havola (nusxalash tugmasi bilan), ro'yxatdan o'tganlar, to'lov
  qilganlar, tushum.
- **Shakl maydonlari:** `code`, `name`, `promoCodeId`, `note`, `isActive`.
- **Kodni o'zgartirish:** faqat hech kim kelmagan kampaniyada mumkin.
  Aks holda maydonni bloklang (`400 traffic.code_in_use`).
- **Foydalanuvchilar ro'yxati** (`/admin/users`): `sourceCode` ustuni va
  `?source=<kod>` filtri qo'shildi. `?source=none` — manbasi yo'qlar.

## 4. Kitob narxi formatlar bo'yicha (§2.35)

Kitob formasiga, faqat `accessType: PURCHASE` da, yangi maydonlar:

| Maydon       | Yorliq                         |
| ------------ | ------------------------------ |
| `price`      | Ikkalasi narxi (mavjud maydon) |
| `ebookPrice` | Faqat elektron (yangi)         |
| `audioPrice` | Faqat audio (yangi)            |

- Ikki formatli kitobda ikkala format narxi birga qo'yiladi yoki birga
  bo'sh qoladi. Aks holda `400 catalog.format_prices_incomplete`.
- Kitobda nashri yo'q format uchun maydonni o'chirib qo'ying.
- Sotuvlar ro'yxatiga (`GET /admin/sales`) `format` ustuni qo'shildi:
  `EBOOK | AUDIO | BOTH`, eski xaridlarda `null`.

## 5. Mahsulot hisobotlari (§2.38)

Yangi "Hisobotlar" ekrani. To'rtta endpoint, hammasi `from`/`to` bilan:

- `GET /admin/stats/active-users` — DAU / WAU / MAU va kunlik grafik
  (faol va o'qiganlar);
- `GET /admin/stats/funnel` — ro'yxatdan o'tish → birinchi kitob →
  sinov → to'lov;
- `GET /admin/stats/retention?interval=day|week|month` — kogorta jadvali;
- `GET /admin/stats/churn` — oy bo'yicha tugagan obunalardan nechtasi
  7 kun ichida uzaytirilmagan.

Prod nusxasidagi namunaviy raqamlar va javob shakli §2.38 da.

## 6. Top kitoblar va kategoriyalar (§2.39)

- Avval vidjet "Ma'lumot yo'q" ko'rsatardi, endi to'g'ri ishlaydi.
- `by` uchun yangi qiymatlar qo'shildi: `engagement` (standart),
  `minutes`, `completions`.
- Davr `from`/`to` bilan beriladi. Tartiblash tanlovini panelga qo'shing.

## 7. So'rovnoma va demografiya (§2.34)

- **Sozlama** `PUT /admin/settings/survey`: `enabled` va "qayerdan
  eshitdingiz" variantlari (4 tilda).
  - Variant kodi o'zgarmaydi.
  - Variantni o'chirib bo'lmaydi, faqat `isActive: false` qilinadi.
- **Hisobot** `GET /admin/stats/demographics?from=&to=&source=`: yosh
  guruhlari, jins, viloyat va "qayerdan eshitdi".
  - `source` filtri bilan kampaniya bo'yicha ko'rish mumkin (§3).

## 8. Eksklyuziv davr (§2.36)

- Kitob formasiga, faqat `PURCHASE` da: **"Obunaga o'tish sanasi"**
  (`subscriptionFrom`).
- Sana kelganda kitob o'zi obunaga o'tadi (soat boshida). Sotib olganlar
  kitobni saqlab qoladi.

## 9. Referal: sinov va 90 kun (§2.37)

- `PUT /admin/settings/referral` ga `subscriptionProgram` bloki
  qo'shildi: `enabled`, `inviteeTrialDays` (3),
  `inviteeMaxAccountAgeDays` (7), `inviterRewardDays` (90),
  `friendsPerReward` (5).
- Mukofot **bir marta** beriladi (2026-12-14 qarori).
- **Diqqat:** butun `referral` qiymatini yuboring, faqat blokni emas.
- Admin taklifni rad etsa, do'stga berilgan sinov ham to'xtaydi.
- Stagingda dastur yoqilgan.

## 10. Foydalanuvchi faolligi va top o'quvchilar (§2.40)

- **Foydalanuvchi kartasiga "Faollik" bloki:**
  `GET /admin/users/:userId/activity?days=30`.
  - Oxirgi kirgan kun, daqiqalar (bugun, 7 kun, 30 kun, jami), seriya.
  - Kitoblar: boshlangan, tugatilgan, davom etayotgan.
  - Oxirgi 10 kitob va kunlik grafik.
- **Yangi ro'yxat "Top o'quvchilar":**
  `GET /admin/stats/top-readers?by=minutes|books|days&limit=20&from=&to=`.
  Qatorni bosganda foydalanuvchi kartasiga o'tiladi.
- Yong'oq, daraja va nishonlar avvalgidek gamifikatsiya kartasida.

---

## Panelsiz o'zgarishlar (ma'lumot uchun)

- **Qurilma limiti 2 ta.** Uchinchi qurilmadan kirilganda ilova "qaysi
  qurilmadan chiqasiz" deb so'raydi. Admin uchun yangi ekran kerak emas.
- **Sovg'a obuna.**
  - Admin ekrani yo'q.
  - Tushum dashboard va obuna hisobotlariga avtomatik qo'shiladi.
  - Qaytarilgan sovg'a hisobga kirmaydi.
- **Bloklangan admin** endi refresh orqali ham tizimga qaytib kira
  olmaydi (oldin access muddati tugagach qayta kira olardi).
