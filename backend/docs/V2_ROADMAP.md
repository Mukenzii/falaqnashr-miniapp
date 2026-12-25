# Falaq v2 — backend yo'l xaritasi

> Manba hujjatlar repoda: `docs/v2/` (`falaq_v2_handoff.zip`, 2026-10-20).
> Qaror (2026-10-23): **to'liq v2 tayyor bo'lgandan keyin** chiqariladi —
> bo'lak-bo'lak reliz yo'q. Ish `v2` branchida boradi, `production` ga faqat
> hammasi tayyor va mobil sinovdan o'tgach merge qilinadi.

## Hajm

| | Soni |
|---|---|
| Mobil endpoint talablari | 42 qator (~25 tasi butunlay yangi) |
| Admin endpointlari | 62 |
| Settings kalitlari | 28 (1 mavjud + 27 yangi) |
| Yangi DB jadvallari | ~13 |

## Bosqichlar

Tartib `ADMIN_API.md` §4 ga asoslangan: har bosqichdan keyin admin panelning
yana bir qismi jonlanadi.

### 1-bosqich — poydevor (P0)

Shu bosqich tugashi bilan admin paneldagi **27 ta sozlama ekrani** ishlay
boshlaydi, chunki ularning hammasi bitta mexanizmdan oziqlanadi.

- [x] `GET /settings` oq ro'yxati — faqat `contacts`, `support` (§6.3)
- [x] 28 kalit reyestri: kanal (ommaviy / app-config / faqat-server), yorliq
- [x] `PUT /admin/settings/:key` — noma'lum kalit `400`, qiymat so'zma-so'z saqlanadi (D4)
- [x] `configVersion` hisoblagichi — ochiq kalit yozilganda oshadi (D7)
- [x] Audit jurnali: `audit_logs` jadvali + har settings yozuvida yozish (§1.7)
- [x] `GET /admin/audit-logs` — filtr, sahifalash, faqat `SUPER_ADMIN` (§6.1)
- [x] `POST /admin/uploads` — nishon/avatar/daraja/sovg'a rasmlari (§1.8)
- [~] 28 kalit uchun standart qiymatlar (seed) — **10 tasi tayyor**:
      `gamification`, `antiCheat`, `earnRules`, `dailyGoal`,
      `streak`, `levels`, `badges`, `rewards`, `giftBoxes`,
      `avatars` (`npm run seed:settings`)

  > Qolgan 18 kalit o'z bosqichlarida (`leaderboards`, `prizes`,
  > `referral`, `wrapped`, `notificationTemplates` va h.k.);
  > `contacts`/`support` esa foydalanuvchidan matn kutadi.
  >
  > **Qaror (2026-10-27):** jismoniy sovg'alarga zaxira chegarasi
  > qo'yildi (`PRINTED_BOOK` 50, `SIGNED_BOOK` 10) va ular
  > `READY` emas, `PENDING_FULFILLMENT` bo'lib beriladi —
  > operator tasdig'isiz yetkazishga ketmaydi. Hujjatda
  > `stockLimit: null` yozilgan, lekin qaytarib bo'lmaydigan
  > xarajatni mijoz signaliga asoslangan hisobga bog'lab
  > qo'yib bo'lmaydi: kuniga ~345 yong'oq yig'ish mumkin, ya'ni
  > ~15 kunda bosma kitob.
  >
  > `avatars` **majburiy** seed: `AVATARS_KITOBXON` sovg'asi
  > `KITOBXON`/`BOGBON` kodlariga ishora qiladi va
  > `settings-invariants` havolani tekshiradi — ro'yxat shu
  > kodlarsiz saqlansa, keyin har qanday `rewards` saqlash rad
  > etilar va admin undan chiqib keta olmasdi.
  >
  > `LEVEL_BOX` ilgagi keyingi bandda qo'shildi; qutini
  > ishlatish uchun admin `levels[3].unlocks` ga
  > `{ type: "GIFT_BOX", refId: "LEVEL_BOX" }` yozishi kerak
  > (standart narvonda `unlocks` bo'sh).
  >
  > **Tillar:** nishon va sovg'a matnlari hozircha faqat `uz`
  > (hujjat manbasi shunday). `ru`/`en`/`uz-Cyrl` tarjimalari
  > admin panel orqali kiritiladi — qo'lda transliteratsiya
  > qilish xato kiritish xavfini beradi.
  >
  > Seed **idempotent va buzmaydigan**: faqat mavjud bo'lmagan
  > kalit yoziladi (`ON CONFLICT DO NOTHING`), ya'ni prodda
  > qayta ishga tushirilsa adminning sozlamalarini yo'qotmaydi.
  >
  > Qiymatlar ish vaqtidagi tahlilchilar bilan **bir manbadan**
  > (`DEFAULT_*` konstantalari) va `settings-defaults.spec.ts`
  > har birini o'sha tahlilchidan o'tkazadi: seed va tahlilchi
  > ajralsa, server yozilgan qiymatni jimgina rad etib
  > zaxiraga qaytar, admin esa panelda "sozlangan" qiymatni
  > ko'rib turardi.
- [x] Saqlashdagi invariantlar: `code` yo'qolmasligi, havolalar mavjudligi,
      `thresholdPercent ≥ 95` (§1.6)

### 2-bosqich — `GET /app-config` (P1 mobil, lekin 3-bosqich unga tayanadi) — **bajarildi**

- [x] §2.1 proyeksiyasi: kalit → app-config bloki, faqat-server maydonlarni olib tashlash
- [x] `ETag` = `configVersion`, `If-None-Match` → `304`
- [x] Nom o'zgarishlari: `dailyGoal → goal`, `reviewTags → reviews.tags`,
      `paymentMethods → payments`, `leaderboards.types[] → leaderboards.tabs[]`
      (katta harf → kichik harf) va h.k.
- [~] Qolgan band: standart qiymatlar — gamifikatsiya kalitlari tayyor (1-bosqichga qarang)

### 3-bosqich — mobil P0 (§6.1 ning 2–10 bandlari)

Ilova bularni hozir o'qimaydi, lekin keyingi versiyada ulanadi.

- [x] Tariflar: `tier`, `badge`, `periodMonths`, `isRecommended` (§3.30, commerce §6)
- [x] `GET /payments/me`, `GET /payments/:id` (§3.32)
- [~] `GET /payments/:id/receipt.pdf` (§3.32) — **qilinmaydi** (foydalanuvchi
      qarori). Ilova chekni o'zi chizadi: ma'lumotni mavjud `GET /payments/:id`
      dan oladi va rasm sifatida ulashadi, PDF endpointni chaqirmaydi. Yangi
      PDF kutubxonasi va o'zbek shriftlari shart emas. Keyin kerak bo'lsa
      (masalan chekni email'ga yuborish) alohida ko'riladi.
- [x] `POST /subscriptions/restore` + `/subscriptions/me` ga `source`, `plan` embed (§3.31)
- [x] `/library/continue`: `lastFormat`, `ebookProgress`, `audioProgress`, `?format=` (§3.18)
- [x] `GET /library/counts`, `items[].myProgress`, `?tab=FINISHED`, `?sort=` (§3.20)
- [x] AUDIO boblari: `GET /books/:id/chapters` (§3.17). `editions[].toc` —
      allaqachon ochiq, ish talab qilmaydi
- [x] Xatcho'p: `chapterIndex`, `percent`, `locator` (§3.27)
- [x] `GET /books/:id/reviews/summary` + o'z sharhi 1-sahifada birinchi (§3.24)
- [x] Bildirishnomalar: `category`, `?filter=`, `ACHIEVEMENT`,
      `SUBSCRIPTION_EXPIRY`, `SYSTEM`, `subtype` va ko'rsatish maydonlari (§3.25).
      Qoldi: `reminderTime` (5-bosqichdagi `user_gamification` ga bog'liq) va
      `SUBSCRIPTION_EXPIRY` ni rejali yuborish
- [x] Javob ko'rinishi: fiskal maydonlar `select: false`, `GET /books/:id`
      oddiy foydalanuvchiga faqat `PUBLISHED`, ro'yxatlardan `toc` olinadi,
      kitob keshi `update`/`setCover`/`remove` da tozalanadi (§3.3)

### 4-bosqich — kontent v2 (P1)

- [x] Turkumlar (`/admin/series`) va kitob `v2-meta` — admin tomoni (content §6, §8)
- [x] Kitob v2 meta'sining ommaviy tomoni: `BookDto` ga `language`,
      `publisherLine`, `includedInTiers`, `comingSoonFormats`, `series`,
      `editions[].chapterCount`, `estimatedReadingMinutes`;
      `GET /books/:id/similar` (qo'lda tanlanganlar + avtomatik, faqat
      `PUBLISHED`)

  > Hujjatlar zidligi hal qilindi: `content.md` §6 "COMING_SOON uchun
  > `editions[]` ga stub qo'shing" deydi, `BACKEND_API.md` §3.17
  > (keyinroq) esa aksini — nashr **qo'shilmaydi**, chunki ilova
  > `hasAudio` ni `editions.any(isAudio)` bilan aniqlaydi va `status` ga
  > qaramaydi. `BACKEND_API.md` olindi: ommaviy javobdan COMING_SOON
  > nashri olib tashlanadi, "Tez orada" uchun `comingSoonFormats[]`.
- [x] `chapter-map`, `GET /books/:id/sync-map`, `?format=EBOOK` da
      `printPage` (content §7, BACKEND_API §3.19)

  > Yana bir zidlik: `content.md` §7 `audioChapter = audioChapterOrder + 1`
  > deydi, `BACKEND_API.md` §3.19 esa aniq "**0 dan**". `BACKEND_API`
  > olindi — u o'z misoli bilan izchil va `/content` dagi
  > `chapters[].order` hamda progressdagi `chapterIndex` bilan mos.
- [x] Banner `v2-meta` va ommaviy `GET /banners` ning auditoriya
      filtri + `autoTitle` (content §5)
- [x] Qidiruv P0: mavjud `GET /books?search=` va `GET /authors?search=`
      kuchaytirildi — nom + tavsif + muallif ismi, apostrof
      normalizatsiyasi, lotin↔kirill, sinonimlar, nomdagi moslik
      birinchi (BACKEND_API §3.22). Javob shakli o'zgarmadi, ya'ni
      ilovani yangilamay foyda beradi.
- [x] Qidiruv P2: `GET /search` (tab sanoqlari, muallif kartalari,
      moslik oraliqlari) va `GET /search/suggestions`
- [x] Qidiruv jurnali va `GET /admin/search/queries` (content §10)

  > Ikkita qaror hujjatda aniq emas edi. **Birinchi:** `NO_RESULTS`
  > uchun so'rovning *barcha* urinishlari natijasiz bo'lishi shart —
  > aks holda bir marta natija bergan so'rov "topilmadi" ro'yxatiga
  > tushib, admin bor kitobni yo'q deb o'ylardi. **Ikkinchi:** hujjat
  > "har chaqiruvni yozing" deydi, lekin tab almashtirish va keyingi
  > sahifa ham shu endpointga tushadi — hammasi yozilsa bitta qidiruv
  > hisobotda to'rt-besh marta sanalardi. Faqat yangi qidiruv
  > (`page=1`, `type=all`) yoziladi.
  >
  > **Cron kerak:** `search_queries` cheksiz o'sadi va `user_id`
  > saqlaydi. Tozalash skripti bor
  > (`npm run script:prune-search-queries`, standart 120 kun), lekin
  > loyihada rejalashtiruvchi yo'q — uni tizim cron'iga qo'yish
  > kerak.

  > Texnik qarz: qidiruv har qatorda `replace()` zanjiri + `LIKE '%…%'`
  > bajaradi, ya'ni indeksdan foydalanmaydi. Hozircha 19 kitobda
  > sezilmaydi; katalog o'sganda normallashtirilgan ustun + `pg_trgm`
  > GIN indeksi yoki `tsvector` kerak bo'ladi.
  >
  > **Jonli bazada tekshirildi (`EXPLAIN`, `enable_seqscan = off`).**
  > `AddSearchIndexes` yaratgan 4 ta trigram indeksidan **ikkitasi
  > o'lik, ikkitasi ishlatiladi**:
  >
  > - `idx_books_title_trgm`, `idx_authors_name_trgm` — **o'lik**.
  >   Ular `CAST(title AS text)` ifodasida, kitob/muallif qidiruvi
  >   esa `search` modulidan o'tadi va
  >   `lower(replace(concat_ws(' ', title->>'uz', …), …))` ni
  >   qidiradi — boshqa ifoda, shuning uchun seq scan
  >   majburlanganda ham indeks tanlanmaydi. `CAST(title AS text)`
  >   shaklini kod **ataylab** ishlatmaydi: unda jsonb
  >   **kalitlari** ham qidiruvga tushib, `search=uz` butun
  >   katalogni qaytarardi (`search-query.ts` izohi).
  >   **O'chirildi** (`DropDeadSearchIndexes1796200000000`,
  >   foydalanuvchi qarori).
  > - `idx_categories_name_trgm`, `idx_collections_name_trgm` —
  >   **ishlatiladi** va qoladi: `BaseService.searchPaginate`
  >   aynan `CAST(entity.name AS text) ILIKE` yozadi, ommaviy
  >   kategoriya/kolleksiya ro'yxatlari (`?search=`) shu yo'ldan
  >   o'tadi.
  >
  > Birinchi tekshiruvimda to'rttasini ham o'lik deb xulosa
  > qilgan edim — faqat `search` moduli ifodasini sinaganim
  > uchun. `searchPaginate` boshqa yo'l va u indekslangan
  > shaklni ishlatadi.
  >
  > `pg_trgm` **qoladi**: qolgan ikki indeks unga tayanadi.
  > Katalog o'sganda kitob/muallif qidiruvi uchun to'g'ri yechim
  > indeks emas: almashtirish juftliklari **sozlamadan** keladi,
  > shuning uchun ifoda indeksi ham yaramaydi —
  > materiallashtirilgan `search_text` ustuni + trigram indeksi
  > va sozlama o'zgarganda qayta qurish ishi kerak bo'ladi.
- [x] Muallif statistikasi, kuzatish, `?sort=popular`, kategoriyalarda
      `bookCount` (content §3, §9; BACKEND_API §3.22, §3.23)
- [x] Qidiruv hisoboti `GET /admin/search/queries` (content §10)

  > Belgisi eskirgan ekan: endpoint, `SearchLogService.report` va
  > DTO allaqachon yozilgan va modulga ulangan — kod o'qib
  > tasdiqlandi.

> ~~Texnik qarz (4-bosqichda aniqlandi): loyihada boshlang'ich sxema
> migratsiyasi yo'q~~ — **hal qilindi** (`npm run schema:bootstrap`).
> Baseline sxema `src/database/baseline-schema.ts` da: toza bazada
> butun sxemani yaratadi va undan oldingi 53 migratsiyani
> "bajarilgan" deb belgilaydi, mavjud bazaga esa tegmaydi.
>
> Baseline **migratsiya qilib yozilmadi**: TypeORM bajariladigan
> migratsiyalar ro'yxatini yurish **boshida bir marta** o'qiydi, ya'ni
> baseline ichida yozilgan qatorlar o'sha yurishga ta'sir qilmaydi —
> sxema qurilgandan keyin qolgan 53 migratsiya baribir ishga tushib
> "ustun allaqachon bor" bilan yiqilardi (sinab ko'rildi).
>
> **Xom SQL tuzog'i (security review topdi).** Baseline
> `migration:generate` bilan, ya'ni **entity metadata'sidan** olingan.
> Shuning uchun migratsiyalarda xom SQL bilan yaratilgan 12 obyekt
> (`pg_trgm` + 4 trigram GIN indeksi, `UQ_book_v2_meta_series_index`
> butunlik cheklovi, `IDX_book_v2_meta_series`, `idx_users_created_at`,
> `IDX_activity_sessions_open`, `IDX_user_gamification_reminder`,
> `IDX_devices_device_id`, `idx_daily_activity_period`,
> `idx_acorn_ledger_period`) baseline'ga **tushmagan edi**, migratsiyalar
> esa "bajarilgan" deb belgilanardi — ya'ni ular o'sha muhitda hech
> qachon paydo bo'lmasdi. `migration:generate` bilan tekshirish bu
> xatoning **ko'r nuqtasini bo'lishadi**: u ham faqat entity'larni
> ko'radi. Obyektlar `applyRawSqlObjects` ga so'zma-so'z ko'chirildi va
> `npm run schema:check` guard'i yozildi (jadval + ustunlar bo'yicha
> solishtiradi, chunki TypeORM indeksga hashli nom beradi).
>
> Ikkinchi tekshiruv **4 ta FOREIGN KEY** ni ham topdi
> (`FK_author_follows_user`, `FK_author_follows_author`,
> `FK_book_chapter_map_book`, `FK_banner_v2_meta_plan`): entity'da
> relation e'lon qilinmagan (ustun oddiy `@Column`), shuning uchun
> `migration:generate` ularni ko'rmaydi. Guard'ning o'zi ham faqat
> indeks/kengaytmani ko'rar edi, ya'ni yo'q cheklov ustidan "toza" deb
> o'tardi — endi `ALTER TABLE ADD CONSTRAINT` va `CREATE TABLE` ichidagi
> cheklovlarni ham solishtiradi (`ON DELETE` harakati bilan birga, shartsiz
> `UNIQUE` cheklov va `UNIQUE INDEX` ekvivalent deb hisoblanadi).
>
> Code review yana ikkita jiddiy nuqtani ko'rsatdi. (1) Baseline obyektlari
> TypeORM bergan **hash nomlar** bilan yozilgan edi, production esa
> migratsiya nomlarini ishlatadi (prodda `IDX_refresh_tokens_jti` bor,
> hash varianti yo'q — tekshirildi). Natijada baseline-oraliq
> migratsiyalarning `down()` i ishlamasdi (`migration:revert` →
> `index ... does not exist`) va kelgusida nom bo'yicha `DROP` qiladigan
> migratsiya prodda ishlab, bootstrap qilingan muhitda yiqilardi. 82 nom
> (28 indeks/FK + 53 PK + shablon nomli slug indeksi) migratsiya nomiga
> keltirildi va guard endi nom tengligini ham talab qiladi. Narxi:
> `migration:generate` bootstrap qilingan bazaga qarshi "qayta nomlash"
> farqini ko'rsatadi — kutilgan. (2) `hasTable('books')` guard'i
> `DB_SYNCHRONIZE=true` bilan ko'tarilgan bazada "hech narsa qilinmadi"
> deb chiqib ketardi, keyingi qadam `migration:run` esa
> `column "slug" already exists` bilan yiqilardi — aynan baseline
> bartaraf etadigan xato. Endi `migrations` bo'sh bo'lsa sababini
> tushuntirib to'xtaydi.
>
> Guard'ning qamrovi ham kengaytirildi: `CONCURRENTLY` va
> `"public".` bilan yozilgan indekslar tanilmasdi, `DROP CONSTRAINT`
> kuzatilmasdi, tahlil qilinmagan SQL esa **jimgina tushib qolardi** —
> endi bo'sh ifoda bilan sanab, qat'iy tahlil soni bilan solishtiradi
> (izohlar tashlanadi). Teskari yo'nalish ham tekshiriladi: ro'yxatdan
> tashqari migratsiyaning obyekti baseline'da bo'lmasligi kerak.
>
> Tekshirildi: toza bazada `schema:bootstrap` → `migration:run`
> ("No migrations are pending") → 57 jadval, 153 indeks, 67 FK, 57 PK,
> 12 obyekt va 4 FK ning hammasi to'g'ri harakati bilan bazada;
> `schema:check` toza (61 indeks, 74 cheklov, 1 kengaytma)
> va baseline'dan FK olib tashlanganda, indeks olib tashlanganda
> yoki `ON DELETE CASCADE` ni `SET NULL` ga bo'shashtirganda, nom
> hash variantiga qaytarilganda, ro'yxatdan migratsiya olib tashlanganda
> va tanilmaydigan indeks yozilishida **yiqiladi**; `migration:revert`
> endi ishlaydi; `migrations` bo'sh bazada bootstrap sababini
> tushuntirib to'xtaydi; `migration:generate` entity'lar bilan farq
> topmaydi; `DB_SYNCHRONIZE=false` bilan ilova ko'tariladi; mavjud
> bazada skript hech narsa qilmaydi; jadvallar o'chirilib enum turlari
> qolgan bazada `DROP SCHEMA public CASCADE` kerakligini aytadi.

### 5-bosqich — gamification yadrosi (P1, eng katta)

- [x] Yong'oq ledgeri: `idempotencyKey`, tizim kodlari,
      `countsForLeaderboard`, kunlik chegaralar, sessiyani bekor
      qilish; kun chegarasi (03:00) va `earnRules` o'qilishi

  > `*.e2e.spec.ts` haqiqiy bazaga yozadi, shuning uchun `npm test`
  > dan chiqarilgan: `npm run test:db` (`ALLOW_DB_SPEC=1`).
- [x] Faollik sessiyalari + heartbeat: `POST /activity/sessions`,
      `…/:id/heartbeat`, `…/:id/end`; `activity_sessions`,
      `activity_intervals`, `daily_activity`

  > Anti-cheat **vaqt** qoidalari (§4.4) shu bosqichda: varaqlash
  > oynasi, `minSecondsPerPage`, fon, `playbackRate`, kunlik
  > chegara, mijoz soati, qurilmalararo qoplanish. Qoplanish
  > foydalanuvchi bo'yicha hisoblanadi (`activity_intervals`), ya'ni
  > telefonda tinglab planshetda o'qigan odam vaqtni ikki baravar
  > olmaydi.
  >
  > `end` kelmasa sessiyani `sessionIdleTimeoutSec` dan keyin BullMQ
  > skaneri (`idle-session-scan`, har daqiqada) yopadi.
  >
  > **Shartnomadan chetlanish (mobil bilan kelishiladi):** §4.4 dagi
  > "heartbeat rate limit 1/20 s" oraliqni **tashlab yubormaydi**.
  > Tashlab yuborilsa, V2ReaderEnd oldidan yuborilgan navbatdan
  > tashqari heartbeat'dagi oxirgi 15–20 soniya har sessiyada
  > yo'qolardi (ilova yopilgandan keyin keyingi heartbeat kelmaydi).
  > Takroriy vaqtdan himoya endi tuzilmaviy — oraliqlar
  > `activity_intervals` bo'yicha, foydalanuvchi qulfi ostida
  > qoplanadi, ya'ni tez-tez yuborish hech narsa bermaydi. So'rov
  > chastotasini global `ThrottlerGuard` ushlaydi.
  >
  > `previewCounts` sozlamasi (gamification-core.md §5) **o'qilmaydi**:
  > Q16 tuzilmaviy bajariladi — preview kirish huquqi bermaydi, ya'ni
  > preview sessiyasi umuman ochilmaydi.
- [x] `POST /activity/sessions/batch` — oflayn navbat (§4.2, §4.6):
      sessiya + heartbeat'lar + `end` ni bitta so'rovda qayta
      o'ynaydi; kechikkan kun seriyani qayta hisoblatadi va
      sarflangan muzlatgichni qaytaradi

  > Qayta o'ynash jonli oqimning **aynan o'zi** (`create` →
  > `heartbeat` → `end`), ya'ni anti-cheat, qoplash va
  > idempotentlik qoidalari ikkinchi marta yozilmagan. Yagona farq —
  > oraliq yoshi: jonli oqimda 24 soat, navbatda
  > `maxOfflineBackfillDays` (standart **3 kun**).
  >
  > **Shartnomadan chetlanish (mobil bilan kelishiladi):** §4.6
  > zaxira oynasi uchun `maxOfflineEventAgeDays` (30 kun) ni
  > nazarda tutadi, biz esa alohida va qattiqroq sozlama
  > kiritdik. Sabab — iqtisodiy: kunlik chegaralar
  > (`ACTIVE_MINUTE.dailyCap` 60, `DAILY_GOAL`, `maxDailyMinutes`)
  > **kun kaliti bo'yicha** hisoblanadi, ya'ni har orqadagi kun
  > to'liq yangi chegara oladi. 30 kunlik zaxira bilan ikkita
  > so'rovda ~2000 yong'oq va 30 kunlik seriya (demak nishonlar,
  > darajalar va sovrinli reyting ochkolari) yasab olish mumkin
  > edi — yong'oqlar haqiqiy jismoniy sovrinlarga
  > almashtirilgani uchun bu kosmetik xato emas. `activity_intervals`
  > qoplashi va kunlik chegaralar buni **to'xtatmaydi**: ular
  > bir kun ichidagi takrorni to'xtatadi, har xil kunlar esa
  > kesishmaydi.
  >
  > 3 kun — `lateEventStreakWindowHours` (72 soat) bilan bir xil
  > raqam: yong'oq berila oladigan oyna seriya o'zgara oladigan
  > oynadan ajralib qolmasligi kerak. Shu chegara bilan
  > foydalanuvchi har haqiqiy kunda ko'pi bilan **bitta** yangi
  > kunni to'ldira oladi. Admin 1–30 oralig'ida o'zgartira oladi
  > (`maxOfflineEventAgeDays` dan oshmaydi — parserda qisiladi).
  >
  > Qolgan oyna ichidagi orqadagi sessiyalar `OFFLINE_BACKFILL`
  > bayrog'ini oladi va anti-cheat ro'yxatida ko'rinadi: operator
  > shubhalisini `revokeSession` bilan butunlay qaytarib oladi.
  >
  > Sessiyalar **vaqt tartibida** qayta o'ynaladi. Navbat yig'ilish
  > tartibini kafolatlamaydi, kun yopish esa tartibga sezgir:
  > keyingi kun oldin kelsa, `settleDays` oradagi kunni ma'lumot
  > yozilmasdan oldin "o'tkazib yuborilgan" deb yopib qo'yardi —
  > aynan oflayn foydalanuvchining zarariga.
  >
  > **Bitta sessiyaning xatosi butun so'rovni yiqitmaydi.** Navbat
  > ilovada turadi va javobga qarab tozalanadi; 400 qaytarilsa
  > bitta eskirgan sessiya navbatni abadiy qulflab qo'yardi.
  > Shuning uchun har sessiya `results[]` da o'z holatini oladi:
  > `ACCEPTED` · `PARTIAL` · `DUPLICATE` (javob yo'qolib, navbat
  > qayta yuborilgan — xato emas) · `REJECTED` + `reason`
  > (mashina kodi, foydalanuvchiga ko'rsatilmaydi) · `RETRY`.
  >
  > `RETRY` va `REJECTED` ni ajratish **majburiy**: `REJECTED`
  > "navbatdan o'chir" degani, ya'ni baza bir daqiqaga yiqilganda
  > hamma sessiya shu holatni olsa, foydalanuvchining oflayn
  > o'qigan vaqti butunlay yo'q bo'lardi. `4xx` — mijoz tomonidagi
  > yakuniy xato (`REJECTED`), qolgani (`5xx` va `HttpException`
  > bo'lmagan xatolar) — `RETRY`.
  >
  > `acornsEarned` **balans farqi** bilan hisoblanadi: heartbeat
  > javoblarini qo'shish `end` bergan `BOOK_FINISHED` va
  > `CHAPTER_FINISHED` ni tashlab ketardi va ilovadagi "+N yong'oq"
  > balans o'zgarishiga mos kelmasdi.
  >
  > Chegaralar: so'rovda 20 sessiya, sessiyada 200 heartbeat,
  > jami 300 heartbeat. JSON tanasi chegarasi `main.ts` da
  > 1 MB ga ko'tarildi: Express standarti 100 KB, realistik
  > 300 heartbeat'li navbat esa ~170 KB — xom `413` da ilova
  > `results[]` ni umuman ko'rmasdi. Har heartbeat alohida tranzaksiya va
  > foydalanuvchi qulfini oladi — cheksiz navbat o'sha odamning
  > boshqa qurilmalarini kutishga majbur qilardi.
  >
  > **Kechikkan kun va seriya (§4.6).** Yopilgan kunni `closeDays`
  > qayta ko'rmaydi (`closedThrough`), shuning uchun
  > `streak-recompute.ts` oynani qayta o'ynaydi:
  > `lateEventStreakWindowHours` (yangi sozlama, `gamification`
  > kalitida, standart 72 soat, faqat server) ichidagi kun
  > bajarilgan bo'lib qolsa, zanjir boshidan qayta hisoblanadi.
  > Muzlatgich qayta **berilmaydi** (dushanba granti allaqachon
  > berilgan), sarflangani esa **qaytariladi** — kun endi o'z kuchi
  > bilan bajarilgan, `daily_activity.frozen` va `FREEZE_USED`
  > bayrami olib tashlanadi.
  >
  > Qaytarilgan muzlatgich `freezeMaxStored` dan oshmaydi (Q8):
  > aks holda qayta hisoblash chegarani chetlab o'tadigan yagona
  > yo'l bo'lib qolardi.
  >
  > Kesib o'tilgan **barcha** 7-kun bosqichlari beriladi:
  > kechikkan ma'lumot seriyani `2 → 13` ga ko'tarsa, yakuniy
  > qiymatga qarash 7-bosqichni umuman ko'rmay, foydalanuvchi
  > haqiqatan to'plagan mukofotni yo'qotardi.
  >
  > Qayta hisoblash **hech qachon seriyani pasaytirmaydi**: zanjir
  > boshi 400 kunlik tarixdan uzun chiqsa yoki natija joriysidan
  > kichik bo'lsa, holat umuman tegilmaydi (`HISTORY_TRUNCATED` /
  > `NOT_BETTER`). Kechikkan ma'lumot faqat qo'shimcha faollik —
  > u seriyani uza olmaydi.
  >
  > **Yo'l-yo'lakay topilgan xato:** `markFrozen` yaratgan bo'sh
  > kun qatorida `goal_minutes_snapshot` ataylab `null`, lekin
  > `applyTime` har qanday suratsiz qatorni "dvigateldan oldingi
  > yozuv" deb hisoblardi. Ya'ni muzlatilgan kun **abadiy**
  > yopilib qolardi — kechikkan oflayn ma'lumot uni hech qachon
  > bajarilgan qila olmasdi. Endi qoida faqat daqiqasi bor
  > qatorlarga tegishli.
  >
  > `test:db` endi `--runInBand` bilan ishlaydi: yangi test
  > `daily_activity` ga yozgani uchun nishon kamyobligining "faol
  > foydalanuvchi" maxraji parallel ishlaganda o'zgarib,
  > `badges.e2e` goh-goh qizarardi.
  >
  > **Hali yo'q:** yopilgan reyting davriga kechikkan ochko
  > qo'shilmasligi (§4.6 oxirgi bandi) — reytinglar 6-bosqichda.
- [x] Kunlik maqsad va seriya poydevori: `PUT /me/goal`,
      `user_gamification` da maqsad/eslatma/seriya maydonlari,
      `dailyGoal` va `streak` sozlamalarini o'qish, seriya dvigateli
      (muzlatgich, kun yopilishi) — sof funksiya sifatida

  > Maqsad o'zgarishi **har doim ertangi kundan** (§3.3): bugungi
  > seriya buzilmaydi. Bugungi maqsadga teng qiymat kutilayotgan
  > o'zgarishni bekor qiladi.
  >
  > Seriya dvigateli (`streak-engine.ts`) hali chaqirilmaydi — u
  > heartbeat'ga keyingi bandda ulanadi.
- [x] Qoidalar dvigateli: `ACTIVE_MINUTE` (kuniga ≤ 60),
      `DAILY_GOAL`, `STREAK_7`; kun yopilishi heartbeat'ga ulandi
      (dangasa hisoblash, 03:00 cron o'rniga); `celebrations`
      jadvali + `GET /me/celebrations`, `POST /me/celebrations/ack`

  > Yong'oq va seriya **bitta tranzaksiyada**, foydalanuvchi
  > bo'yicha `pg_advisory_xact_lock` ostida beriladi. Har hodisaning
  > idempotentlik kaliti bor (`MIN:{user}:{day}:{daqiqa}`,
  > `GOAL:{user}:{day}`, `STREAK7:{user}:{seriya}`), ya'ni qayta
  > yuborilgan heartbeat qo'shimcha yong'oq bermaydi.
  >
  > **Seriya faqat bugungi yoki kechagi kun uchun suriladi.** Oraliq
  > server vaqtidan 24 soatdan orqada bo'lsa rad etiladi:
  > `batch` endpointi o'z qoidalari bilan yozilgan (§4.6, oflayn
  > navbat) — u `maxOfflineBackfillDays` (standart 3 kun) gacha
  > orqaga yoza oladi, `maxOfflineEventAgeDays` (30 kun) esa
  > faqat qurilma soatining aqlliligi chegarasi bo'lib qoldi.
- [x] `CHAPTER_FINISHED`: bob qoplami vaqt bilan o'lchanadi
      (`minChapterCoverage`), `chaptersCompleted` faqat maslahat;
      timeout bilan yopilgan sessiyada ham tekshiriladi

  > Qoplama **kontent soniyalari** bilan (`content_seconds`):
  > 2× tezlikda tinglaganda bir soniyada ikki soniyalik material
  > iste'mol qilinadi.
  >
  > E-kitob bobining uzunligi `expected-reading-time.ts` dagi
  > yagona manbadan olinadi: admin qiymati, bo'lmasa
  > `max(pageCount × ebookSecondsPerPage, audio davomiyligi)`.
  > Hisob sessiya formatiga bog'liq emas. §4.3 matn
  > uzunligidan (`charsPerMinute`) hisoblashni aytadi, lekin
  > loyihada matn uzunligi saqlanmaydi — shuning uchun sahifalar
  > soni ishlatiladi va `charsPerMinute` bekor qilindi (u hech
  > qachon o'qilmagan o'lik sozlama edi). Uchala manba ham bo'sh
  > bo'lsa bob tugatish hisoblanmaydi (jurnalga bir marta
  > yoziladi). To'liq aniqlik uchun `content.processor.ts` EPUB
  > belgilar sonini saqlashi kerak.
  >
  > `CHAPTER_FINISHED` ga kunlik chegara qo'yildi (20 bob/kun):
  > varaqlash signali mijozdan keladi, ya'ni skript bilan yasash
  > mumkin — chegarasiz holda bu yagona cheksiz manba edi.
- [x] `BOOK_FINISHED`: foiz chegarasi + vaqt ulushi
      (`minFinishShare`), celebration (`nextBook` bilan) va
      v2-gacha tugatilganlarni band qiluvchi migratsiya

  > **Shartnomadan ongli chetlanish (Q18).** Hujjat "chegarani shu
  > sessiyada **kesib o'tish**" deydi. Qat'iy kesib o'tish bir
  > martalik hodisa va vaqtinchalik har qanday sababda (kunlik
  > chegara, o'lchov hali yo'q, vaqt ulushi o'sha daqiqada
  > yetmagan) mukofotni **butunlay** yo'q qilardi: keyingi
  > sessiyada saqlangan progress allaqachon chegaradan yuqori
  > bo'lgani uchun kesib o'tish takrorlanmasdi. Shuning uchun
  > shart "chegaraga yetgan + kalit hali band emas" ga
  > almashtirildi; Q18 maqsadi `ClaimFinishedBooks` migratsiyasi
  > bilan ta'minlanadi (kalit unikal).
  >
  > Kutilgan vaqt AUDIO uchun `durationSeconds` ga solishtiriladi,
  > `durationSeconds / maxPlaybackRateCounted` ga emas: qoplama
  > devor vaqti bilan emas, iste'mol qilingan kontent bilan
  > o'lchanadi. Bu hujjatdagidan **qattiqroq**, yumshoqroq emas.
  >
  > `BOOK_FINISHED` ga kunlik chegara (3 kitob/kun) va
  > `consumedSeconds` ga kunlik `maxDailyMinutes` qisig'i qo'yildi.
- [x] Anti-cheat: bob/kitob tugatish qamrovi (`minChapterCoverage`,
      `minFinishShare`), `SESSION_REVERSAL`

  > Band 5c-4 va admin vositalari bilan birga yopilgan:
  > `chapter-coverage.ts` (bob oralig'ining qancha qismi
  > haqiqatan o'qilgan), `book-finish.ts` (kutilgan vaqtning
  > ulushi) va `reverseSession` (teskari ledger yozuvi,
  > `revokeSession` operator amalidan chaqiriladi). Belgi
  > qo'yilmay qolgan ekan.
- [x] O'qish tomoni: `GET /me/gamification`, `GET /me/streak/calendar`,
      `GET /me/streak/history`, `GET /me/stats`; `levels` sozlamasi

  > Uchala endpoint **faqat o'qiydi** — kun yopilishi va yong'oq
  > berish heartbeat'da qoladi. Lekin kun yopilishi dangasa
  > bo'lgani uchun holat qatoridagi seriya eskirgan bo'lishi
  > mumkin: uch kun o'qimagan odamda u hamon `7` turadi.
  > `displayStreak` dvigatel qiladigan ishni **yozmasdan** oldindan
  > ko'rsatadi (har o'tkazilgan kun bitta muzlatgich yeydi,
  > yetmasa seriya nolga tushadi). Oraliqda beriladigan yangi
  > muzlatgichlar hisobga olinmaydi — natija dvigateldan past
  > bo'lishi mumkin, lekin yuqori emas. `GET /me/streak/history`
  > ham shu xulosani ishlatadi: xom qiymat bilan uzilib ketgan
  > zanjir ikki joyda ham yo'qolardi.
  >
  > `levels` narvoni **butunlay** qabul qilinadi yoki butunlay
  > standartga qaytadi (boshqa sozlamalardagi maydon bo'yicha
  > tiklash emas): bir pog'onani tashlab yuborish foydalanuvchini
  > jimgina boshqa darajaga ko'chirardi. `level.progress` —
  > `acornsTotal / nextLevel.minAcorns`, ya'ni ilovada ko'rinadigan
  > "1 240 / 1 500" kasri.
  >
  > Daraja o'sha bandda hisoblab chiqarilardi; `level_number`
  > ustuni va `LEVEL_UP` keyingi bandda qo'shildi.
  >
  > `totals.badgesUnlocked/badgesTotal` va `rewards` hozircha nol:
  > ilova maydonlarni hozirdan o'qiydi, shuning uchun shakl to'liq,
  > qiymatlar nishonlar va sovg'alar bandida ulanadi.
  >
  > **Yozuv tomonidagi tuzatish:** `daily_activity.frozen` hech
  > qachon `true` yozilmasdi — dvigatel muzlatgichni faqat seriya
  > holatida va `FREEZE_USED` bayramida qoldirardi. Ya'ni
  > shartnomadagi `FROZEN` (hafta nuqtasi) va `FREEZE` (kalendar)
  > holatlari ilovaga **hech qachon** yetib bormasdi, seriya
  > zanjiri esa muzlatilgan kunda ikkiga bo'linib, `isLongest`
  > hech bir yozuvga tushmasdi. `markFrozen` kun yozuvini
  > (kerak bo'lsa yaratib) belgilaydi.
- [x] Darajalar: `user_gamification.level_code`, `LEVEL_UP`
      bayrami, `LevelService`, `GET /me/gamification.level`

  > Daraja **saqlanadi**, hisoblab olinmaydi: §3.6 bo'yicha u
  > o'z-o'zidan pasaymaydi, ya'ni admin chegarani ko'tarsa ham
  > olingan daraja (va u ochgan avatar, ramka) foydalanuvchida
  > qoladi. Ko'rinishda `max(berilgan, hisoblangan)`: chegara
  > endigina kesib o'tilgan, lekin heartbeat hali kelmagan
  > holatda ham to'g'ri ko'rsatiladi.
  >
  > Saqlanadigan narsa — **kod**, raqam emas. `levels[].number`
  > massivdagi o'rni (`parseLevelRules` shunday majburlaydi),
  > ya'ni admin o'rtadagi pog'onani o'chirsa yuqoridagilar qayta
  > raqamlanadi: saqlangan "2" bir sozlama tahriridan keyin
  > butunlay boshqa pog'onaga ishora qilib, minglab odamga
  > kesib o'tilmagan darajani berib yuborardi. Solishtirish ham
  > chegara bo'yicha, raqam bo'yicha emas.
  >
  > Tekshiruv heartbeat tranzaksiyasining **oxirida bir marta** va
  > faqat yong'oq berilgan bo'lsa: yong'oq besh manbadan keladi
  > (daqiqa, maqsad, seriya, bob, kitob) va chegarani ularning
  > yig'indisi kesib o'tishi mumkin. Bir hodisada bir nechta
  > daraja oshsa — har biri uchun alohida bayram
  > (`LEVEL:{user}:{kod}` kaliti).
  >
  > Narvon ishonchsiz bo'lsa (admin yozuvi yaroqsiz yoki
  > sozlamalar o'qilmadi) daraja **berilmaydi**: standart zaxira
  > bilan daraja berilsa, admin qattiqroq narvon yozgan holatda
  > kesib o'tilmagan daraja abadiy qolib ketardi.
  >
  > `SESSION_REVERSAL` darajani ham qaytaradi (`recomputeLevel`):
  > "pasaymaydi" qoidasi adminning tuzatishi haqida, anti-cheat
  > jazosi haqida emas — aks holda firibgar yo'qotgan balansi
  > bilan birga ololmagan avatar va sovg'a qutisini ushlab
  > qolardi. Berilmagan darajalarning bayram kalitlari ham
  > o'chiriladi, aks holda halol qayta ko'tarilganda bayram
  > ko'rsatilmasdi.
  >
  > Daraja mantig'i alohida `LevelService` da: uni ikki tomon
  > ishlatadi (heartbeat va ledger bekor qilishi), ledger
  > dvigatelga bog'lansa aylanma bog'liqlik hosil bo'lardi.
  >
  > `unlocks[]` da `giftId` yo'q: `GIFT_BOX` ochilishi inventarga
  > qator yozishni talab qiladi, u sovg'alar bandida qo'shiladi.
- [x] Nishonlar: `settings.badges`, `user_badges`, `GET /me/badges`,
      `BADGE_UNLOCKED` + mukofot, kamyoblik cron'i

  > Element **to'liq** keladi — ilova katalogni `app-config.badges`
  > bilan birlashtirmaydi (§3.7), shuning uchun qulfli nishonda ham
  > `name`/`description` majburiy. Yashirin (`isHidden`) nishon
  > faqat ochilgandan keyin ro'yxatga tushadi; arxivlangan ta'rif
  > esa, foydalanuvchida bor bo'lsa, ko'rinaveradi.
  >
  > Ochilish faqat heartbeat yakunida va **nishon darajadan
  > oldin**: nishon mukofoti yong'oq beradi, ya'ni u ham daraja
  > chegarasini kesib o'tishga hissa qo'shishi mumkin.
  > `GET /me/badges` hech narsa ochmaydi — o'qish so'rovi yong'oq
  > berib yubormasligi kerak.
  >
  > Tungi oyna **yarim tundan o'tadi**: "22:00 dan keyin" —
  > `22:00–03:00` (o'qish kuni chegarasi). Faqat `>= 22:00` deb
  > qaralsa, soat 01:00 da o'qigan eng tipik tungi kitobxon
  > umuman sanalmasdi. "07:00 gacha" esa `03:00–07:00`.
  >
  > **O'lchab bo'lmaydigan shartlar `null` qaytaradi, nol emas:**
  > nol "shart bajarilmadi" degani, ya'ni ilovada "0/25" progress
  > ko'rinib, foydalanuvchi nishonni yig'ib borayotgandek
  > o'ylardi. Bunday nishon hech qachon tasodifan ochilmaydi.
  >
  > **Manbasi yo'q shartlar:** `LEADERBOARD_RANK` — reytinglar
  > (6-bosqich). `YEARLY_CHALLENGE_DONE` (marafon) va
  > `HIGHLIGHTS_COUNT` endi o'lchanadi.
  >
  > **Qaror (2026-10-27):** iqtiboslarni serverga sinxronlash
  > 5-bosqichga kiritilmaydi — o'z o'rnida (mobil ro'yxatining
  > 32-bandi) qoladi. `QUOTE_LOVER` shu paytgacha qulfligicha.
  >
  > **2026-11-02 (mobil feedback #11):** iqtiboslar moduli yozildi
  > (§3.26), `QUOTE_LOVER` ishlaydi. O'lchov `highlights`
  > jadvalidan **emas, yong'oq ledgeridan**: iqtibos qatorini mijoz
  > bitta so'rov bilan yasaydi, ya'ni jadvaldan sanash nishonni 25
  > ta HTTP chaqiruvida yig'ib olishga imkon berardi — yuqoridagi
  > "mijoz yozadigan jadvallardan OLINMAYDI" qoidasining aynan
  > o'zi.
  >
  > **Nishon o'lchovlari mijoz yozadigan jadvallardan OLINMAYDI.**
  > Dastlab `BOOKS_OPENED/FINISHED` `reading_progress` dan
  > sanalardi — u esa `PUT /books/:id/progress` bilan to'ldiriladi
  > va EBOOK uchun foiz shartsiz qabul qilinadi
  > (`countsAsFinished`). Ya'ni bitta so'rov bilan "100% o'qidim"
  > deb nishon ham, uning yong'og'i ham olinardi — 5c-4 dagi
  > vaqt-ulushi tekshiruvi butunlay aylanib o'tilgan holda.
  > Endi manbalar server tasdiqlaydigan joylardan:
  > tugatilganlar — `acorn_ledger` dagi `BOOK:{user}:{kitob}`
  > kaliti (u faqat foiz **va** `minFinishShare` shartidan
  > keyin yoziladi yoki v2 migratsiyasidan keladi), ochilganlar
  > va tungi/tonggi sessiyalar — `activity_sessions` dagi
  > qabul qilingan vaqt (eng kami 60 s).
  >
  > Sessiya oynalari **har doim alohida kunlar bo'yicha**
  > sanaladi, sozlamadagi `distinctNights` dan qat'i nazar:
  > `started_at` mijozdan keladi va 24 soat orqaga siljishi
  > mumkin, ya'ni oddiy `COUNT(*)` da kunduzi o'ntalab "kechagi
  > 23:00" sessiyasi ochib nishonni bir zarbada yig'ib olish
  > mumkin edi. Oyna vaqti kun chegarasidan (03:00) keyin
  > bo'lishi majburiy — `01:00` berilsa "keyin" oynasi butun
  > sutkani qamrab olardi.
  >
  > **Shartnomadan chetlanish:** `REVIEWS_APPROVED` barcha
  > sharhlarni sanaydi — `reviews` da moderatsiya holati hali yo'q
  > (7-bosqich), bugun har sharh darhol ko'rinadi, ya'ni amalda
  > hammasi tasdiqlangan. Moderatsiya qo'shilganda filtr
  > qo'shiladi; berilgan nishon qaytarilmaydi.
- [x] Sovg'alar (o'qish tomoni): `settings.rewards` va
      `settings.giftBoxes` tahlili, `user_rewards` + `user_gifts`,
      `GET /me/rewards`

  > Yo'l qadamlari va seriya sovg'alari holat bilan keladi
  > (`LOCKED | NEXT | READY | CLAIMED | EXPIRED`). Endpoint hech
  > narsa **bermaydi**: chegaradan o'tgan, lekin hali berilmagan
  > qadam `READY` bo'lib ko'rinadi va keyingi faollikda beriladi.
  >
  > Yo'l va seriya bandlari katalogda **mavjud** koddan
  > foydalanishi shart; `isActive` bu yerda tekshirilmaydi.
  > Dastlab arxivlangan sovg'aga ishora qiluvchi qadam butunlay
  > tushirilardi — `PROMO_10`/`PROMO_50` hozir ataylab
  > `isActive: false` (§3.11, 2026-10-20), ya'ni dizayndagi
  > "KEYINGI SOVG'A · 1 240 / 1 500 · yana 260" kartasi umuman
  > chiqmas, `app-config.rewards.road` esa ularni baribir
  > berardi: ikkita server yuzasi bir-biriga zid. Arxivlangan
  > sovg'a **berish** bosqichida filtrlanadi (nishonlardagi
  > naqsh). Nol chegarali qadam rad etiladi — u yangi
  > foydalanuvchiga darhol sovg'a berib yuborardi.
  >
  > Qadam identifikatori **chegaradan** (`road-1500`), sovg'a
  > kodidan emas: admin bir xil qutini ikki chegaraga qo'yishi
  > tabiiy, kod bo'yicha belgilansa birinchisi berilgach
  > ikkinchisi ham "Olindi" bo'lib ko'rinar va hech qachon
  > berilmasdi. Shartnomadagi namunaviy `rewardId` lar ham
  > chegaradan olingan.
  >
  > Seriya holati **joriy** seriya bo'yicha (`best` emas):
  > sovg'a `current` chegaraga yetganda beriladi. `best`
  > ishlatilsa, 30 kunga yetib keyin uzgan odamga "Tayyor!"
  > ko'rsatilar, berish mantiqi esa hech qachon bermasdi.
  > Takrorlanadigan sovg'ada olinganlik **tsikl** bo'yicha
  > tekshiriladi (Q8: 7 kunlik quti har 7 kunda).
  >
  > Inventar sarlavhasi — **berilgan paytdagi nusxa**
  > (`payload`): ta'rif keyin o'zgarsa ham foydalanuvchi o'zi
  > olgan narsani ko'radi. Muddati o'tgani `EXPIRED` bo'lib
  > hisoblab ko'rsatiladi, bazaga yozilmaydi; qoida
  > `effectiveRewardStatus` sof funksiyasida — faollashtirish
  > yo'li ham aynan shunga tayanishi kerak.
  >
  > `idempotency_key` **qisman** unikal (`WHERE deleted_at IS
  > NULL`): to'liq unikal bo'lsa, bekor qilingan sovg'ani qayta
  > berish `INSERT` ni yiqitar, TypeORM esa qatorni ko'rmagani
  > uchun sabab ham ko'rinmasdi.
  >
  > Quti sarlavhasi va `eyebrow` ni **server** qo'yadi — ilova
  > `giftBoxes` katalogini alohida o'qimaydi; tarkib va
  > og'irliklar hech qachon ilovaga yuborilmaydi.
- [x] Sovg'alarni berish va quti ochish: yo'l chegaralari,
      seriya sovg'alari, `POST /me/gifts/:id/open`

  > Berish heartbeat tranzaksiyasida, nishon va darajadan
  > **keyin**: ularning yong'og'i yo'l chegarasini kesib o'tishi
  > mumkin. Sovg'aning o'z yong'og'i (`ACORN_BONUS`) esa darajani
  > keyingi heartbeat'da oshiradi — aylanma hisobdan qochish
  > uchun ataylab shunday.
  >
  > Quti tarkibi **ochish paytida** aniqlanadi va saqlanadi
  > (Q9): oldindan aniqlansa, javob orqali ichidagini bilib,
  > ochishdan oldin "yaxshisini kutish" mumkin bo'lardi.
  > Arxivlangan va zaxirasi tugagan sovg'alar tarkibdan
  > chiqariladi; hech narsa qolmasa `409` va jurnalga signal.
  >
  > **Berilishi** `isGrantable` sof funksiyasida — ko'rinish
  > tomoni ham, berish tomoni ham aynan shunga tayanadi.
  > Ikkisi ajralsa, chegaradan o'tgan `PROMO_CODE` qadami
  > `READY` bo'lib ko'rinar, foydalanuvchi esa hech qachon
  > kelmaydigan sovg'ani abadiy kutib turardi. Berilmaydigan
  > qadam ro'yxatda qoladi (karta chiqishi kerak), lekin
  > `LOCKED` bo'ladi.
  >
  > `PROMO_CODE` hozircha berilmaydi (§3.11, 2026-10-20): ilova
  > checkout'da `subscribe.amount` ni ko'rsatmaguncha ekrandagi
  > va Payme'dagi summa farq qilardi.
  >
  > Zaxira chegarasi (`stockLimit`) **sovg'a kodi bo'yicha
  > qulf** ostida sanaladi: chaqiruvchining qulfi foydalanuvchi
  > bo'yicha, zaxira esa global — qulfsiz holda ikkita parallel
  > so'rov bir xil sanoqni o'qib, 10 ta jismoniy sovg'a o'rniga
  > 11 tasini va'da qilardi. `GIFT_BOX` turiga `stockLimit`
  > qo'yish tahlilchida rad etiladi: u `user_gifts` ga yoziladi,
  > sanoq esa `user_rewards` ni ko'radi, ya'ni chegara jimgina
  > cheksiz bo'lib qolardi.
  >
  > Quti ochish muddati (`openWithinDays`) tekshiriladi, tarkibda
  > esa faqat **bajarib bo'ladigan** bandlar qoladi: quti
  > ochilgan deb belgilangandan keyin sovg'a berilmay qolsa,
  > foydalanuvchi qutisini yo'qotib hech narsa olmasdi.
  >
  > Avtomatik turlar darhol qo'llanadi: `STREAK_FREEZE`
  > (`freezeMaxStored` chegarasida, Q8 — chegara faqat o'sishni
  > to'xtatadi, mavjud muzlatgichni yo'qotmaydi), `ACORN_BONUS`
  > (`GIFT_ACORN_BONUS`, reytingga kirmaydi), `BADGE`.
  > `AVATAR_PACK`/`PROFILE_FRAME` inventarga `CLAIMED` bo'lib
  > tushadi — avatar katalogi ochilishni `unlockType: "REWARD"`
  > bilan belgilaydi, inventardagi yozuvning o'zi dalil.
- [x] Sovg'alarni faollashtirish: `POST /me/rewards/:id/activate`,
      `POST /me/rewards/:id/claim`, daraja ochgan qutilar

  > Obuna sovg'asi **tarif emas, kun soni** beradi
  > (`{ tier, days }`), unga mos tarif bo'lmasligi mumkin
  > (3 kunlik Gold sinovi sotuvda yo'q) — shuning uchun o'sha
  > darajadagi faol tarifdan `formats` olinadi, muddat esa
  > sovg'adagi kundan hisoblanadi.
  >
  > Qachon boshlanishi **kirish huquqi** bo'yicha hal qilinadi,
  > daraja nomi bo'yicha emas: huquqni `formats` beradi, `tier`
  > faqat ko'rinish uchun. Mavjud obuna sovg'a formatlarini
  > qamrasa — oxiriga qo'shiladi (aks holda kunlar parallel
  > ketib yo'qolardi), qamramasa — darhol boshlanadi va
  > ikkalasi birga amal qiladi (`getActiveFormats` birlashtiradi).
  >
  > `claim` da **manzil formasi yo'q** (§3.11): operator akkaunt
  > telefoni, bo'lmasa email orqali bog'lanadi. Tana ixtiyoriy;
  > kelsa saqlanadi. Sovg'a berilgandayoq `PENDING_FULFILLMENT`
  > bo'lgani uchun `claim` holatni o'zgartirmaydi va idempotent.
  >
  > Muddat tekshiruvi `effectiveRewardStatus` orqali — o'qish
  > tomoni bilan **bir xil** qoida, aks holda ro'yxatda
  > "muddati o'tgan" deb ko'rsatilgan sovg'ani faollashtirib
  > yuborish mumkin bo'lardi.
  >
  > **Bekor qilish xatosi tuzatildi:** sovg'a obunasi to'langan
  > obunadan keyinroq tugaydi, ya'ni `getActive` uni qaytarardi
  > va "Bekor qilish" sovg'ani (`autoRenew: false`) "bekor
  > qilib", to'langan obuna yangilanib pul yechilaverardi. Endi
  > `cancel` **avtomatik yangilanadigan** obunani topadi.
  >
  > Faollashtirish chaqiruvchining tranzaksiyasida va
  > foydalanuvchi qulfi ostida: alohida ulanishda commit bo'lsa,
  > sovg'ani "ishlatilgan" deb belgilash orqaga qaytib,
  > foydalanuvchida bepul obuna ham, qayta faollashtiriladigan
  > sovg'a ham qolardi; qulfsiz holda esa ikki turli sovg'a
  > bir vaqtda faollashtirilsa davrlari ustma-ust tushib, bir
  > sovg'aning kunlari yo'qolardi.
  >
  > Daraja ochgan qutilar (`levels[].unlocks[type=GIFT_BOX]`)
  > `LevelService` da emas, `RewardGrantService` da beriladi:
  > darajalar moduli sovg'alarga bog'lansa
  > `ledger → daraja → sovg'a → ledger` aylanasi hosil bo'lardi
  > (bu jonli ishga tushirishda aniqlandi). Narvonning berilgan
  > darajagacha bo'lgan hamma pog'onalari qaraladi — quti
  > ta'rifi keyin qo'shilsa ham foydalanuvchi uni oladi.
- [x] Yillik marafon: `GET /me/challenges/yearly`,
      `yearlyChallenge` sozlamasi, `MARATHONER` nishoni

  > Maqsad **hammaga bir xil** (Q10) — `PUT` yo'q,
  > `isCustomTarget` doim `false`.
  >
  > Tugatilgan kitoblar **yong'oq ledgeridan** sanaladi
  > (`BOOK:{user}:{kitob}` kaliti), ya'ni foiz chegarasi **va**
  > `minFinishShare` vaqt ulushidan o'tganlari.
  > `reading_progress.finishedAt` dan sanalsa, marafonni bir
  > nechta HTTP so'rov bilan yakunlab `MARATHONER` nishonini
  > olish mumkin bo'lardi.
  >
  > Hisob **faqat `BOOK_FINISHED`** kodli va **bekor
  > qilinmagan** yozuvlar bo'yicha. `BOOK:` kaliti ostida
  > `ClaimFinishedBooks` migratsiyasining `ADMIN_ADJUSTMENT`
  > yozuvlari ham bor — ular v2 gacha tugatilganlarni **band
  > qilish** uchun (Q18) va aynan o'sha tekshirilmagan
  > `reading_progress` dan keladi: hisobga kiritilsa, yangi
  > manba eski teshikni qaytarib olib kelardi. Anti-cheat
  > bekor qilgan (`SESSION_REVERSAL`) tugatish ham sanalmaydi —
  > aks holda yong'oq yechilar, kitob esa marafonda qolardi.
  >
  > Migratsiyadagi `day_key` endi **haqiqiy tugatilgan kundan**
  > olinadi, deploy kunidan emas: aks holda 2024-yilda
  > tugatilgan kitoblarning hammasi joriy yilga tushib,
  > marafonni bir zarbada yakunlab qo'yardi.
  >
  > **Oraliqsiz (butun tarix) hisob — yumshoqroq:** profildagi
  > "N kitob o'qildi" ga migratsiya band qilgan yozuvlar ham
  > kiradi. Unga mukofot ham, nishon ham bog'lanmagan; qat'iy
  > filtr qo'llanilsa, v2 gacha 27 ta kitob o'qigan halol
  > foydalanuvchi deploy kuni "0 kitob" ko'rib qolardi.
  > Marafon va statistika (oraliq bilan) qat'iy qoladi.
  >
  > **Yo'l-yo'lakay tuzatildi:** `/me/gamification.totals` va
  > `/me/stats` dagi `booksFinished` ham o'sha manbaga
  > o'tkazildi. Ilgari u `reading_progress` dan sanar, ya'ni
  > profildagi "12 kitob o'qildi" hech narsa o'qimasdan
  > ko'tarilardi.
  >
  > **Ma'lum bo'shliqlar:** `countsAudio: false` hozir
  > hisoblanmaydi — `BOOK:` kaliti formatdan qat'i nazar bitta
  > (kitob bir marta tugatiladi), ya'ni audio hamma holatda
  > sanaladi. `userCanChangeTarget: true` ham ilovaga boradi,
  > lekin maqsadni o'zgartiradigan endpoint yo'q (Q10 bo'yicha
  > kerak emas). O'tgan yil so'ralganda `targetBooks` bugungi
  > sozlamadan olinadi — tarixiy maqsad saqlanmaydi.
  >
  > O'tgan yil so'ralsa butun yil o'tgan deb hisoblanadi, kelasi
  > yilda esa hali hech narsa kutilmaydi: bugungi kunga qarab
  > hisoblansa, tugagan yilning "rejasi" kam chiqib
  > foydalanuvchi o'zini abadiy oldinda ko'rardi.
- [x] Admin (birinchi qism): `GET users/:id/gamification`,
      `GET users/:id/acorns/ledger`, `POST users/:id/acorns/adjust`,
      `POST activity/sessions/:id/revoke`

  > **Anti-cheat jazosi endi ishlaydi.** `reverseSession` kodda
  > bor edi, lekin hech qayerdan chaqirilmasdi — operator uni
  > ishga tushira olmasdi. Jonli: 110 yong'oq → 0, 1 kitob → 0,
  > takroriy bekor qilish esa hech narsa yechmaydi.
  >
  > Qo'lda tuzatish — balansga to'g'ridan-to'g'ri ta'sir
  > qiladigan **yagona** joy, shuning uchun to'rtta himoya:
  > sabab majburiy (5–500), `requestId` takroriy bosishdan
  > saqlaydi, balans manfiyga tushmaydi (qator qulfi ostida
  > tekshiriladi) va har amal audit jurnaliga yoziladi.
  > `ADMIN_ADJUSTMENT` reytingga hech qachon kirmaydi (Q4) —
  > so'rovdagi qiymat o'qilmaydi.
  >
  > Admin **o'ziga** tuzatish kirita olmaydi: bu yagona
  > balansni o'zgartiradigan yo'l va u sovrinlarga olib boradi,
  > audit jurnalini esa faqat `SUPER_ADMIN` ko'radi — ya'ni
  > `ADMIN` o'z amalini tengdoshlariga ko'rsatmay qila olardi.
  >
  > `requestId` kaliti **foydalanuvchi bo'yicha** nomlanadi
  > (`ADMIN:{user}:{requestId}`): u mijozdan keladi va global
  > unikal indeks tufayli bir foydalanuvchida ishlatilgan
  > qiymat boshqasida jimgina "bajarildi" deb qaytarar, jarima
  > esa qo'llanmay qolardi.
  >
  > **Ochiq savol (egasi hal qiladi):** hozir `adjust` `ADMIN`
  > roliga ochiq. Shartnoma alohida `gamification_admin` rolini
  > tavsiya qiladi; loyihada esa faqat `ADMIN`/`SUPER_ADMIN`
  > bor. Balansni o'zgartirishni `SUPER_ADMIN` ga cheklash
  > mumkin, lekin u holda moderator operator balansni
  > tuzata olmaydi.
  >
  > Qo'lda tuzatish darajani **pasaytirmaydi** (§3.6): pasayish
  > faqat anti-cheat jazosida. Aks holda 1 005 yong'oqli
  > odamdan 10 tasini qaytarish uni darajadan ham, u ochgan
  > avatar va qutidan ham mahrum qilardi.
  >
  > **Bekor qilish nimani qaytarmaydi:** `daily_activity`
  > (daqiqalar, bajarilgan kun) va sessiyaning qabul qilingan
  > vaqti tegilmaydi — seriya kuni, `MINUTES_TOTAL` va ochilgan
  > kitoblar hisobi saqlanib qoladi. Ularni qaytarish seriya
  > zanjirini qayta hisoblashni talab qiladi (alohida band).
  >
  > Kartadagi `badges` — **barcha faol ta'riflar** (yashirin
  > sovrin nishonlari ham), chunki panel shu ro'yxatdan nishon
  > beradi; `totals.badgesTotal` esa foydalanuvchiga
  > ko'rinadigan son.
- [x] Admin (ikkinchi qism): `PUT streak`, `POST streak/freezes`,
      `PUT badges/:code`, `PUT watch`

  > Seriyani tiklashda `streakLastDayKey` **kechagi** kunga
  > qo'yiladi: bugunga qo'yilsa dvigatel bugungi kunni
  > hisoblangan deb ko'rib, foydalanuvchi bugun o'qisa ham
  > seriya o'smasdi; eski kunga qo'yilsa oradagi kunlar
  > "o'tkazilgan" bo'lib, tiklangan seriya darhol uzilardi.
  > `streakClosedThrough` ham o'sha kunga — aks holda dvigatel
  > oradagi kunlarni qayta yopardi.
  >
  > Muzlatgich chegarasi barcha manbalarga tegishli (Q8), lekin
  > bu yerda **jimgina qisqartirilmaydi**: oshib ketsa `400`,
  > aks holda operator "berdim" deb o'ylar, foydalanuvchida esa
  > hech narsa o'zgarmasdi.
  >
  > Qo'lda berilgan nishonda `rewardAcorns` **berilmaydi**
  > (kerak bo'lsa alohida tuzatish orqali) va `source: ADMIN`
  > yoziladi — panel qoida bo'yicha ochilganidan ajratadi.
  >
  > Kuzatuv foydalanuvchiga **ko'rinmaydi** va hech narsani
  > cheklamaydi: faqat operator ro'yxati uchun belgi.
  >
  > Admin **o'ziga** bu amallarni bajara olmaydi. Himoya
  > `assertTarget` da — bitta joyda: har endpointda qo'lda
  > takrorlash ularning ajralib ketishiga olib keldi
  > (`adjust` da bor edi, seriya va nishonda yo'q). Iqtisodiy
  > og'irligi bir xil: `streakBest` ni ko'tarish
  > `STREAK_7/30/100` nishonlarini va ularning yong'og'ini,
  > `streakCurrent` esa barcha seriya qutilarini ochadi.
  >
  > Nishon olib qo'yilganda qator **o'chirilmaydi**,
  > `unlockedAt` nolga tushadi (§2.7). O'chirilsa nishon qoida
  > bo'yicha qayta ochilar, yong'oq idempotentlik kaliti esa
  > allaqachon band bo'lgani uchun `rewardAcorns` nolga
  > yozilib, foydalanuvchi aslida olgan mukofot kartada "+0"
  > bo'lib ko'rinardi.
  >
  > Seriyani tiklashda kun kursori **orqaga surilmaydi**:
  > foydalanuvchi bugun maqsadni bajargan bo'lsa,
  > `closedThrough` bugunga qo'yilgan — uni kechaga tortsak
  > dvigatel bugungi kunni ikkinchi marta hisoblar, seriya
  > yana +1 bo'lar va dushanba bo'lsa haftalik muzlatgich
  > ikkinchi marta berilardi.
  >
  > **Ma'lum oqibat:** qo'lda berilgan nishon keyinchalik
  > qoida bo'yicha ochilishini to'sadi (kalit `(user, kod)`),
  > ya'ni foydalanuvchi shartni halol bajarganda mukofot
  > olmaydi — operator yong'oqni o'sha paytda qo'shishi kerak
  > (§2.7 shuni aytadi).
- [x] Anti-cheat sessiyalari: ro'yxat, qaror va holat (§3.1–3.4)

  > `PUT /admin/users/:id/leaderboard-ban` 6-bosqichda,
  > reytinglar bilan birga yozilgan edi. Qolgani esa roadmapda
  > "`GET /admin/anti-cheat/users` ro'yxati" deb yozilgan, lekin
  > aslida **ancha kattaroq**: sessiya ko'rib chiqish holati
  > umuman yo'q edi — faqat `POST :id/revoke` bor, u ham holat
  > qo'ymasdi.
  >
  > Qo'shildi: `activity_sessions` ga `review_status`,
  > `review_reason`, `reviewed_at`, `reviewed_by`,
  > `acorns_revoked`; bayroq paydo bo'lishi bilan holat
  > **SQL ichida** `OPEN` bo'ladi (ikkala yozuv joyida ham) —
  > alohida kod yo'li bo'lsa, biri esdan chiqib ketardi.
  > Allaqachon hal qilingan ish qayta ochilmaydi.
  >
  > `GET /admin/activity/sessions` (filtrlar: `flagged`,
  > `reviewStatus`, `flag`, `format`, sana oralig'i, ism/telefon
  > qidiruvi), `GET /:id`, `POST /:id/dismiss` va kengaytirilgan
  > `POST /:id/revoke` (holatni `CONFIRMED` qiladi, qaytarilgan
  > miqdorni yozadi, ixtiyoriy `leaderboardBan`/`watchUser` —
  > har biri **alohida audit yozuvi** bilan: operator bitta
  > harakat qilsa ham jurnalda uchta qaror ko'rinadi).
  >
  > Sana filtri `< dateTo + 1 kun`: `<= dateTo` bo'lsa o'sha
  > kunning o'zi tushib qolardi. Telefon qidiruvi bo'shliqlarsiz
  > solishtiriladi — operator raqamni ko'chirib qo'yganda format
  > har xil bo'ladi.
  >
  > **Shartnomadan chetlanish:** §3.2 dagi `heartbeats` har doim
  > bo'sh. Loyihada har oraliqni saqlaydigan jadval yo'q
  > (`activity_intervals` — boshqa narsa, bob qamrovi), uni
  > yozish esa issiq yo'lga har 60 soniyada qator qo'shish
  > degani — alohida qaror. Hujjatning o'zi ham eski sessiyada
  > bo'sh massiv kutadi, shuning uchun panel buzilmaydi.
  >
  > **Ko'rib chiqishlarda topilganlar.** Xavfsizlik review'i
  > zaiflik topmadi — u qo'lda yig'ilgan `WHERE` ni barcha
  > filtr kombinatsiyalarida qayta hisoblab, `$N` raqamlash
  > parametrlarga mos kelishini tasdiqladi. Lekin ikkala
  > review ham bitta xatoni ko'rsatdi: `reverseSession`
  > **yozuvlar sonini** qaytarardi, u esa `acornsRevoked` deb
  > saqlanib, operatorga "2 yong'oq qaytarildi" bo'lib
  > ko'rinardi. Endi u `{ entries, acorns }` qaytaradi.
  >
  > Kod review yana to'qqiztasini topdi. (1) **HIGH:**
  > `leaderboardBan`/`watchUser` tranzaksiyadan **keyin**
  > bajarilardi va o'sha yerda xato chiqsa (muddat o'tmishda),
  > yong'oq allaqachon qaytarilgan, javob esa xato bo'lardi —
  > operator qayta urinsa `session_already_confirmed` olar va
  > chetlatish hech qachon qo'llanmasdi. Endi tekshiruv
  > tranzaksiyadan oldin. (2) `until` va (3) ro'yxat sanalari
  > `IsDateString` bilan tekshirilardi — u `2026-02-31` ni ham
  > qabul qiladi va qiymat `date` ustuniga yetib borib `500`
  > berardi; loyihaning qat'iy `IsDateOnly` si ishlatildi.
  > (4) Sana filtri `::date` bilan **baza mintaqasida**
  > hisoblanardi, loyihada esa kun Toshkent bo'yicha 03:00 da
  > almashadi — UTC serverda kechki sessiyalar bir kun oldinga
  > tushib, operator ko'rgan sana panelning boshqa raqamlari
  > bilan mos kelmasdi. (5) Holat tekshiruvi tranzaksiyadan
  > tashqarida edi: ikkita parallel so'rov ikkalasi ham undan
  > o'tib, ikkinchisi `acorns_revoked` ni nolga yozib
  > qo'yardi — endi qulf ostida qayta o'qiladi. (6–7) Swagger
  > tavsifi va javob tipi haqiqatga moslandi.
  > (8) Migratsiya allaqachon bekor qilingan sessiyalarni ham
  > `OPEN` qilardi — ular operator navbatiga qaytib tushardi;
  > endi `CONFIRMED`. (9) Ro'yxat tartibida tenglik hal
  > qiluvchisi yo'q edi.
  >
  > **Ochiq qoldi (qaror kerak):** sessiya yo'lida yong'oq
  > qaytarilganda balans **nolda to'xtamaydi** — foydalanuvchi
  > uni allaqachon sarflagan bo'lsa `acorns_total` manfiyga
  > tushadi. Taklif yo'lida esa qaytarish balansgacha qisqaradi
  > (`admin-invites.service`). Ikki xil xatti-harakat; qaysi
  > biri to'g'ri ekani mahsulot qarori.
  >
- [x] `GET /admin/anti-cheat/users` va `/summary` (§3.5, §3.6)

  > Ro'yxat — bayroqli sessiyasi borlar **∪** kuzatuvdagilar.
  > Birlashma kerak: kuzatuvga olingan odamning hozir ochiq ishi
  > bo'lmasligi mumkin, lekin operator uni ko'rib turishi kerak —
  > kuzatuvning butun maqsadi shu.
  >
  > **Ko'rib chiqishlarda topilganlar.** Xavfsizlik review'i
  > zaiflik topmadi; uning kuzatuvi bo'yicha `LIMIT`/`OFFSET`
  > endi parametr (matnga qo'shilsa, juda katta `page`
  > eksponent shaklda yozilib `500` berardi — bu eski
  > `listSessions` ga ham tegishli edi).
  >
  > Kod review: (1) `leaderboardBanned` chetlatish **muddatini**
  > hisobga olmasdi — reyting va foydalanuvchi kartasi uni
  > kuchda emas deb bilgani holda ro'yxat "chetlatilgan" deb
  > ko'rsatar va operator hech kimni chetlatmay qo'yardi.
  > (2) Migratsiya allaqachon bekor qilingan **bayroqsiz**
  > sessiyalarni belgilamasdi (eski `revokeSession` bayroq talab
  > qilmagan) — ularni qaytadan bekor qilish `acorns_revoked`
  > ni nolga yozib qo'yardi. (3) `dismiss` qulfsiz edi: parallel
  > bekor qilish bilan "normal" yozuvi uni bosib ketar va
  > yong'oq ledgerdan ketgan holda ish "normal" bo'lib
  > ko'rinardi — endi shartli yangilash (`WHERE review_status =
  > 'OPEN'` + `affected`). (4) `dismiss` da `assertTarget` yo'q
  > edi: admin o'z ishini o'zi yopa olardi. (5) Men qo'shgan
  > `assertTarget` bekor qilishni **o'chirilgan akkaunt** uchun
  > imkonsiz qilib qo'ygan edi — firibgar akkauntini o'chirib,
  > yong'og'ini reytingda qoldirib keta olardi; endi u faqat
  > chetlatish/kuzatuv so'ralganda chaqiriladi. (6) Nojo'ya
  > ta'sirlardagi kutilmagan xato endi bekor qilishni bekor
  > qilmaydi (jurnalga yoziladi). (7) `flaggedLast24h`
  > `started_at` bo'yicha sanardi — oflayn to'plam eski sanali
  > sessiyaga bayroq qo'yadi va bugun ochilgan ish plitkada
  > ko'rinmasdi. (8) `IDX_sessions_review` entity'da e'lon
  > qilinmagan edi: dev'dagi `DB_SYNCHRONIZE` uni o'chirib,
  > keyingi `migration:generate` esa `DROP INDEX` ni proddan
  > ham olib tashlardi.
  >
  > Hisoblar (`openCases`/`confirmedCases`/`dismissedCases`,
  > oxirgi signal vaqti) bitta CTE da, eng ko'p uchragan uchta
  > bayroq esa alohida oynaviy so'rovda — har qator uchun
  > alohida so'rov N+1 bo'lardi. `acornsRevokedLast30d` endi
  > haqiqiy miqdorni beradi: u sessiyaning `acorns_revoked`
  > ustunidan yig'iladi.

### 6-bosqich — ijtimoiy (P1)

- [x] Do'stlar va takliflar: `POST /me/invites`, `POST /invites/redeem`,
      `GET /me/friends`, `DELETE /me/friends/:userId`, `GET /me/invites`,
      moderatsiya (`GET /admin/invites`, `POST /admin/invites/:id/reject`)

  > Reytinglardan **oldin** bajarildi: do'stlar reytingi
  > (`scope=friends`) `friendships` jadvaliga tayanadi.
  >
  > Uchta jadval: `invite_codes` (foydalanuvchining **doimiy**
  > kodi), `invites` (`invitee_id` unikal — bir odam bir marta
  > taklif qilinadi) va `friendships` (ikki tomonlama, har
  > yo'nalish uchun alohida qator — reyting `user_id` bo'yicha
  > o'qiydi).
  >
  > **Bog'liqlik bir tomonlama:** `SocialModule` gamifikatsiyadan
  > ledger, bayram va `earnRules` ni oladi, gamifikatsiya esa bu
  > modul haqida hech narsa bilmaydi. Shuning uchun mukofot
  > heartbeat'ga ulanmagan: shart ("do'st 10 daqiqa o'qisa") vaqt
  > o'tib bajariladi va uni BullMQ ishi (`invite-reward-scan`, har
  > 5 daqiqada) tekshiradi. Natijada issiq yo'lga bitta ham so'rov
  > qo'shilmadi.
  >
  > **Shartnomadan chetlanish (mobil bilan kelishiladi):** shart
  > **taklifdan keyingi** vaqt bo'yicha o'lchanadi. §3.13 "do'st
  > 10 daqiqa o'qisa" deydi, jami daqiqa bo'yicha o'lchansa esa
  > allaqachon o'nlab soat o'qigan eski akkaunt kodni kiritgan
  > zahoti mukofotni "pishirib" berardi — ya'ni +50 yangi
  > o'quvchi uchun emas, oddiy kod almashish uchun berilardi.
  >
  > `/auth/otp/verify` ga `inviteCode` qo'shilmadi (§3.13 dagi
  > muqobil): v1 shartnomasi o'zgarmaydi va auth moduli ijtimoiy
  > modulga bog'lanmaydi. Ilova ro'yxatdan o'tgach
  > `POST /invites/redeem` ni chaqiradi.
  >
  > Signallar: `SAME_DEVICE` (mukofotni **to'xtatadi**,
  > `referral.sameDeviceBlocks`), `MONTHLY_CAP`
  > (`earnRules[INVITE].params.monthlyCap`, keyingi oyda qayta
  > ko'riladi), `BURST_SIGNUPS` (1 soatda ≥ 5 taklif).
  >
  > Rad etish teskari ledger yozuvi bilan qaytaradi va balansni
  > **manfiyga tushirmaydi**: yong'oq sarflangan bo'lishi mumkin,
  > manfiy balans esa daraja va sovg'alar yo'lini buzardi.
  >
  > **Review topilmalari (tuzatildi).** Xavfsizlik: (1) qurilma
  > mosligi mukofot berilayotganda tekshirilardi, `devices`
  > qatorini esa foydalanuvchining **o'zi** `DELETE /devices/:id`
  > bilan butunlay o'chira oladi — ya'ni blok vaqtinchalik edi:
  > qurilmani o'chirib, 5 daqiqadan keyin 50 yong'oq olinardi.
  > Endi qaror **taklif qabul qilinganda** chiqariladi va belgi
  > sifatida saqlanadi, belgilangan taklif esa skanerga umuman
  > tushmaydi. (2) Mukofot qatorni qulflamasdan berilardi: skaner
  > 200 ta taklifni bir yo'la o'qiydi, oxirgisiga navbat
  > yetguncha admin rad etib ulgurishi mumkin — yong'oq berilib,
  > taklif `REJECTED` bo'lib qolar, operator esa uni qaytara
  > olmasdi (teskari yozuv `rewardAcorns` ga qaraydi). Endi
  > qator tranzaksiya ichida `pessimistic_write` bilan qayta
  > o'qiladi.
  >
  > Kod: (3) skaner har safar eng eski 200 ta yozuvni olardi,
  > hal bo'lmaydiganlari esa hech qachon chiqib ketmasdi —
  > kodni kiritib o'qimagan ikki yuz kishi yig'ilishi bilan
  > taklif tizimi **jimgina to'xtardi**; endi shart uchun 60
  > kunlik muddat bor. (4) `GET /me/friends` hisobi o'chirilgan
  > akkauntni sanardi, ro'yxat esa sanamasdi. (5) `monthlyCap: 0`
  > "cheksiz" degani bo'lib qolardi — adminning mukofotni
  > to'xtatish urinishi uni butunlay ochib yuborardi. (6) Mavjud
  > ledger yozuvlaridagi `counts_for_leaderboard` migratsiyada
  > tuzatildi (pastda). (7) `devices("deviceId")` indeksi
  > qo'shildi. (8) Parallel ikkita `redeem` da ikkinchisi umumiy
  > `409` qaytarardi — shartnoma esa o'sha natijani va'da
  > qilgan.
  >
  > **`countsForLeaderboard` standartlari tuzatildi:** `HIGHLIGHT`,
  > `INVITE` va `BADGE_UNLOCKED` reytingga kirar edi, §3.14 (Q4)
  > esa "faqat faollik" deydi. Bayroq **har ledger qatorida**
  > saqlanadi, shuning uchun migratsiya mavjud yozuvlarni ham
  > tuzatadi (teskari yozuvlar bilan birga) — aks holda bir
  > martalik nishon bonusi birinchi davr reytingini ko'tarib
  > yuborardi. Sovrinlar haqiqiy bo'lgani uchun bu kosmetik
  > emas.
  >
  > **Hali yo'q:** `inviteLinkBase` uchun AASA / App Links yo'li
  > (`https://falaqnashr.uz/i/<code>`) — infratuzilma ishi.
  > `SAME_DEVICE` belgilangan taklifni operator **tasdiqlay**
  > olmaydi (faqat rad etadi) — §10 da tasdiqlash endpointi yo'q.
- [x] Reytinglar (o'qish tomoni): `GET /leaderboards`,
      `PATCH /users/me { leaderboardVisibility }`,
      `PUT /admin/users/:id/leaderboard-ban`,
      `GET /admin/leaderboards/current`

  > **Ochko alohida jadvalda saqlanmaydi.** Davr chegarasi
  > (`resetTime`, 03:00) kun chegarasi bilan bir xil, ya'ni
  > `acorn_ledger.day_key` oralig'i bo'yicha yig'indi yetarli.
  > §3.14 Redis sorted set'ni tavsiya qiladi — hozirgi hajmda u
  > hali kerak emas va ikkinchi haqiqat manbai bo'lardi.
  > Qo'shilgan indeks: `(day_key, user_id) WHERE
  > counts_for_leaderboard`.
  >
  > Hammasi **bitta** so'rovda: joriy ochko, kechagi ochko
  > (trend uchun, `FILTER` bilan), davr daqiqalari va qator
  > statistikasi.
  >
  > **O'rin faqat ro'yxatga kiradiganlarga beriladi.**
  > Chetlatilgan, global reytingda `HIDDEN` tanlagan va davrda
  > `minMinutesToAppear` dan kam o'qigan foydalanuvchi o'rin
  > olmaydi (`rank: null`), ochkosi esa `me` da baribir
  > ko'rinadi — §3.14 uchalasini ham shunday ta'riflaydi.
  >
  > Anonimlik **faqat global** reytingda: sozlama "global
  > reytingda ishtirok" haqida, do'stlar esa bir-birini ism
  > bilan biladi (Q5: `HIDDEN` do'stlar reytingida ko'rinadi).
  > Anonim raqam (`Kitobxon #4821`) `userId` dan hisoblanadi —
  > doimiy, lekin ustun talab qilmaydi.
  >
  > Banner matni **har tilda o'z oy nomi** bilan render
  > qilinadi: javob `LocalizedText`, ya'ni ruscha matnda
  > o'zbekcha oy nomi turib qolmasligi kerak (jonli sinovda
  > topildi).
  >
  > ISO hafta hisobi mustaqil manbaga (Python
  > `date.isocalendar()`) solishtirildi: 2024–2032 yillarning
  > yil chegarasidagi 126 kuni test jadvalida.
  >
  > **Shartnomadan chetlanish (kichik):** `prizesUrl` hozircha
  > har doim `null` — sovrin jadvallari (`prizes`) keyingi
  > bandda; havola berilsa ilova bo'sh ekran ochardi.
  >
  > **Review topilmalari (tuzatildi).** Xavfsizlik: admin
  > `globalParticipationDefault` ni `HIDDEN` qilsa, tanlov
  > qilmagan (ustuni `null`) foydalanuvchilar ro'yxatdan
  > chiqmas, ustiga-ustak anonim ham hisoblanmay **to'liq ismi,
  > bosh harflari va avatari bilan** ko'rinardi — ya'ni eng
  > qattiq sozlama eng ochiq natijani berardi. Sabab:
  > ko'rinish ikki joyda, ikki xil hisoblanardi (biri standartni
  > qo'llardi, ikkinchisi xom ustunga qarardi). Endi samarali
  > qiymat bir joyda hisoblanadi.
  >
  > Kod: (1) `weekStartsOn: 'SUN'` da **har bir** haftalik kalit
  > rad etilardi — kalit yasash payshanbadan, teskarisi esa
  > "4-yanvar 1-haftada" qoidasidan hisoblanar va ikkalasi bir
  > haftaga farq qilardi; endi teskari aylantirish aynan
  > kalitning teskarisi (2026-yilning 365 kuni testda).
  > (2) Anonim qatorda haqiqiy `userId` qolardi — do'stlar
  > ro'yxati va sharhlar `userId` bilan ismni qaytaradi, ya'ni
  > anonimlik bitta qo'shilish bilan ochilardi; endi davrga
  > bog'langan soxta id beriladi (o'z qatorida haqiqiysi
  > qoladi). (3) `until: "2026-02-31"` shaklan to'g'ri edi va
  > `date` ustuniga yetib borib 500 berardi. (4) Davr daqiqalari
  > `daily_activity` ni to'liq skanerlardi — `(day_key, user_id)`
  > indeksi qo'shildi. (5) `topListSize: 200` jimgina 100 ga
  > qisqarardi (100 — mijoz `limit` ining chegarasi, adminniki
  > emas). (6) Yoqilgan bannerning matni tozalansa **standart
  > sovrin va'dasi** qaytib kelardi — operator va'dani
  > to'xtatmoqchi bo'lib, uni qayta e'lon qilgan bo'lardi.
  > (7) `nextTarget.userName` so'rov tilini e'tiborsiz
  > qoldirardi. (8) Anonim raqam to'rt xonali edi: 100 qatorli
  > sahifada ikkita bir xil "Kitobxon #4821" chiqish ehtimoli
  > 40% — olti xonaga kengaytirildi.
  >
  > Trend endi **davrga nisbatan**: o'tmishdagi davr so'ralganda
  > "kecha" bugundan emas, davr oxiridan olinadi.
  >
  > **Ochiq savol (egasi hal qiladi):** anonim qator `userId`
  > siz berilsa ham, ilova kelajakda profil ochishi kerak
  > bo'lsa shartnoma o'zgaradi — hozircha v2 da ommaviy profil
  > yo'q.
  >
  > **Hali yo'q:** davr yopish va snapshot (`leaderboard_snapshots`),
  > `GET /admin/anti-cheat/users`. `subtitle` da viloyat yo'q —
  > `regions` kaliti yozildi (Q6, 2026-10-29): kod + ko'p tilli nom.
- [x] Reytinglar: davr yopish va snapshot (`leaderboard_periods`,
      `leaderboard_snapshots`); §4.6 ning oxirgi bandi

  > Davr tugagach reyting **muzlatiladi**: o'rin, ochko,
  > daqiqa va tenglik vaqti saqlanadi. `GET /leaderboards`
  > yopilgan davr uchun javobni snapshotdan yig'adi — jonli
  > hisob noto'g'ri bo'lardi, chunki sessiyani bekor qilish
  > yoki admin tuzatishi sovrin tarqatilgandan **keyin** ham
  > o'rinni o'zgartirib yuborardi.
  >
  > **Kechikkan ochko yopilgan davrga qo'shilmaydi** (§4.6
  > oxirgi bandi) — kafolat **snapshotda**, ledger bayrog'ida
  > emas. Dastlab yozish paytida `countsForLeaderboard` majburan
  > `false` qilingan edi; ikkala review ham bu mexanizmni uch
  > xil sababdan rad etdi va u olib tashlandi (pastda).
  >
  > Faqat **GLOBAL** davrlar yopiladi: do'stlar reytingi
  > nisbiy (har kimda o'zining ro'yxati), umumiy snapshot
  > ma'noga ega emas. Do'stlar·hafta avtomatik sovrini davr
  > yopilganda emas, sovrin berish paytida hisoblanadi.
  >
  > Ro'yxat **to'liq** saqlanadi, faqat sovrinli o'rinlar
  > emas: g'olib rad etilsa keyingi ishtirokchi ko'tariladi
  > (§8.3) va zaxira shu yerdan olinadi.
  >
  > `leaderboard-close` ishi har kuni 03:05 da (Toshkent):
  > o'sha paytda hafta, oy va yil ham almashadi. Ish server
  > bir necha hafta o'chiq turgan holatni ham qamraydi
  > (har turdan 8 tagacha davr), lekin 120 kundan eski davrni
  > yopmaydi — u paytdagi emas, bugungi (tuzatilgan) holatni
  > saqlab qolardi.
  >
  > **Review topilmalari (tuzatildi).** Eng muhimi — §4.6 ni
  > yozish paytida bayroqni o'chirish bilan bajarish **noto'g'ri
  > mexanizm** ekani. Uchta mustaqil sabab: (1) bayroq ledger
  > qatorida bitta va uchala davr uchun umumiy, ya'ni hafta
  > yopilishi bilan o'sha kunga kelgan **qonuniy** oflayn vaqt
  > hali ochiq bo'lgan oy va yil reytingidan ham tushib
  > qolardi — sovrin aynan o'sha ikkisida; (2) anti-cheat
  > teskari yozuvi ham shu yo'ldan o'tadi, natijada firibgarning
  > `+300` i qolib, uni bekor qiluvchi `−300` reytingga
  > kirmasdi — jazo teskarisiga ishlardi; (3) tekshiruv
  > tranzaksiya **ichida** ikkinchi ulanish olardi, holbuki
  > o'sha tranzaksiya `user_gamification` qatorini qulflab
  > turadi (loyihada bu tuzoq `reverseSession` izohida
  > allaqachon yozilgan). Shuning uchun `ClosedPeriodService`
  > butunlay olib tashlandi: yopilgan davr snapshotdan
  > o'qiladi va bu yetarli kafolat.
  >
  > Maxfiylik: muzlatilgan ro'yxat `HIDDEN` va chetlatishni
  > **umuman tekshirmasdi** — davr yopilgandan keyin "meni
  > ko'rsatma" degan foydalanuvchi tarixiy ro'yxatda to'liq
  > ismi, avatari va haqiqiy `userId` si bilan qolardi (ya'ni
  > `ANONYMOUS` dan ko'ra **ochiqroq**). Endi qoidalar
  > **hozirgi** sozlama bo'yicha qo'llanadi: qator ro'yxatdan
  > olib tashlanadi, o'rinlar esa qayta raqamlanmaydi va
  > ishtirokchilar soni tarixiy fakt bo'lib qoladi. Foydalanuvchi
  > o'z tarixiy o'rnini baribir ko'radi.
  >
  > Yana: muzlatilgan yo'lda mijozning `limit` i e'tiborsiz
  > qolardi; snapshotda yo'q foydalanuvchining "keyingi
  > maqsadi" nolga nisbatan o'lchanardi; joriy davr so'ralganda
  > ham ikkita bo'sh snapshot so'rovi ketardi; yopilmagan
  > davrlar ham "yopildi" deb sanalardi; sinov tozalashi
  > butun jadvalni o'chirardi.
- [x] Sovrin jadvallari: `prizes` sozlamasi,
      `GET /leaderboards/prizes`, bannerdagi `prizesUrl`

  > Hujjat — **joriy shablon** (qaror §4.3): har `scope + period`
  > uchun bitta jadval, har yangi davrga avtomatik qo'llanadi,
  > oylik nusxalash yo'q. Sarlavhalar joriy davr uchun render
  > qilinadi va **har til o'z oy nomini** oladi.
  >
  > `rewards[]` javobga **kiritilmaydi**: ilova uni o'qimaydi,
  > ichida esa ichki kodlar (nishon kodi, ramka id'si) bor.
  >
  > Validatsiya qattiq, chunki yozuv g'olibga sovrin berish
  > paytida ishlatiladi — unda xato topilsa kech: yarim
  > to'ldirilgan sovrin (kunsiz obuna, miqdorsiz bonus) butunlay
  > tashlanadi, kesishgan oraliqlar qabul qilinmaydi (bitta
  > g'olibga ikkita "asosiy" sovrin berardi), o'rinsiz yoqilgan
  > jadval esa o'chiq bo'lib qoladi.
  >
  > `topN` — **kumulyativ**: "Top 100 — Alloma nishoni" 1–3
  > o'rindagilarga ham, oddiy oraliq sovrinlariga **qo'shib**
  > beriladi.
  >
  > `prizesUrl` faqat shu `scope + period` uchun yoqilgan jadval
  > bo'lsa beriladi — aks holda ilova bo'sh ekran ochardi.
  > **Muzlatilgan davrda havola berilmaydi:** endpoint joriy
  > davr jadvalini qaytaradi, ya'ni sentabr reytingidan
  > ochilgan ro'yxat oktabr sovrinlarini ko'rsatardi. Yopilgan
  > davr jadvalining nusxasi g'oliblar bandida qo'shiladi.
  >
  > **Review topilmalari (tuzatildi).** Jiddiylari: (1) bosqichda
  > oraliq **va** `topN` birga bo'lsa, `topN` ustun kelardi —
  > "faqat 1-o'rin" deb yozilgan sovrin jimgina 1..N o'rindagi
  > hammaga ketardi (365 kunlik Gold va imzoli kitob yuz
  > kishiga); endi bunday yozuv rad etiladi. (2) Yaroqsiz sovrin
  > jimgina tashlanar, bosqich esa qolaverardi: `"days": "365"`
  > deb yozilgan obuna yo'qolib, ilova butun oy davomida
  > "1 yillik Gold obuna" deb va'da qilib turardi, g'olib esa
  > faqat kitob olardi — endi butun bosqich rad etiladi va
  > tashlangan yozuvlar jurnalga tushadi. (3) Standartdagi ramka
  > kodlari (`fr-top10`, `fr-alloma-2026`) katalogdagi
  > `FRAME_TOP10` / `FRAME_ALLOMA_2026` bilan mos emas edi —
  > sovrin indamay berilmay qolardi.
  >
  > Kod havolalari endi **saqlashda** tekshiriladi (mavjud
  > `settings-invariants` mexanizmi): nishon, ramka va sovg'a
  > kodi katalogda bo'lishi shart. Aks holda xato faqat davr
  > yopilgandan keyin, sovrin berish paytida bilinardi.
  >
  > **Yillik jadval har yili qo'lda yangilanadi:** nishon va
  > ramka kodlari aniq yilga bog'langan (`ALLOMA_2026`), shuning
  > uchun bosqich sarlavhasida ham yil so'zma-so'z yozilgan —
  > `{year}` qo'yilsa, 2027-yilda ilova "Alloma 2027" deb va'da
  > qilib, g'olibga 2026 nishonini berardi.
- [x] G'oliblarni ko'rib chiqish: `GET /admin/leaderboard-periods`,
      `…/:id/winners`, `POST /admin/leaderboard-winners/:id/approve|reject|reset`

  > Davr yopilganda sovrinli o'rinlar uchun nomzod yaratiladi va
  > sovrin jadvalining **render qilingan nusxasi** davrga
  > yoziladi (§5.4): shablon keyin o'zgarsa ham g'olib o'sha
  > paytdagi va'da bo'yicha oladi.
  >
  > Ko'rsatiladigan `rank` **saqlanmaydi** — rad etilganlarsiz
  > har safar qayta hisoblanadi, chunki admin qarorini
  > o'zgartirsa o'rinlar darhol siljishi kerak. `snapshotRank`
  > esa muzlatilgan.
  >
  > **Zaxira oldindan olinmaydi:** rad etilganda bo'shagan
  > joyga snapshotdan keyingi ishtirokchi nomzod sifatida
  > qo'shiladi (§8.3). Shu bilan ro'yxat qisqa qoladi va
  > operator faqat haqiqiy nomzodlarni ko'radi.
  >
  > Signal bo'lsa tasdiqlashda izoh **majburiy**: operator nega
  > shubhali g'olibni o'tkazganini yozib qoldirishi kerak.
  > Qaror faqat `IN_REVIEW` davrda — e'londan keyin sovrinlar
  > berilgan va o'rinni o'zgartirish foydalanuvchida bor
  > narsani qaytarib olishni talab qilardi.
  >
  > **Review topilmalari (tuzatildi).** Xavfsizlik: qaror
  > tranzaksiyasiz edi va yangilanish natijasi tekshirilmasdi —
  > ikki admin bir vaqtda bosganda ikkinchisi **jim
  > "muvaffaqiyatli"** javob olar, audit jurnaliga esa
  > bo'lmagan qaror yozilardi; ikkita rad etish bitta zaxira
  > nomzodini tanlab, biri unikal indeksga urilib, qarori
  > umuman auditsiz qolardi. Endi qaror, o'rin almashtirish va
  > audit bitta tranzaksiyada, qator va davr qulfi ostida
  > bajariladi (ikkala holat testda qulflangan).
  >
  > Kod: (1) sessiyalar soni signallar soniga ko'payib
  > ketardi (`LATERAL unnest` dan keyingi `count(*)`) — aynan
  > shubhali g'olibda operator ko'radigan raqam shishardi;
  > (2) javob qatori 1000 ta bilan cheklangan ro'yxatdan
  > izlanardi, uzun jadvalda o'zgarish yozilib `null`
  > qaytardi; (3) rad etishni bekor qilganda zaxira nomzod
  > ortiqcha bo'lib osilib qolardi; (4) `requiresReview: false`
  > jadvalda nomzod yaratilar, davr esa `CLOSED` bo'lib, ularni
  > hech qachon hal qilib bo'lmasdi; (5) katta `topN` da bitta
  > `INSERT` Postgres chegarasiga urilib butun davr yopishni
  > yiqitardi; (6) mahalliy `requestContext` `userAgent` ni
  > qisqartirmasdi — uzun sarlavhada audit yozuvi yiqilardi;
  > (7) `status` filtri katta-kichik harfga sezgir edi.
- [x] Sovrinlarni e'lon qilish va berish:
      `POST /admin/leaderboard-periods/:id/announce`, `leaderboard_awards`,
      `GET /me/leaderboard-awards`, `POST /me/leaderboard-awards/:id/claim`

  > Sovrin **davr yopilgandagi jadval nusxasidan** beriladi:
  > shablon keyin o'zgarsa ham g'olib o'ziga va'da qilingan
  > narsani oladi. Award'da ikkita ustun: `rewards` — ilovaga
  > ko'rinadigan matn, `reward_specs` — aslida beriladigan
  > narsalar (nishon kodi, obuna kunlari). Aralashtirilsa ichki
  > kodlar ommaviy javobga sizib ketardi.
  >
  > **Darhol** beriladi: nishon, ramka, bonus yong'oq
  > (`LEADERBOARD_PRIZE`, `countsForLeaderboard: false` — keyingi
  > davr reytingini buzmasin). **Claim'da**: obuna (mavjud
  > obunaga kunlar qo'shiladi) va jismoniy sovg'a — u operator
  > navbatiga (`user_rewards`, `source: PRIZE`,
  > `PENDING_FULFILLMENT`) tushadi. Alohida jadval yasalmadi:
  > sovg'alar inventari va operator navbati allaqachon o'sha
  > yerda (§3.11), sovrin faqat manbasi bilan farq qiladi.
  >
  > Bitta so'rov award'dagi **barcha** sovg'alarni oladi va
  > idempotent. E'lon ham bitta tranzaksiyada, davr qulfi
  > ostida: yarim e'lon qilingan davr — ba'zi g'oliblarda
  > sovrin bor, ba'zilarida yo'q — qo'lda tuzatib bo'lmaydigan
  > holat bo'lardi.
  >
  > Signalli `PENDING` nomzod qolgan bo'lsa e'lon **rad
  > etiladi**: "hammasini tasdiqlash" shubhali g'olibni ham
  > o'tkazib yuborardi.
  >
  > **Review topilmalari (tuzatildi).** Xavfsizlik review'i
  > toza chiqdi (qulf va idempotentlik naqshi o'rnida).
  > Kod review'i 11 ta band topdi, ulardan muhimlari:
  > (1) `REWARD_REF` jismoniy sovg'a deb yozilardi — katalogdagi
  > muzlatgich yoki avatar to'plami foydalanuvchiga **yetib
  > bormay**, operator esa uni pochta bilan jo'natishga
  > navbatga tushardi; endi u katalogning o'z yo'li bilan
  > beriladi (zaxira va "berilishi mumkinmi" tekshiruvlari
  > bilan). (2) E'lon **umuman audit qilinmasdi**: bitta
  > harakat bilan o'nlab g'olibga yillik Gold va jismoniy
  > sovg'a beriladi, jurnalda esa iz qolmasdi. (3) Hammasi rad
  > etilgan davr abadiy `IN_REVIEW` bo'lib qolardi — boshqa
  > chiqish yo'li yo'q edi. (4) `approvePending: false` da
  > qarorsiz nomzod sovrinli o'rinni egallab turar, e'londan
  > keyin esa unga qaror qabul qilib bo'lmas — sovrin abadiy
  > berilmay qolardi.
  >
  > Yana: ramka inventarda `FRAME_TOP10` degan xom kod bilan
  > ko'rinardi; `PROMO_CODE` sovrini jimgina tashlanar, ilova
  > esa uni va'da qilib turardi (endi sozlamada rad etiladi —
  > promokod sovg'alari hozircha o'chirilgan); sovrin nishoni
  > qoidadan kelgan nishondan farqlanmasdi (`source: PRIZE`);
  > takroriy "Sovg'ani olish" obuna ma'lumotini yo'qotardi.
  >
  > **Hali yo'q:** push bildirishnomasi — 7-bosqichda.
- [x] Yetkazib berish navbati: `GET /admin/fulfillments`,
      `POST /:id/status`, `PATCH /:id`, `POST /:id/retry`

  > **Alohida jadval**, `user_rewards` ustunlari emas: inventar
  > holati foydalanuvchiga ko'rinadigan narsa (`READY`,
  > `CLAIMED`, `PENDING_FULFILLMENT`), navbatdagi holatlar esa
  > operator ishining bosqichlari (`SHIPPED`, `DELIVERED`,
  > `CANCELLED`). Bittaga yig'ilsa, ilovaga u tushunmaydigan
  > holatlar yuborilardi. Yetkazilganda inventar `CLAIMED`,
  > bekor qilinganda `EXPIRED` bo'ladi — foydalanuvchi
  > "kutilmoqda" holatida qolib ketmasin.
  >
  > **Navbatga qo'shish — skaner** (`fulfillment-scan`, har 5
  > daqiqada), to'g'ridan-to'g'ri chaqiruv emas: jismoniy
  > sovg'a ikki joydan keladi — reyting sovrini (ijtimoiy
  > modul) va sovg'alar yo'li (gamifikatsiya). Ikkinchisidan
  > chaqirilsa, gamifikatsiya ijtimoiy modulga bog'lanib
  > qolardi. Skaner unikal indeks tufayli idempotent.
  >
  > `DELIVERED` va `CANCELLED` — yakuniy. Bekor qilishda sabab
  > majburiy, manzilga o'tishda manzil to'liq bo'lishi shart
  > (`requiresAddress: false` bo'lsa faqat ism va telefon).
  > Viloyat 14 talik ro'yxatdan tekshiriladi — `regions`
  > sozlama kaliti hali yo'q (P2), tekshiruvsiz esa
  > "Samarqand" va "Samarkand" aralashib, navbatni viloyat
  > bo'yicha saralab bo'lmay qolardi.
  >
  > **Review topilmalari (tuzatildi).** Ikkala review ham bitta
  > jiddiy xatoni topdi: manzil tekshiruvi **`PENDING_FULFILLMENT`
  > ga o'tishga** bog'langan edi, navbat yozuvi esa skaner
  > tomonidan **o'sha holatda yaratiladi** — ya'ni "o'tish"
  > hech qachon bo'lmaydi va tovar manzilsiz `SHIPPED` qilinib
  > jo'natilib ketardi. Endi tekshiruv tovar omborni tark
  > etadigan har holatda ishlaydi. Ikkinchisi: `PATCH
  > {"shipping": null}` tekshiruvlardan o'tib ketar va
  > **yetkazilgan** jo'natmaning manzilini o'chirib yuborardi —
  > tovar qayerga ketganining yagona yozuvi.
  >
  > Yana: manzil holat bilan birga berilsa tekshirilmasdi va
  > butun obyektni almashtirardi; `UserReward.source` ning
  > oltita qiymati navbatda `ROAD` ga aylanib, operatorning
  > manba filtri yolg'on bo'lardi; auditda kuzatuv raqami
  > saqlangan qiymat o'rniga so'rovdagi bo'sh maydonni
  > yozardi; bo'sh `PATCH` tanasi 500 berardi; o'tish xatosi
  > i18n kalitisiz edi; skaner qo'shilmagan elementlarni ham
  > sanardi; entity indeksi migratsiyadagidan farq qilardi
  > (`DB_SYNCHRONIZE` uni har ishga tushishda qayta yaratardi).
  >
  > **Shartnomadan chetlanish:** `POST /:id/retry` hozircha
  > **xato qaytaradi**. Raqamli sovrin (obuna, promokod)
  > foydalanuvchining "Sovg'ani olish" amali orqali beriladi,
  > avtomatik qayta berish yo'li esa hali yo'q — yolg'on
  > `DELIVERED` dan ko'ra halol xato operator uchun foydaliroq.
  > Urinish audit jurnaliga yoziladi.
- [x] Yil yakuni (Wrapped): `GET /me/wrapped`, `wrapped` sozlamasi,
      kechki oldindan hisoblash

  > **Har doim `200`**: ilova kirish nuqtasini doim ko'rsatadi
  > va `available` ni javobdan o'qiydi (§3.16). Oyna yopiq
  > bo'lsa yoki yillik faollik `minActivityMinutes` dan kam
  > bo'lsa — faqat `availableFrom`.
  >
  > Statistika **keshlanadi** (`wrapped_reports`): butun yilni
  > har so'rovda qayta yig'ish qimmat (sessiyalar, kunlar,
  > kitoblar, turkumlar), yil esa tugagandan keyin o'zgarmaydi.
  > Kechki cron oyna ochilishidan oldin keshni to'ldiradi; kesh
  > bo'lmasa birinchi so'rov o'zi hisoblaydi.
  >
  > Manbalar **server tasdiqlaydigan** joylardan: `daily_activity`
  > va `activity_sessions`. `reading_progress` ishlatilmaydi —
  > uni mijoz to'ldiradi (nishonlardagi bilan bir xil sabab).
  >
  > Eng uzun seriya **bazada** sanaladi (oynaviy funksiya):
  > butun yilni dasturga tortib sanash minglab foydalanuvchili
  > yurishda 365 qatorni har biriga ko'chirish bo'lardi.
  >
  > Persentil faqat **o'sha yilda faollik ko'rsatganlar**
  > orasida: butun bazaga nisbatan hisoblansa, har kim "eng
  > faol 1%" bo'lib chiqardi.
  >
  > `GET /admin/wrapped/status` va
  > `POST /admin/wrapped/recompute` (§11) — 8-bosqichda
  > yozildi.
- [x] Avtomatik e'lon (`requiresReview: false`) va do'stlar·hafta
      chempionlari (`autoAward`)

  > **Ikki xil mexanizm, chunki ikki xil reyting.** Global davr
  > snapshot bilan yopiladi, shuning uchun avtomatik e'lon
  > yopish tranzaksiyasining **ichida** bajariladi: davr qatori,
  > g'oliblar va sovrinlar bir vaqtda paydo bo'ladi. Do'stlar
  > reytingi esa **nisbiy** — umumiy jadval yo'q, har
  > foydalanuvchining o'z ro'yxati bor va "1-o'rin" degan
  > tushuncha faqat o'sha guruh ichida ma'noga ega. Shuning
  > uchun u alohida yurish (`FriendsChampionService`): davrning
  > hamma qatori bir marta olinadi, guruhlar xotirada tuziladi
  > va har biri **ilovadagi bilan bir xil** `rankRows` bilan
  > tartiblanadi. Boshqa hisob boshqa g'olib berardi va
  > foydalanuvchi "men birinchi edim" deganida haq bo'lardi.
  >
  > Do'stlar haftasi uchun ham `leaderboard_periods` ga qator
  > yoziladi (`scope: FRIENDS`) — snapshot emas, faqat
  > "bu hafta ko'rildi" belgisi va sovrin jadvalining nusxasi.
  > Takrorlanmaslik shu qatorning unikal indeksiga tayanadi,
  > chempion topilmagan haftada ham qator yoziladi: aks holda
  > ish har kecha o'sha haftani qaytadan hisoblab yurardi.
  > Muzlatilgan reyting kafolati (§4.6) bu yerda **yo'q** —
  > do'stlar ro'yxati jonli hisoblanadi, ya'ni hafta
  > yopilgandan keyin kelgan oflayn ma'lumot ro'yxatni
  > o'zgartirishi mumkin. Nishon esa bir marta, ish ishlagan
  > paytdagi holat bo'yicha beriladi va qaytarilmaydi.
  >
  > **Signalli g'olib ikki yo'lda boshqacha hal qilinadi.**
  > Do'stlar yo'lida u jimgina o'tkazib yuboriladi (§5.4
  > tavsiyasi): operator ko'rib chiqishi yo'q va sovrin — faqat
  > nishon. Global jadvalda esa **butun davr** `IN_REVIEW` ga
  > yuboriladi (`requiresReview` ustuni ham `true` bo'ladi, aks
  > holda adminka ro'yxati uni ko'rmasdi): u yerda yillik Gold
  > va jismoniy sovg'alar bor, ya'ni shubhali natijaga
  > avtomatik sovrin berish — qaytarib bo'lmaydigan zarar,
  > haqiqiy g'olibni jimgina chetlab o'tish esa adolatsizlik.
  > Nomzodlar soni `AUTO_ANNOUNCE_MAX` (1000) dan oshsa ham
  > davr operator qaroriga qoldiriladi: `topN: 100000` kabi
  > sozlamada bitta tranzaksiya yuz mingta sovrin yozishga
  > urinar va kechki ish butunlay yiqilardi.
  >
  > Operatorsiz berilgan sovrin ham audit jurnaliga tushadi
  > (`LEADERBOARD_ANNOUNCE`, `actorId: null`), lekin **yozuv
  > tranzaksiyadan keyin**: `AuditService` o'z repository'si
  > bilan ishlaydi, ya'ni davr qatori qulflangan paytda
  > ikkinchi ulanish olinardi — loyihada allaqachon uchragan
  > deadlock tuzog'i.
  >
  > **Kod review'i topgan kamchiliklar.** (1) Chempionlar bitta
  > `INSERT` bilan yozilardi — minglab chempionli haftada
  > Postgres'ning bind-parametr chegarasi (65535) urilib, butun
  > hafta yiqilar va har kecha qaytarilardi (`INSERT_CHUNK`).
  > (2) Sovrinlar ham bitta tranzaksiyada berilardi; endi
  > bo'laklab (`AWARD_CHUNK`), davr qatori esa avval `CLOSED`
  > bo'lib yoziladi va faqat sovrinlar berilgandan keyin
  > `ANNOUNCED` bo'ladi — uzilgan yurish keyingi kecha qolgan
  > joyidan davom etadi (`CLOSED` + chempionlar bor = tugamagan).
  > Shu uchun `leaderboard_winners.participants` ustuni qo'shildi:
  > har chempionning guruh kattaligi xotirada emas, bazada.
  > (3) `autoAward` ni tekshirish ma'nosiz edi (`parsePrizeRules`
  > uni har doim to'ldiradi), `requiresReview` esa umuman
  > qaralmasdi — admin "o'zim ko'raman" desa ham ish sovrinni
  > berib yuborardi. (4) Hamma chempionning `snapshotRank` i `1`,
  > adminka ro'yxati esa ularni qayta raqamlab 1, 2, 3 … deb
  > ko'rsatar va 1-o'rin bosqichi faqat birinchisiga mos
  > kelardi — do'stlar davrida qayta raqamlash o'chirildi.
  > (5) Do'stlar sovrini audit jurnaliga tushmasdi. (6) Bir
  > hafta xato tufayli qolib ketsa, undan yangisi ko'rilgandan
  > keyin unga qaytib kelish imkoni yo'q edi (`break` →
  > `continue`). (7) Signal jurnali hamma nomzodni sanab,
  > bo'rttirilgan raqam ko'rsatardi.
  >
  > **Xavfsizlik review'i:** avtomatik jadvalga obuna yoki
  > jismoniy sovg'a yozib qo'yish mumkin edi — do'stlar
  > reytingida esa har guruhning o'z chempioni bor, ya'ni
  > nashriyot har hafta yuzlab Gold obuna va pochta jo'natmasini
  > hech kim ko'rmagan holda tarqatardi. Endi `requiresReview:
  > false` jadvalda `SUBSCRIPTION_GRANT` va `PHYSICAL_ITEM`
  > **saqlash paytida** rad etiladi: jadvalni tuzatish oson,
  > berilgan obunani qaytarish esa mumkin emas.
  >
  > Yo'l-yo'lakay topilgan xato: `fulfillment` skanerining
  > `split_part(idempotency_key, ':', 2)::uuid` kasti `PRIZE:`
  > sharti bilan birga `JOIN ... ON` da turardi.
  > Rejalashtiruvchi shartlarni qayta tartiblasa, kast
  > `GIFT:...` kabi kalitga ham qo'llanar va **butun yetkazib
  > berish navbati** `invalid input syntax for type uuid` bilan
  > to'xtab qolardi. Kast `CASE WHEN` ichiga ko'chirildi;
  > regressiya testi qo'shildi.

### 7-bosqich — moderatsiya va bildirishnomalar (P1)

- [x] Sharh moderatsiyasi: `PATCH /admin/reviews/:id/moderation`

  > **Holat modeli** `PENDING → APPROVED | REJECTED`, ko'rinish
  > esa `reviewModeration.moderationMode` ga bog'liq (§4 jadvali).
  > Standart `POST` — hozirgi xatti-harakat: sharh darhol
  > ko'rinadi, admin kerak bo'lsa yashiradi. `PRE` da
  > tasdiqlanmagani ko'rinmaydi. Muallif o'z sharhini **har
  > holatda** ko'radi va `status` ni javobdan o'qiydi (§3.24) —
  > begona sharhda u `null`, chunki ro'yxatga tushgani demak
  > ko'rinadi.
  >
  > Migratsiyada mavjud sharhlar `APPROVED`, ustun standarti esa
  > `PENDING` (qaror 8). Teskarisi qilinsa (`APPROVED` standart),
  > `PRE` rejimiga o'tgan nashriyotda hamma yangi sharh
  > tekshiruvsiz chiqib ketardi. Eski sharhlar uchun +15
  > berilmaydi: ular moderatsiyadan o'tmagan.
  >
  > **+15 yong'oq shu yerda beriladi** — sharh yozilganda emas,
  > tasdiqlangandan keyin (§4.2). Ledger kaliti
  > `REVIEW:{userId}:{bookId}`: sharh o'chirilib qayta yozilsa
  > yoki yashirib-qayta ko'rsatilsa ikkinchi marta berilmaydi.
  > Miqdor va eng kam matn uzunligi `earnRules[REVIEW]` dan —
  > `reviewModeration` da takrorlanmaydi.
  >
  > **Reyting qayta hisoblanadi.** Oldin delta arifmetikasi
  > ishlatilardi (`avgRating * reviewCount ± rating`). Yashirish
  > bilan u ishlamaydi: qancha qo'shib-ayirish kerakligi sharhning
  > oldingi ko'rinishiga bog'liq bo'lib qolar va har bir yo'l
  > (yashirish, qayta ko'rsatish, avto-rad, tahrir) uchun alohida
  > delta kerak bo'lardi. Qayta hisoblash bitta so'rov va har doim
  > to'g'ri. Yondoshtirilgan foyda: eski kodda tahrirda
  > `existing.rating` allaqachon yangi qiymat bo'lib qolardi
  > (bitta obyekt) va bahoni o'zgartirish kitob bahosiga **umuman
  > ta'sir qilmasdi** — endi tuzaldi.
  >
  > Avto-moderatsiya (`reviewModeration.autoModeration`, standart
  > o'chiq): taqiqlangan so'z, havola yoki telefon raqami bo'lsa
  > sharh darhol `REJECTED` va `moderationReason: "AUTO: LINK"`,
  > `moderatedBy: null`. Taqiqlangan so'zlar lotin/kirill farqisiz
  > solishtiriladi (`transliterate` qayta ishlatiladi). Telefon
  > chegarasi — ketma-ket **yetti** raqam: aks holda "2026 yil"
  > yoki "250-bet" telefon deb hisoblanardi.
  >
  > **Kod review'i topgan kamchiliklar.** (1) **Blocker:**
  > `ReviewsModule` ga `SettingsModule` import qilinmagan edi —
  > ilova umuman ko'tarilmasdi. Unit testlar buni ko'rmaydi
  > (service qo'lda `new` qilinadi), shuning uchun
  > `npm run smoke:boot` skripti qo'shildi: butun DI grafini
  > bitta `init()` bilan tekshiradi. (2) Havola naqshi ochiq
  > domenni ham ushlardi va "Zo'r kitob.Biz oilamiz bilan
  > o'qidik" kabi oddiy gap `kitob.biz` bo'lib **jimgina
  > yashirilardi** — endi yo'lsiz domen tekshirilmaydi.
  > (3) Telefon hisobi ajratuvchilar orasida to'planar va
  > "Muallif (1991-2026)" ham, "3.14159265" ham telefon bo'lib
  > chiqardi — chegara to'qqiz raqamga ko'tarildi, nuqta
  > ajratuvchi emas. (4) **Moderatsiyani chetlab o'tish:**
  > yashirilgan sharh egasi uni o'zgartirmasdan qayta yuborib,
  > `PENDING` ga qaytarar va `POST` rejimida yana ko'rsatib
  > olardi; endi faqat haqiqiy tahrirda moderatsiya qaytadan
  > boshlanadi. (5) Avto-rad jurnalga yozilmasdi (§7.3
  > `actor: null` talab qiladi). (6) Audit yozuvida `reason`
  > yo'q edi, holat o'zgarmasa esa admin sababni jimgina qayta
  > yozib ketardi — endi idempotentlik "holat **va** sabab bir
  > xil" degani. (7) Tasdiqlashda `AUTO: LINK` izohi o'chib
  > ketardi — bu §4.2 javobiga mos (`moderationReason: null`),
  > lekin `autoFlags` saqlanadi va izoh shunga tuzatildi.
  > (8) Admin `minChars` ni o'chirib qo'ysa **matnsiz baho** ham
  > +15 olardi (`''.length >= 0`). (9) `bookId` faqat `IsString`
  > edi — uuid bo'lmagan qiymat `500` berardi.
  >
  > Xavfsizlik review'i zaiflik topmadi; uning kuzatuvi bo'yicha
  > `REVIEWS_APPROVED` nishoni endi **faqat tasdiqlangan**
  > sharhlarni sanaydi (aks holda nishon spam yozib ham
  > olinardi) va migratsiyada `APPROVED` qilingan eski sharhga
  > qayta "tasdiqlash" +15 bermaydi — mukofot faqat holat
  > o'zgarganda beriladi.
  >
  > **Hali yo'q:** `reviewTags` va "foydali" ovozi — mobil
  > ro'yxatidagi alohida band. `moderationMode` ni `POST → PRE`
  > ga o'zgartirganda mavjud `books.avgRating` darhol qayta
  > hisoblanmaydi (keyingi sharh harakatigacha eski bo'lib
  > turadi) — bir martalik qayta hisoblash kerak bo'ladi.
- [x] `POST /admin/notifications/send` (kengaytirilgan yuborish)

  > **Mavjud `POST /notifications/broadcast` o'zgarmadi** —
  > adminkada standart rejim bo'lib qoladi, bu esa
  > "Kengaytirilgan (v2)". Alohida kontroller, chunki yo'l
  > boshqa prefiksda (`/admin/notifications`).
  >
  > Segment sakkiz xil (`ALL`, obuna, daraja, til, kitob
  > o'quvchilari, muallif kuzatuvchilari …) va har biri **bitta
  > SQL shartiga** aylanadi: qabul qiluvchilar partiyalab
  > o'qiladi, yuz minglab odamni xotiraga yig'ish kerak emas.
  > Daraja bazada **kod** bilan saqlanadi, segmentda esa raqam —
  > sozlamadagi ro'yxat ikkisini bog'laydi.
  >
  > `deepLink` va `actions[].deepLink` uchun **oq ro'yxat**:
  > faqat `falaq:` va `https:`. Ilova havola bo'yicha
  > navigatsiya qiladi, ya'ni bu kod ishga tushirish nuqtasi —
  > `javascript:`, `data:`, `intent:`, `file:` rad etiladi.
  > `http:` ham yo'q: ochiq ulanishda havolani o'rtada
  > almashtirib qo'yish mumkin.
  >
  > Jim soatlarda (§4.3) in-app yozuv **darhol** yaratiladi,
  > push esa oraliq tugagach alohida ish bilan yuboriladi —
  > tungi push foydalanuvchini uyg'otardi. Ikkinchi yurish
  > `jobId` qo'shimchasi bilan ajratiladi, aks holda u in-app
  > yozuvlarni takrorlardi.
  >
  > `notificationTemplates` sozlamasi (turlar, shablonlar,
  > cheklovlar) va uning parseri qo'shildi. Kategoriya odatda
  > turdan hosil qilinadi, lekin qo'lda yuborishda admin uni
  > almashtira oladi — shuning uchun `notifications.category`
  > ustuni **nullable**: `null` — "turdan ol". Ilovadagi
  > "Yangiliklar/Yutuqlar" tablari endi ikkala manbani ham
  > hisobga oladi.
  >
  > `GamificationModule` **import qilinmadi**: u o'zi
  > `NotificationsModule` ga bog'liq (yutuq bildirishnomalari),
  > teskari yo'nalish aylanma bog'liqlik bo'lardi.
  > `forwardRef` o'rniga darajalar ro'yxati sozlamadan
  > to'g'ridan-to'g'ri o'qiladi. Buni `npm run smoke:boot`
  > ushladi.
  >
  > **Xavfsizlik review'i** zaiflik topmadi, lekin so'ralgan
  > parametr tekshiruvi haqiqiy xatoni ochdi: protsessor
  > segment so'rovidagi `$` raqamlashni `params.length + 1` dan
  > boshlardi, holbuki so'rovga faqat o'sha parametrlar
  > beriladi. Natijada parametri bor **beshta** segment
  > (`TIER`, `LANGUAGE`, `LEVEL`, `BOOK_READERS`,
  > `AUTHOR_FOLLOWERS`) Postgres'da yiqilar, adminka esa
  > "navbatga qo'yildi" deb ko'rsatardi — hech kim xabar
  > olmasdi. Sanash yo'li to'g'ri edi (`1` dan), shuning uchun
  > `estimatedRecipients` ham chalg'itardi.
  >
  > Sabab — testning shakli: `sendRich` tayyor id ro'yxati bilan
  > chaqirilgan va protsessorning **o'z so'rovi** umuman
  > sinalmagan. Endi har segment uchun protsessor yo'li jonli
  > bazada ishga tushiriladi (tuzatish qaytarilsa beshala test
  > yiqilishi tekshirildi). Shablonlardagi havolalar ham endi oq
  > ro'yxatdan o'tadi — hozir ularni hech kim yubormaydi, lekin
  > tekshiruv o'sha bandda esdan chiqmasin.
  >
  > **Kod review'i topgan kamchiliklar.** (1) `LEVEL` segmenti
  > faqat `level_code` ga qarardi, holbuki u **berilgan**
  > daraja va heartbeat o'tmaguncha `NULL` bo'lishi mumkin —
  > "1-darajadan yuqori" kampaniyasi deyarli hech kimga
  > yetmasdi, 4-darajaga yetgan-u kodi eskicha turgan odam esa
  > "3+" kampaniyasidan chiqib ketardi. Endi shart ikkala
  > manbani oladi (`acorns_total` yoki berilgan kod), birinchi
  > daraja esa umuman shart qo'ymaydi. (2) `title`/`eyebrow`
  > uzunligi cheklanmagan edi, ustunlar esa `varchar(200)` va
  > `varchar(100)`: uzun matnda admin `200 QUEUED` olar, fon
  > ishi esa `value too long` bilan yiqilardi —
  > `LocalizedTextMax` bilan ustunlarga moslandi. (3) Jim
  > soatlardan keyingi push segmentni qaytadan hisoblardi:
  > oraliqda segmentga kirgan odam ortida hech narsa yo'q push
  > olar, chiqib ketgani esa yozuvi bor-u pushsiz qolardi.
  > Endi push **birinchi yurishda yozuv olganlarga** yuboriladi.
  > (4) Tugmada bo'sh havola qabul qilinardi (yuqori darajada u
  > "manzil yo'q" degani, tugmada esa hech qayerga olib
  > bormaydigan tugma). (5) Tahlilchi jim soatlarni sozlama
  > yo'q bo'lsa **o'chiq** deb o'qirdi, shipped standart esa
  > yoqiq: seed yurgizilmagan muhitda tungi push jimgina
  > ketardi. Endi "yozilmagan" va "admin o'chirgan" farqlanadi.
  >
  > **Keyingi kod review'i yana beshta narsa topdi.** (1) `jobId`
  > ichida `:` bor edi — BullMQ bunday id'ni **rad etadi**
  > (`Custom Id cannot contain :`), ya'ni jim soatlardagi
  > kechiktirilgan push umuman navbatga tushmasdi va ish xato
  > bilan tugardi. (2) Sozlamada yo'q `minLevel` (masalan `7`,
  > narvonda 5 daraja bo'lsa) chegara nolga tushib, segment
  > `TRUE` ga aylanardi — "7-darajadan yuqori" kampaniyasi
  > **butun bazaga** ketardi; endi rad etiladi. (3) Kechiktirilgan
  > push qabul qiluvchilari tur va vaqt bo'yicha topilardi, ya'ni
  > o'sha oynadagi boshqa yuborish yoki tizim bildirishnomasi ham
  > mos kelardi. (4) Vaqt chegarasi ilova serverining soatidan
  > olinardi, `created_at` esa bazanikidan — soatlar bir-biridan
  > bir soniya orqada bo'lsa, ertalabki push hech kimga
  > ketmasdi. (5) Ish qayta yuborilsa in-app yozuvlar
  > takrorlanardi.
  >
  > Uchalasi ham bitta yechim bilan yopildi:
  > `notifications.send_id` ustuni va `(userId, send_id)` unikal
  > indeksi. Push aynan shu yuborishdan yozuv olganlarga ketadi,
  > takror yozuv esa indeks bilan to'xtaydi (`orIgnore`).
  > **Indeks entity'da e'lon qilindi** — aks holda dev'dagi
  > `DB_SYNCHRONIZE` uni "ortiqcha" deb o'chirib yuborardi
  > (sinovda aynan shunday bo'ldi).
  >
  > Avtomatik shablonlar — keyingi bandda.
- [x] Push dublikatini tuzatish (`PUSH-DUPLICATE-FIX.md` §5.1–5.5)

  > **§5.1–5.4 allaqachon bajarilgan ekan** — kod o'qib
  > tasdiqlandi, qaytadan yozilmadi: yuborishda tokenlar `Set`
  > bilan takrorlanmaydi (uchala yo'lda ham: `sendToUser`,
  > `sendBatch`, `sendRich`), `POST /devices` tokenni **qator
  > id'si bo'yicha** boshqa qatorlardan tozalaydi (hujjat aynan
  > shuni talab qiladi — `deviceId` bo'yicha bo'lsa, bitta
  > telefonda akkaunt almashtirilganda eski qator qolib
  > ketardi), FCM yaroqsiz token qaytarganda tozalash bor va
  > logout tokenni bo'shatadi.
  >
  > **Qolgani — §5.5 bir martalik tozalash migratsiyasi.** Bir
  > xil `(userId, fcmToken)` juftligidan eng yangisi qoladi
  > (tenglikda `id` hal qiladi: faqat `updated_at` ga qarasak,
  > bir xil vaqtli ikki qator ikkalasi ham qolib ketardi),
  > tokensiz va 90 kundan beri ko'rinmagan yozuv o'chiriladi
  > (`lastSeenAt` bo'sh bo'lsa `created_at` — aks holda eng
  > eski qatorlar aynan qolib ketardi, chunki `NULL < …` hech
  > qachon rost bo'lmaydi). Migratsiya dev bazada tranzaksiya
  > ichida sinab ko'rildi va `ROLLBACK` qilindi.
  >
  > Xavfsizlik review'i tavsiyasi bo'yicha uchinchi qadam
  > qo'shildi: bitta token bir necha **akkauntda** qolgan
  > bo'lsa (telefonda akkaunt almashtirilgan), eng yangisidan
  > boshqalarining tokeni bo'shatiladi. `POST /devices` buni
  > yangi ro'yxatdan o'tishda o'zi tuzatadi, lekin eski holat
  > bazada turibdi va u yerda A ning bildirishnomasi B
  > ishlatayotgan telefonga tushardi. Qator o'chirilmaydi —
  > unda boshqa foydalanuvchining litsenziya kaliti bor.
  >
  > Kod review'i migratsiyada ikkita xavfni ko'rsatdi va ikkalasi
  > ham tuzatildi: 1-qadam `deviceId` lari **har xil** qatorlarni
  > o'chirardi (unikal kalit `(userId, deviceId)`), ya'ni omon
  > qolgan qator kalitsiz bo'lsa-yu o'chirilgani kalitli bo'lsa,
  > litsenziya buzilardi; 3-qadam esa 2-qadam ataylab tokenini
  > bo'shatgan qatorlarni o'chirib, qilingan ishni bekor qilardi.
  > Endi **kaliti bor qator hech qachon o'chirilmaydi** — faqat
  > tokeni bo'shatiladi. Migratsiyaning o'zi uchun baza testi
  > yozildi (klass aynan chaqiriladi, SQL nusxasi emas) va har
  > test tranzaksiyada qaytariladi.
  >
  > **Yo'l-yo'lakay topilgan xato:** FCM yaroqsiz token
  > qaytarganda kod butun **qurilma qatorini o'chirardi**.
  > Qatorda esa qurilmaning RSA ochiq kaliti bor va litsenziya
  > shunga tayanadi — ya'ni push tokeni eskirgani uchun
  > foydalanuvchi yuklab olingan kitobini ocholmay qolardi
  > (`license.device_not_found`). Eskirgan push tokeni kitob
  > o'qishga umuman aloqasiz, shuning uchun endi faqat token
  > bo'shatiladi.

- [x] Avtomatik shablonlar (`notificationTemplates.templates`)

  > **Shablon dvigateli** (`NotificationTemplateService`): matn,
  > havola, rasm va cheklovlar bitta joyda. Har chaqiruvchi
  > o'zicha matn yozsa, admin sozlamadan o'zgartirgani hech
  > qayerga ta'sir qilmasdi — hujjat esa aynan buni va'da
  > qiladi.
  >
  > Dvigatel cheklovlarni **o'zi** qo'llaydi: foydalanuvchi
  > turni o'chirgan bo'lsa yubormaydi, `dailyLimit` ni
  > hisoblaydi, jim soatlarda push o'rniga faqat in-app yozuv
  > qoldiradi (`REMINDER` — istisno, §4.3) va gamifikatsiya
  > push'larini `gamificationPushMaxPerDay` bilan cheklaydi.
  > Xato tashlamaydi: bildirishnoma yon oqim, uning muammosi
  > sharhga javob berish yoki obunani uzaytirishni to'xtatmasin.
  >
  > Shu uchun ikkita ustun qo'shildi va ikkalasini ham boshqa
  > yo'l bilan hisoblab bo'lmaydi: `template_code` —
  > `dailyLimit` bitta **shablon** uchun (bitta turda bir nechta
  > shablon bor, turga qarab sanash noto'g'ri chegara berardi),
  > `pushed_at` — chegara aynan **push** larni sanaydi (faqat
  > yozuvlarni sanasak, chegaradan oshib in-app qilib
  > qoldirilganlar ham hisobga tushib, chegara o'zini o'zi
  > qisqartirib borardi).
  >
  > **Ulandi:** `REVIEW_REPLY` (koddagi qattiq matn olib
  > tashlandi) va **yangi `SUBSCRIPTION_EXPIRY` skaneri** —
  > shabloni bor edi, lekin hech kim yubormasdi. Necha kun
  > oldin — `types[SUBSCRIPTION_EXPIRY].params.days` (yagona
  > manba). Avtomatik uzayadigan obunaga ogohlantirish
  > yuborilmaydi va takror yuborish oyna bo'yicha to'xtatiladi
  > (`dailyLimit` bu yerda yaramaydi: u kunlik, ogohlantirish
  > esa obuna davrida bir marta).
  >
  > **Ko'rib chiqishlarda topilganlar.** Xavfsizlik review'i
  > zaiflik topmadi (havola oq ro'yxati `{var}` almashtirilgandan
  > keyin ham buzilmaydi — tekshiruv aynan shu yerda sinaldi),
  > lekin uning kuzatuvlari bo'yicha to'rtta sifat xatosi
  > tuzatildi: `render` prototip zanjirini ko'rardi
  > (`{constructor}` matnga funksiya kodini qo'yardi), `refId`
  > kitobsiz turlarda ham to'ldirilardi, uzun matn ustunga
  > sig'may `INSERT` ni yiqitar va bildirishnoma **jimgina
  > yo'qolardi**, shablondagi `CUSTOM` rasm manzili esa
  > tekshirilmasdi.
  >
  > Kod review'i yana to'rttasini topdi. (1) Obunani muddatidan
  > oldin uzaytirgan odamda **ikkita faol qator** qoladi
  > (`confirm` eskisini yopmaydi, yangisini ustiga qo'yadi) —
  > eskisiga qarab "obunangiz tugayapti" xabari kirishi yana
  > bir oy davom etadigan odamga ketardi. (2) `autoRenew = false`
  > filtri noto'g'ri edi: loyihada avtomatik uzaytirish ishi
  > umuman yo'q, lekin `confirm()` bayroqni `true` qiladi —
  > ya'ni filtr aynan **to'lov qilganlarni** ogohlantirishsiz
  > qoldirardi. (3) Kitob nomi va (4) tarif nomi shablon
  > tarjima qilinishidan oldin `uz` ga qotirilardi: ruscha
  > jumlaga o'zbekcha nom tushardi. Endi o'zgaruvchi ko'p tilli
  > bo'lishi mumkin va tarjima render paytida, qabul
  > qiluvchining tilida bajariladi.
  >
  > **Hali yo'q:** gamifikatsiya shablonlari (`LEVEL_UP`,
  > `BADGE`, `GIFT_READY`, `LEADERBOARD_WIN`,
  > `INVITE_QUALIFIED`) — ular §4.7 bo'yicha **faqat ilova
  > yopiq bo'lsa** yuborilishi kerak, bunday signal esa hozir
  > yo'q; ilovasiz yuborsak, foydalanuvchi ekranda bayramni
  > ko'rib turib ustiga push olardi. `REMINDER_GOAL` kunlik
  > maqsad eslatmasi uchun, mavjud `REMINDER` skaneri esa
  > "tashlab ketilgan kitob" haqida — boshqa trigger.
  > `NEW_BOOK`/`NEW_AUDIO_EDITION`/`APP_UPDATE` admin
  > harakatiga bog'langan, `BOOK_REQUEST_FULFILLED` — 8-bosqich.

### 8-bosqich — P2

- [x] Yil yakunini qayta hisoblash: `GET /admin/wrapped/status`,
      `POST /admin/wrapped/recompute` (§11)

  > Holat **bazada** (`wrapped_runs`, yil — birlamchi kalit):
  > panel tugmadan keyin uni so'rab turadi va jarayon qayta
  > ishga tushsa ham javob yo'qolmasligi kerak. BullMQ ishining
  > holati buni bermaydi — ish tugagach yo'qoladi.
  >
  > Qo'lda qayta hisoblash kechki `precompute` dan ikki narsada
  > farq qiladi: oyna yopiq bo'lsa ham ishlaydi (admin ataylab
  > so'ragan) va **mavjud** hisobotlarni ham yangilaydi — "qayta
  > hisoblash" aynan shu degani, aks holda eski keshlar joyida
  > qolardi. `jobId` yil bo'yicha: tugmani ikki marta bossa ham
  > navbatda bitta ish turadi.
  >
  > Xato holatda **saqlanadi** va panelga chiqadi: aks holda
  > admin tugmani bosib, hech narsa bo'lmaganini ko'rib turardi.
  > Hech hisoblanmagan yilda `200` va raqamlar `null` (404 emas).
  >
  > **Ko'rib chiqishlarda topilganlar.** Xavfsizlik review'i
  > zaiflik topmadi. Kod review ikkita **abadiy bloklash**
  > yo'lini ko'rsatdi: (1) `QUEUED` holatiga eskirish chegarasi
  > yo'q edi va (2) qator navbatga qo'yishdan **oldin**
  > yozilardi — Redis uzilsa `queue.add` xato berar, qator esa
  > `QUEUED` bo'lib qolar va o'sha yilni boshqa hech qachon
  > hisoblab bo'lmasdi. Ikkalasi tuzatildi (ikkala holatga ham
  > eskirish chegarasi, navbat xatosida `FAILED`).
  >
  > Yana: (3) `removeOnFail: 100` yiqilgan ishni o'sha `jobId`
  > bilan ushlab qolar va keyingi urinishlar jimgina hech narsa
  > qilmasdi; `catch` ichidagi yozuv ham xato tashlashi mumkin
  > edi. (4) Eskirish ish **boshlangan** vaqt bo'yicha
  > hisoblanardi — soatlab ketadigan haqiqiy yurish tashlandiq
  > deb belgilanardi; endi har partiyadan keyin "tirikman"
  > signali yoziladi. (5) Uzoq ish umumiy `social` navbatini
  > to'sardi (har 5 daqiqalik yetkazib berish skaneri, davr
  > yopish) — **alohida navbatga** ko'chirildi. (6) `status`
  > har 3 soniyada butun yillik agregatni hisoblardi, aynan
  > baza qayta hisoblashdan yuklangan paytda — endi keshlanadi.
  > (7) O'qilmaydigan `computed_users` ustuni olib tashlandi,
  > (8–10) izohlar joyiga qo'yildi va audit so'rov kontekstini
  > oladi.
  >
  > ~~Hali hal qilinmagan: har foydalanuvchi uchun `compute`
  > persentilni butun yil bo'yicha qaytadan hisoblaydi~~ —
  > **hal qilindi.** Maxraj (`PercentileScale`) partiyali yurish
  > boshida bir marta yuklanadi, keyin har foydalanuvchi uchun
  > xotirada ikkilik qidiruv bajariladi:
  > N ta to'liq agregatsiya o'rniga bitta. Bittalab chaqirilganda
  > (foydalanuvchi o'z yakunini so'raganda) eski SQL yo'li qoladi.
  >
  > Qo'shimcha foyda: bir yurish ichida maxraj o'zgarmaydi. Ilgari
  > soatlab ketadigan qayta hisoblashda birinchi va oxirgi
  > foydalanuvchi turli maxrajga tushib, bir xil daqiqa uchun turli
  > foiz olishi mumkin edi.
  >
  > Ikki yo'lning bir xil natija berishi jonli bazada tekshiriladi
  > (`wrapped.e2e.spec.ts`), test formula buzilganda yiqiladi.
  >
  > Ko'rib chiqishlarda topilgan uch nuqta: (1) shkala muzlatilgani
  > uchun undan **keyin** faollik qo'shgan foydalanuvchi maxrajda
  > yo'q bo'lib, foiz 101% chiqishi mumkin edi — yuqoridan 100% ga
  > qisiladi (eski SQL da bu bo'lmasdi, u o'z daqiqalarini ham
  > sanaydi). (2) Shkala umumiy bo'lgani uchun uning yiqilishi butun
  > yurishni `FAILED` qilardi — xatoda eski SQL yo'liga qaytiladi.
  > (3) Kechki `precompute` hisoblanmagan odam qolmaganda ham butun
  > yillik faollikni agregatsiya qilardi — shkala endi birinchi
  > partiya topilgandan **keyin** yuklanadi.

- [x] Kitob so'rovlari: `POST /book-requests`,
      `GET/PATCH /admin/book-requests`, `POST /:id/merge` (§5)

  > Har so'rov alohida qator, lekin operator **guruh** bilan
  > ishlaydi: bir kitobning o'nlab yozilishi bitta ish bo'lib
  > ko'rinishi kerak. Guruh kaliti normallashtirilgan matn va u
  > bazada **unique**.
  >
  > Kalit qidiruv normallashtirishidan **ataylab ajratilgan**:
  > u sozlamaga bog'liq (admin o'zgartira oladi), guruh kaliti
  > esa o'zgarsa mavjud guruhlar ikkiga bo'linib ketardi.
  >
  > **Shartnomadan chetlanish:** hujjat apostrofni "bitta
  > belgiga" keltirishni aytadi, biz uni butunlay olib
  > tashlaymiz. Kirillcha yozilishda apostrof umuman yo'q
  > (`шуълаcи` dagi `ъ` transliteratsiyada tushadi), ya'ni
  > bitta belgiga keltirish `shu'lasi` va `shulasi` ni baribir
  > ikki guruhga ajratardi — kalit aynan shuning oldini olish
  > uchun bor. Jonli bazada sinab ko'rildi.
  >
  > `requestCount` — **noyob foydalanuvchilar** soni va u har
  > safar jadvaldan qayta hisoblanadi, xotiradagi qiymatga bir
  > qo'shib emas: parallel ikki so'rov bir xil eski qiymatni
  > o'qib, bittasini yo'qotardi.
  >
  > **Ko'rib chiqishlarda topilganlar.** Xavfsizlik review'i
  > zaiflik topmadi (kalit faqat tinish belgilarini
  > tenglashtiradi, ya'ni foydalanuvchi begona guruhga kira
  > olmaydi; so'ragan odamning ismi/telefoni faqat adminka
  > yo'lida).
  >
  > Kod review: (1) xabar tarqatish admin so'rovi **ichida**
  > ketma-ket bajarilardi — mashhur guruhda minglab so'ragan
  > bo'lsa, so'rov minutlab ketar, proksi uzib qo'yar,
  > `notifiedAt` esa allaqachon yozilgani uchun qolganlar
  > xabarni **hech qachon** olmasdi. Endi alohida navbatda,
  > guruh bo'yicha bitta ish. (2) Shablonga so'raganning **xato
  > yozgan matni** kitob nomi sifatida uzatilardi va ko'p tilli
  > bo'lmagani uchun tarjima ham qilinmasdi — endi kitobning
  > o'zi. (3) Birlashtirishda **maqsad** guruh tekshirilmasdi:
  > chiqqan guruhga ko'chgan odamlar xabarni hech qachon
  > olmasdi. (4) `notifiedAt` oddiy tekshiruv bilan qo'yilardi —
  > ikkita parallel `PATCH` xabarni ikki marta yuborardi; endi
  > shartli yangilash. (5) Adminka qidiruvi faqat `query`
  > bo'yicha ishlardi, ya'ni kirillcha yozilishdan yaratilgan
  > guruhni lotincha qidiruv topmasdi — kalit aynan shu farqni
  > yo'q qilish uchun bor. (6) Transliteratsiya matnni
  > uzaytiradi (`ғ` → `g'`) va uzun kirill so'rovi ustunga
  > sig'may `500` berardi.
  >
  > Yo'l-yo'lakay: `bookId` ni har holatda tekshirish yaxshi
  > niyat bilan **regressiya** keltirgan edi — `PLANNED` aynan
  > tayyorlanayotgan (`DRAFT`) kitobni biriktirish uchun bor,
  > chop etilganini talab qilsak operator uni umuman ulay
  > olmasdi. Endi mavjudligi har doim, chop etilgani faqat
  > `PUBLISHED` da tekshiriladi.
  >
  > `PUBLISHED` — yakuniy holat va unga **birinchi** o'tishda
  > so'raganlarga bir marta xabar ketadi (`notifiedAt`).
  > Birlashtirishda manba guruhning kaliti asosiyga **alias**
  > bo'lib qoladi — aks holda o'sha yozilishdagi keyingi so'rov
  > yana yangi guruh yaratar va operator birlashtirishni
  > qayta-qayta takrorlardi.

- [x] Promokodlar: admin CRUD, ommaviy generatsiya, foydalanishlar,
      `POST /promo-codes/validate` (§7)

  > **Qamrov (foydalanuvchi qarori, 2026-10-29, (a) variant):** faqat
  > adminka va tekshirish. To'lov oqimiga (Payme) **ulanmaydi**, chunki
  > ilova v2 da promokod maydoni ko'rsatmaydi va `subscribe`
  > `promoCode` yubormaydi. Ulash sharti: ilova to'lovdan oldin
  > `subscribe` javobidagi chegirmali `amount` ni ko'rsatishi kerak —
  > aks holda foydalanuvchi bitta narxni ko'rib, Payme'da boshqasini
  > to'laydi. Shu sababli sovg'adagi `PROMO_CODE` mukofotlari ham
  > shungacha `isActive: false` turadi (allaqachon shunday).
  >
  > Shu qarorning natijasi: `promo_redemptions` **bo'sh turadi** va
  > `redemptionsCount` hamma yerda 0 — kutilgan holat, `GET
  > /admin/promo-codes/:id/redemptions` bo'sh ro'yxat qaytaradi.
  >
  > `redemptionsCount`/`totalDiscountAmount` **ustun sifatida
  > saqlanmaydi**, `PAID` yozuvlardan hisoblanadi: saqlanganda parallel
  > ikki to'lov bir xil eski qiymatni o'qib, bittasini yo'qotardi
  > (kitob so'rovlaridagi `requestCount` bilan aynan shu xato bo'lgan).
  > `maxPerUser` da `PENDING` ham band hisoblanadi — aks holda
  > foydalanuvchi bir vaqtda ikki buyurtma ochib limitni chetlab
  > o'tardi. Admin o'zgarishlari audit jurnaliga tushadi; ommaviy
  > generatsiya **bitta** yozuv qoldiradi (1000 kodga 1000 qator
  > yozilmasin).
  >
  > Ko'rib chiqishda topilgan nomuvofiqlik tuzatildi: umumiy limit
  > faqat `PAID` ni sanardi, `maxPerUser` esa `PAID + PENDING` ni.
  > To'lov oqimi ulanganda N kishi bir vaqtda buyurtma ochib
  > `maxRedemptions` dan oshib ketardi. Endi limit **band qilingan**
  > bo'yicha; adminka ko'rsatadigan `redemptionsCount` esa shartnoma
  > bo'yicha faqat `PAID` — ikkisi ataylab farq qiladi.
  >
  > Boshqa tuzatishlar: (1) `GeneratePromoCodesDto` `code` ni meros
  > qilib olgani uchun **hujjatdagi tana `400` bilan rad etilardi** —
  > endi `OmitType` bilan olib tashlangan; e2e test soxta `code`
  > yuborgani uchun buni yashirgan, shuning uchun DTO darajasida
  > alohida test yozildi. (2) `firstPurchaseOnly` sovg'a obunasini
  > ham to'lov deb hisoblardi, ya'ni sovg'a olgan odam birinchi
  > xarid promokodini yo'qotardi — `source: PAYMENT` bo'yicha
  > filtr qo'shildi (admin sovg'asi `amount` ga tarif narxini
  > yozadi, demak summa bo'yicha ajratib bo'lmaydi). (3) Ommaviy
  > generatsiya har kod uchun alohida `SELECT` qilib, 1000 kodda
  > tranzaksiyani 1000 so'rov davomida ochiq tutardi — nomzodlar
  > endi partiya bilan tekshiriladi. (4) `validate` ga aniq
  > `@Throttle` qo'yildi (loyihadagi naqsh — OTP, obunani tiklash).
  >
  > Qayd: shartnoma generatsiyada minimal uzunlik 4 ni ruxsat etadi
  > (32 belgilik alifboda ≈ 1 mln variant), `validate` esa mavjud
  > kodni mavjud bo'lmaganidan farqlaydi. Standart 8 qoldirilgan,
  > tezlikni global `ThrottlerGuard` cheklaydi — qisqa kod tanlash
  > admin qaroriga bog'liq.
- [ ] Statistika endpointlari — **shakli hal qilinmagan** (ADMIN_API §2.18,
      "keyingi bosqich, Tavsiya")
- [x] `regions` kaliti — kod + ko'p tilli nom (Qaror Q6)

  > **Qaror (foydalanuvchi, 2026-10-29):** kod sifatida
  > **ISO 3166-2:UZ**, jami 14 ta hudud. Panel va ilova **faqat
  > kodni** yuboradi; backend kodni ro'yxatga qarab tekshiradi
  > (noma'lum yoki ro'yxatdan chiqarilgan kod → `400`).
  >
  > **Snapshot qoidasi — ikki xil:** yetkazib berish yozuvida
  > (`shipping.regionName`) nom **saqlanadi**, chunki pochta
  > yorlig'i allaqachon chop etilgan bo'lishi mumkin; profil,
  > reyting qatori va g'olib yozuvida esa nom **saqlanmaydi** va
  > har javobda joriy ro'yxatdan olinadi — sozlamada imlo
  > tuzatilsa darhol ko'rinishi kerak.
  >
  > Qamrov: `regions` sozlama kaliti (`app-config.regions` ga
  > chiqadi, faqat faollari va `sortOrder` bo'yicha),
  > `shipping.regionCode` + `regionName`, `users.region_code` va
  > `PATCH /users/me { regionCode }`, javoblarda ikkalasi
  > (yetkazib berish, g'oliblar, reyting qatorlari, profil).
  >
  > **Shartnomadan chetlanish:** `shipping.region` (nom) va
  > `ClaimRewardDto.region` `regionCode` ga almashtirildi, eski
  > nom qabul qilinmaydi. Bu v2 funksiyasi (sovrinlar) va ilova
  > hali manzil formasini ko'rsatmaydi, shuning uchun chiqarilgan
  > v1 shartnomasiga tegmaydi; adminka esa allaqachon `regionCode`
  > yuboradi. Ilgari kodda **qattiq yozilgan 14 ta nom** bilan
  > solishtirilardi — admin ro'yxatni o'zgartirsa backend eski
  > nomlarni talab qilib turardi.
  >
  > Anonim reyting qatorida viloyat **ko'rsatilmaydi** (avatar
  > bilan bir qoida): hudud qo'pol, lekin o'rin bilan birga
  > shaxsni toraytiradi.
  >
  > Viloyat bo'yicha **filtrlanadigan** reyting (`REGION_*`
  > turlari) bu bandga kirmaydi — u alohida mahsulot qarori.
  > Shu bilan birga `rowSubtitle` ham viloyatni hali
  > ko'rsatmaydi: `REGION_STREAK`/`REGION_BOOKS` shablonlari
  > (`social.md` §4) `{region}` ni kutadi, lekin funksiyaga
  > viloyat uzatilmaydi — qator maydonlari (`regionCode`,
  > `regionName`) tayyor, qolgani shu ikki turni yoqish paytida
  > qo'shiladi.

## Ochiq qarorlar (mahsulot egasi)

| # | Savol | Hozirgi standart |
|---|---|---|
| 1 | 2026 yillik marafon / yillik reyting launchdan yoqiladimi? | Adminkadan boshqariladi — backend faqat flagni o'qiydi |
| 2 | Gold faol paytda Silver sotib olish | `409 DOWNGRADE_NOT_ALLOWED` (**adminkada maydon yo'q** — o'zgartirish kod talab qiladi) |
| 3 | 2-daraja avatarlari | Adminkadan boshqariladi |
| 4 | ~~Viloyatlar ro'yxati~~ | **Hal qilindi (2026-10-29):** kod (ISO 3166-2:UZ) + ko'p tilli nom, 14 ta hudud; `regions` kaliti yozildi |

## Infratuzilma

- [x] Staging muhiti — **ishga tushdi**: `https://<STAGING_DOMEN>`
      (2026-10-29). Prod bilan bitta serverda, lekin hech narsani
      bo'lishmaydi: `falaq_staging` bazasi, Redis `db 1`, o'z JWT
      kalitlari va o'z `CONTENT_MASTER_KEK` i, `NODE_ENV=development`
      (OTP demo + mock to'lov integratsiya uchun). Tuzilishi va
      yangilash tartibi — `docs/v2/STAGING_SETUP.md`.

  > R2 ham ulandi: `test` (ommaviy rasmlar) va `test-content` (maxfiy
  > kontent). Prod bucket'i **berilmadi** — stagingdagi admin
  > `replaceImage` orqali prod faylini o'chirib yuborishi mumkin edi.
  > Tekshirildi: rasm yuklanadi va ommaviy manzildan ochiladi, kontent
  > fayli esa o'sha manzildan `404` beradi.
  >
  > Yo'l-yo'lakay `REDIS_DB` qo'shildi: ikki muhit bitta Redis'da
  > turgani uchun keshlar va BullMQ navbatlari aralashib ketardi.
- [ ] GitHub PAT yangilash (hozirgisi 401 beradi, `v2` push qilinmagan)
- [ ] Admin yuklagan fayllarni alohida origin'dan berish (yoki CDN'da
      `Content-Security-Policy: default-src 'none'; sandbox`) — SVG tozalagichi
      ustiga ikkinchi qatlam himoya
