# QR → ilovani ochish (Universal / App Links) — ilova jamoasi uchun spec

**Maqsad:** Sayt QR kodini skanerlaganda —
- **ilova o'rnatilgan** qurilmada → to'g'ridan-to'g'ri **ilova ochilsin** (uy ekrani);
- **o'rnatilmagan** bo'lsa → qurilmaga qarab **do'kon** (iOS App Store / Android Play).

**Universal havola:** `https://falaqnashr.uz/ochish`

> QR aynan shu URL'ni kodlaydi. URL barqaror — chop etilgan QR keyin ham
> o'zgarmaydi. "Ilova ochish" xatti-harakati faqat quyidagi sozlamalar
> (ilova + AASA) chiqarilganda faollashadi; undan oldin QR xavfsiz ravishda
> do'konga yo'naltiradi.

---

## Sayt tomoni (bajarilgan / tayyor)

- **`/ochish` sahifasi** — jonli. Ilova ushlab qolmasa, `user-agent` bo'yicha
  do'konga yo'naltiradi (iOS→App Store, Android→Play, desktop→ikkala badge).
- **Android `assetlinks.json`** — o'zgarish **kerak emas**: allaqachon
  `delegate_permission/common.handle_all_urls` (barcha yo'llarni ilovaga
  bog'lashga ruxsat berilgan). Qaysi yo'l ochilishini ilova manifesti hal qiladi.
- **iOS `apple-app-site-association`** — `/ochish` qo'shilishi kerak. Sayt buni
  **ilova yangi build'i bilan BIR VAQTDA** chiqaradi (avvalroq chiqsa iOS'da
  buzuq holat bo'ladi). Qo'llaniladigan aniq diff:

  ```jsonc
  {
    "applinks": {
      "details": [
        {
          "appIDs": ["96TT9SY4TH.com.devline.falaqNashr"],
          "components": [
            { "/": "/book/*" },
            { "/": "/ochish" },        // ← YANGI (ilova build'i bilan sinxron)
            { "/": "*", "exclude": true }
          ]
        }
      ]
    }
  }
  ```

---

## Ilova tomoni (sizdan kerak — yangi build)

### iOS
1. `com.devline.falaqNashr` uchun **Associated Domains** allaqachon
   `applinks:falaqnashr.uz` (`/book/*` uchun) yoqilgan — bu domen `/ochish`ni
   ham qamrab oladi, qo'shimcha entitlement shart emas.
2. Ilova `https://falaqnashr.uz/ochish` universal havolasini qabul qilganda
   (`NSUserActivity` / Flutter deep-link handler) — **uy ekranini** ochsin
   (maxsus ekran shart emas). Noma'lum havola holatida ham xavfsiz default kerak.

### Android
1. Ilova manifestidagi App Links `<intent-filter>` (`autoVerify="true"`,
   `host="falaqnashr.uz"`) yo'l ro'yxatiga `/ochish` qo'shilsin — masalan:
   ```xml
   <data android:scheme="https" android:host="falaqnashr.uz" android:path="/ochish" />
   ```
   (mavjud `/book` filtri yonida). `assetlinks.json` tayyor, sayt tomonida
   qo'shimcha ish yo'q.
2. `/ochish` bo'yicha ochilganda — **uy ekrani**.

---

## Chiqarish tartibi (muhim)

1. Ilova jamoasi `/ochish` handler'i bilan yangi build tayyorlaydi (iOS + Android).
2. Sayt AASA diff'ini (`/ochish` qatori) deploy qiladi — **ilova do'konlarga
   chiqishi bilan bir vaqtda**.
3. Tekshiruv: qurilmada ilova bor holatda QR → ilova ochiladi; ilova o'chirib
   qo'yilganda QR → do'kon.

## Cheklov (ma'lumot uchun)
- Ba'zi QR-skaner ilovalari havolani ichki webview'da ochadi — bu holda
  universal link ba'zan ilovani chetlab o'tib, do'konga tushadi. **iOS Camera**
  va Android standart kamerasi to'g'ri ishlaydi.
- iPad UA ba'zan "Macintosh" ko'rinadi — bunday noaniq holatda sahifa ikkala
  badge'ni ko'rsatadi (do'konga majburlamaydi).

---

*Aloqador: sayt `.well-known` sozlamalari `/book/*` ulashish uchun allaqachon
jonli (Universal/App Links). Bu spec o'sha mexanizmga `/ochish` launch yo'lini
qo'shadi.*
