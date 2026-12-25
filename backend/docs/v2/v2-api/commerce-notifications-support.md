# Savdo, bildirishnomalar va yordam — admin API (v2)

> Auditoriya: backend dasturchi. Holat: 2026-10-20. Avval umumiy hujjatni o'qing: [`../ADMIN_API.md`](../ADMIN_API.md).
> Talablar: `falaq_nashr/docs/v2/ADMIN_PANEL.md` §2.24–2.27, §3, §4 (2, 9), §5 (№1, 4, 5, 6); `BACKEND_API.md` §3.25, §3.30–3.32, §4.7, §6.1, **§6.3**.
> Admin kodi: `src/features/settings/` (`support.ts`, `SupportTab.tsx`, `v2doc.ts`), `src/features/plans/` (`v2.ts`, `subscriptionDoc.ts`, `PlanExtrasModal.tsx`, `SubscriptionSettingsTab.tsx`), `src/features/commerce/` (`types.ts`, `promo.ts`, `promoApi.ts`, `paymentMethods.ts`, sahifalar, `mock.ts`), `src/features/notifications/` (`api.ts`, `templates.ts`, `BroadcastV2Form.tsx`, sahifalar, `mock.ts`).
> Quyidagi standart JSON'lar shu fayllardagi `*_DEFAULTS` dan generatsiya qilingan (qisqalik uchun faqat `uz`; admin “Standart qiymatlar” bosilganda `ru`/`en`/kirill ham yoziladi).

---

## 0. Muhim: mavjud (v1) endpointlar o'zgarmaydi

Admin panel backend yangilanishidan **oldin** deploy qilinadi. Shuning uchun:

- `POST/PATCH /subscription-plans` (tarif CRUD), `POST /notifications/broadcast` va `PUT /admin/settings/contacts` tanasiga **hech qanday yangi maydon yuborilmaydi**. v2 qo'shimchalari faqat **yangi** endpointlar va **yangi** sozlama kalitlari orqali.
- Yangi endpoint hali yo'q bo'lsa (`404 / 405 / 501`) admin sahifa “backend tayyor bo'lgach ishlaydi” ko'rsatadi; v1 oqimlar (tarif yaratish/tahrirlash, oddiy broadcast, kontaktlar) ishlashda davom etadi.
- v1 **javoblariga** yangi maydon qo'shish xavfsiz (masalan `GET /subscription-plans` ga `tier`) — admin e'tiborsiz qoldiradi.

## 1. Umumiy shartnoma

| | |
|---|---|
| Sozlama hujjati | `GET /admin/settings/:key` → `data: { "key": "support", "value": {…} }`. `PUT /admin/settings/:key` ← `{ "value": … }` — **butun qiymat almashadi** (PATCH emas). Javob: saqlangan `{ key, value }`. |
| Hali saqlanmagan kalit | **`200` + `value: null`** (tavsiya). Panel `404` ga ham chidaydi (formani standartlar bilan ochadi, birinchi `PUT` kalitni yaratadi); `GET` va `PUT` ikkalasi `404` bo'lsagina “endpoint yo'q” ko'rsatiladi. |
| Kalitlar ro'yxati | Agar `PUT /admin/settings/:key` allowlist bilan ishlasa — `support`, `paymentMethods`, `notificationTemplates`, `subscription` qo'shilsin. |
| Noma'lum maydonlar | Backend hujjatni so'zma-so'z saqlaydi va noma'lum maydonni **olib tashlamaydi / rad etmaydi** (D4, `ADMIN_API.md` §1.6). Admin bu kalitlarda **to'liq ma'lum shaklni** yozadi (o'zi bilmagan maydonni qayta yubormaydi) — sxemani kengaytirish admin bilan birga. REST endpointlar (§6–§8) — oddiy DTO. |
| Ko'p tilli matn | `{ "uz", "uz-Cyrl"?, "ru"?, "en"? }` — v2 da faqat `uz` majburiy; bo'sh tarjimalar yuborilmaydi (ilova `uz` ga tushadi). Bo'sh ixtiyoriy matn — `null`. O'zgaruvchilar `{name}` ko'rinishida; admin kirill matnidagi buzilgan o'zgaruvchilarni lotindagidan tiklab yuboradi. |
| Bo'sh satr | `""` — “yo'q / ko'rsatilmasin” (masalan `instagram: ""`). Kalit butunlay yo'q bo'lsa admin standartni ko'rsatadi, shuning uchun admin `""` ni aniq yozadi. |
| Xatolar | `400` + `message` + `errors[]` (admin `message` ni ko'rsatadi). Takroriy kod — `409`. Ruxsat yo'q — `403`. |
| Audit | Har PUT/POST/PATCH/DELETE — audit jurnaliga (`before`/`after`, ADMIN_PANEL §2.32). Narx/promokod/to'lov — moliyaviy jurnal. |
| `app-config` | Ochiq kalit saqlanganda `configVersion++` → `GET /app-config` ETag yangilanadi (BACKEND_API §3.1). |
| Rol (Tavsiya, §2.32) | `finance` — tariflar, promokodlar, to'lov usullari; `support` / `content_editor` — yordam sahifasi; bildirishnomalar — `super_admin` yoki marketing. |

| Kalit | Admin sahifa | Ilovaga | Ilova qayerdan o'qiydi |
|---|---|---|---|
| `support` | Ilova → Yordam va aloqa → “Yordam sahifasi” | **ochiq** | `GET /api/v1/settings` → `data.support` (§2) |
| `paymentMethods` | Savdo → To'lov usullari | ochiq | `app-config.payments` |
| `notificationTemplates` | Ilova → Bildirishnoma shablonlari | **aralash**: `types` — ochiq; `templates`, `limits` — faqat server | `app-config.notifications.types` |
| `subscription` | Savdo → Obuna tariflari → “Obuna ekrani va darajalar” | ochiq | `app-config.subscription` (+ tariflarga embed, §6.3) |

| Yangi REST endpoint | Bo'lim |
|---|---|
| `GET /admin/subscription-plans/v2`, `PUT /admin/subscription-plans/:id/v2` | §6 |
| `GET/POST /admin/promo-codes`, `GET/PATCH/DELETE /admin/promo-codes/:id` | §7 |
| `POST /admin/promo-codes/generate` | §7.3 |
| `GET /admin/promo-codes/:id/redemptions` | §7.4 |
| `POST /admin/notifications/send` | §8 |

---

## 2. `support` — mobil “Yordam” sahifasi (ochiq, №1 — P0)

BACKEND_API §6.1 №1 va §6.3. Kontaktlar (`contacts`, v1) **o'zgarmaydi** va jonli qoladi — ikki kalit yonma-yon.

### 2.1. Saqlanadigan qiymat (admin aynan shuni yozadi)

```json
{
  "phones": ["+998 99 011 66 06"],
  "email": "support@falaq.uz",
  "telegram": "https://t.me/falaqnashr",
  "instagram": "https://www.instagram.com/falaqnashr/",
  "website": "https://falaq.uz",
  "workingHours": { "uz": "Du–Ju, 9:00–18:00", "uz-Cyrl": "Ду–Жу, 9:00–18:00", "ru": "Пн–Пт, 9:00–18:00", "en": "Mon–Fri, 9:00–18:00" },
  "faq": [
    { "question": { "uz": "Kitobni internetsiz o'qisa bo'ladimi?" }, "answer": { "uz": "Ha. Kitobni yuklab oling — u internetsiz ochiladi." } }
  ],
  "faqHidden": [
    { "question": { "uz": "…" }, "answer": { "uz": "…" }, "position": 1 }
  ]
}
```

(Standart qiymatda `faq: []`, `faqHidden: []` — dizaynda FAQ matni yo'q.)

| Maydon | Tur | Validatsiya |
|---|---|---|
| `phones` | `string[]` | 0–5 ta; har biri `^\+?[\d\s()-]{7,20}$`; raqamlari bo'yicha takrorlanmasin. Bo'sh massiv — ilova `contacts.phones` ni ko'rsatadi. |
| `email` | string | `""` yoki to'g'ri email. |
| `telegram` | string | `""` yoki `https://…` va ichida `t.me/` yoki `telegram` bo'lsin (ilova shu bo'yicha “Telegram” deb belgilaydi). |
| `instagram` | string | `""` yoki `https://…instagram.com…`. |
| `website` | string | `""` yoki `http(s)://…`. |
| `workingHours` | i18n \| `null` | `null` — ko'rsatilmaydi; obyekt bo'lsa `uz` majburiy. |
| `faq[]` | `{ question: i18n, answer: i18n }` | ≤ 50 ta (`faq` + `faqHidden`); `question.uz`, `answer.uz` majburiy. **Ilova shu ro'yxatni shu tartibda ko'rsatadi** — faqat yoqilgan savollar. |
| `faqHidden[]` | `{ question, answer, position: int ≥ 0 }` | Admin “yashirgan” savollar. **Ilova o'qimaydi.** `position` — admin ro'yxatidagi o'rni (qayta ochilganda joyiga qaytadi). |

**Nega `faqHidden`:** ilova parseri FAQ elementida `isActive`/`sortOrder` ni o'qimaydi (pastga qarang) — `faq` dagi har bir element ko'rsatiladi, tartib = massiv tartibi. Shuning uchun “yoqish/o'chirish” va “tartib” ilova kutgan shaklni buzmasdan shunday saqlanadi: `faq` = ko'rinadiganlar, `faqHidden` = yashirinlar.

### 2.2. Ochiq endpoint — `GET /api/v1/settings` (token shart emas)

```json
{ "data": {
  "contacts": { "phones": ["+998 …"], "socials": [ { "name": "Telegram kanal", "link": "https://t.me/falaqnashr" } ] },
  "support": { …2.1 dagi qiymat, `faqHidden` siz… }
} }
```

- `support` **xom** holda (i18n obyektlari bilan) qaytsin — ilova tilni o'zi tanlaydi. (`x-lang` bo'yicha satrga yassilansa ham ishlaydi: ilova satrni `{ uz: satr }` deb oladi.)
- `faqHidden` ni olib tashlash tavsiya etiladi (ilova baribir o'qimaydi).
- `support` hali saqlanmagan bo'lsa — kalitni qo'ymang yoki `null`; ilova `contacts` + oxirgi keshdan foydalanadi.
- Faqat ochiq kalitlar qaytsin (allowlist: `contacts`, `support`). Server kalitlari (`notificationTemplates` va h.k.) bu javobga **tushmasin**.

### 2.3. Ilova buni qanday o'qiydi (aniq kod)

`falaq_nashr/lib/features/settings/data/models/app_settings_model.dart` → `SupportInfoModel.from` (102–140-qatorlar):

```dart
final phones = <String>[
  if (j['phones'] is List) ...(j['phones'] as List).map(_str).whereType<String>(),
  if (_str(j['phone']) != null) _str(j['phone'])!,          // `phone` (satr) ham qabul qilinadi
];
final socials = <SocialLinkModel>[
  for (final key in const ['telegram', 'instagram', 'website'])
    if (_str(j[key]) != null) SocialLinkModel(name: key, link: _str(j[key])!),
];
for (final s in contacts.socials) {                          // support'da yo'q havolalar contacts'dan
  if (!socials.any((e) => e.link == s.link)) socials.add(s);
}
return SupportInfoModel(
  phones: phones.isNotEmpty ? phones : contacts.phones,     // support.phones bo'sh → contacts.phones
  email: _str(j['email']),
  socials: socials,
  workingHours: LocalizedText.fromJson(j['workingHours']),  // obyekt yoki satr
  faq: faqRaw is List ? faqRaw.whereType<Map>().map((m) => SupportFaqItem(
          question: LocalizedText.fromJson(m['question']),
          answer: LocalizedText.fromJson(m['answer']))).where(...).toList() : const [],
);
```

- `_str(v)` — `trim()`, bo'sh satr → `null` (ya'ni `""` = yo'q).
- Manba: `settings_remote_datasource.dart` → `GET /api/v1/settings`, `body.data`; `AppSettingsModel.fromJson` (156-qator) `data.contacts` va `data.support` ni o'qiydi.
- Ko'rsatish (`lib/features/profile/presentation/pages/support_page.dart`):
  - telefonlar, email, tarmoqlar, FAQ bo'limlari — faqat bo'sh bo'lmasa (FAQ: 255-qator);
  - ish vaqti `workingHours.localize(lang)` → “Ish vaqti: …” (177-qator);
  - tarmoq nomi havoladan: `t.me`/`telegram` → “Telegram”, `instagram` → “Instagram”, kalit `website` → “Sayt”, aks holda `contacts` dagi `name` (`_socialLabel`, 110-qator);
  - telefon, email va tarmoq hammasi bo'sh bo'lsa — “Ma'lumot yuklanmadi” holati (167-qator).
- Kesh: oxirgi muvaffaqiyatli javob 90 kun saqlanadi (`settings_cubit.dart`, `maxAge: 90 days`); ilova har ochilganda va fondan qaytganda qayta so'raydi (`main_shell.dart` → `SettingsCubit.load()`).

**Ikkala kalit birga (admin “Ilovada ko'rinishi” paneli ham shu mantiqni takrorlaydi):** telefonlar — `support.phones` bo'lsa shular, bo'lmasa `contacts.phones`; tarmoqlar — `support` dagi telegram/instagram/website + `contacts.socials` dagi boshqa havolalar (aynan bir xil `link` takrorlanmaydi). `contacts` ni o'chirmang: eski ilova versiyalari faqat uni o'qiydi.

---

## 3. `paymentMethods` — to'lov usullari (ochiq)

ADMIN_PANEL §2.26, §5 №5; qaror §4.9 / Q12: **faqat Payme**; Octobank qatori tayyor, lekin o'chiq; Click va Uzcard/Humo yo'q; IAP yo'q. **Avtomatik yangilash 2026-11-05 dan bor** (Payme Subscribe API) — ADMIN_PANEL §2.26a.

```json
{
  "methods": [
    { "code": "PAYME",    "name": {"uz":"Payme"},    "iconUrl": "", "isEnabled": true,  "sortOrder": 0, "supportsAutoRenew": true },
    { "code": "OCTOBANK", "name": {"uz":"Octobank"}, "iconUrl": "", "isEnabled": false, "sortOrder": 1, "supportsAutoRenew": false }
  ],
  "defaultMethod": "PAYME"
}
```

| Maydon | Validatsiya |
|---|---|
| `methods[].code` | `PAYME \| OCTOBANK`, har biri bir marta (ro'yxat qat'iy — qo'shish/o'chirish yo'q). |
| `name` | i18n, `uz` majburiy (brend nomi — admin transliteratsiya qilmaydi). |
| `iconUrl` | `""` (ilova o'z ikonkasini ko'rsatadi) yoki `POST /admin/uploads` URL'i. |
| `isEnabled` | Integratsiyasi yo'q provayder (`OCTOBANK`) **`true` bo'la olmaydi** → 400. Kamida bitta usul yoqilgan bo'lsin. |
| `sortOrder` | Admin ro'yxat tartibidan yozadi (0, 1, …). |
| `supportsAutoRenew` | `PAYME` da **`true`** (2026-11-05): saqlangan karta bilan avtomatik yangilash bor. `OCTOBANK` da `false` — integratsiyasi yo'q. |
| `defaultMethod` | Yoqilgan usullardan biri. |

- `app-config.payments` = `{ methods: methods.filter(isEnabled).sortBy(sortOrder).map(m => ({ code, name, iconUrl, supportsAutoRenew })), defaultMethod }` (ADMIN_PANEL §3 namunasi bilan bir xil).
- `POST /subscriptions/subscribe { paymentMethod }` o'chiq usulni rad etsin (400).
- Merchant ID / secret — muhit o'zgaruvchilari; panelda saqlanmaydi.
- Ilova hozir Payme'ni qattiq yozgan (`lib/features/subscriptions/domain/payment_provider.dart`, `PaymentGateway.available`) — `app-config.payments` ga o'tishi kerak.
- Hujjatdagi `defaultMethod: CLICK` eskirgan: standart `PAYME`. `autoRenewNote` maydoni yo'q — matn ilovada (avtomatik yangilash 2026-11-05 dan bor, ya'ni ilovadagi "avtomatik yangilanmaydi" matni yangilanishi kerak).

---

## 4. `notificationTemplates` — turlar, avtomatik shablonlar, cheklovlar (aralash)

ADMIN_PANEL §2.27, §5 №6; BACKEND_API §3.25, §4.7.

```json
{
  "types": [
    { "type": "NEW_BOOK", "name": {"uz":"Yangi kitoblar"}, "subtitle": null, "params": {}, "iconKey": "book", "category": "NEWS", "defaultEnabled": true, "userConfigurable": true, "sortOrder": 0 },
    { "type": "REMINDER", "name": {"uz":"O'qish eslatmasi"}, "subtitle": {"uz":"Har kuni {time}"}, "params": {}, "iconKey": "bell", "category": "ACHIEVEMENTS", "defaultEnabled": true, "userConfigurable": true, "sortOrder": 1 },
    { "type": "ACHIEVEMENT", "name": {"uz":"Yutuqlar va sovg'alar"}, "subtitle": {"uz":"Seriya, daraja, sovg'a qutisi"}, "params": {}, "iconKey": "gift", "category": "ACHIEVEMENTS", "defaultEnabled": true, "userConfigurable": true, "sortOrder": 2 },
    { "type": "PROMO", "name": {"uz":"Aksiyalar"}, "subtitle": null, "params": {}, "iconKey": "tag", "category": "NEWS", "defaultEnabled": false, "userConfigurable": true, "sortOrder": 3 },
    { "type": "SUBSCRIPTION_EXPIRY", "name": {"uz":"Obuna muddati"}, "subtitle": {"uz":"Tugashidan {days} kun oldin"}, "params": { "days": 3 }, "iconKey": "calendar", "category": "SYSTEM", "defaultEnabled": true, "userConfigurable": true, "sortOrder": 4 },
    { "type": "REVIEW_REPLY", "name": {"uz":"Sharhimga javob"}, "subtitle": null, "params": {}, "iconKey": "message", "category": "NEWS", "defaultEnabled": true, "userConfigurable": true, "sortOrder": 5 },
    { "type": "SYSTEM", "name": {"uz":"Ilovada yangilanish"}, "subtitle": null, "params": {}, "iconKey": "info", "category": "SYSTEM", "defaultEnabled": true, "userConfigurable": false, "sortOrder": 6 },
    { "type": "LICENSE_EXPIRY", "name": {"uz":"Litsenziya tugashi"}, "subtitle": null, "params": {}, "iconKey": "calendar", "category": "SYSTEM", "defaultEnabled": true, "userConfigurable": true, "sortOrder": 7 }
  ],
  "templates": [
    { "code": "REMINDER_GOAL", "type": "REMINDER", "isActive": true,
      "title": {"uz":"Kunlik maqsadga {left} daqiqa qoldi"}, "body": {"uz":"Bugun {minutesToday} / {goalMinutes} daqiqa o'qildi. Bir bet ham hisoblanadi."},
      "eyebrow": null, "deepLink": "falaq://book/{bookId}", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": 1 },
    { "code": "GIFT_READY", "type": "ACHIEVEMENT", "isActive": true,
      "title": {"uz":"Sovg'a qutisi tayyor!"}, "body": {"uz":"{streak} kunlik seriya uchun sovg'angizni oching"},
      "eyebrow": null, "deepLink": "", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "NEW_AUDIO_EDITION", "type": "NEW_BOOK", "isActive": true,
      "title": {"uz":"«{bookTitle}» endi audio formatda"}, "body": {"uz":"Kitoblarni audio formatini birin-ketin yuklashni boshladik"},
      "eyebrow": {"uz":"YANGI AUDIOKITOB"}, "deepLink": "falaq://book/{bookId}", "imageSource": "BOOK_COVER", "imageUrl": "",
      "actions": [ { "label": {"uz":"Tinglash"}, "deepLink": "falaq://book/{bookId}/listen" }, { "label": {"uz":"Kitob sahifasi"}, "deepLink": "falaq://book/{bookId}" } ],
      "dailyLimit": null },
    { "code": "NEW_BOOK", "type": "NEW_BOOK", "isActive": true,
      "title": {"uz":"Yangi audio kitob"}, "body": {"uz":"«{bookTitle}» kitobining endi audio formati ilovada"},
      "eyebrow": null, "deepLink": "falaq://book/{bookId}", "imageSource": "BOOK_COVER", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "APP_UPDATE", "type": "SYSTEM", "isActive": true,
      "title": {"uz":"Ilovada yangilanish"}, "body": {"uz":"Ilovadagi xatoliklar tuzatildi"},
      "eyebrow": null, "deepLink": "", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "LEVEL_UP", "type": "ACHIEVEMENT", "isActive": true,
      "title": {"uz":"Yangi daraja: {level}!"}, "body": {"uz":"{acorns} yong'oq to'pladingiz. {prev}dan {level}ga ko'tarildingiz!"},
      "eyebrow": null, "deepLink": "", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "BADGE", "type": "ACHIEVEMENT", "isActive": true,
      "title": {"uz":"Yangi nishon: «{badge}»"}, "body": {"uz":"Tabriklaymiz! Nishonlaringizni “Yutuqlar” bo'limida ko'ring."},
      "eyebrow": null, "deepLink": "", "imageSource": "BADGE_ICON", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "LEADERBOARD_WIN", "type": "ACHIEVEMENT", "isActive": true,
      "title": {"uz":"Oy g'olibi — siz!"}, "body": {"uz":"{period} reytingida {rank}-o'rinni egalladingiz. Sovrinni oling!"},
      "eyebrow": null, "deepLink": "", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "INVITE_QUALIFIED", "type": "ACHIEVEMENT", "isActive": true,
      "title": {"uz":"{friend} qo'shildi — +{amount} yong'oq"}, "body": {"uz":"Taklifingiz uchun rahmat! Yong'oqlar hisobingizga qo'shildi."},
      "eyebrow": null, "deepLink": "", "imageSource": "AVATAR", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "SUBSCRIPTION_EXPIRY", "type": "SUBSCRIPTION_EXPIRY", "isActive": true,
      "title": {"uz":"Obunangiz {days} kundan keyin tugaydi"}, "body": {"uz":"{plan} obunasi {date} da tugaydi. Uzaytirib, kitoblardan uzilmang."},
      "eyebrow": null, "deepLink": "", "imageSource": "NONE", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "REVIEW_REPLY", "type": "REVIEW_REPLY", "isActive": true,
      "title": {"uz":"Sharhingizga javob berildi"}, "body": {"uz":"Falaq Nashr «{bookTitle}» haqidagi sharhingizga javob yozdi"},
      "eyebrow": null, "deepLink": "falaq://book/{bookId}", "imageSource": "BOOK_COVER", "imageUrl": "", "actions": [], "dailyLimit": null },
    { "code": "BOOK_REQUEST_FULFILLED", "type": "NEW_BOOK", "isActive": true,
      "title": {"uz":"So'ragan kitobingiz chiqdi!"}, "body": {"uz":"«{bookTitle}» endi ilovada — o'qishni boshlang"},
      "eyebrow": null, "deepLink": "falaq://book/{bookId}", "imageSource": "BOOK_COVER", "imageUrl": "", "actions": [], "dailyLimit": null }
  ],
  "limits": { "gamificationPushMaxPerDay": 2, "quietHours": { "enabled": true, "from": "22:30", "to": "08:00" } }
}
```

### 4.1. `types` — sozlamalar ekrani (ochiq)

| Maydon | Tur / validatsiya |
|---|---|
| `type` | `NEW_BOOK \| REMINDER \| ACHIEVEMENT \| PROMO \| SUBSCRIPTION_EXPIRY \| REVIEW_REPLY \| SYSTEM \| LICENSE_EXPIRY` — ro'yxat qat'iy (8 ta, har biri bir marta). |
| `name` | i18n, `uz` majburiy. |
| `subtitle` | i18n \| `null`. Ruxsat etilgan o'zgaruvchilar: REMINDER — `{time}` (foydalanuvchining eslatma vaqti, ilova qo'yadi), SUBSCRIPTION_EXPIRY — `{days}`; boshqalarida o'zgaruvchi yo'q. (§2.27 dagi `subtitleTemplate` = shu maydon; nomi §3 namunasidek.) |
| `params.days` | Faqat SUBSCRIPTION_EXPIRY: 1–30 — **obuna tugashidan necha kun oldin eslatma** (yagona manba; §2.24 dagi `expiryReminderDaysBefore` shu). Boshqa turlarda `{}`. |
| `iconKey` | `book \| headphones \| bell \| gift \| trophy \| tag \| calendar \| message \| info` (ilovadagi ikonkalar). |
| `category` | `NEWS \| ACHIEVEMENTS \| SYSTEM` — ilovadagi “Yangiliklar \| Yutuqlar” tablari (SYSTEM — faqat “Barchasi”). |
| `defaultEnabled` | Yangi foydalanuvchida yoqilganmi (PROMO — o'chiq). |
| `userConfigurable` | `false` — sozlamalarda ko'rinmaydi va o'chirib bo'lmaydi (standartda faqat SYSTEM). `LICENSE_EXPIRY` — `true` (v2 ilovasida «Litsenziya muddati» toggle bor, ADMIN_PANEL §2.27). |
| `sortOrder` | Admin ro'yxat tartibidan yozadi. |

- `app-config.notifications.types` = `types.filter(t => t.userConfigurable).sortBy(sortOrder)` — standartda 7 ta tur (ADMIN_PANEL §3 namunasidagi 6 ta + `LICENSE_EXPIRY`). `subtitle: null` va bo'sh `params` ni tashlab yuborish mumkin.
- Server (barcha 8 tur): har bildirishnomaga `category` shu jadvaldan qo'yiladi (`NotificationDto.category`, BACKEND_API §3.25). Samarali holat: foydalanuvchi aniq tanlagan bo'lsa — o'sha (`disabledTypes`), aks holda `defaultEnabled`. `userConfigurable=false` turlar `disabledTypes` dan qat'i nazar yuboriladi.
- Ilova hozir turlar ro'yxatini qattiq yozgan va ACHIEVEMENT / SUBSCRIPTION_EXPIRY ni yashirgan (`notification_settings_page.dart`); `NotificationModel` hozir `imageUrl` ni o'qiydi, `category` — hali yo'q.

### 4.2. `templates` — avtomatik xabarlar (faqat server)

| Maydon | Tur / validatsiya |
|---|---|
| `code` | Qat'iy ro'yxat (12 ta, yuqorida). |
| `type` | Har kod uchun **o'zgarmas** (admin o'zgartirmaydi; server ham kod bo'yicha qo'ysin): foydalanuvchi shu turni o'chirgan bo'lsa yuborilmaydi. |
| `isActive` | `false` — umuman yuborilmaydi. |
| `title`, `body` | i18n, `uz` majburiy. |
| `eyebrow` | i18n \| `null` — detal sahifasidagi yuqori yozuv. |
| `deepLink` | `""` yoki havola; o'zgaruvchi bo'lishi mumkin (`falaq://book/{bookId}`). **Hozir ilova faqat kitob havolasini ochadi**: push `data` dagi `refId`/`bookId` yoki havoladagi `/book/<id>` (`application.dart`, `main_shell.dart`) — kitob shablonlarida `refId` ham yuborilsin. |
| `imageSource` | `NONE \| BOOK_COVER \| BADGE_ICON \| AVATAR \| CUSTOM` → `NotificationDto.imageUrl`: kitob muqovasi / nishon ikonkasi / do'st avatari / `imageUrl`. |
| `imageUrl` | Faqat `CUSTOM` da (`POST /admin/uploads` URL'i), boshqalarida `""`. |
| `actions[]` | ≤ 2 ta `{ label: i18n, deepLink }` — detal sahifasi tugmalari. |
| `dailyLimit` | `null` yoki 1–10 — bitta foydalanuvchiga shu shablondan kuniga ko'pi bilan (kun — Asia/Tashkent). |

**O'zgaruvchilar** (server to'ldiradi; PUT da boshqa `{x}` bo'lsa → 400). Admin ham shu ro'yxat bilan tekshiradi (`templates.ts` → `TEMPLATE_META`).

`{name}` — qabul qiluvchining ismi, **har bir** shablonda ishlatilishi
mumkin (ismi yo'q bo'lsa "kitobxon"/"читатель"), shuning uchun pastdagi
jadvalda qayta sanab o'tilmaydi.

> **O'zgaruvchilarni server tekshiradi** (2026-11-05). Admin panel
> ro'yxatni o'zida saqlamasin: `GET /admin/notifications/template-vars`
> har kod uchun ruxsat etilgan nomlarni beradi (`global` — hamma
> render qilinadigan shablonda bor `name`). Shablonni saqlashda
> ro'yxatda yo'q `{x}` bo'lsa, `PUT /admin/settings/notificationTemplates`
> **400** qaytaradi va ruxsat etilganlar ro'yxatini xabarda beradi.
> Sabab: `render` noma'lum kalitni o'z holicha qoldiradi, ya'ni
> foydalanuvchi "«{title}»" degan qavslarni ko'rardi.

| Kod | O'zgaruvchilar | Qachon |
|---|---|---|
| `REMINDER_GOAL` | `left, minutesToday, goalMinutes, bookTitle, chapter, bookId` | Foydalanuvchi eslatma vaqtida, maqsad bajarilmagan bo'lsa; kuniga 1 marta. Kitob o'zgaruvchilari **bo'lmasligi mumkin** (eslatma kitobi yo'q odamga ham boradi), shuning uchun standart matn ularga tayanmaydi |
| `GIFT_READY` | `title` | Sovg'a qutisi ochishga tayyor bo'lganda. ~~`streak`~~ olib tashlandi: quti daraja ko'tarilganda ham beriladi, ya'ni seriya bo'lmasligi mumkin |
| `NEW_AUDIO_EDITION` | `bookTitle, bookId` | Mavjud kitobga audio nashri chop etilganda. `NEW_BOOK` kabi — admin yuborishi orqali; ~~`author`, `duration`, `chapters`~~ server to'ldirmaydi |
| `NEW_BOOK` | `bookTitle, bookId` | Yangi kitob chop etilganda. **Avtomatik yuboruvchisi yo'q**: e'lon `POST /admin/notifications/send` orqali ketadi va server biriktirilgan kitobdan (`refId`) to'ldiradi. `{name}` **yo'q** (tarqatma til bo'yicha guruhlanadi), ~~`author`~~ ham yo'q |
| `APP_UPDATE` | — | Yangi versiya e'lon qilinganda (SYSTEM). ~~`version`~~ — server versiyani bilmaydi, matn tayyor bo'lishi kerak |
| `LEVEL_UP` | `level, acorns` | Daraja oshganda. ~~`prev`~~ olib tashlandi: birinchi darajada oldingisi yo'q (`previousLevel: null`) |
| `BADGE` | `badge` | Nishon ochilganda |
| `LEADERBOARD_WIN` | `rank, period, points` | Admin g'oliblarni tasdiqlagach. `period` — "Haftalik"/"Oylik"/"Yillik" (ko'p tilli) |
| `INVITE_QUALIFIED` | `friend, amount` | Taklif qilingan do'st shartni bajarganda |
| `INVITE_ACCEPTED` | `friend` | Do'st taklif kodini kiritganda (`#29.1`) — mukofotdan oldin |
| `STREAK_MILESTONE` | `days, acorns` | Seriya 7 ga karrali kunga yetganda |
| `REWARD_UNLOCKED` | `title` | Inventarga sovg'a tushganda (narvon, seriya, reyting sovrini) |
| `REVIEW_APPROVED` | `acorns, bookId` | Sharh tasdiqlanib yong'oq berilganda |
| `STREAK_RESET` | `previous, best` | Seriya uzilganda |
| `FREEZE_USED` | `streak` | Muzlatgich avtomatik ishlaganda |
| `SUBSCRIPTION_EXPIRY` | `days, plan, date` | `expiresAt − types[SUBSCRIPTION_EXPIRY].params.days`. **Avtomatik yangilanadigan obunaga yuborilmaydi** — o'rniga `SUBSCRIPTION_RENEW_SOON` |
| `SUBSCRIPTION_RENEW_SOON` | `days, plan, date, amount` | Avtomatik yangilashdan `subscription.autoRenew.reminderDays` kun oldin |
| `SUBSCRIPTION_RENEWED` | `plan, date, amount` | Kartadan pul yechilib, obuna uzaytirilganda. Turi `SYSTEM` — **o'chirib bo'lmaydi** |
| `SUBSCRIPTION_RENEW_FAILED` | `plan, date, amount` | Uch urinishdan keyin yoki karta/tarif yo'qolganda. Turi `SYSTEM` |
| `REVIEW_REPLY` | `bookTitle, bookId` | Nashriyot sharhga javob yozganda |
| `BOOK_REQUEST_FULFILLED` | `bookTitle, bookId` | Kitob so'rovi `PUBLISHED` bo'lganda — barcha so'raganlarga |

**Diqqat (2026-11-05):** `STREAK_MILESTONE`, `STREAK_RESET`,
`FREEZE_USED`, `REWARD_UNLOCKED`, `REVIEW_APPROVED` va
`INVITE_ACCEPTED` shablonlari server ro'yxatida (`TEMPLATE_TYPES`)
yo'q bo'lgani uchun **hech qachon yuborilmagan** edi — kod ularni
yuborardi, server esa noma'lum kodni jimgina tashlab yuborardi. Endi
ishlaydi va moslik testga olingan.

Oxirgi yetti qatordagi yutuq shablonlari `celebrations` hodisasidan
avtomatik yuboriladi — xarita va kechikish `BACKEND_API.md §3.10` da.

Render: foydalanuvchi tili (`users.language`) → bo'sh bo'lsa `uz`; `{x}` ni qiymat bilan almashtirish (deepLink va tugmalarda ham).

### 4.3. `limits` (faqat server)

| Maydon | Ma'nosi |
|---|---|
| `gamificationPushMaxPerDay` | 0–10. ACHIEVEMENT turidagi push'lar bitta foydalanuvchiga kuniga ko'pi bilan; oshganlari — faqat ilova ichida (in-app yozuv yaratiladi, push yo'q). 0 — gamification push umuman yo'q. |
| `quietHours.enabled/from/to` | `"HH:mm"`, Asia/Tashkent; yarim tundan o'tishi mumkin (22:30–08:00). `enabled` bo'lsa `from ≠ to`. Bu oraliqda push yuborilmaydi (in-app yozuv qoladi). **REMINDER — istisno** (vaqtni foydalanuvchi tanlagan). Qo'lda yuborishda (§8) tavsiya: push `to` vaqtigacha kechiktiriladi. |

---

## 5. `subscription` — obuna ekrani va darajalar (ochiq)

ADMIN_PANEL §2.24 (“Tarif darajasi”, “Umumiy obuna sozlamalari”), §3 `subscription` bloki.

```json
{
  "screenTitle": {"uz":"Falaq Obuna"},
  "screenSubtitle": {"uz":"Kutubxonadagi barcha kitoblar — bitta obunada."},
  "perks": [
    { "title": {"uz":"Cheksiz kitoblar"}, "subtitle": {"uz":"Barcha e-kitoblar"} },
    { "title": {"uz":"Audiokitoblar"}, "subtitle": {"uz":"Gold tarifida"} },
    { "title": {"uz":"Reklamasiz"}, "subtitle": {"uz":"Oflayn ham"} }
  ],
  "goldUpsellText": {"uz":"Audiokitoblar ham qo'shiladi — oyiga {price} so'm"},
  "tiers": [
    { "code": "SILVER", "name": {"uz":"Silver"}, "tagline": {"uz":"E-kitoblarga to'liq kirish"}, "iconUrl": "", "ringColor": "" },
    { "code": "GOLD", "name": {"uz":"Gold"}, "tagline": {"uz":"E-kitoblar va audiokitoblarga to'liq kirish"}, "iconUrl": "", "ringColor": "#FBC539" }
  ],
  "comparison": [
    { "code": "EBOOKS", "title": {"uz":"Barcha e-kitoblar"}, "silver": true, "gold": true },
    { "code": "AUDIOBOOKS", "title": {"uz":"Audiokitoblar"}, "silver": false, "gold": true },
    { "code": "OFFLINE", "title": {"uz":"Oflayn yuklab olish"}, "silver": true, "gold": true },
    { "code": "EARLY_ACCESS", "title": {"uz":"Yangi kitoblarga erta kirish"}, "silver": true, "gold": true }
  ],
  "renewalAddsToCurrent": true,
  "upgradeCarryOverRule": "CONVERT_BY_VALUE"
}
```

| Maydon | Validatsiya / ma'nosi |
|---|---|
| `screenTitle` | i18n, `uz` majburiy. |
| `screenSubtitle` | i18n \| `null`. |
| `perks[]` | ≤ 4; `title.uz` majburiy, `subtitle` i18n \| `null`. |
| `goldUpsellText` | i18n, `uz` majburiy; faqat `{price}` o'zgaruvchisi — Gold 1 oylik tarif narxi (ilova `GET /subscriptions/plans` dan qo'yadi; app-config'da shablon holida qoladi). Asosiy sahifadagi “Gold obunaga o'ting” kartasi matnining **yagona manbai** (D3) — `homeSections` da matn yo'q. |
| `tiers[]` | Qat'iy: `SILVER`, `GOLD`. `name.uz`, `tagline.uz` majburiy; `iconUrl` `""` \| URL; `ringColor` `""` \| `#RRGGBB`. |
| `comparison[]` | ≤ 8; `code` `^[A-Z][A-Z0-9_]{1,31}$`, takrorlanmas (barqaror kod); `title.uz` majburiy; `silver`/`gold` bool. |
| `renewalAddsToCurrent` | Shu tarif uzaytirilsa kunlar joriy muddat oxiriga qo'shiladi (“Joriy muddatga +30 kun qo'shiladi”). |
| `upgradeCarryOverRule` | `CONVERT_BY_VALUE` (Q11 qarori: qolgan Silver kunlari pul qiymati bo'yicha Gold kunlariga, pastga yaxlitlab) \| `ADD_REMAINING_DAYS`. |

- `app-config.subscription` = shu qiymat.
- `GET /subscriptions/plans` har tarifga (tarifning `tier` i bo'yicha, §6) `tierName` = `tiers[].name`, `tagline` = `tiers[].tagline`, `comparison` = `{ [code]: tier === 'GOLD' ? gold : silver }` qo'shsin (BACKEND_API §3.30 namunasi).
- `purchaseBonusAcorns` (+100) — bu yerda emas: Gamification → Yong'oq qoidalari (`SUBSCRIPTION_PURCHASED`). `expiryReminderDaysBefore` — §4.1 `params.days`.

---

## 6. Tariflar — v2 maydonlari (REST)

ADMIN_PANEL §2.24 (tarif jadvali), §5 №4; BACKEND_API §3.30, §6.1 №2. Mavjud `POST/PATCH /subscription-plans` (DTO: `name, description, price, oldPrice, periodDays, formats, features, iconUrl, isActive, sortOrder`) **o'zgarmaydi**; v2 maydonlari alohida yoziladi.

### 6.1. `GET /admin/subscription-plans/v2`

Barcha tariflarning saqlangan v2 maydonlari (saqlanmagan tarif ro'yxatda bo'lmaydi; hech biri bo'lmasa `[]`):

```json
[
  { "planId": "plan-gold-12", "tier": "GOLD", "periodMonths": 12, "badge": {"uz":"Eng foydali","ru":"Самый выгодный","en":"Best value"}, "isRecommended": true, "updatedAt": "2026-10-20T09:00:00Z" },
  { "planId": "plan-silver-3", "tier": "SILVER", "periodMonths": 3, "badge": null, "isRecommended": false, "updatedAt": "2026-10-20T09:01:00Z" }
]
```

(`{ items: [...] }` shakli ham qabul qilinadi.) Saqlanmagan tarif uchun admin ilovadagi taxminni “taklif” sifatida ko'rsatadi: `formats` da AUDIO bor → GOLD, aks holda SILVER; Gold'ning eng uzun muddati — “Eng foydali”, qolgan Gold — “Tavsiya”.

### 6.2. `PUT /admin/subscription-plans/:id/v2`

```json
{ "tier": "GOLD", "periodMonths": 3, "badge": {"uz":"Tavsiya","uz-Cyrl":"Тавсия","ru":"Рекомендуем","en":"Recommended"}, "isRecommended": true }
```
→ `200`, saqlangan obyekt (`planId`, `updatedAt` bilan). Butun qiymat almashadi.

| Maydon | Validatsiya |
|---|---|
| `tier` | `SILVER \| GOLD`, majburiy. |
| `periodMonths` | `1 \| 3 \| 12`, majburiy. `periodDays` bilan mos bo'lishi tavsiya (30 / 90 / 365 ±5) — admin faqat ogohlantiradi. |
| `badge` | i18n (`uz` majburiy) \| `null`. |
| `isRecommended` | bool. |

- `404` — tarif yo'q. `409` — boshqa **faol** tarif shu `tier + periodMonths` da (§2.24: har daraja + muddat uchun bitta faol tarif). Xuddi shu tekshiruv v1 `PATCH /subscription-plans/:id { isActive: true }` da ham bo'lishi tavsiya.
- Saqlash: `subscription_plans` jadvaliga ustunlar (`tier`, `period_months`, `badge jsonb`, `is_recommended`) — v1 admin javobiga ham qo'shish mumkin.

### 6.3. Ilova uchun — `GET /subscriptions/plans` (qo'shiladigan maydonlar)

> **Holat: yozildi (2026-11-03).** Ilgari bu maydonlar hujjatda bor,
> javobda yo'q edi — ya'ni ilova Silver/Gold taqqoslash ekranini
> to'ldira olmasdi (mobil blocker #1.3). `attachPlanTierInfo`
> (`src/modules/subscriptions/public-plan.projection.ts`) sozlamani
> **bir marta** o'qib har tarifga qo'shadi. `tier` saqlanmagan eski
> tarif uchun fallback ilovadagi taxmin bilan bir xil. Sozlama
> buzuq yoki urug'lanmagan bo'lsa standart ro'yxatga tushadi —
> bo'sh `comparison` ilovada "hamma narsa yo'q" bilan bir xil
> ko'rinardi.
>
> **Narx dinamik:** u tarif jadvalidan har so'rovda jonli o'qiladi,
> ya'ni adminka narxni o'zgartirsa darhol ko'rinadi.
> `discountPercent` va `pricePerMonth` ham narxdan hosila, ya'ni
> ular ham o'z-o'zidan yangilanadi. Keshda **faqat** daraja nomlari
> va taqqoslash jadvali (60 soniya) — ular kuniga bir marta ham
> o'zgarmaydi.

```json
{ "id": "plan-silver-3", "tier": "SILVER", "tierName": {"uz":"Silver"}, "tagline": {"uz":"E-kitoblarga to'liq kirish"},
  "periodDays": 90, "periodMonths": 3, "price": 69999, "oldPrice": 89997, "discountPercent": 22, "pricePerMonth": 23333,
  "formats": ["EBOOK"], "badge": null, "isRecommended": false, "sortOrder": 2,
  "features": [ … ], "comparison": { "EBOOKS": true, "AUDIOBOOKS": false, "OFFLINE": true, "EARLY_ACCESS": true }, "isActive": true }
```

- `pricePerMonth = round(price / periodMonths)`; `discountPercent` — hozirgidek `oldPrice` dan server hisoblaydi (admin kiritmaydi — v1 qarori o'zgarmadi).
- `tier` saqlanmagan bo'lsa — ilovadagi taxmin bilan bir xil fallback (`formats` → tier, `periodDays` → oy).
- `autoRenewable` va `storeProductIds` — tarif maydoni sifatida yo'q (qaror §4.2, §4.9) — admin yubormaydi. Avtomatik yangilash **tarifning** xossasi emas, foydalanuvchining tanlovi (`PATCH /subscriptions/me/auto-renew`).
- Ilova hozir `tier`/`badge` ni o'qimaydi, taxmin qiladi (`lib/features/subscriptions/domain/subscription_catalog.dart`: “backend `badge` bersa — keyin o'shandan”).

---

### 6.4. Kirish narxi va voris tarif (2026-12-12)

Taqdimot qarorlari: Gold/Silver o'rniga **ikkita tarif** (oylik 29 999, yillik 169 999, ikkalasi audio + elektron); ro'yxatdan o'tgandan keyin **3 kun ichida yillik 159 999**; joriy obunachilar muddati tugaguncha eski tarifda qoladi, **avtomatik yangilash yangi tarifga o'tadi**.

Tarifga uchta ixtiyoriy maydon qo'shildi (mavjud `POST/PATCH /admin/subscription-plans` orqali; `null` — o'chirish):

| Maydon | Qoida |
|---|---|
| `introPrice` | Kirish narxi, so'm. `price` dan **kichik** va `introWindowHours` bilan **birga** beriladi, aks holda `400`. |
| `introWindowHours` | Oyna, soat (`72` = 3 kun), 1–720. `users.created_at` dan sanaladi. |
| `successorPlanId` | Sotuvdan olinganda o'rnini bosuvchi tarif. O'zi bo'la olmaydi, zanjir aylanmaydi (`400 subscription.successor_cycle`). |

**Kirish narxi kimga:** oyna ichida va **hali pulli obuna olmagan** foydalanuvchiga (sovg'a/sovrin hisobga olinmaydi). Oyna ichida yillikni ikki marta arzon olib ustma-ust qo'yib bo'lmasin — shuning uchun faqat birinchisiga. Narx buyurtma yaratilganda hisoblanadi, lekin **to'lov paytida qayta tekshiriladi** (Payme Check/Create/Perform va checkout): pulli obuna paydo bo'lgach yoki boshqa kirish narxli buyurtma uchun pul olingach, qolgan arzon buyurtmalar `order_not_payable` bilan rad etiladi — oldindan bir nechta ochib keyin hammasini to'lash ishlamaydi. Ilova bunday holatda yangi buyurtma ochadi (u endi asosiy narxda).

**Narxni server hisoblaydi:** `POST /subscriptions/subscribe` buyurtmaga shu paytdagi narxni yozadi (`chargeAmount`), Payme cheki shundan quriladi. Promokod kirish narxi **ustiga** qo'shiladi va `minFinalAmount` chegarasi oxirida qo'llanadi (§7.1): 159 999 ga 50% → 80 000 bo'lardi, chegara 120 000.

**`GET /subscriptions/plans`** — token bilan so'ralsa har tarifda **shu foydalanuvchiga** tegishli qiymatlar:

| Maydon | |
|---|---|
| `introPrice` | Hozir amal qiladigan kirish narxi; amal qilmasa (oyna o'tgan, obuna bor, token yo'q) — `null`. Bazadagi sozlama **emas**: aks holda oynasi o'tgan odamga 159 999 ko'rsatilib, to'lovda 169 999 chiqardi. |
| `introEndsAt` | Tugash payti — ilova "chegirma 2 kun 5 soatdan keyin tugaydi" sanog'ini shundan chizadi. |

`introWindowHours` va `successorPlanId` ilovaga chiqmaydi (adminka sozlamasi). Mehmonga (token yo'q) kirish narxi ko'rsatilmaydi: oyna ro'yxatdan o'tgandan keyin boshlanadi.

**Avtomatik yangilash:** skaner tarif sotuvda bo'lsa o'zida, sotuvdan olingan bo'lsa **voris zanjiri bo'ylab birinchi faol tarifda** yangilaydi — yangi davr yangi tarif narxi va formatlari bilan. Voris topilmasa avvalgidek pul yechilmaydi va bayroq o'chiriladi. "3 kundan keyin yangilanadi" eslatmasi (`subscription.renew_soon`) **yangi** tarif nomi va narxini aytadi — odamdan boshqa summa yechiladi va bu oldindan aytilishi shart (oferta 4.6-a).

## 7. Promokodlar (REST)

ADMIN_PANEL §2.25; BACKEND_API §3.31 (`POST /promo-codes/validate`), §3.11 (sovg'adan shaxsiy kodlar), §4.8 (`promo_codes`, `promo_redemptions`).

### 7.1. Model

```json
{
  "id": "promo_falaq10",
  "code": "FALAQ10",
  "type": "PERCENT",
  "value": 10,
  "appliesTo": "SUBSCRIPTION",
  "planIds": [],
  "tierCodes": [],
  "validFrom": "2026-09-30T00:00:00.000Z",
  "validUntil": "2026-12-29T00:00:00.000Z",
  "maxRedemptions": 1000,
  "maxPerUser": 1,
  "minFinalAmount": 120000,
  "firstPurchaseOnly": false,
  "ownerUserId": null,
  "source": "CAMPAIGN",
  "note": "Kuzgi aksiya (Instagram)",
  "isActive": true,
  "redemptionsCount": 137,
  "totalDiscountAmount": 3412000,
  "createdAt": "2026-09-29T10:00:00.000Z",
  "updatedAt": "2026-10-18T10:00:00.000Z"
}
```

| Maydon | Tur / validatsiya |
|---|---|
| `code` | `^[A-Z0-9]{4,20}$`, katta harfda saqlanadi, **unikal** (registrsiz) → takror `409`. `redemptionsCount > 0` bo'lsa **boshqa qiymatga** o'zgartirib bo'lmaydi (`400`); admin PATCH'da o'sha `code` ni qaytarib yuboradi — bu xato emas. |
| `type` | `PERCENT \| FIXED`. |
| `value` | PERCENT: 1–100; FIXED: so'm, ≥ 1. |
| `appliesTo` | `SUBSCRIPTION \| BOOK \| BOTH`. |
| `planIds[]` | Tarif id'lari; bo'sh — barcha tariflar. `BOOK` da `[]`. |
| `tierCodes[]` | `SILVER \| GOLD`; bo'sh — hammasi. `planIds` bilan birga berilsa — **ikkalasiga mos** tarif (AND). `BOOK` da `[]`. |
| `validFrom`, `validUntil` | ISO \| `null`; ikkalasi bo'lsa `validUntil > validFrom`. |
| `maxRedemptions` | int ≥ 1 \| `null` (cheksiz) — jami. |
| `maxPerUser` | int ≥ 1 \| `null` (cheksiz); `≤ maxRedemptions`. |
| `minFinalAmount` | int ≥ 0 \| `null` (chegara yo'q) — **yakuniy narxning pastki chegarasi** (so'm). Chegirma qo'llangandan keyin mijoz shundan kam to'lamaydi. Qaror 2026-12-12: yillik obunada 120 000. |
| `firstPurchaseOnly` | Faqat hali to'lov qilmagan foydalanuvchi. |
| `ownerUserId` | `null` \| user id — shaxsiy kod (sovg'a/sovrin; tizim o'zi yaratadi, admin ham qo'ya oladi). |
| `source` | `MANUAL \| CAMPAIGN \| REWARD \| PRIZE`. |
| `note` | ≤ 300, ichki izoh \| `null`. |
| `isActive` | bool. |
| `redemptionsCount`, `totalDiscountAmount` | **Faqat o'qish**: `PAID` holatidagi foydalanishlar soni va chegirmalar yig'indisi (so'm). |

Hisoblash qoidasi (yagona, kodga xos emas): chegirma butun so'mga yaxlitlanadi — `round(price × value / 100)` (10% × 299 999 = 29 999,9 → **30 000**); FIXED narxdan oshmaydi. So'ng `minFinalAmount` qo'llanadi: chegirma yakuniy narxni shu chegaradan pastga tushirmaydi (169 999 ga 50% → 85 000 bo'lardi, chegara 120 000 bo'lsa chegirma 49 999 ga qisqaradi). Narxning o'zi chegaradan past bo'lsa chegirma umuman berilmaydi — chegara narxni **oshirmaydi**.

> **Nega chegara kerak (qaror, 2026-12-12).** Promokod tarifning o'z chegirmasi **ustiga** qo'shiladi: ro'yxatdan o'tgan kuni arzonlashgan yillik tarif ustiga 50% lik kod tushsa, narx yarmidan ham pastga ketardi. Chegara bitta noto'g'ri yaratilgan kodning zararini cheklaydi. Admin holatni shunday ko'rsatadi: `isActive=false` → O'chirilgan; `validUntil` o'tgan → Muddati o'tgan; `redemptionsCount ≥ maxRedemptions` → Limit tugagan; `validFrom` kelmagan → Rejada; aks holda Faol.

### 7.2. CRUD

| | |
|---|---|
| `GET /admin/promo-codes?page&limit&search` | `{ items, meta }` (standart paginatsiya). `search` — `code` va `note` bo'yicha. Tartib: eng yangisi birinchi. |
| `POST /admin/promo-codes` | Tana — modeldan `id, redemptionsCount, totalDiscountAmount, createdAt, updatedAt` dan tashqari hamma maydon (admin har doim to'liq yuboradi). → yaratilgan yozuv. |
| `GET /admin/promo-codes/:id` | Bitta yozuv. |
| `PATCH /admin/promo-codes/:id` | Tana — POST bilan bir xil (admin to'liq yuboradi). |
| `DELETE /admin/promo-codes/:id` | Soft-delete (tarix saqlanadi, kod endi qabul qilinmaydi va ro'yxatda ko'rinmaydi). |

### 7.3. `POST /admin/promo-codes/generate` — ommaviy generatsiya

```json
{ "count": 50, "prefix": "FALAQ", "length": 8,
  "type": "PERCENT", "value": 10, "appliesTo": "SUBSCRIPTION", "planIds": [], "tierCodes": ["GOLD"],
  "validFrom": null, "validUntil": "2026-12-31T18:59:59.000Z", "maxRedemptions": 1, "maxPerUser": 1,
  "firstPurchaseOnly": false, "source": "CAMPAIGN", "note": "Telegram konkurs", "isActive": true }
```
→ `{ "count": 50, "codes": ["FALAQ7K2Q9M3P", "…"] }`

- `count` 1–1000; `prefix` `^[A-Z0-9]{0,10}$`; `length` 4–12; `prefix.length + length ≤ 20`.
- Tasodifiy qism alifbosi tavsiya: `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (0/O, 1/I yo'q). Har kod unikal (mavjudlari bilan ham). Barcha kodlar bitta tranzaksiyada.
- Qolgan maydonlar — §7.1 validatsiyasi; `ownerUserId` — `null`.

### 7.4. `GET /admin/promo-codes/:id/redemptions?page&limit` — foydalanishlar tarixi

```json
{ "items": [
  { "id": "red_1", "userId": "usr_…", "userName": "Madina A.", "userPhone": "+998 •• ••• •• 47",
    "kind": "SUBSCRIPTION", "targetTitle": {"uz":"Gold · 1 yil"},
    "orderAmount": 299999, "discountAmount": 30000, "finalAmount": 269999,
    "status": "PAID", "paymentId": "FN-261020-00418", "redeemedAt": "2026-10-20T09:14:00+05:00" } ],
  "meta": { "total": 137, "page": 1, "limit": 10, "totalPages": 14, "hasNextPage": true, "hasPrevPage": false } }
```

- Eng yangisi birinchi. `status`: `PENDING | PAID | FAILED | REFUNDED`. Telefon masklangan. `targetTitle` — i18n yoki satr.

### 7.5. Ilova (ma'lumot uchun)

Ilova ro'yxatni o'qimaydi — faqat `POST /promo-codes/validate { code, planId }` (BACKEND_API §3.31), u yuqoridagi barcha qoidalarni tekshiradi: faol, muddat ichida, limit tugamagan, `maxPerUser`, `firstPurchaseOnly`, `ownerUserId`, `appliesTo`/`planIds`/`tierCodes`. Ilovada promokod maydonini `payments.promoCodes` bayrog'i ochadi.

**To'lovga ulangan (2026-12-12).** `POST /subscriptions/subscribe` va `POST /purchases` endi `promoCode` ni qabul qiladi: kod buyurtmaga **band qilinadi** (`promo_redemptions` qatori `PENDING`, `order_id` — buyurtma id'si) va chegirmali summa buyurtmaga yoziladi, Payme cheki aynan shu summaga quriladi. Ilova yakuniy narxni **yubormaydi** — narx serverda tarifdan yoki kitobdan olinadi.

| Hodisa | Foydalanish holati |
|---|---|
| Buyurtma yaratildi | `PENDING` — kod **band**, `maxRedemptions` va `maxPerUser` shu paytdan sanaydi |
| To'lov o'tdi | `PAID` — shu paytdan `redemptionsCount` ga kiradi |
| To'lov o'tmadi / bekor qilindi | `FAILED` — kod yana bo'shaydi |
| Pul qaytarildi | `REFUNDED` — hisobotdan chiqadi |

Qo'shimcha qoidalar:

- **Band qilish 12 soatdan keyin bo'shaydi.** To'lanmagan buyurtma `PENDING` bo'lib qolishi mumkin (Payme bekor qilish so'rovini yubormasa), shuning uchun limit hisobida `PENDING` faqat 12 soat o'rinni egallaydi — Payme tranzaksiyasining o'z muddati ham shu. Aks holda bitta odam "yaratib, to'lamay" aksiyaning butun limitini egallab turardi.
- **Yangi buyurtma eskisini bo'shatadi.** Ilova har "To'lash" bosilishida yangi buyurtma yaratadi, shuning uchun band qilishda shu foydalanuvchining shu koddagi eski `PENDING` qatorlari `FAILED` ga o'tadi. Eski buyurtma keyin baribir to'lansa, u `PAID` ga ko'tariladi — hisobot yo'qotmaydi.
- **`firstPurchaseOnly` = bitta foydalanish.** `maxPerUser` berilmasa ham 1 deb olinadi: "birinchi xarid" sharti faqat **yakunlangan** to'lovlarni ko'radi, ya'ni usiz foydalanuvchi to'lashdan oldin o'nta buyurtma ochib, har birida chegirma olib, keyin hammasini to'lay olardi.
- **Nol summa rad etiladi** (`400`): chegirma narxni to'liq yopsa, Payme cheki qurilmaydi va buyurtmani hech kim to'lay olmaydi. Tekin berish yo'li boshqa — adminkadan obuna sovg'a qilinadi.

Kod yaroqsiz bo'lsa buyurtma **umuman yaratilmaydi** (`400`): buyurtma qatori va band qilish bitta tranzaksiyada yoziladi, aks holda foydalanuvchi to'liq narxni ko'rib hayron bo'lardi. Chegirma **faqat birinchi to'lovga** (qaror, 2026-12-12) — avtomatik uzaytirishda to'liq tarif narxi yechiladi, `chargeAmount` keyingi davrga ko'chmaydi.

---

## 8. Kengaytirilgan yuborish — `POST /admin/notifications/send`

ADMIN_PANEL §2.27 (“Qo'lda yuborish … kengaytiriladi”), §5 №6. Mavjud `POST /notifications/broadcast { type, title, body, refId? }` **o'zgarmaydi** va admin sahifada standart rejim bo'lib qoladi; “Kengaytirilgan (v2)” rejimi shu yangi endpointga yuboradi.

```json
{
  "type": "NEW_BOOK",
  "category": "NEWS",
  "eyebrow": {"uz":"YANGI AUDIOKITOB"},
  "title": {"uz":"«Fotimaning bolasi» endi audio formatda"},
  "body": {"uz":"Sevimli muallifingizdan yangi audio"},
  "imageUrl": "https://cdn.falaq.uz/covers/…webp",
  "refId": "book_123",
  "deepLink": "falaq://book/book_123",
  "meta": [ {"uz":"6 s 20 d"}, {"uz":"16 bob"} ],
  "actions": [ { "label": {"uz":"Tinglash"}, "deepLink": "falaq://book/book_123/listen" }, { "label": {"uz":"Kitob sahifasi"}, "deepLink": "falaq://book/book_123" } ],
  "segment": { "type": "AUTHOR_FOLLOWERS", "authorId": "author_7" },
  "channels": "PUSH_AND_IN_APP",
  "scheduledAt": null
}
```
→ `{ "id": "nb_…", "status": "QUEUED", "estimatedRecipients": 845, "scheduledAt": null }` (`scheduledAt` berilsa `status: "SCHEDULED"`).

| Maydon | Validatsiya |
|---|---|
| `type` | `NEW_BOOK \| PROMO \| REMINDER \| LICENSE_EXPIRY \| ACHIEVEMENT \| SUBSCRIPTION_EXPIRY \| REVIEW_REPLY \| SYSTEM`. Foydalanuvchi shu turni o'chirgan bo'lsa (§4.1) — unga yuborilmaydi. |
| `category` | `NEWS \| ACHIEVEMENTS \| SYSTEM` (admin turdan standartini qo'yadi, o'zgartirsa bo'ladi). |
| `title`, `body` | i18n, `uz` majburiy. |
| `eyebrow` | i18n \| `null`. |
| `imageUrl` | `null` \| URL (admin `POST /admin/uploads` yoki kitob muqovasi). |
| `refId` | `null` \| mavjud kitob id (ilova shu kitobni ochadi). |
| `deepLink` | `null` \| ≤ 500 belgi. |
| `meta[]` | ≤ 3 ta i18n (`uz` majburiy) — detal sahifasi chiplari. |
| `actions[]` | ≤ 2 ta `{ label: i18n (uz majburiy), deepLink (majburiy) }`. |
| `segment.type` | `ALL \| SUBSCRIBERS \| NON_SUBSCRIBERS \| TIER \| LANGUAGE \| LEVEL \| BOOK_READERS \| AUTHOR_FOLLOWERS`. Qo'shimcha (majburiy): TIER → `tiers: ["SILVER"\|"GOLD", …]` (≥1, faol obuna darajasi); LANGUAGE → `languages: ["uz","uz-Cyrl","ru","en"]` (≥1, `users.language`); LEVEL → `minLevel` (int ≥1, gamification darajasi raqami); BOOK_READERS → `bookId`; AUTHOR_FOLLOWERS → `authorId`. |
| `channels` | `PUSH_AND_IN_APP \| IN_APP_ONLY`. |
| `scheduledAt` | `null` (darhol) \| kelajakdagi ISO vaqt. |

- Har qabul qiluvchiga: preferences (`enabled`, `disabledTypes`), til (`users.language` → fallback `uz`); in-app `NotificationDto` ga `category, eyebrow, imageUrl, meta, actions, deepLink, refId, sender: "Falaq Nashr"` (BACKEND_API §3.25).
- Jim soatlar (§4.3): tavsiya — push `quietHours.to` gacha kechiktiriladi, in-app yozuv darhol.
- Background navbat (v1 broadcast kabi, BullMQ), audit yozuvi. `estimatedRecipients` — taxminiy (ixtiyoriy, `null` bo'lishi mumkin).
- Tavsiya (keyin): `GET /admin/notifications/sent` — yuborilganlar tarixi va holati (admin hozir ko'rsatmaydi).

---

## 9. Qarorlar va hujjatlardagi nomuvofiqliklar (shu hujjat bo'yicha hal qilingan)

1. **Yordam FAQ yoqish/o'chirish va tartib** — ilova parseri bu maydonlarni o'qimagani uchun `faq` = ko'rinadiganlar (tartib bilan), `faqHidden` = yashirinlar (§2.1). `support` va `contacts` ikkalasi qoladi (ilova birlashtiradi, §2.3).
2. **Darajaga xos maydonlar** (`tierName`, `tagline`, `comparison`, `iconUrl`, `ringColor`) — tarifga emas, `subscription.tiers` ga (§2.24 jadvali shunday); backend tariflarga embed qiladi (§6.3).
3. `autoRenewable`, `storeProductIds`, `autoRenewNote` — tarif/sozlama maydoni sifatida yo'q (qaror §4.2, §4.9). `defaultMethod` standarti `PAYME` (§2.26 dagi `CLICK` eskirgan). Avtomatik yangilashning o'zi 2026-11-05 dan **bor**.
4. `discountPercent` — admin kiritmaydi, `oldPrice` dan server hisoblaydi (mavjud v1 qarori; §2.24 dagi “admin o'zgartira oladi” qo'llanmadi).
5. **Yagona manbalar:** obuna tugashi eslatmasi kunlari — `notificationTemplates.types[SUBSCRIPTION_EXPIRY].params.days` (§2.24 `expiryReminderDaysBefore` emas); xarid bonusi — Gamification `earnRules[SUBSCRIPTION_PURCHASED]` (§2.24 `purchaseBonusAcorns` emas).
6. `goldUpsellText` — **yagona manba** `subscription.goldUpsellText` (D3). `homeSections` dagi `GOLD_UPSELL` blokida faqat `title`, `ctaLabel`, `enabled` va tartib; matn maydoni olib tashlandi (`content.md` §4).
7. §2.27 dagi `subtitleTemplate` → `subtitle` (§3 namunasi nomi).
8. `NEW_BOOK` shablonining standart matni — dizayndagi “Yangi audio kitob” matni aynan olingan; mahsulot egasi tekshirsin.
9. Avtomatik shablonlar havolasi: hozir ilova faqat kitob havolasini ochadi — boshqa shablonlarda standart `deepLink: ""`.
10. Promokod `rounding` — kodga xos maydon emas, yagona qoida (butun so'mga yaxlitlash). `planIds` va `tierCodes` birga — AND.

## 10. Backend uchun qisqa ro'yxat

- [ ] `GET /admin/settings/:key` — saqlanmagan kalit → `200 { key, value: null }`; `PUT` — yangi 4 kalit qabul qilinsin + §2–5 validatsiyasi.
- [ ] `GET /api/v1/settings` → `data.support` (xom i18n, `faqHidden` siz). **P0 — ilova tayyor.**
- [ ] `app-config`: `payments` (§3), `notifications.types` (§4.1), `subscription` (§5).
- [ ] `GET/PUT /admin/subscription-plans…/v2` (§6) + `GET /subscriptions/plans` ga `tier, tierName, tagline, periodMonths, pricePerMonth, badge, isRecommended, comparison`.
- [ ] Promokodlar CRUD + generate + redemptions (§7), `POST /promo-codes/validate` shu qoidalar bilan.
- [x] Trafik manbalari: `traffic_sources` CRUD, `users.source_code`, `GET /traffic-sources/:code`, `?source=` filtri (§11) — 2026-12-12.
- [ ] `POST /admin/notifications/send` (§8); avtomatik push'lar `templates` + `limits` dan (§4.2–4.3); `NotificationDto` ga `category, imageUrl, eyebrow, meta, actions, deepLink`.
- [ ] Hammasida audit; ochiq kalitlarda `configVersion++`.

---

## 11. Trafik manbalari — kampaniya havolalari (REST, 2026-12-12)

BACKEND_API §3.1 (`source` maydoni), ADMIN_PANEL §2.30.

**Muammo:** "qaysi reklama ishladi" degan savolga javob yo'q edi — foydalanuvchida qayerdan kelgani yozilmasdi.

### 11.1. Havola

Kampaniya havolasi **yangi yo'l talab qilmaydi**: `/ochish` allaqachon universal havola (`QR-DEEPLINK-SPEC.md`), ya'ni iOS `apple-app-site-association` va ilova manifestiga tegilmaydi — manba oddiy query bilan uzatiladi.

```
https://falaqnashr.uz/ochish?manba=instagram-dekabr&utm_source=instagram-dekabr
```

| | |
|---|---|
| `manba` | Ilova o'qiydigan maydon. |
| `utm_source` | Bir xil qiymat — Meta va Google Analytics shuni ko'radi, ya'ni marketing vositalarini alohida sozlash kerak emas. |

Havola serverda quriladi (`PUBLIC_SITE_URL` + `/ochish`), adminka javobdagi `link` ni ko'rsatadi va nusxalashga beradi — admin URL yozmaydi.

### 11.2. Kod qoidasi

`^[a-z0-9][a-z0-9-]{1,31}$` — kichik harf, raqam, chiziqcha (2–32 belgi).

Kelgan qiymat **ishonchsiz** (havolani kim yozgani noma'lum), shuning uchun server uni normalizatsiya qiladi: registr tushadi, bo'sh joy va `_` chiziqchaga aylanadi (`utm_source=instagram_dec` → `instagram-dec`), qolgan belgilar tashlanadi, 32 belgidan keyin kesiladi. Natija qoidaga mos kelmasa manba **shunchaki yozilmaydi** — ro'yxatdan o'tish bundan to'xtamaydi.

### 11.3. Manba qachon yoziladi

- Faqat **yangi akkaunt** yaratilganda (`users.source_code`). Mavjud foydalanuvchi boshqa havola bilan kirsa birinchi manba o'zgarmaydi: aks holda bitta odam ikki kampaniyaga yozilardi.
- Telefon orqali ro'yxatdan o'tishda manba `fullName` bilan birga `POST /auth/request-otp` da keladi va OTP muddati ichida saqlanadi. `POST /auth/google` va `/auth/apple` da esa to'g'ridan-to'g'ri.
- Manbasi yo'qlar (eski foydalanuvchilar, do'kondan to'g'ridan kelganlar) — `source_code: null`, adminkada `?source=none` filtri bilan ko'rinadi.

### 11.4. Model

```json
{
  "id": "src-…",
  "code": "instagram-dekabr",
  "name": "Instagram — dekabr aksiyasi",
  "promoCodeId": "promo_falaq10",
  "note": "Blogerlar to'plami",
  "isActive": true,
  "link": "https://falaqnashr.uz/ochish?manba=instagram-dekabr&utm_source=instagram-dekabr",
  "usersCount": 412,
  "payingUsersCount": 37,
  "revenueSom": 4_829_000,
  "createdAt": "2026-12-12T10:00:00.000Z",
  "updatedAt": "2026-12-12T10:00:00.000Z"
}
```

| Maydon | Tur / qoida |
|---|---|
| `code` | §11.2 qoidasi, unikal — **o'chirilgan** kampaniyaning kodi ham band (`400 traffic.code_taken`): foydalanuvchida faqat kod yozilgan, eski kodni qayta ishlatgan kampaniya eskisining odamlari va tushumini o'ziniki qilib ko'rsatardi. `none` — band (adminkadagi "manbasi yo'q" filtri). |
| `name` | 2–120 belgi, ichki nom (tarjima qilinmaydi). |
| `promoCodeId` | `null` \| promokod id'si — havolaga ulangan kod. |
| `note` | ≤ 300 \| `null`. |
| `isActive` | bool. O'chirilsa havola endi promokod taklif qilmaydi, lekin **manba baribir yoziladi** (tarix uzilmasligi uchun). |
| `link`, `usersCount`, `payingUsersCount`, `revenueSom` | **Faqat o'qish**, har so'rovda hisoblanadi. |

Ko'rsatkichlar: `usersCount` — shu manbadan ro'yxatdan o'tgan oddiy foydalanuvchilar; `revenueSom` — ulardan tushgan pul (`admin.service.ts` bilan **bir xil** qoida: sovg'a/sovrin obunalari va qaytarilgan to'lovlar kirmaydi). `payingUsersCount` — **odamlar** soni: kitob ham, obuna ham olgan odam bir marta sanaladi. Akkauntini o'chirgan foydalanuvchilar ham hisobda (dashboard tushumi bilan bir xil).

### 11.5. Endpoint'lar

| | |
|---|---|
| `GET /admin/traffic-sources?page&limit&search&isActive` | `{ items, meta }`. `search` — `code`, `name`, `note`. Eng yangisi birinchi. |
| `POST /admin/traffic-sources` | `{ code, name, promoCodeId?, note?, isActive? }` → yaratilgan yozuv (`link` bilan). Kod band bo'lsa `400 traffic.code_taken`. |
| `GET /admin/traffic-sources/:id` | Bitta yozuv + ko'rsatkichlar. |
| `PATCH /admin/traffic-sources/:id` | Qisman. **Kodni o'zgartirish** faqat `usersCount = 0` bo'lsa mumkin, aks holda `400 traffic.code_in_use`: havola allaqachon ulashilgan va eski kod foydalanuvchilarda yozilgan. |
| `DELETE /admin/traffic-sources/:id` | Soft-delete. |
| `GET /traffic-sources/:code` | **Ochiq** (ro'yxatdan o'tishdan oldin kerak) → `{ code, promoCode }`. Kod noma'lum, kampaniya o'chirilgan yoki promokod amal muddatidan tashqarida (`validFrom` kelmagan / `validUntil` o'tgan) bo'lsa `promoCode: null` — xato emas. Limit (`maxRedemptions`) bu yerda tekshirilmaydi: tugagan kod to'lovda aniq xato bilan rad etiladi. |
| `GET /admin/users?source=<kod>` yoki `?source=none` | Foydalanuvchilar ro'yxatida manba filtri; javobdagi har foydalanuvchida `sourceCode`. |

Hammasida audit (`TRAFFIC_SOURCE`).

### 11.6. Ilova nimani qiladi

1. Deep link'dan `manba` (yoki `utm_source`) qiymatini oladi va saqlab turadi.
2. `GET /traffic-sources/:code` bilan ulangan promokodni so'raydi (ixtiyoriy) — bo'lsa promokod maydonini to'ldirib ko'rsatadi.
3. Ro'yxatdan o'tishda `source` ni `POST /auth/request-otp` (ism bilan birga) yoki `POST /auth/google|apple` da yuboradi. **Login'da yuborilmasa ham bo'ladi** — server login'da uni e'tiborsiz qoldiradi.
