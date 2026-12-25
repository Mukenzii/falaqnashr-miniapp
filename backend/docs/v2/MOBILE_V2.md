# Falaq Nashr mobil ilova — v2: nima qilindi

> **Holat:** 2026-10-20 · **Versiya:** `1.2.0+37` (pubspec.yaml) · **Branch:** `ali-feature/version2-mobile` (2026-10-20 gacha `feature/v2-redesign`; asos: `dev` 4b74500, 2026-10-14; 81 commit (merge'siz), 203 fayl, +54 406 / −14 296 qator)
> **Dizayn:** Claude Design artefakti https://claude.ai/artifact/4RkPwti1Fe64FJHDvDWrTJ — 2-sahifa "Ekranlar — sahifa-sahifa" (final)
> **Bog'liq hujjatlar:** [BACKEND_API.md](BACKEND_API.md) (§ havolalar shu hujjatga) · [ADMIN_PANEL.md](ADMIN_PANEL.md) · [GAMIFICATION.md](GAMIFICATION.md) (egasi uchun) · [PROGRESS.md](PROGRESS.md) (jurnal, QA, qurilma testlari) · admin panel holati — admin repodagi `ADMIN_V2.md` (tayyorlanmoqda)
> **Diqqat:** branch push qilinmagan — egasi qarori (2026-10-20): hozircha GitHub'ga chiqarilmaydi. v2 ning yagona nusxasi lokal kompyuterda; zaxira nusxa tavsiya etiladi.

---

## 1. Qisqacha

- Ilovaning butun qobig'i Claude Design Foundations bo'yicha qayta qurildi: light/dark tokenlar (`AppPalette`), `lib/core/ui` komponentlari, suzuvchi kapsula nav (Asosiy · Kutubxona · **«Davom et»** · Yutuqlar · Profil).
- Asosiy, «Barchasi», qidiruv, yagona kitob sahifasi, muallif, sharhlar, reader, pleyer, kutubxona, profil, bildirishnomalar, obuna, Payme to'lovi, xaridlar va chek — hammasi v2 dizaynida qayta yozildi va **mavjud backend endpointlariga ulandi**.
- Backendda hali yo'q imkoniyatlar ilovada **taxminan hisoblanadi** (eng ko'p tinglangan, qidiruv sanoqlari, sharh taqsimoti, tier/chegirma) yoki **yashirilgan** (muallifni kuzatish, promokod, "Foydali", sync-map).
- **Gamification** (Yutuqlar tabi, maqsad, seriya, nishonlar, reyting, sovg'alar, Wrapped, bayramlar) to'liq UI sifatida tayyor, lekin **hozir mock ma'lumotda** ishlaydi — backend kelganda faqat `GamificationRepository` ichi almashtiriladi.
- Mahsulot qarorlari amalda: kitob tugadi = 95%; to'lov faqat **Payme**; maqsad istalgan vaqtda o'zgaradi, **ertadan** kuchga kiradi; eslatma vaqti 24 soatlik tanlagich; Yordam faqat `GET /settings → data.support` dan; "Tanishish" faqat `GET /books/:id/preview` muvaffaqiyatli bo'lsa.
- Sifat: `flutter analyze` — 0 error / 0 warning / 3 info (o'lik generated faylda); `flutter test` — 124/125 (yiqilgani v2 ga aloqasiz shablon test); 5 ta parallel QA raundi (~33 bug); 2 ta to'liq release qurilma sinovi (Android).
- Build: versiya `1.2.0+37`, yonma-yon o'rnatiladigan **"Falaq Demo"** varianti (`-Pdemo=true`), faqat Android.
- origin/dev dagi 3 ta stabil hotfix (1.1.1+36) v2 ga merge qilindi (`a5d235c`, v2 versiyalari saqlandi — uchala tuzatish v2 ekranlarida o'zicha bor).
- Ochiq: demo'da Google kirishi ishlamaydi (code 10); `GET /app-config` ulanmagan.

---

## 2. Dizayn tizimi va umumiy UX

| Mavzu | Nima qilindi | Holat |
|---|---|---|
| Rang tokenlari | `AppPalette` (ThemeExtension): 33 rang + 5 highlight, light/dark; `context.c.*` 88 faylda; rejim almashganda `lerp` | done |
| Radius / soya / motion | `AppRadius` (6–32, pill), `float/up/cover` soyalari (dark'da soyasiz), `AppMotion` 150/250/400/900 ms | done |
| Tipografiya | Inter ExtraBold (800) qo'shildi; `AppTypography` v2 shkalasi va `AppSpace` yozilgan, **lekin ekranlarda ishlatilmaydi** (inline o'lchamlar) | partial |
| UI kit (`lib/core/ui`) | 26 SVG ikonka (`AppIcons`), `AppButton` (primary/soft/ghost/reward), `AppIconButton` 44px, `AppChip`, `AppCard`, `showAppSheet` (root navigator), `AppProgressBar/Ring` | done |
| Pastki navigatsiya | Suzuvchi kapsula, 5 o'rin, planshetda 560px markazda, har tab o'z holatini saqlaydi (`StatefulShellRoute.indexedStack`) | done |
| «Davom et» tugmasi | 64px doira: muqova + progress halqasi + format nishoni. Bosish → oxirgi format (pleyer/reader); ikki formatli kitobda "Doim oxirgi formatda ochilsin" o'chirilgan bo'lsa — tanlash oynasi; kitob yo'q → Kutubxona. Manba: faol pleyer yoki `GET /library/continue` (§3.18) | done (mixed) |
| «Davom et» long-press | Ikki formatli kitobda "Qanday davom etamiz?" oynasi (Tinglash/O'qish kartalari, "Doim oxirgi formatda ochilsin" — lokal) | done (mixed) |
| Mini-pleyer | v1 `NowReadingBanner` olib tashlandi (vazifasini «Davom et» bajaradi) | removed |
| Market tabi | Kodda bor, navigatsiyada yashirin (v1 qarori) | hidden |
| Marshrutlash | «Barchasi» va Yutuqlarning reyting, nishonlar va seriya sahifalari tab ichida (nav ko'rinadi); Sovg'alar, sovg'a qutisi, Yil yakuni, sovrinlar, g'olib, kitob, reader, pleyer, qidiruv, muallif, chek va b. — to'liq ekran | done |
| Tab qayta bosish | Faol tab qayta bosilsa tab boshiga qaytadi | done |
| Orqaga tugmasi | Boshqa tab → Asosiy; Asosiy'da "yana bir marta bosing" toast'i; audio rejim → kitoblar rejimi | done |
| Resume'da yangilash | Ochilishda va fondan qaytganda `GET /library/continue` va `GET /settings` qayta olinadi | done |
| NoSplash | Ripple/highlight o'chirilgan, nav va 13 ta tanlovchi boshqaruv darhol almashadi | done |
| AcornRefresh | Yong'oqli pull-to-refresh (Android/iOS fizikasi alohida). Bor: Asosiy, Barchasi, Kutubxona, Bildirishnomalar, Profil, Xaridlar, Obuna, Yutuqlar, Reyting, Sovg'alar, Seriya, Nishonlar. Yo'q: Qidiruv, Kitob, Muallif, Sharhlar, Yordam, Sozlamalar | done |
| Tarmoq toast'i | "Internet aloqasi yo'q" / "Internet qayta ulandi"; soxta `none` hodisalari filtrlanadi; faqat `MainShell` ichida ko'rinadi | done |
| Premium/Gold varag'i | "Bu kitob obunada" / "Tinglash uchun Gold kerak"; narx faqat `GET /subscriptions/plans` dan (§3.21, §3.30) | done |
| Tarjimalar | 17 namespace, 919 yangi kalit (uz/ru/en; ru'da 945 — ko'plik shakllari). uz-Cyrl yo'q | done |
| Dark mode | Barcha v2 ekranlar; Tizim bo'yicha / Yorug' / Qorong'i tanlovi (lokal). v1 ekranlar (login/OTP, onboarding, splash) eski `AppColors` da | done |
| Text scale | Tizim shrifti 1.0–1.1 ga clamp; v2 vidjetlar balandlikni `textScalerOf` bilan hisoblaydi | done |

---

## 3. Ekranlar va funksiyalar

### 3.1 Asosiy, katalog, kitob sahifasi, qidiruv, muallif

| Ekran / funksiya | Nima qilindi | Ma'lumot | Backend (§) |
|---|---|---|---|
| Asosiy: E-kitob \| Audio switch | Sarlavha ostida 2 segment + swipe; fade+slide, overlap tuzatildi | — | — |
| Asosiy: sarlavha | Kun vaqtiga qarab salomlashuv, avatar → Profil, obuna belgisi → Obuna, qidiruv maydoni | mixed | §3.21, §3.33 |
| Banner karuseli | `GET /banners`; BOOK/COLLECTION/URL ishlaydi; eyebrow, ctaLabel, PLAN banneri yo'q | backend (partial) | §3.21 |
| Kunlik maqsad kartasi | Halqa, qolgan daqiqa, +yong'oq, seriya chipi, 7 kun nuqtalari | **mock** | §3.2, §3.3, §3.4 |
| "Davom ettiring" kartalari | O'qilyapti / Tinglanyapti; `GET /library/continue` faqat 1 kitob beradi | mixed (partial) | §3.18 |
| "Yangi" / "Tavsiya etilgan" | `GET /books/new`, `GET /books/recommended` (10 tadan) | backend | §3.21 |
| Gold upsell kartasi | Narx `GET /subscriptions/plans`, holat `GET /subscriptions/me` | backend | §3.21, §3.30 |
| "Sizga yoqishi mumkin" | Janr chiplari + `GET /books?categoryId=` dan 6 ta; shaxsiylashtirilmagan | backend (partial) | §3.21 |
| Audio rejim: hero, yangi, eng ko'p tinglangan | Hero faol pleyer/continue dan; `?format=AUDIO`; "eng ko'p tinglangan" = qurilmada sharh soni/baho bo'yicha saralangan top 10; "1 soatgacha" lokal filtr | backend (partial) | §3.21 (popular, maxDurationSeconds) |
| Oflayn holat | Internet yo'q kartasi, yuklab olingan kitoblar, aloqa qaytsa avtomatik yangilanish | lokal | — |
| «Barchasi» (V2SeeAll) | Chiplar, saralash (qurilmada), 3 ustunli panjara; janr/kolleksiya/muallif — infinite scroll (`GET /books` sahifalab), "Yangi"/"Tavsiya etilgan" — bir martada 50 tagacha | backend (partial) | §3.21 |
| Qidiruv: bo'sh holat | So'nggi qidiruvlar (lokal, 10 ta), janrlar, "Ommabop mualliflar" (`GET /authors` dan 8 ta) | mixed (partial) | §3.22 |
| Qidiruv natijalari | 450ms debounce; `GET /books?search=` + `GET /authors?search=`; sanoqlar qurilmada | backend (partial) | §3.22 (`GET /search` yo'q) |
| "Hech narsa topilmadi" | Maskot + birinchi 3 janr chipi | backend (partial) | §3.22 |
| "Kitob so'rash" | Qilinmagan (BACKEND_API §6.4 da olib tashlangan) | — | §3.22 |
| Kitob sahifasi | Yagona v2 sahifa: muqova foni, holat belgisi, statistika, "Kitob haqida", muallif kartasi | backend | §3.17 |
| Format tanlagich + CTA | "O'qish · 54-betdan" / "Tinglash · 2-bob · 08:12"; `COMING_SOON` → "Tez orada" | mixed | §3.17, §3.18 |
| Yopiq holatlar | Obunada / Gold'da / alohida sotiladi; obuna kitobi alohida sotilmaydi (Q13) | backend | §3.17, §3.30, §3.31 |
| "Tanishish" (bepul parcha) | Faqat `GET /books/:id/preview` muvaffaqiyatli bo'lsa; "bor" — sessiya, "yo'q" — 1 daq kesh | backend | §3.17 |
| Yuklab olish, saqlash, ulashish | Oflayn yuklash (halqa), `POST/DELETE /books/:id/save` (optimistik), havola ulashish | mixed | §3.17, §3.29 |
| Boblar / Mundarija | Joriy bob atrofida 3 qator; faqat kitob shu sessiyada ochilgan yoki yuklangan bo'lsa | lokal (partial) | §3.17 (`/chapters` yo'q) |
| Sharhlar bloki | Birinchi sharh + "Sharh qoldiring · +N yong'oq" (≥95%) | mixed (partial) | §3.24 |
| "Shu muallifdan" / "O'xshash" | `GET /books?authorId=`, bo'sh bo'lsa `?categoryId=` | backend (partial) | §3.17 (`/similar` yo'q) |
| Muallif sahifasi | Avatar, bio, kitoblar; baho qurilmada hisoblanadi; kuzatish yashirin | backend (partial) | §3.23 |
| Sharhlar (V2Reviews) | Taqsimot (≤100 sharhda lokal), yulduz filtri, admin javobi, tahrir/o'chirish; "Foydali" yashirin | backend (partial) | §3.24 |
| Sharh yozish | 5 yulduz, 500 belgi, `PUT /books/:id/reviews/my`; teglar yashirin, mukofot mock | mixed (partial) | §3.24 |
| Kitob xaridi (Payme) | `POST /purchases` → Payme → har 3 s holat tekshiruvi | backend | §3.31 |
| v1 vidjetlari | `searched_books_detail.dart` va ~14 ta v1 kitob/Asosiy vidjeti o'chirildi | removed | — |

### 3.2 O'qish, tinglash, kutubxona

| Ekran / funksiya | Nima qilindi | Ma'lumot | Backend (§) |
|---|---|---|---|
| Reader: muqova + matn sahifasi | v2 blok uslublari, "12 / 312 · Bob oxirigacha N bet"; shifrlangan EPUB, offline-first; paginatsiya dvigateli o'zgarmagan | backend | §3.28 |
| Reader panellari | Tepa: orqaga, nom+bob, qidiruv, xatcho'p. Pastki: slayder + Mundarija · Iqtiboslar · Tinglash · Matn | mixed | §3.27, §3.28 |
| Ko'rinish sozlamalari | 4 mavzu (Oq/Sepiya/Kulrang/Tun), Tinos/Arimo, 14–25, qator oralig'i, Sahifa/Lenta; SharedPreferences | lokal | §3.35 |
| Mundarija · Iqtiboslar · Xatcho'plar | Bitta sheet, 3 tab | mixed | §3.26, §3.27 |
| Matn belgilash / iqtibos | 5 turkum, izoh, nusxa/ulashish ≤300 belgi (DRM); **faqat Hive'da** | lokal (partial) | §3.26 (hali yo'q) |
| Iqtiboslar sahifasi | Hammasi · Izohli · Xatcho'plar filtrlari, bo'sh holat | mixed | §3.26, §3.27 |
| Iqtibos kartasini ulashish | 246×328 PNG, 4 fon; "Saqlash" galereyaga emas, share sheet | lokal (partial) | §3.29 |
| Kitob ichida qidirish | Sahifa matnlari bo'yicha, apostrof/registrga befarq | lokal | — |
| E-kitob xatcho'plari | Joriy sahifa, izoh bilan | backend | §3.27 |
| Sessiya yakuni (V2ReaderEnd) | Faol vaqt (≤3 daq varaqlash oynasi), bugun/maqsad, seriya, +yong'oq | **mock** | §3.28, §3.5, §4 |
| "Kitob tugadi" (V2RateBook) | ≥95%, konfetti, baho → sharh yozish, "Keyingi kitob" = shu muallifdan | mixed (partial) | §3.28, §3.24, §6.4 |
| Reader → "Tinglash" | Faqat audio bo'lsa (`GET /books/:id` bilan tekshiriladi); Silver → upsell | backend | §3.17, §3.35 |
| PDF kitoblar | v2 tepa panel, varaqlash/zoom, oxirida "Sharh qoldirish" | backend | §3.18 |
| Progress sinxroni | `PUT /books/:id/progress` (darhol, har 30 s, chiqishda); bob indeksi faqat lokal | mixed (partial) | §3.18, §6.1 #5 |
| Pleyer maketi (V2Player) | Xira muqova foni (~65%), muqova 216×324, gorizontal layout, katta shriftda scroll | backend | §3.35 |
| Ijro boshqaruvi | Taymer, −15 / play / +30, tezlik; bufer ko'rinadi; R2 stream yoki shifrlangan lokal fayl | backend | §3.35 |
| Tezlik (V2Speed) | 0.5–2.0, tayyor variantlar; global, faqat xotirada (standart 1.1×) | lokal (partial) | §6.4 |
| Uyqu taymeri (V2Timer) | 5…60 daq, "Bob oxirigacha", oxirgi 30 s da ovoz pasayadi; fonda ishlaydi | lokal | §3.35 |
| Boblar oynasi | `chapters[]`, bob bo'yicha yuklash, "Barchasini yuklash/o'chirish" | mixed | §3.35, §3.34 |
| Pleyer → "O'qish" | Faqat e-kitob bo'lsa (`GET /books/:id`); reader'dan kelgan bo'lsa o'sha reader'ga qaytadi | backend | §3.17 |
| Pleyer xatcho'plari | v1 oynasi (v2 ga o'tkazilmagan), `chapterIndex` saqlanmaydi | backend (partial) | §3.27, §6.1 #8 |
| Skrinshot himoyasi | Reader↔pleyer o'tishlarida qayta yoqiladi | — | — |
| Kutubxona tablari | 6 tab (Barchasi, Hozir o'qilyapti, Audio, Saqlanganlar, Xarid qilingan, Yuklab olingan); Audio = `tab=ALL&limit=100` dan lokal filtr | mixed (partial) | §3.20, §6.1 #6 |
| Panjara / ro'yxat, saralash | Har kitob progressi yo'q (backend bermaydi) | mixed (partial) | §3.20 |
| "Hozir o'qilyapti" kartasi | `GET /library/continue` dagi 1 kitob | mixed (partial) | §3.18 |
| Kitob amallari | Ulashish, yuklamani o'chirish, saqlanganlardan olib tashlash | mixed | §3.20 |
| "Yuklab olingan" + oflayn | Internetsiz ishlaydi, lokal yuklamalar boshqa tablarga ham qo'shiladi | lokal | §3.34 |
| Bo'sh / xato / mehmon holatlari | Har tab uchun alohida | — | — |
| Audio ↔ matn sinxron joy | Qilinmagan, sync-map yo'q | hidden | §3.19 (Q14) |

### 3.3 Profil, sozlamalar, yordam, bildirishnomalar, obuna va to'lov

| Ekran / funksiya | Nima qilindi | Ma'lumot | Backend (§) |
|---|---|---|---|
| Profil tabi | Qo'ng'iroq, daraja kartasi, "Mening javonim", 3 guruh menyu, versiya qatori | mixed | §3.33, §3.20, §3.25, §3.2 |
| Daraja kartasi | Daraja, yong'oq progressi, seriya/kitob/soat | **mock** | §3.2, §3.6–§3.8 |
| "Mening javonim" | `GET /library` (10 ta) — tugatilganlar emas, chunki `tab=FINISHED` yo'q | backend (partial) | §3.20 |
| Obuna qatori izohi | "Silver · … gacha" | backend | §3.30 |
| Avatar tanlash | 8 maskot, darajaga qarab qulf (mock); tanlov faqat lokal | mock | §3.12 |
| Profilni tahrirlash | Rasm (galereya/kamera/o'chirish), ism (`PATCH /users/me`), telefon (OTP sheet), bog'langan akkauntlar; email maydoni olib tashlandi | backend | §3.33, §3.12 |
| Til | uz / ru / en, `PATCH /users/me {language}`; uz-Cyrl yo'q | mixed (partial) | §3.33 |
| Ko'rinish rejimi | Tizim / Yorug' / Qorong'i | lokal | — |
| Chiqish dialogi | `POST /auth/logout`, token/kesh/yuklamalar tozalanadi | backend | §3.33 |
| Hisobni o'chirish | Alohida sahifa, tasdiq belgisi, `DELETE /auth/account`; yong'oq/daraja raqamlari mock | mixed | §3.33, §3.2 |
| Sozlamalar | Bildirishnomalar, Kunlik maqsad, Yuklab olinganlar, huquqiy hujjatlar, hisobni o'chirish | mixed | §3.25, §3.3 |
| Kunlik maqsad + eslatma | Ertadan kuchga kiradi, 24h vaqt tanlagich; saqlanmaydi, push rejalashtirilmaydi | **mock** | §3.3 |
| Yordam | Faqat `GET /settings → data.support` (zaxira: `data.contacts`), statik fallback yo'q; har ochilishda yangilanadi, BlocCache'da saqlanadi | backend | §6.3, §6.1 #1 |
| Bildirishnomalar ro'yxati | Barchasi \| O'qilmagan (lokal filtr), sanalar bo'yicha guruh, "Hammasini o'qish" | backend | §3.25 |
| Bildirishnoma tafsiloti | Kitob hero kartasi, "Tinglash" / "Kitob sahifasi"; eyebrow/sender ilovada hosil qilinadi | mixed | §3.25 |
| Bildirishnoma sozlamalari | Global + 5 tur (`GET/PUT /notifications/preferences`), OT ruxsati banneri | backend (partial) | §3.25 |
| Qo'ng'iroq | Unread nuqtasi (`GET /notifications/me/unread-count`) | backend | §3.25 |
| Obuna tariflari | Muddat tablari, Silver/Gold kartalari, solishtirish, CTA; tier `formats` dan, muddat `periodDays` dan taxmin | backend | §3.30, §6.1 #2 |
| "Tiklash" | `GET /subscriptions/me` ni keshsiz qayta o'qiydi | backend (partial) | §3.31, §6.1 #4 |
| To'lov (obuna) — faqat Payme | `POST /subscriptions/subscribe` → Payme checkout → holat polling (2 s × 60). **2026-11-05 dan ikkinchi yo'l:** saqlangan karta bilan ilova ichida (`POST /payments/payme/cards`, `POST /payments/payme/pay`) va avtomatik yangilash (`PATCH /subscriptions/me/auto-renew`). Click/IAP yo'q (Q12) | backend | §3.31, §6.1 #3, `MOBILGA_OZGARISHLAR.md` §5 |
| Promokod | Yashirin (`/promo-codes/validate` yo'q) | hidden | §3.31 |
| To'lov muvaffaqiyati | Konfetti, muddat, "Chekni ko'rish"; "+100 yong'oq" — faqat matn | mixed | §3.31, §3.5 |
| Xaridlar tarixi | `/subscriptions/me` + `/plans` + `/purchases/me` + har kitobga `/books/:id` dan yig'iladi; FAILED ko'rinmaydi. **2026-11-02:** `/purchases/me` endi `PENDING` ni qaytarmaydi (dublikat urinishlar tarixga tushmaydi) | backend (partial) | §3.32, §6.1 #3 |
| Chek | Holat, summa, sana, muddat; tranzaksiya ID va PDF yo'q | mixed (partial) | §3.32 |

---

## 4. Gamification

**UI'da bor:** Yutuqlar tabi (daraja, seriya, maqsad, statistika Hafta/Oy/Yil, yillik marafon, nishonlar, do'stlar mini-reytingi), kunlik maqsad oynasi (5/10/20/30 daq, ertadan kuchga kiradi, 24h eslatma vaqti), seriya kalendari (oy bo'yicha, muzlatgich, oldingi seriyalar), barcha nishonlar + nishon tafsiloti, reyting (Do'stlar \| Global × Hafta \| Oy \| Yil, shohsupa, qadalgan "Siz" qatori), sovrinlar va qoidalar, g'olib sahifasi, Sovg'alar (sovg'alar yo'li, seriya sovg'alari, inventar), sovg'a qutisini ochish, Yil yakuni (Wrapped, PNG ulashish), bayramlar (maqsad bajarildi, yangi daraja, yangi nishon). Asosiy, Profil, Sozlamalar, Reader, Kitob sahifasi va Sharh yozish ekranlaridagi vidjetlar ham shu qatlamdan o'qiydi; to'lov muvaffaqiyatidagi "+100 yong'oq" — alohida konstanta. Tarjimalar: `v2gam` — uz/ru/en uchun 205 tadan kalit.

**Hozirgi holat — mock:**
- Gamification ekranlari `GamificationRepository` dan o'qiydi; u **HTTP so'rov yubormaydi**. Asosiy holat (`GamSummary.mock`) va sozlamalar (`GamConfig.mock`) Dart konstantalari sifatida qattiq yozilgan; ro'yxatlar (statistika, nishonlar, reyting, sovg'alar, Wrapped, kalendar) `GamMockData` dagi BACKEND_API shaklidagi JSON'dan `fromJson` bilan quriladi. Avatar qulflari (`profile_avatars.dart`) va to'lovdagi +100 (`kSubscriptionAcornBonus`) alohida mock.
- Holat faqat xotirada: restartda `1 240 yong'oq, 2-daraja Kitobxon, 7 kun, 12/20 daq` ga qaytadi; foydalanuvchiga bog'lanmagan.
- Mock'ni o'zgartiradigan yagona real hodisa — e-kitob reader'dagi faol daqiqalar (`recordSession`): maqsad va daraja bayramlarini avtomatik ochadi. Audio tinglash hisoblanmaydi.
- "Yangi nishon" va "G'olib" oynalari release'da ochilmaydi (faqat debug/profile demo: uzun bosish / "N kun qoldi").
- `GamConfig` (darajalar 0/300/1 500/3 000/15 000, maqsadlar, freezesMax 2, marafon 24, sharh +15, taklif +50, maqsad +10) ilovada qattiq yozilgan.
- Ilovada gamification'ni o'chiradigan flag yo'q — Yutuqlar tabi doim ko'rinadi (mehmonga ham).

**Backend nima berishi kerak** (batafsil — BACKEND_API §3.1–§3.16, §4, §6.2):

| Endpoint | § | Kim ishlatadi |
|---|---|---|
| `GET /app-config` (gamification bloki, featureFlags) | §3.1 | butun config, Yutuqlar tabi flagi |
| `GET /me/gamification` | §3.2 | Asosiy, Profil, Yutuqlar |
| `PUT /me/goal` (+ reminderTime) | §3.3 | maqsad oynasi, Sozlamalar |
| `GET /me/streak/calendar`, `/me/streak/history` | §3.4 | seriya kalendari |
| ledger (REVIEW, BOOK_FINISHED, SUBSCRIPTION_PURCHASED) | §3.5 | yong'oq mukofotlari |
| darajalar, `GET /me/badges` | §3.6, §3.7 | daraja, nishonlar |
| `GET /me/stats?period=` | §3.8 | statistika grafigi |
| `GET /me/challenges/yearly` | §3.9 | marafon |
| celebrations (GOAL_REACHED, LEVEL_UP, BADGE_UNLOCKED, LEADERBOARD_WIN) | §3.10 | bayram oynalari |
| `GET /me/rewards`, gifts open, rewards activate | §3.11 | Sovg'alar, sovg'a qutisi |
| avatars, `PATCH /users/me {avatarId, frameId}` | §3.12 | avatar qulflari |
| `POST /me/invites`, `POST /invites/redeem` | §3.13 | do'stni taklif qilish |
| `GET /leaderboards?scope=&period=` | §3.14 | reyting (faqat faollik yong'oqlari) |
| `/leaderboards/prizes`, `/me/leaderboard-awards` (+claim) | §3.15 | sovrinlar, g'olib |
| `GET /me/wrapped?year=` | §3.16 | Yil yakuni |
| `POST /activity/sessions` (+heartbeat/end/batch) | §4 | reader va pleyer daqiqalari |

**Admin'dan boshqarish:** qaror — darajalar, maqsad variantlari, yong'oq miqdorlari, nishonlar, sovrinlar, avatarlar, iqtibos turkumlari va feature flaglarning **hammasi admin paneldan sozlanadigan** bo'ladi (`GET /app-config`, ADMIN_PANEL.md). Backfill yo'q — hisob backend ishga tushgan kundan boshlanadi. Mock'dan real'ga o'tish uchun `GamificationRepository` ichi almashtirilib **yangi build** chiqarilishi kerak (avtomatik emas).

---

## 5. Backend bilan holat

| Soha | Real backend (ishlaydi) | Mock / lokal | Yangi endpoint / maydon kerak |
|---|---|---|---|
| Asosiy | `/banners`, `/books/new`, `/books/recommended`, `/books?categoryId&format`, `/categories`, `/subscriptions/plans`, `/subscriptions/me` | kunlik maqsad kartasi | `/books/popular`, `maxDurationSeconds`, banner eyebrow/ctaLabel/PLAN (§3.21) |
| «Davom et» | `GET /library/continue` (1 kitob), `GET /books/:id` | format afzalligi (lokal) | ikki format progressi `ebookProgress/audioProgress/lastFormat` (§3.18, §6.1 #5), sync-map (§3.19) |
| Kitob sahifasi | `GET /books/:id`, `/preview`, `/save`, `/progress`, `/books?authorId` | boblar (sessiya keshi) | `/books/:id/chapters` (§3.17, §6.1 #7), `/similar`, `editions[].status`, `includedInTiers` |
| Qidiruv / muallif | `/books?search`, `/authors`, `/authors/:id` | so'nggi qidiruvlar, sanoqlar | `/search`, `/search/suggestions`, `?withCounts`, `?sort=popular` (§3.22), muallif statistikasi/follow (§3.23) |
| Sharhlar | `GET /books/:id/reviews`, `PUT …/reviews/my` | +15 mukofot matni | `/reviews/summary` (§6.1), helpful/sort/tags (§3.24) |
| Reader / pleyer | `POST /books/:id/content`, `PUT/GET /progress`, bookmarks | iqtiboslar (Hive), tezlik, sozlamalar, bob indeksi | `/books/:id/highlights` (§3.26), `chapterIndex/printPage/clientUpdatedAt` (§3.18), bookmark `chapterIndex` (§6.1 #8), `/activity/sessions` (§4) |
| Kutubxona | `GET /library?tab=…`, `/save` | yuklab olinganlar, audio tab filtri | `/library/counts`, `items[].myProgress`, `?tab=AUDIO/FINISHED`, `?sort=` (§3.20, §6.1 #6) |
| Profil | `/users/me` (GET/PATCH), `/users/me/avatar`, `/auth/link/*`, `/auth/logout`, `DELETE /auth/account` | daraja kartasi, avatar qulflari | `avatarId/frameId` (§3.12) |
| Yordam | `GET /settings → data.support / data.contacts` | — | `data.support` (email, ish vaqti, FAQ) hali qaytmaydi (§6.3, §6.1 #1) |
| Bildirishnomalar | `/notifications/me`, unread-count, preferences | O'qilmagan filtri, eyebrow/sender | category, `?filter=`, ACHIEVEMENT/SUBSCRIPTION_EXPIRY, imageUrl (§3.25) |
| Obuna / to'lov | `/subscriptions/plans`, `/me`, `/subscribe`, `/payments/payme/*`, `/purchases` | tier/chegirma hisobi, +100 matni | tier/periodMonths/badge (§3.30, §6.1 #2), `/subscriptions/restore` (§6.1 #4), `/promo-codes/validate` (§3.31) |
| Xaridlar / chek | `/purchases/me` + yig'ish | obuna summasi = joriy tarif narxi | `GET /payments/me`, `/payments/:id`, `receipt.pdf` (§3.32, §6.1 #3) |
| Gamification | — | **hammasi mock** | §3.1–§3.16, §4, §6.2 (4-bo'limga qarang) |
| Admin config | — | hamma qiymatlar qattiq yozilgan | `GET /app-config` (§3.1) — ilova hali umuman o'qimaydi |

**Reliz tartibi** uchun BACKEND_API.md **§6.1 (P0)** ro'yxatiga qarang. Eslatma: §6 jadvallaridagi ba'zi § havolalari eskirgan (masalan "Davom et §3.15" → aslida §3.18, boblar §3.16 → §3.17, sharh xulosasi §3.18 → §3.24, bildirishnomalar §3.24 → §3.25, avatarlar §3.10 → §3.12) — yuqoridagi jadvalda to'g'ri raqamlar.

---

## 6. Sifat

| Ko'rsatkich | Natija |
|---|---|
| `flutter analyze` (3f752d1) | 0 error, 0 warning, 3 info — hammasi `lib/generated/assets.dart` (o'lik fayl) da `deprecated_member_use` |
| `flutter test` (2026-10-19) | 125 dan **124 o'tdi**, 1 yiqildi — `test/widget_test.dart` (Flutter shablonidagi counter testi, v2 regressiyasi emas) |
| v2 testlari | reader smoke (9: Oq/Sepiya/Tun), kitob bo'limlari (2: light/dark), pleyer layout (33: 7 o'lcham × text scale 1.0/1.3 × light/dark), sharh testlari v2 ga moslandi |
| Test yo'q | gamification, nav / «Davom et», AcornRefresh, Asosiy, «Barchasi», qidiruv, muallif, kutubxona, profil, bildirishnomalar, obuna/Payme, Yordam parsing |
| QA raundlari | 2026-10-15 03:04–03:33: **5 ta parallel QA agenti** (Kitob+Reader; Pleyer+Kutubxona; Asosiy+Qidiruv+Nav; Profil+Bildirishnomalar+Obuna+Yordam; Gamification+seriya) — ~33 bug tuzatildi, merge'lar c9b36af, fce4745, 6c04cdc, 0e39f76, 2053149 |
| Qurilma sinovi #1 | 02:50, Android release, Google bilan kirib: Asosiy, nav + «Davom et», Kutubxona, Yutuqlar, Profil, Qidiruv, Kitob, Reader, Pleyer — logcat toza |
| Qurilma sinovi #2 | 03:42, dark rejim, 20 ta ekran (maqsad, seriya, reyting, nishonlar, Sovg'alar, Obuna, Xaridlar, Sozlamalar, Yordam, Bildirishnomalar va b.) — logcat toza |
| QA'dan keyin | 16 commit (pull-to-refresh, pleyer foni, format tekshiruvlari, eslatma vaqti, NoSplash, Yordam backenddan, "Tanishish" qoidasi, demo build, Home switch, versiya). PROGRESS.md da qisman qayd etilgan (18:28 yozuvi: Yordam `3cf5c8b`, "Tanishish" `415945d`); qolganlari (pull-to-refresh, pleyer foni, eslatma vaqti, demo build, Home switch, versiya) yozilmagan, lekin `D:\Projects\devline\falaq_v2_shots` skrinshotlarida bor |
| Sinalmagan | Payme to'lovi uchidan-uchiga; gamification overlay'lari (level-up, badge, celebration, gift, wrapped) release'da; sessiya yakuni va "Kitob tugadi"; iOS qurilma; past darajali qurilmada jank (blur sigma 36) |
| FLAG_SECURE | Skrinshot sinovlaridan keyin qayta yoqilgan, kodda TEMP-TEST izi yo'q |

---

## 7. Build va reliz

- **Versiya:** `1.2.0+37` (asos 1.1.2+35; origin/dev va origin/main — 1.1.1+36, ya'ni v2 build raqami yuqori). Yangi paket qo'shilmagan (pubspec.lock o'zgarmagan). Toolchain: Flutter 3.47.3 / Dart 3.13.3.
- **Oddiy release:** `flutter build apk --release` / `flutter build appbundle --release` → `com.devline.falaq_nashr`, "Falaq Nashr".
- **Demo varianti:** `flutter build apk --release -Pdemo=true`
  - paket `com.devline.falaq_nashr.demo`, versionName `1.2.0-demo`, nomi **"Falaq Demo"** — Play'dagi ilova yonida o'rnatiladi;
  - GoogleServices Gradle task'lari o'chiriladi, Firebase `DefaultFirebaseOptions` bilan ishga tushadi;
  - **cheklov:** demo paketi `google-services.json` da ro'yxatdan o'tmagan → Google orqali kirish `sign_in_failed … 10` (DEVELOPER_ERROR) bilan yiqiladi; telefon OTP ishlaydi (qurilmada 2026-10-15 19:43–19:45 tekshirilgan);
  - faqat Android, iOS uchun demo yo'q.
- **iOS:** v2 da `ios/` ga tegilmagan, iOS qurilmada sinalmagan.
- **Imzo:** release va demo bir xil release signingConfig (`key.properties`) bilan imzolanadi. Parollar va kalitlar repoda/hujjatda yo'q — mas'ul shaxsdan oling.
- **Reliz artefaktlari (nomlar):** `falaq-v2.apk`, `falaq-v2-demo.apk`, stabil `falaq-1.1.1+36.aab` — `D:\Projects\devline\falaq_releases` da edi, egasi tomonidan o'chirilgan (2026-10-20); kerak bo'lsa qayta yig'iladi. Lokal `build/` da: `app-release.apk` (1.2.0+37, ~99 MB universal, 2026-10-15 20:02 — 3f752d1 fix'i kirgan-kirmagani noma'lum) va eski `app-release.aab` (1.1.2, v2 emas). Git tag yo'q.

---

## 8. Ochiq ishlar va cheklovlar

### P0 — relizdan oldin
1. ~~Stabil hotfixlar~~ — **bajarildi** (2026-10-20, `a5d235c`): origin/dev (`1485ca1`, `ea67849`, `828e7ba`) v2 ga merge qilindi; 13 konfliktda v2 versiyasi olindi (CTA muddati `planOfferLabel`/`periodDays` dan, namuna tekshiruvi 1 daqiqalik salbiy kesh bilan, Yordam faqat backenddan), `book_action_buttons.dart` o'chirilgan holda qoldi, versiya `1.2.0+37`. `flutter analyze` 3 info, `flutter test` 124/125 (o'zgarmadi).
2. **Push / PR:** egasi qaroriga ko'ra hozircha push yo'q. Reliz vaqtida: `ali-feature/version2-mobile` ni push/PR, 1.2.0+37 tag, Play'ga AAB, Remote Config `latest_version` yangilash.
3. **Gamification mock:** namuna raqamlar (1 240 yong'oq, 7 kun, 12/20 daq) har bir foydalanuvchiga ko'rinadi — backend tayyor bo'lguncha ko'rsatish yoki yashirish bo'yicha qaror kerak (`GET /app-config` flagi hali ulanmagan).
4. **Sinovlar:** Payme to'lovi uchidan-uchiga, gamification overlay'lari, sessiya yakuni, Home switch va "Tanishish" (namunasi bor/yo'q kitob) — qurilmada; iOS build va sinov.
5. **Demo'da Google:** `.demo` paketi + SHA-1 uchun OAuth client qo'shish yoki demo'da Google tugmasini yashirish.

### Backendga bog'liq
- `GET /app-config` ni o'qish (Yutuqlar tabi flagi, bo'limlar tartibi, chiplar, chegaralar, iqtibos turkumlari).
- «Davom et» ikki format progressi (§3.18), boblar (§3.17), kutubxona counts/progress (§3.20), iqtiboslar sinxroni (§3.26), faollik sessiyalari (§4), `/payments/me` (§3.32), restore/promokod (§3.31), bildirishnoma kategoriyalari (§3.25), `data.support` bloki (§6.3).
- "Kitob so'rash": hujjatlarda endi bir xil — v2.0 ilovasida yo'q, backend va admin uchun P2 (BACKEND_API §3.22).

### Ma'lum cheklovlar (kod)
- AUDIO progress `percent` = joriy bob foizi (butun kitob emas); bob indeksi faqat lokal → boshqa qurilmada noto'g'ri bobdan boshlanadi. **Keyingi qadam:** backend `PUT /books/:id/progress` da `chapterIndex` ni qabul qila boshlagach (BACKEND_API §3.18), ilova uni yuborsin — hozir yangi maydon 400 beradi, shuning uchun oldindan yuborilmaydi.
- Tinglash daqiqalari maqsad/yong'oqqa qo'shilmaydi; maqsad/eslatma saqlanmaydi, eslatma push'i yo'q.
- Shell'dan audioni pauza qilib bo'lmaydi (mini-pleyer olib tashlangan) — pleyer ochilishi kerak.
- Tarmoq toast'i root sahifalarda (reader, pleyer, kitob…) chiqmaydi; `/library/continue` 5 daq keshlanadi.
- «Davom et» a11y yorlig'i ru/en'da ham o'zbekcha qo'shimcha bilan; audio halqasi jonli yangilanmaydi.
- Kitob va muallif sahifalaridagi o'tishlarda double-tap himoyasi yo'q; preview tekshiruvi ochiq kitobda ham 2 so'rov yuboradi; `_handlePreviewAction` da "TEMP: auth tekshiruvi o'chirildi" qolgan.
- Oflayn yuklamada `hasAudio/hasEbook` saqlanmaydi; Tinos/Arimo faqat Regular; "Saqlash" galereyaga emas, share sheet.
- Profil obuna izohi va Obuna sahifasi ustma-ust obunada turli sanani ko'rsatishi mumkin (`ActiveSubInfo.load` vs `effectiveActiveSubscription`).
- To'lov polling muddati tugasa xato xabari chiqmaydi; xaridlarda EXPIRED/CANCELLED ham "To'langan".
- Auth xatolarida xom `e.toString()` ko'rsatiladi (v1 kodi).
- v1 uslubida qolgan: auth/OTP, onboarding, splash, yangilanish oynasi, bildirishnoma ruxsati banneri, guest login, account phone sheet, `AppToast` (v2 dizaynida yo'q — dizayn qarori kerak).
- ru/en'da valyuta nomi aralash ("сум"/"UZS" va "so'm").

### Optimizatsiya nomzodlari
- APK ~99 MB universal (native ~68 MiB): test/demo uchun `--split-per-abi`, Play'ga faqat AAB.
- 56 ta ishlatilmaydigan asset (~16,3 MiB APK'da): `premium_monthly.svg`/`premium_yearly.svg` (5,17 MB dan), `test_audio.mp3`, banner/namuna PNG'lar va b.; dublikat `avatar_olmaxon.png` = `mascot_avatar.png`; pubspec'da `assets/images/v2/` ikki marta.
- Katta maskot PNG'lar (`mascot1.png` 1076×1263) `cacheWidth` siz decode bo'ladi.
- 11 ta o'lik Dart fayl (1 822 qator: `now_reading_banner.dart`, `premium_*`, `notification_bell_button.dart`, `generated/assets.dart` va b.), 4 ta keraksiz paket (`shimmer`, `video_player`, `gap`, `cupertino_icons`).
- UI kit dublikatlari (`V2Cover`, `V2PillButton`, chip/switch'lar, 10 ta `v2_icons.dart`) — `lib/core/ui` ga birlashtirish; `AppTypography`/`AppSpace` ni qo'llash yoki olib tashlash; `lib/core` → feature bog'liqliklarini uzish.
- Katta fayllar: `book_details_page.dart` (2 073 qator), `ebook_reader_page.dart` (2 044), `ebook_listen_page.dart`, `library_page.dart`.

### Hujjatlar va tozalash
- BACKEND_API.md va ADMIN_PANEL.md 2026-10-19/20 da ilova kodi, qarorlar va admin arxitekturasi bilan solishtirildi (111 tasdiqlangan tuzatish; Donishmand 3 000, "Kitob so'rash" P2 va b. to'g'rilandi).
- PROGRESS.md 2026-10-15 18:28 dan keyin yangilanmagan (demo, Home switch, versiya, merge), 69-qatordagi yo'l buzilgan; GAMIFICATION.md §4 ("avtomatik o'tish") eskirgan.
- 12 ta agent worktree (~1,4 GB, `.claude/worktrees/`) va `worktree-agent-*` branch'larni tozalash (ularning ishi allaqachon v2 ga merge qilingan).
