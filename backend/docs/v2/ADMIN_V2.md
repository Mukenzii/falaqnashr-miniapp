# Falaq Nashr admin panel — v2: nima qilindi

> **Holat:** 2026-10-20 · **Branch:** `ali-feature/version2-admin` (asos: `main` e88feda; 13 commit, `src/` da 122 fayl, +34 095 qator) — `main` ga tushmagan, GitHub'ga push qilinmagan (egasi qarori).
> **Auditoriya:** jamoa — backend dasturchi, loyiha rahbari va paneldan foydalanadigan adminlar. Backend uchun aniq shartnoma — [`ADMIN_API.md`](ADMIN_API.md).
> **Bog'liq:** mobil ilova holati — `falaq_nashr/docs/v2/MOBILE_V2.md`; talablar — `falaq_nashr/docs/v2/ADMIN_PANEL.md`, `BACKEND_API.md`.

---

## 1. Qisqacha

- Panelga **29 ta yangi v2 ekran** qo'shildi (gamification, reyting va sovrinlar, moderatsiya, kontent, savdo, bildirishnomalar) va **8 ta mavjud sahifa** kengaytirildi. Ilovadagi gamification va v2 sozlamalarining **hech biri kodda qattiq yozilmagan** — hammasi shu ekranlardan boshqariladi.
- Har bo'lim sozlamasi backenddagi **mavjud** key-value mexanizmida bitta hujjat sifatida saqlanadi: `GET/PUT /admin/settings/:key` (hozirgi `contacts` bilan bir xil). Saqlash darhol jonli; qoralama → nashr v2 da yo'q.
- **Mavjud (v1) oqimlar o'zgarmagan:** kitob, muallif, banner, tarif, broadcast, kontaktlar, sharhlar so'rovlari aynan avvalgidek ketadi. v2 qo'shimchalari faqat yangi endpointlar orqali.
- **Backend tayyor bo'lmasa ham panel buzilmaydi:** yangi endpoint 404 qaytarsa sahifa "Bu bo'lim backend tayyor bo'lgach ishlaydi" va kutilayotgan endpointlar ro'yxatini ko'rsatadi; backend qo'shgach sahifa kod o'zgarishisiz ishlay boshlaydi.
- **Lokal sinov uchun mock:** `VITE_V2_MOCK=true` bo'lsa barcha yangi endpointlar brauzer ichida (localStorage) javob beradi. Production build'da mock yuklanmaydi.
- Backend uchun to'liq shartnoma yozildi: 28 settings kaliti, 62 endpoint, ustuvorliklar va qurish tartibi ([`ADMIN_API.md`](ADMIN_API.md) + `docs/v2-api/` dagi 6 bo'lim).

---

## 2. Menyu va ekranlar

Menyu guruhlarga ajratildi: **Dashboard · Katalog · Ilova · Gamification · Reyting va sovrinlar · Savdo · Foydalanuvchilar · Tizim**. Yangi ekranlar `v2` belgisi bilan; har sahifada "Ilovada: …" (mobilda qayerda ko'rinadi) va talablar hujjatidagi § ko'rsatilgan.

### 2.1. Gamification (13 ekran)

| Ekran | Nima boshqariladi | Saqlash |
|---|---|---|
| Feature flaglar | Gamification bo'limlarini alohida yoqish/o'chirish (Yutuqlar tabi, maqsad, seriya, reyting, sovg'alar, Wrapped, promokod va b.) | `featureFlags` |
| Umumiy va anti-cheat | Vaqt zonasi, kun chegarasi (03:00), valyuta nomi/ikonkasi; anti-cheat parametrlari (sahifa almashtirish oynasi, min. sekund/sahifa, heartbeat, avtomatik signal qoidalari) | `gamification`, `antiCheat` |
| Yong'oq qoidalari | Har harakat uchun miqdor, kunlik limit, parametrlar (kitob tugadi = 95%), reytingga kirishi, yoqish/o'chirish | `earnRules` |
| Kunlik maqsad | Variantlar (5/10/20/30), standart, "ertadan kuchga kiradi", eslatma standartlari (21:00) | `dailyGoal` |
| Seriya va muzlatgich | Kun qachon hisoblanadi, muzlatgich (haftada 1, maks. 2), kalendar necha oy | `streak` |
| Darajalar | Havaskor 0 · Kitobxon 300 · Bilimdon 1 500 · Donishmand 3 000 · Alloma 15 000; har darajada nima ochiladi | `levels` |
| Nishonlar | 12 dizayn nishoni + 4 yashirin; shart, mukofot (+20), rasm, rang | `badges` |
| Sovg'alar | Katalog, sovg'alar yo'li, seriya sovg'alari, qoidalar | `rewards` |
| Sovg'a qutilari | Ichidagi sovg'alar va ehtimolligi (og'irliklardan % hisoblanadi) | `giftBoxes` |
| Avatarlar va ramkalar | Avatar/ramka rasmlari, qaysi darajada ochilishi | `avatars` |
| Yillik marafon | Maqsad (24 kitob), yoqish | `yearlyChallenge` |
| Yil yakuni | Ko'rinish oynasi, kartalar, matnlar | `wrapped` |
| Bayram va maskot matnlari | Bayram oynalari matnlari (uz/ru/en), tartib (ilova bilan bir xil), maskot | `celebrations` |

### 2.2. Reyting va sovrinlar (5 ekran)

| Ekran | Nima qilinadi | Saqlash / endpoint |
|---|---|---|
| Reytinglar | Do'stlar/global, hafta/oy/yil yoqish, qoidalar matni, ism ko'rinishi ("Madina A."), joriy global reyting | `leaderboards`, `GET /admin/leaderboards/current` |
| Sovrinlar | Har reyting va davr uchun sovrin shabloni (o'rinlar bo'yicha); do'stlar haftaligi uchun avtomatik berish shartlari | `prizes` |
| G'oliblarni tasdiqlash | Davr yopilgach g'oliblarni tekshirish (anti-cheat signallari bilan), tasdiqlash/rad etish, e'lon qilish | `/admin/leaderboard-periods`, `/admin/leaderboard-winners/*` |
| Yetkazib berish | Jismoniy sovrinlar navbati: manzil, holat, trek, izoh | `/admin/fulfillments` |
| Do'stlar va taklif | Taklif bonusi, banner matnlari; takliflar ro'yxati va rad etish | `referral`, `/admin/invites` |

### 2.3. Foydalanuvchilar va moderatsiya (4 ekran + 2 kengaytma)

| Ekran | Nima qilinadi | Endpoint / kalit |
|---|---|---|
| Foydalanuvchi kartasi | Balans, daraja, seriya, nishonlar, ledger; yong'oqni qo'lda +/− (sabab majburiy), seriya, muzlatgich, nishon, reytingdan chetlatish, kuzatuv | `/admin/users/:id/*` |
| Anti-cheat monitoring | Shubhali sessiyalar, heartbeat grafigi, "normal" deb belgilash yoki yong'oqni bekor qilish | `/admin/activity/sessions`, `/admin/anti-cheat/*` |
| Sharh teglari | Teglar, sharh sozlamalari, moderatsiya rejimi | `reviewTags`, `reviewSettings`, `reviewModeration` |
| Kitob so'rovlari | So'rovlar ro'yxati, holat, birlashtirish (P2 — ilovada hali yo'q) | `/admin/book-requests` |
| *Foydalanuvchilar (mavjud)* | Har qatorga "Gamification kartasi" havolasi qo'shildi | — |
| *Sharhlar (mavjud)* | Yashirish/qaytarish (sabab bilan); holat ustuni backend `status` qaytarganda paydo bo'ladi | `PATCH /admin/reviews/:id/moderation` |

### 2.4. Katalog, ilova, savdo (7 ekran + 6 kengaytma)

| Ekran | Nima qilinadi | Saqlash / endpoint |
|---|---|---|
| Iqtibos turkumlari | Turkumlar, ranglar (`bg`/`fg`), ikonka | `quoteCategories` |
| Qidiruv sozlamalari | Janrlar, ommabop mualliflar, sinonimlar, normalizatsiya | `search` |
| Asosiy sahifa bo'limlari | Bo'limlar tartibi, yoqish, nomi, manbasi | `homeSections` |
| Bildirishnoma shablonlari | Turlar (ACHIEVEMENT, SUBSCRIPTION_EXPIRY, …), matnlar, sokin soatlar, limitlar | `notificationTemplates` |
| Promokodlar | Kod, chegirma turi, muddat, limitlar, ommaviy generatsiya, foydalanishlar | `/admin/promo-codes` |
| To'lov usullari | Payme yoqilgan; Octobank ro'yxatda, lekin integratsiya tayyor bo'lmaguncha yoqib bo'lmaydi | `paymentMethods` |
| *Kitoblar (mavjud)* | Tahrirda "v2 ma'lumotlar" tabi (qo'shimcha metadata, bob ↔ bet ↔ audio jadvali), "Turkumlar" | `/admin/books/:id/v2-meta`, `chapter-map`, `/admin/series` |
| *Bannerlar (mavjud)* | v2 bo'limi (yangi maqsad turlari va b.) — alohida "Saqlash" | `/admin/banners/:id/v2-meta` |
| *Mualliflar (mavjud)* | Bio yo'qligi ogohlantirishi, statistika (faqat o'qish) | `/admin/authors/:id/stats` |
| *Obuna tariflari (mavjud)* | Har tarifga v2 maydonlari (Silver/Gold, muddat, nishon, tavsiya); "Obuna ekrani va darajalar" tabi (matnlar, taqqoslash, Gold taklifi matni) | `/admin/subscription-plans/:id/v2`, `subscription` |
| *Bildirishnomalar (mavjud)* | "Oddiy / Kengaytirilgan (v2)" almashtirgichi; oddiy rejim avvalgidek | `POST /admin/notifications/send` |
| *Yordam va aloqa (mavjud)* | "Telefon va tarmoqlar" (avvalgi kontaktlar, o'zgarmagan) + "Yordam sahifasi v2" (email, ish vaqti, FAQ, ilovadagi ko'rinish preview) | `contacts`, `support` |

### 2.5. Tizim

| Ekran | Nima qilinadi |
|---|---|
| Audit jurnali (faqat SUPER_ADMIN) | Kim, qachon, nimani o'zgartirdi (eski → yangi), sabab; filtrlar, CSV eksport (brauzerda), rollar izohi |

---

## 3. Qanday ishlaydi (texnik)

- **Sozlama sahifasi** (`SettingsDocPage`): dizayndagi standart qiymatlar bilan ochiladi; "Saqlash", "O'zgarishlarni bekor qilish", "Standart qiymatlar" tugmalari pastda doim ko'rinadi. Saqlanmagan o'zgarish bilan boshqa sahifaga o'tish yoki tabni yopishda ogohlantirish chiqadi (butun panel uchun bitta himoya).
- **Backend javoblari:** `GET` sozlamasi `404` yoki `value: null` bo'lsa — standart qiymatlar ko'rsatiladi va birinchi "Saqlash" kalitni yaratadi; `PUT` ham `404` bo'lsa — "backend tayyor emas". REST sahifalar `404` da kutilayotgan endpointlarni ko'rsatadi.
- **Rasmlar:** tanlanishi bilan `POST /admin/uploads` ga yuklanadi, hujjatga faqat URL yoziladi.
- **Ko'p tilli matn:** `uz` majburiy, `uz-Cyrl` lotindan avtomatik (`{name}` kabi o'zgaruvchilar buzilmaydi), `ru`/`en` ixtiyoriy.
- **Ekranlar ro'yxati** bitta joyda: `src/router/v2pages.ts` (marshrut, menyu, oldindan yuklash shundan quriladi).

---

## 4. Sinov natijalari (2026-10-20)

| Tekshiruv | Natija |
|---|---|
| TypeScript (`tsc --noEmit`, butun loyiha) | 0 xato |
| ESLint (`src`) | 0 xato |
| Production build | muvaffaqiyatli; mock kodi asosiy bundle'ga kirmaydi |
| Brauzer, mock rejimi — 38 sahifa (29 v2 + kengaytirilgan v1) | hammasi ochiladi, JS xatosi yo'q (faqat antd'ning eskirgan prop ogohlantirishlari — v1 da ham bor) |
| Brauzer, mock — to'liq oqim (Seriya sahifasi) | o'zgartirish → chiqishda ogohlantirish → saqlash → sahifa yangilangach qiymat saqlangan |
| Brauzer, production build, backend yangi endpointlarga 404 qaytaradi (bugungi holat) | sozlamalar standart qiymatlar bilan ochiladi, saqlashda "endpoint hali yo'q" xabari; REST sahifalarda "backend tayyor bo'lgach"; v1 sahifalar (Kitoblar, Yordam va aloqa) normal |
| Agentlarning mantiq testlari (lokal, repoda emas) | ~200 tekshiruv (saqlash/yuklash, validatsiya, mock oqimlari) — o'tdi |

**Sinalmagan:** haqiqiy admin login bilan haqiqiy backendga qarshi to'liq oqim (v1 sahifalar so'rovlari o'zgarmagani kod darajasida tekshirilgan). Deploydan keyin birinchi kirishda Kitoblar, Bannerlar, Tariflar, Bildirishnoma yuborish va Yordam va aloqa sahifalarini bir marta ochib ko'rish tavsiya etiladi.

---

## 5. Lokal ishga tushirish

1. **Node 20.19+ yoki 22.12+** kerak (Vite 8). Bu kompyuterda Node 20.9 — vaqtincha: `npx -y -p node@22.12.0 node node_modules/vite/bin/vite.js --mode dev`.
2. `package-lock.json` Mac'da yaratilgan — Windows'da `rolldown` native moduli yetishmasa: `npm i --no-save @rolldown/binding-win32-x64-msvc@1.0.3` (lock fayl o'zgarmaydi).
3. `npm run dev` → `.env.dev` (`VITE_API_BASE_URL=/api/v1` proxy orqali + `VITE_V2_MOCK=true`). Login va v1 sahifalar haqiqiy backendga, yangi v2 endpointlar mock'ga. Header'da "v2 MOCK" belgisi va "Tozalash" (mock ma'lumotini o'chirish) tugmasi.

## 6. Production deploy

1. Serverda `.env`: `VITE_API_BASE_URL=https://api.falaqnashr.uz/api/v1` — **`VITE_V2_MOCK` qo'yilmaydi**.
2. Build serverida Node 20.19+ / 22.12+; `npm ci` → `npm run build` → `dist/`.
3. nginx (SPA fallback `index.html`) — avvalgidek (`deploy/` git'da emas).
4. Deploy backend yangilanishidan **oldin** bo'lishi mumkin: v1 oqimlar ishlaydi, v2 bo'limlar "backend tayyor bo'lgach" holatida turadi va backend qo'shgan sari o'zi jonlanadi.

## 7. Backend uchun

O'qish tartibi va ustuvorlik — [`ADMIN_API.md`](ADMIN_API.md) §4. Eng muhim birinchi qadam: mavjud settings mexanizmini 28 kalitga umumlashtirish (`GET` saqlanmaganda `200 {value: null}`, `PUT` JSON'ni so'zma-so'z saqlaydi, audit, `configVersion`) + `POST /admin/uploads` — shu ikkitasi bilan 27 ta yangi sozlama ekranining hammasi jonlanadi.

## 8. Ochiq savollar va keyingi ishlar

**Mahsulot egasi hal qiladi** (batafsil — `ADMIN_API.md` §6):
1. 2026 yillik marafon va yillik reyting — launchdan yoqiladimi? (hozir panel standarti — yoqilgan; backend tavsiyasi — o'chiq; admin bir bosishda o'zgartiradi)
2. Gold faol paytda Silver sotib olish — ruxsat yoki rad (`409`)?
3. 2-daraja avatarlari: "+2 avatar" (dizayn) yoki "3 ta boshidan ochiq" (qaror) — panelda ikkala variant ham sozlanadi.
4. Viloyatlar ro'yxati (P2).

**Keyingi ishlar:**
- Qo'shimcha bayram shablonlari (`STREAK_MILESTONE`, `GIFT_READY` va b.) panelga qo'shish.
- v2 da qilinmagan (qaror bilan): qoralama → nashr, feature flag segment rollout, rollar (RBAC), ikki kishilik tasdiq.
- antd 6 eskirgan prop'lari (`Space direction`, `Alert message`, `Drawer width`) — ogohlantirish, ishga ta'sir qilmaydi; keyinroq tozalash.
- Haqiqiy backend bilan to'liq sinov — backend endpointlari chiqqan sari.
