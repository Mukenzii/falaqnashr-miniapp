# v2 shartnoma hujjatlari

Mobil va admin jamoasidan kelgan paket (`falaq_v2_handoff.zip`, 2026-10-20),
o'zgartirilmagan holda. Backend kodi shu hujjatlarga havola qiladi — ular
repoda turgani uchun kod review va kelajakdagi ish ularni tekshira oladi.

**Integratsiyani boshlaysizmi — shu ikkisidan boshlang** (backend yozgan,
jonli stagingda tekshirilgan):

| Fayl | Kim uchun |
|---|---|
| [`STAGING_MOBILE.md`](STAGING_MOBILE.md) | Mobil jamoa: ulanish, OTP oqimi, javob shakli, nima tayyor va nima yo'q |
| [`STAGING_ADMIN.md`](STAGING_ADMIN.md) | Panel jamoasi: kirish, sozlamalar mexanizmi, promokodlar, viloyatlar |
| [`STAGING_SETUP.md`](STAGING_SETUP.md) | Operator: muhit qayerda turibdi, qanday yangilanadi, prodga tegmaslik qoidalari |
| [`PROD_MIGRATSIYA.md`](PROD_MIGRATSIYA.md) | Operator: prod v2 migratsiyasi — mashq qilingan runbook (qadamlar, o'lchangan vaqtlar, orqaga qaytarish) |
| [`SAVOLLAR.md`](SAVOLLAR.md) | **Qaror yozuvi** (yopildi 2026-11-05): nima so'ralgan, nima javob kelgan, qayerda bajarilgan + hali ochiq ishlar ro'yxati |
| [`MOBILGA_OZGARISHLAR.md`](MOBILGA_OZGARISHLAR.md) | **Mobil jamoaga:** 2026-11-05 dagi o'zgarishlar — yangi maydonlar, xulq o'zgarishlari, nima qilish kerak |
| [`ADMINKAGA_OZGARISHLAR.md`](ADMINKAGA_OZGARISHLAR.md) | **Admin panel jamoasiga:** yangi endpoint, server tekshiruvlari, sozlamalardagi yangi maydonlar |
| [`PAYME_SUBSCRIBE.md`](PAYME_SUBSCRIBE.md) | **Payme Subscribe API:** saqlangan karta, ilova ichida to'lov, avtomatik yangilash — arxitektura, endpointlar, env, sinov tartibi |

Pastdagilar — **shartnoma** (nima bo'lishi kerak); yuqoridagilar —
**hozirgi holat** (nima ishlayapti).

| Fayl | Nima uchun |
|---|---|
| `BACKEND_API.md` | **Asosiy.** Mobil API talablari: §3 sohalar, §4 gamification, §5 qarorlar, §6 P0/P1/P2 |
| `ADMIN_API.md` | Admin shartnomasi: §1.6 saqlash qoidalari, §1.7 audit, §1.8 yuklash, §2 28 kalit reyestri, §2.1 app-config proyeksiyasi, §4 tartib |
| `v2-api/*.md` | Har bo'limning maydon-darajasidagi tafsiloti (6 ta fayl) |
| `ADMIN_PANEL.md` | Admin ekranlari, standart qiymatlar, §3 to'liq `app-config` namunasi |
| `MOBILE_V2.md`, `ADMIN_V2.md` | Ilova va panelda nima qilingani; nimasi hali mock |
| `GAMIFICATION.md` | Mahsulot egasi uchun tushuntirish (texnik emas) |
| `PUSH-DUPLICATE-FIX.md` | Dublikat push: sabab va backend qiladigan ishlar (§5.1–5.5) |
| `QR-DEEPLINK-SPEC.md` | Deep link / Universal Links |

Ish rejasi — `docs/V2_ROADMAP.md`.
