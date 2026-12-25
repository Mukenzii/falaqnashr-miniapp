# SMS (Eskiz.uz) — nosozlikni qanday bilamiz

Telefon OTP yagona kirish usuli, SMS esa yagona provayder orqali ketadi:
**Eskiz.uz**. Shuning uchun Eskizdagi nosozlik to'g'ridan-to'g'ri
"foydalanuvchi tizimga kira olmadi" degani.

## 1. Nega nosozlik jimgina ketadi

`POST /auth/request-otp` SMS'ni **navbatga qo'yadi** va darhol muvaffaqiyat
qaytaradi (`auth.service.ts`, `requestOtp`):

```
requestOtp → BullMQ `sms` navbati (attempts: 4, backoff 20s → 40s → 80s)
           → SmsProcessor → EskizSmsService.send → Eskiz API
```

Navbatdagi ish yiqilsa ilovaga **hech narsa aytilmaydi** — foydalanuvchi
xato ko'rmaydi, shunchaki kod kelmaydi. Bu ataylab: SMS yuborishni so'rov
ichida kutib turish javobni sekinlashtiradi va provayder sekinlashsa
butun kirishni bloklaydi.

Natijada nosozlikni **faqat server tomonidan** bilish mumkin. Shuning
uchun ikki darajali nazorat bor: nosozlik ogohlantirishi (§2) va qoldiq
ogohlantirishi (§3).

## 2. Nosozlik ogohlantirishi (`sms-failed`)

`SmsProcessor.onFailed` barcha 4 urinish tugagach Telegramga xabar
yuboradi. Xabarda **provayderning o'z sababi** turadi:

```
📵 SMS yuborilmadi
Provayder: Eskiz
Raqam: +998901234567
Urinish: 4/4 — hammasi muvaffaqiyatsiz
Sabab: `Please, fill the balance`
```

Sabab `SmsSendError.reason` dan keladi. `message` esa i18n kaliti
(`auth.sms_send_failed`) bo'lib qoladi — xato HTTP qatlamiga chiqsa
foydalanuvchi o'z tilida xabar oladi, provayderning ingliz tilidagi
matnini ko'rmaydi.

Sabab Telegramga **kod-span** ichida ketadi: provayder matnidagi `_` yoki
`*` xabarni yiqitmaydi (`parse_mode: Markdown` buzilsa Telegram `400`
qaytarib, ogohlantirish jimgina yo'qolardi).

Sababda **to'rt va undan ko'p raqamli ketma-ketlik maskalanadi** (`****`)
va satr 200 belgiga kesiladi. Maskalash sababi: biz Eskizga yuboradigan
matnda OTP kodi bor, provayder validatsiya xatosida o'sha matnni qaytarsa
kod telefon raqami bilan bitta xabarda guruhga tushardi — hisobga kirish
uchun yetarli juftlik. Logda to'liq matn qoladi.

`TelegramAlertService` bir xil kalitni 15 daqiqada bir marta yuboradi —
uzoq nosozlikda guruh xabarga to'lib ketmaydi.

### Amalda uchragan sabablar

| Sabab | Nima qilish kerak |
|---|---|
| `Please, fill the balance` | Hisobni to'ldirish (my.eskiz.uz) — §3 ga qarang |
| `SMSC not found` | Operator yo'nalishi yopiq; Eskiz qo'llab-quvvatlashiga yozish |
| `perfectum: Not allowed` | Shablon/jo'natuvchi nomi ruxsat etilmagan |
| Shablon moderatsiyadan o'tmagan | SMS matnini Eskiz kabinetida moderatsiyaga berish |

## 3. Qoldiq ogohlantirishi (`sms-balance-low`)

`SmsBalanceService` har kuni **08:00 va 20:00** (Toshkent) Eskizdan
qoldiqni o'qiydi (`GET /user/get-limit`) va `ESKIZ_MIN_BALANCE` dan
oshmasa Telegramga xabar beradi. Takrorlanuvchi ish `AuthModule`
`onModuleInit` da `upsertJobScheduler` bilan ro'yxatga olinadi
(idempotent — deploy ishni ikkilantirmaydi).

```
ESKIZ_MIN_BALANCE=200   # shu qiymat yoki undan past bo'lsa ogohlantiradi
```

Nazoratchining **o'zi** yiqilsa ham xabar keladi (`sms-balance-check-failed`,
⚠️ *SMS qoldig'i tekshirilmadi*). Bu muhim: Eskiz `/user/get-limit` ni yopib
qo'yib, yuborishni ishlatib turgan holatda qoldiq qo'riqchisi jimgina o'lib
qolardi — ya'ni aynan shu hujjat tasvirlagan nosozlik turi qaytarilardi.
Ish 2 marta uriniladi, orasida 1 daqiqa tanaffus bilan.

## 3.1. So'rov chegarasi (timeout)

Eskizga ketadigan uchta so'rov ham (`/auth/login`, `/message/sms/send`,
`/user/get-limit`) **15 soniyada** uziladi: `fetch` sukut bo'yicha ~300
soniya kutadi, ya'ni ulanishni "ushlab" turgan provayder OTP kodini
`OTP_TTL` (300s) tugagandan keyin yuborilishiga olib kelardi.

Timeout bitta **so'rovni** chegaralaydi, bitta **ishni** emas (eng yomon
holatda `login` + `send`, `401` da yana ikkisi ≈ 60s). Shuning uchun
worker `concurrency: 5` bilan ishlaydi — aks holda sekinlashgan provayder
paytida navbatdagi o'ninchi foydalanuvchi kodni umuman olmasdi.

## 4. Nega bu qo'shildi

Balans tugashi tufayli OTP SMS'lari ikki marta jimgina yiqilgan:

- **2026-09-10 … 09-14** — besh kun davomida 1640 ta nosozlik;
- **2026-11-16**, soat 14:00 dan — 14 raqam, kechqurun hisob to'ldirilgach
  tiklandi.

Ikkala holatda ham Telegram ogohlantirishi ketgan, lekin sabab o'rnida
`auth.sms_send_failed` yozilgan — haqiqiy sabab faqat
`pm2 logs falaq-api --err` da ko'rinardi. §2 shuni, §3 esa nosozlikni
**yuz berishidan oldin** bilishni ta'minlaydi.

## 5. Qo'lda tekshirish

```bash
# Prod serverda, .env dagi creds bilan (token keshdan olinmaydi — yangi login)
TOKEN=$(curl -s -X POST https://notify.eskiz.uz/api/auth/login \
  -d "email=$ESKIZ_EMAIL" -d "password=$ESKIZ_PASSWORD" | jq -r .data.token)
curl -s https://notify.eskiz.uz/api/user/get-limit -H "Authorization: Bearer $TOKEN"
# → {"data":{"balance":30},"status":"success"}
```

Loglardan sabablarni ajratish:

```bash
pm2 logs falaq-api --err --lines 5000 --nostream | grep -o 'SMS yuborilmadi.*' | sort | uniq -c | sort -rn
```
