# Kitobni ulashish (share) va deep link — to'liq qo'llanma

Bu hujjat uch tomonga mo'ljallangan: **ilova** (bajarildi), **backend**,
**sayt**. Har bir bo'lim mustaqil — o'z qismini ajratib berish mumkin.

---

## 0. Maqsad

Foydalanuvchi ilovadan kitobni ulashadi. Havolani olgan odam bosganda:

| Havolani bosgan odamda | Nima bo'lishi kerak |
|---|---|
| Falaq Nashr ilovasi **bor** | Sayt ochilmaydi — **ilova ochiladi va o'sha kitob sahifasi ko'rinadi** |
| Ilova **yo'q** | Brauzerda `falaqnashr.uz/book/<id>` sahifasi ochiladi (u yerda do'kon tugmalari bor) |

Ulashiladigan havola formati:

```
https://falaqnashr.uz/book/<BOOK_ID>
```

Misol: `https://falaqnashr.uz/book/19eebbd4-6902-4474-b506-e2f05dec65d9`

Bu Android'da **App Links**, iOS'da **Universal Links** deb ataladi. Ishlashi
uchun **uchala tomon** ham to'g'ri bo'lishi shart: ilova (bajarildi), sayt
(2 ta fayl + sahifa), backend (API — allaqachon tayyor).

---

## 1. Ilovada nima qilindi

Bu bo'lim ma'lumot uchun — kod allaqachon yozilgan va qurilmada sinaldi.

| Fayl | O'zgarish |
|---|---|
| `android/app/src/main/AndroidManifest.xml` | `autoVerify="true"` intent-filter: `https://falaqnashr.uz/book/*` (va `www.`). Qo'shimcha `flutter_deeplinking_enabled` meta-data |
| `ios/Runner/Runner.entitlements` | `com.apple.developer.associated-domains` → `applinks:falaqnashr.uz` |
| `ios/Runner/Info.plist` | `FlutterDeepLinkingEnabled = true` |
| `lib/core/router/app_router.dart` | `/book/:id` marshruti |
| `lib/core/router/pending_deep_link.dart` | Kutayotgan havola id'si (yangi fayl) |
| `lib/application.dart` | Kirib kelgan havolani ushlash va kitobni ochish |
| `lib/core/constants/share_links.dart` | Ulashish havolasini yasaydi (yangi fayl) |

**Ulashish matni** (kitob sahifasi, o'qish va tinglash ekranlarida):

```
«Tobe'inlardan maktublar» — Adham Sharqoviy. Falaq Nashr
https://falaqnashr.uz/book/19eebbd4-6902-4474-b506-e2f05dec65d9
```

**Marshrutlash mantig'i:** `/book/:id` marshruti sahifa chizmaydi — id'ni
eslab qolib, asosiy ekranga yo'naltiradi, kitob sahifasi esa uning **ustiga
push** qilinadi. Sababi: aks holda "orqaga" bosilganda qaytadigan sahifa
qolmaydi. Shu sxema ikkala holatda ham bir xil ishlaydi (ilova yopiq bo'lsa
ham, fonda ochiq bo'lsa ham).

**Ilova tomonida qolgan yagona qadam** (Apple hisobiga kirish huquqi bor
odam bajaradi): Apple Developer portalda App ID `com.devline.falaqNashr`
uchun **Associated Domains** imkoniyatini yoqish va provisioning profilni
qayta yaratish. Busiz iOS'da Universal Links ishlamaydi.

---

## 2. Backend uchun vazifa

### Holat: minimum uchun hech narsa qilish shart emas

Tekshirildi (2026-08-06):

| Tekshiruv | Natija |
|---|---|
| `GET /api/v1/books/:id` — avtorizatsiyasiz | ✅ HTTP 200 |
| Mavjud bo'lmagan id | ✅ HTTP 404 |
| `coverUrl` | ✅ to'liq `https://` havola (og:image uchun yaroqli) |
| `title`, `description`, `authors` | ✅ uch tilda (`uz`, `ru`, `en`) |

Sayt shu endpoint bilan `/book/<id>` sahifasini to'liq chiza oladi.

### Buzib qo'ymaslik kerak bo'lgan narsalar

1. `GET /api/v1/books/:id` **avtorizatsiyasiz ochiq qolsin**. Sayt sahifasi
   tizimga kirmagan odamga ham ko'rinishi kerak; ijtimoiy tarmoq botlari ham
   (Telegram, WhatsApp) tokensiz kiradi.
2. Mavjud bo'lmagan id uchun **404** qaytaversin (sayt "topilmadi" sahifasini
   ko'rsatadi).
3. Kitob `id` formati o'zgarsa (masalan UUID → boshqa narsa) — mobil jamoaga
   aytilsin, ulashilgan eski havolalar ishlamay qoladi.

### Ixtiyoriy yaxshilanish: `slug`

Hozirgi havola: `/book/19eebbd4-6902-4474-b506-e2f05dec65d9` — ishlaydi, lekin
uzun. Chiroyli variant: `/book/odam-bolish-qiyin`.

Buning uchun:

1. `books` jadvaliga `slug` maydoni (unique, sarlavhadan generatsiya:
   kichik harf, bo'shliq → `-`, lotin harflari).
2. `GET /api/v1/books/:idOrSlug` — id ham, slug ham qabul qilinsin
   (mavjud endpoint kengaytiriladi, yangisi shart emas).
3. Javobga `slug` maydoni qo'shilsin — ilova ulashish havolasini o'shandan
   yasaydi.
4. Eski UUID havolalar **ishlashda davom etsin** (allaqachon ulashilgan).

Bu bajarilsa mobil tomonda bir qatorlik o'zgarish kifoya.

---

## 3. Sayt uchun vazifa (falaqnashr.uz)

Asosiy ish shu yerda: **A** va **B** bajarilmaguncha havola ilovada ochilmaydi.

### A. Ikkita faylni joylashtirish

**1) `https://falaqnashr.uz/.well-known/assetlinks.json`** — Android uchun.
Mazmuni shu papkadagi [`assetlinks.json`](assetlinks.json) faylida.

**2) `https://falaqnashr.uz/.well-known/apple-app-site-association`** — iOS
uchun. Mazmuni shu papkadagi
[`apple-app-site-association`](apple-app-site-association) faylida.
**Fayl nomida kengaytma yo'q** (`.json` qo'shilmasin).

Majburiy shartlar — bittasi buzilsa butun tizim ishlamaydi:

- HTTPS va javob kodi **200**
- `Content-Type: application/json` — **ikkalasi uchun ham**. AASA faylida
  kengaytma yo'q, shuning uchun server sarlavhani o'zi to'g'ri bermaydi,
  qo'lda sozlash kerak
- **Redirect umuman bo'lmasin**: `http→https`, `www→non-www`, til prefiksi
  (`/uz/...`) — hech qanaqasi. Apple redirect'ni qabul qilmaydi
- Avtorizatsiya, Cloudflare "challenge/Under attack", bot himoyasi bu ikki
  yo'lni to'smasin
- `www.falaqnashr.uz` ham ishlatilsa — u ham aynan shu fayllarni bersin

**Next.js:** fayllar `public/.well-known/` ichiga qo'yiladi. AASA uchun
`next.config.js` da sarlavha qo'shiladi:

```js
async headers() {
  return [{
    source: '/.well-known/apple-app-site-association',
    headers: [{ key: 'Content-Type', value: 'application/json' }],
  }];
}
```

**nginx:**

```nginx
location = /.well-known/apple-app-site-association {
    default_type application/json;
}
```

### B. `/book/<id>` sahifasi

Bu sahifa — ilovasi yo'q odam uchun zaxira. Talablar:

1. `https://falaqnashr.uz/book/<BOOK_ID>` → **200**, **redirectsiz**
   (til prefiksiga yo'naltirilmasin)
2. Ma'lumot: `GET https://api.falaqnashr.uz/api/v1/books/<BOOK_ID>`
   (sarlavhaga `x-lang: uz|ru|en` berilsa, matnlar shu tilda keladi)
3. Sahifada: muqova (`coverUrl`), sarlavha, muallif, tavsif va **App Store /
   Play Market tugmalari**
4. Kitob topilmasa (API 404) — chiroyli "topilmadi" sahifasi
5. Meta teglar — havola Telegram/WhatsApp'da muqova bilan ko'rinishi uchun:

```html
<meta property="og:title"       content="<sarlavha> — <muallif>" />
<meta property="og:description" content="<tavsif>" />
<meta property="og:image"       content="<coverUrl>" />
<meta property="og:url"         content="https://falaqnashr.uz/book/<id>" />
<meta property="og:type"        content="book" />
```

### C. Ko'p uchraydigan xatolar

| Xato | Oqibat |
|---|---|
| AASA faylini `.json` kengaytma bilan qo'yish | iOS faylni topmaydi |
| `Content-Type: text/plain` yoki `text/html` | iOS faylni rad etadi |
| `/.well-known/...` ni `/uz/.well-known/...` ga redirect qilish | Ikkala platforma ham ishlamaydi |
| Cloudflare bot himoyasi yoqiq | Google/Apple serverlari faylni o'qiy olmaydi |
| `/book/<id>` sahifasi 301 bilan boshqa manzilga o'tadi | Universal Link uzuladi |

---

## 4. Tekshirish

### Sayt tomoni

```bash
# Android — Google tekshiruvchisi xatosiz javob bersin
curl "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://falaqnashr.uz&relation=delegate_permission/common.handle_all_urls"

# iOS — content-type application/json, kod 200, redirect yo'q
curl -I https://falaqnashr.uz/.well-known/apple-app-site-association

# Sahifaning o'zi 200 qaytarsin (redirectsiz)
curl -I https://falaqnashr.uz/book/19eebbd4-6902-4474-b506-e2f05dec65d9
```

### Android qurilmada

```bash
# Tekshiruvni qayta yurgizish va holatni ko'rish
adb shell pm verify-app-links --re-verify com.devline.falaq_nashr
adb shell pm get-app-links com.devline.falaq_nashr
# Kutilgan natija: falaqnashr.uz: verified

# Marshrutni sinash (tekshiruvsiz ham ishlaydi — paket majburan ko'rsatiladi)
adb shell am start -a android.intent.action.VIEW \
  -d "https://falaqnashr.uz/book/<BOOK_ID>" com.devline.falaq_nashr
```

### Uchidan-uchiga (qo'lda)

1. Ilovadan kitobni ulashing → Telegram'ga o'zingizga yuboring
2. **Ilova o'rnatilgan** telefonda havolani bosing → ilova ochilib, kitob
   sahifasi ko'rinishi kerak; "orqaga" bosilganda asosiy ekranga qaytsin
3. **Ilova o'chirilgan** telefonda bosing → sayt ochilsin
4. iOS'da sinash: havolani **Notes** ilovasiga yozib, ustiga bosing.
   Safari manzil qatoriga qo'lda yozish Universal Link'ni ishga tushirmaydi

---

## 5. Identifikatorlar (ma'lumotnoma)

| Nima | Qiymat |
|---|---|
| Android paket | `com.devline.falaq_nashr` |
| iOS bundle id | `com.devline.falaqNashr` |
| Apple Team ID | `96TT9SY4TH` |
| iOS appID (AASA uchun) | `96TT9SY4TH.com.devline.falaqNashr` |
| Havola yo'li | `/book/*` |
| Kitob API | `GET https://api.falaqnashr.uz/api/v1/books/:id` |

`assetlinks.json` dagi 4 ta SHA-256: Firebase loyihasida ro'yxatdan o'tgan
3 ta sertifikat + ishlab chiqish (debug) kaliti. Qaysi biri Play signing
kaliti ekani Play Console → **Test and release → Setup → App integrity →
App signing** da ko'rinadi. Relizdan keyin debug izini (`C7:0F:...`) olib
tashlash mumkin, lekin zarur emas.
