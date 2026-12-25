# Falaq v2 — savollar va javoblar (yopildi 2026-11-05)

> **Holat: hamma savol javob oldi.** Bu fayl endi **qaror yozuvi**:
> nima so'ralgan, nima javob kelgan va qayerda bajarilgan.
>
> Jamoalarga yuborish uchun bu fayl **emas**, quyidagilar:
> - mobil jamoaga → [`MOBILGA_OZGARISHLAR.md`](MOBILGA_OZGARISHLAR.md)
> - admin panel jamoasiga → [`ADMINKAGA_OZGARISHLAR.md`](ADMINKAGA_OZGARISHLAR.md)
>
> Savollar 2026-11-05 da berildi, javoblar o'sha kuni keldi
> (`FALAQ_BACKEND_2026-11-05.md`, I qism) va shu kuni bajarildi.

---

## A bo'lim — nashriyot rahbariyati qarorlari

| Savol | Qaror | Bajarildi |
|---|---|---|
| **A1.** 2026 marafoni yoqilsinmi? | **Mini-marafon:** yoqilgan, lekin maqsad **4 kitob**; "ortda/oldinda" hisobi **launch kunidan** (yoki ro'yxatdan o'tgan kundan — qaysi biri keyin bo'lsa). Hech kim "19 ta ortda" ni ko'rmasligi kerak. | `yearlyChallenge.targetsByYear` va `startDate`; `yearlyProgress()` oyna ichida hisoblaydi. Migratsiya `1797600000000`. Jonli: `targetBooks: 4`, `expectedByToday: 0`. |
| **A1.** "Yil kitobxoni 2026"? | **O'chirildi**, 2027-yil 1-yanvardan yoqiladi. 2027 maqsadi — 24. | `leaderboards` dagi ikki `YEAR` turi `isEnabled: false` → `app-config...tabs[].periods` dan `year` tushdi. 2027 maqsadi o'zi 24 ga qaytadi (`targetsByYear` da 2027 yo'q). |
| **A2.** v1 da o'qilganlar sanalsinmi? | **Ha** — shu yil ichida tugatilganlar, eski ilovadagilar bilan. Yong'oq, nishon va seriya orqaga qarab **berilmaydi**. | `booksFinishedBeforeLaunch()` — faqat `startDate` dan oldingi `finishedAt`, ledgerda sanalgani takrorlanmaydi. `MARATHONER` faqat tekshirilgan yozuvlarni sanaydi. |
| **Qo'shimcha.** "Yil yakuni" (Wrapped) 2026 da bo'ladimi? | **Ha, sovrinsiz.** Kitoblar soni marafon bilan bir xil qoidada. Ma'lumoti yetmagan karta javobda kelmasin. | Wrapped kitob soniga eski o'qishlar qo'shildi; `cards[]` endi faqat ma'lumoti bor kartalarni qaytaradi. |

## B bo'lim — mobil jamoa javoblari

| Savol | Javob | Natija |
|---|---|---|
| **B1.** To'lovda `celebrations` uchun yangi hodisa turi kerakmi? | **Kerak emas** — ilovada obuna muvaffaqiyati ekrani bor, `acornsAwarded` yetarli. | `CelebrationType.SUBSCRIPTION_PURCHASED` **qilinmadi** (ikki bayram ustma-ust chiqmasin). `acornsAwarded` ishlaydi. |
| **B2.** `goal.sheetTitle/sheetSubtitle` serverga chiqarilsinmi? | **Kerak emas** — matn ilovada to'rt tilda. | Qilinmadi. |
| **B3.** `/activity/sessions/end` da `chapterTitle` kerakmi? | **Kerak emas** — bunday ekran yo'q. | Qilinmadi. |
| **B4.** Qidiruvdagi `ranges` cheklovi | Tasdiqlandi + **so'rov:** `ranges` faqat so'ralgan tildagi sarlavhada topilganda yuborilsin. | Bajarildi: boshqa tilda topilsa `field: TITLE` qoladi, `ranges: []`. Belgilar xaritasi kerak bo'lmadi. |
| **B5.2.** Rad etilgan sharh egasiga qanday keladi? Sabab ko'rsatilsinmi? | Bu **bizdan savol** edi. | **Javob:** sharh egasining ro'yxatida `status: REJECTED` bilan **qoladi** (shunday qurilgan edi), sababi esa `moderationReason` maydonida qaytadi. Admin maydoni tavsifiga "foydalanuvchiga ko'rinadi" deb yozildi. |

**B5 jonli sinov natijalari** (mobil jamoa, stagingda): AUDIO
`percent` boblardan qayta hisoblanadi ✅, PRE moderatsiya ✅.

## C bo'lim — qabul qilingan qarorlar

| Qaror | Holat |
|---|---|
| Prodda OTP 5 xona | Bajarildi; productionda Joi boshqa qiymatni qabul qilmaydi. |
| Sharh moderatsiyasi — PRE | Bajarildi; mavjud 398 prod sharhi yo'qolmaydi. |
| Obuna narxlari admin paneldan | Bajarildi. |
| Obuna xaridiga 100 yong'oq | Bajarildi; son `earnRules` dan, javobda `acornsAwarded`. |
| Do'stlar reytingida hamma do'st | Bajarildi (#29.2). |

## C2 bo'lim — admin panelga: shablon o'zgaruvchilari

Panel ishlab chiquvchisi ikki nomuvofiqlik topdi — **ikkisida ham
haqli**, staging to'g'ri, hujjat eskirgan edi.

| Kod | Server to'ldiradigan o'zgaruvchilar |
|---|---|
| `REMINDER_GOAL` | `{left}`, `{goalMinutes}`, `{minutesToday}` — har doim; `{bookTitle}`, `{chapter}`, `{bookId}` — tugatilmagan kitob bo'lsa |
| `GIFT_READY` | `{title}` |
| `NEW_BOOK`, `NEW_AUDIO_EDITION` | `{bookTitle}`, `{bookId}` |
| Hamma avtomatik shablon | `{name}` |

`{title}` — **`GIFT_READY` ning** o'zgaruvchisi; kitob uchun
`{bookTitle}`. `ADMIN_UPDATES §1.5` dagi `{title}` xato.
`REMINDER_GOAL` dagi hujjat namunasi esa eski standart matn edi
(u kitobga tayanardi va eslatma kitobi yo'q odamda qavslari bilan
qolib ketardi) — hujjat tuzatildi.

**Kutilmagan topilma:** `NEW_BOOK` shablonini kod **hech qachon
yubormagan**. E'lon `POST /admin/notifications/send` orqali ketadi
va u matnni o'rniga qo'ymasdan yetkazardi — ya'ni admin
`{bookTitle}` yozsa, foydalanuvchilar aynan qavslarni ko'rardi.
Tuzatildi: kitob biriktirilgan bo'lsa server to'ldiradi.

Panel uchun to'liq qo'llanma —
[`ADMINKAGA_OZGARISHLAR.md`](ADMINKAGA_OZGARISHLAR.md).

---

## D bo'lim — 2026-11-05 (kech): avtomatik yangilash

| Savol | Qaror | Bajarildi |
|---|---|---|
| Payme Subscribe API integratsiya qilinsinmi? | **Ha** — ilova ichida karta bilan to'lash **va** har oy avtomatik pul yechish. | Uch bosqich: karta seyfi, ilova ichida to'lov, kunlik yangilash skaneri. |
| Karta raqami (PAN) qaysi yo'ldan o'tsin? | **Ilova → Payme to'g'ridan.** `cards.create`/`verify` uchun `X-Auth` da faqat kassa id'si kerak. | PAN bizning serverga hech qachon tushmaydi; backend faqat tasdiqlangan tokenni oladi va uni `cards.check` bilan **qayta tekshiradi**. |
| **Q12 nima bo'ladi?** | **Bekor qilindi.** "Avto-yangilash v2 da yo'q" degan qaror o'rnini "bor" oldi. | `supportsAutoRenew: true`, `GET /subscriptions/me` da `autoRenew`, uchta yangi shablon. Hujjatlar tuzatildi (BACKEND_API §3.30–§3.32, ADMIN_PANEL §2.26a, commerce §3). |

**Payme'dan so'raladigan ikki narsa** (kod ularsiz ham yozilgan, jonli
sinovda kerak):

1. Kassada Subscribe API yoqilganmi va uning **kalit-paroli**
   (hujjat: kalitni texnik qo'llab-quvvatlashdan so'rash kerak).
   Berilmasa `PAYME_KEY` ishlatiladi.
2. `receipts.pay` bizning Merchant API webhookimizni ham chaqiradimi —
   **hujjatda yozilmagan**. Kod ikki yo'l ham bitta buyurtmani ikki
   marta faollashtirmasligi uchun idempotent, lekin tasdiq kerak.

## Hali ochiq — kimdan nima kutiladi

| Ish | Kim | Izoh |
|---|---|---|
| **`yearlyChallenge.startDate`** ga launch kunini yozish | operator / admin | Usiz reja ishlamaydi (kutilgan har doim 0) va eski o'qishlar sanalmaydi. Hech narsa buzilmaydi. `PROD_MIGRATSIYA.md` 4b qadami. |
| **Stagingdagi ikki demo sharhni tasdiqlash** | admin | PRE ga o'tgandan keyin katalogda baho `0.00`. Tasdiqlansa qaytadi — mobil jamoa shu bilan moderatsiya oqimini sinaydi. |
| **Prod v2 migratsiya sanasi** | rahbariyat + backend | Reja tayyor va mashq qilingan: [`PROD_MIGRATSIYA.md`](PROD_MIGRATSIYA.md) (downtime ~1 daqiqa). |
| **2027-yil 1-yanvar:** yillik reytingni yoqish | admin | `leaderboards` dagi ikki `YEAR` turini `isEnabled: true`. Marafon maqsadi o'zi 24 ga qaytadi. |
| **Ru/en kontent tarjimalari** (#24) | kontent jamoasi | Kitob, tarif, nishon, sovrin nomlari. Server to'rt tilni qabul qiladi. |
| **`assetlinks.json` / AASA** (#25) | veb-sayt | `falaqnashr.uz` da `/i/*` yo'li. |
| **`/sync-map` ma'lumoti** | kontent jamoasi | Audio↔matn nuqtalari hozir bo'sh. |
| **Bepul namunalar** | kontent jamoasi | Prodda yuklanmagan → `hasPreview: false`. Server tarafi tayyor. |
| **Payme Subscribe API kaliti** | backend + Payme | Yuqoridagi 1-savol. Kalitsiz karta to'lovlari 503 beradi, checkout yo'li ishlaydi. |
| **`PAYME_CARD_KEK` kaliti** | operator | `openssl rand -base64 32`. Prod va stagingda **boshqa-boshqa**. Kalit almashtirilsa saqlangan kartalar ochilmaydi va avtomatik yangilash to'xtaydi. |
| **GitHub tokeni** | backend | Eski token bekor qilinadi (chatda ochiq qolgan). |
