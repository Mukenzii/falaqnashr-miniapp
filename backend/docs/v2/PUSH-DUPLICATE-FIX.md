# Dublikat push bildirishnomalari — tahlil va yechim

**Sana:** 2026-09-09
**Holat:** Ilova tomoni bajarildi va Android'da tekshirildi (iOS build Mac'da
tasdiqlanishi kerak) · Backendning hozirgi xatti-harakati API orqali tekshirildi
(§4) · Backend tuzatishlari kutilmoqda (§5)

---

## Qisqacha

Obuna muddati tugaganda ba'zi foydalanuvchilarga bitta push o'rniga **9 tagacha
bir xil bildirishnoma** kelgan.

Sabab — ilovada emas, **backenddagi qurilma yozuvlarining to'planib qolishi**.
Ilova `deviceId` sifatida tasodifiy UUID ishlatardi va uni faqat
`SharedPreferences`da saqlardi. UUID yo'qolganda (ilova qayta o'rnatilganda yoki
eski keystore migratsiyasi buzilganda) yangisi yaratilar, `POST /devices` esa
undan **yangi qurilma yozuvi** ochardi. Eski yozuvlar hech qachon o'chirilmagan.
Natijada bitta telefon uchun o'nlab yozuv to'plangan va backend har biriga
alohida push yuborgan.

| Qatlam | Nima qiladi | Kimga ta'sir qiladi |
|---|---|---|
| **Backend** | Push yuborishda `fcmToken` bo'yicha dedup (§5.1) | **Barcha mavjud** foydalanuvchilar — darhol |
| **Ilova** | Barqaror `deviceId` (bajarildi, §3) | Yangi o'rnatishlar — keyingi relizdan |

> **Muhim:** ilova tomonidagi tuzatish o'z-o'zidan yetarli emas. U faqat yangi
> yozuv to'planishini to'xtatadi; bugungi foydalanuvchilarda to'plangan yozuvlar
> joyida qoladi va ular baribir dublikat push oladi. Muammoni **backend hal
> qiladi**.

---

## 1. Muammo qanday tasdiqlandi

Test akkaunt (`+998900000000`) bilan API'ga so'rov yuborildi:

```bash
GET /api/v1/devices
Authorization: Bearer <token>
```

Natija: **17 ta qurilma yozuvi** — hammasi bitta emulyatordan, `platform: ANDROID`,
sanalari bir necha hafta davomida.

```
d2586404-38c9-4e0b-b0fb-d9e2f4e39c59 | ANDROID | 2026-09-03T10:20:23Z
66235113-43c6-4161-8c89-f741a5cdca23 | ANDROID | 2026-09-03T08:37:58Z
2ecbeb4a-5ca2-484c-a8e5-f791ab504fdf | ANDROID | 2026-09-03T06:35:20Z
...
```

Backend obuna tugash push'ini har bir yozuvga yuborsa — foydalanuvchi shuncha
nusxa oladi. **9 push = 9 ta to'plangan yozuv.**

---

## 2. Ildiz sabab

### 2.1 `deviceId` barqaror emas edi

`AuthHiveService.init()` (`lib/core/storage/auth_hive_service.dart`):

```dart
// ESKI kod
if (_cachedDeviceId == null || _cachedDeviceId!.isEmpty) {
  _cachedDeviceId = _generateUUID();          // ← har safar yangi
  await _prefs.setString(_deviceIdKey, _cachedDeviceId!);
}
```

`deviceId` hech qanday qurilma identifikatoriga bog'lanmagan — oddiy tasodifiy
UUID, faqat `SharedPreferences`da. U quyidagi hollarda yo'qoladi:

* ilova o'chirib qayta o'rnatilganda;
* "Clear data" bosilganda;
* eski `flutter_secure_storage` → `SharedPreferences` migratsiyasi buzilganda
  (MIUI/Keystore muammosi — ilova o'rnatilganicha qoladi, lekin `deviceId`
  yo'qoladi).

### 2.2 Eski yozuvlar tozalanmagan

`POST /api/v1/devices` `userId + deviceId` bo'yicha upsert qiladi — yangi UUID
har doim **yangi qator** ochadi.

`DevicesRemoteDataSource`da `getMyDevices()` va `deleteDevice()` metodlari
yozilgan, lekin **ilovada bironta chaqiruv yo'q** — hech kim eski yozuvlarni
o'chirmaydi.

### 2.3 Nega aynan bir xil tokenga bir necha marta yuborilgan

9 ta push kelgani shuni ko'rsatadiki, bir nechta yozuvda **bir xil FCM token**
turgan.

Bu qayta o'rnatishdan kelib chiqmaydi — qayta o'rnatishda FCM token ham
yangilanadi va eskisi yaroqsiz bo'ladi. Bu **2.1 dagi uchinchi holat**:
keystore migratsiyasi buzilganda ilova o'rnatilganicha qolgan (FCM token
o'zgarmagan), lekin `deviceId` yo'qolib yangi yozuv ochilgan. Backend ularni
turli qurilma deb bilib, **bitta tokenga N marta** yuborgan — telefon N ta
bildirishnoma ko'rsatgan.

---

## 3. Ilovada qilingan ishlar

### 3.1 Barqaror `deviceId`

`deviceId` endi platformadan olinadi — qayta o'rnatishdan omon qoladi:

| Platforma | Manba | Xatti-harakat |
|---|---|---|
| Android | `Settings.Secure.ANDROID_ID` | Ilova o'chirilsa ham saqlanadi; faqat zavod sozlamalariga qaytarishda o'zgaradi |
| iOS | `identifierForVendor` | Bir ishlab chiquvchi ilovalari uchun barqaror |
| Fallback | Avvalgi tasodifiy UUID | Platforma ID bermasa |

**O'zgargan fayllar:**

| Fayl | Nima qo'shildi |
|---|---|
| `lib/core/services/stable_device_id.dart` | Platform kanali wrapper'i (yangi paket qo'shilmadi) |
| `android/.../MainActivity.kt` | `MethodChannel` handler — `ANDROID_ID` |
| `ios/Runner/AppDelegate.swift` | `MethodChannel` handler — `identifierForVendor` |
| `lib/core/storage/auth_hive_service.dart` | UUID o'rniga barqaror ID |

Yangi mantiq:

```dart
if (_cachedDeviceId == null || _cachedDeviceId!.isEmpty) {
  // Saqlangan ID bo'lmasa (birinchi o'rnatish yoki qayta o'rnatilgan) —
  // platformaning barqaror ID'sini olamiz.
  _cachedDeviceId = await StableDeviceId.fetch() ?? _generateUUID();
  await _prefs.setString(_deviceIdKey, _cachedDeviceId!);
}
```

Buzuq Android qurilmalarida hammaga bir xil qaytadigan `9774d56d682e549c` ID
rad etiladi (aks holda turli foydalanuvchilar bitta qurilmaga qo'shilib ketardi).

### 3.2 Mavjud foydalanuvchilarga ataylab tegilmadi

Saqlangan `deviceId` bor bo'lsa **o'zgartirilmaydi**. Sababi — `deviceId`:

* JWT sessiyasiga yozilgan (`/auth/otp/verify` uni qabul qiladi);
* oflayn kontent shifriga bog'langan (`content_service.dart`,
  `offline_download_service.dart` — RSA kalit qurilmaga bog'liq).

Uni almashtirsak mavjud foydalanuvchilar tizimdan chiqib ketardi va yuklab
olingan kitoblari ochilmay qolardi. Shuning uchun yangi mantiq faqat **bo'sh**
holatda ishlaydi — ya'ni aynan muammo tug'iladigan joyda.

### 3.3 Tekshiruv natijasi (Android, real backend bilan)

| Qadam | Qurilma yozuvlari |
|---|---|
| Boshlang'ich | 17 |
| Ilovadan login (yangi barqaror ID) | **18** |
| `adb uninstall` + `install` + qayta login | **18** ← o'zgarmadi |

`deviceId` uch bosqichda ham bir xil (`055c0e011f4067e4`), ro'yxatda **1 marta**
uchraydi. Eski kodda bu 19 bo'lardi.

Format `055c0e011f4067e4` — 16 belgili hex, ya'ni haqiqiy `ANDROID_ID`
(fallback UUID `xxxxxxxx-xxxx-...` ko'rinishida bo'lardi).

**Tekshirilmagan:**

* real Android telefonda emas, emulyatorda (API 36);
* iOS umuman (Windows'da Swift kompilyatsiya qilinmaydi) — Mac'da bir marta
  build qilish kerak;
* `ANDROID_ID` **imzo kalitiga bog'liq** — debug va release build turli ID
  oladi. Debug'da test qilganlar release'ga o'tganda bir marta yangi yozuv
  oladi; real foydalanuvchilarga ta'sir qilmaydi.

### 3.4 Qo'shimcha: obuna muddati UI'da

Obuna sahifasi tepasida faol obuna holati va tugash sanasi ko'rsatiladi
("Obunangiz faol / 11 sentabr 2026 gacha amal qiladi").

Muhim tafsilot: reja kartasidagi mavjud "Obunangiz faol" banneri
`_activeSub.planId == plan.id` shartida chiqadi va obunasi eski/arxivlangan
rejada bo'lgan foydalanuvchilarda **umuman ko'rinmagan**. Yangi blok `planId`ga
bog'liq emas — faqat "faol obuna bormi" shartida ishlaydi.

---

## 4. Backendning hozirgi xatti-harakati (API orqali tekshirildi)

Quyidagilar test akkaunt (`+998900000000`) bilan jonli API'da tekshirildi,
2026-09-09. Probe yozuvlari testdan keyin o'chirildi.

| # | Tekshiruv | Natija | Baho |
|---|---|---|---|
| 1 | O'sha `deviceId` bilan qayta register | Yozuv **qo'shilmaydi** (upsert ishlaydi) | ✅ To'g'ri |
| 2 | Yangi `deviceId` bilan register | Har safar **yangi yozuv** | ⚠️ Muammoning manbai |
| 3 | Bir xil `fcmToken`, ikki xil `deviceId` | Ikkalasi ham **201**, ikkala yozuv bazada qoladi | ❌ **Asosiy kamchilik** |
| 4 | `POST /auth/logout` | Qurilma yozuvi **o'chmaydi**, token yozuvda qoladi | ❌ Tuzatish kerak |
| 5 | `DELETE /api/v1/devices/:id` | **200**, yozuv o'chadi | ✅ Ishlaydi — migratsiyada foydalanish mumkin |
| 6 | Logout'dan keyin eski access token | Hali **200** qaytaradi (JWT muddatigacha) | ℹ️ Alohida masala |

### 4.1 Asosiy kamchilik: bir xil token — bir nechta yozuv

```bash
POST /api/v1/devices  {"deviceId":"probe-A", "fcmToken":"TOKEN_X"}   → 201
POST /api/v1/devices  {"deviceId":"probe-B", "fcmToken":"TOKEN_X"}   → 201

GET  /api/v1/devices  → ikkala yozuv ham mavjud
```

Backend bir xil FCM tokenni cheklovsiz bir necha yozuvga yozadi va token
egaligini ko'chirmaydi. **Aynan shu — dublikat push mexanizmi:** push har
qurilma yozuvi bo'yicha yuborilsa, bitta telefon N marta bildirishnoma oladi.

### 4.2 Logout qurilma yozuviga tegmaydi

`POST /auth/logout` dan keyin ham qurilma yozuvi va undagi `fcmToken` bazada
qoladi. Bu ikki muammo tug'diradi:

* chiqib ketgan foydalanuvchiga push yuborilishi davom etadi;
* bitta telefonda akkaunt almashtirilsa (A chiqdi, B kirdi) — `deviceId` bir xil
  bo'lgani uchun A ning yozuvi o'sha tokenda qoladi va **A ga mo'ljallangan push
  B ning telefoniga tushadi**.

Ilova tomonida logout faqat `POST /auth/logout` chaqiradi
(`auth_remote_datasource.dart`) — qurilma yozuvini o'chirmaydi.

---

## 5. Backend qilishi kerak ishlar

> Ilova bu qismini bajara olmaydi: `GET /api/v1/devices` javobida `fcmToken`
> maydoni **umuman qaytarilmaydi** (qaytariladigan maydonlar: `id`, `deviceId`,
> `platform`, `hasPublicKey`, `lastSeenAt`, `createdAt`, `updatedAt`). Ilova
> "qaysi yozuv shu telefonники" ekanini bilolmaydi — dedup faqat backendda
> mumkin.

### 5.1 Push yuborishda `fcmToken` bo'yicha dedup — ustuvor №1

```sql
SELECT DISTINCT fcm_token
FROM devices
WHERE user_id = :user_id
  AND fcm_token IS NOT NULL;
```

Bitta token — bitta push.

**Bu yagona o'zgarish bugungi barcha foydalanuvchilarni darhol tuzatadi**, ilova
relizi kutilmaydi. Tokenlar har xil bo'lgan holatda ham zarar qilmaydi — eskilari
baribir yaroqsiz.

### 5.2 `POST /devices`da token egaligini ko'chirish — ustuvor №2

FCM tokeni har bir ilova o'rnatmasi uchun yagona — **butun bazada bitta
qatorda** turishi kerak. Registratsiyada boshqa hamma qatorlardan tozalang:

```sql
UPDATE devices
SET fcm_token = NULL
WHERE fcm_token = :token
  AND id <> :current_row_id;   -- user_id/device_id emas, aynan qator id si
```

> Shart `device_id <> :device_id` bo'lsa **yetarli emas**: bitta telefonda
> akkaunt almashtirilganda `deviceId` bir xil qoladi va eski foydalanuvchining
> qatori tozalanmay qoladi (4.2 ga qarang).

### 5.3 FCM xato javoblarini qayta ishlash — ustuvor №2

FCM `UNREGISTERED` / `NOT_FOUND` / `InvalidRegistration` qaytarganda — o'sha
yozuvning tokenini `NULL` qiling yoki yozuvni o'chiring. Shunda baza o'zini o'zi
tozalab boradi va o'lik yozuvlar to'planmaydi.

### 5.4 Logout'da tokenni bo'shatish — ustuvor №2

`POST /auth/logout` shu sessiyaning `deviceId` siga tegishli qatordan tokenni
olib tashlasin:

```sql
UPDATE devices
SET fcm_token = NULL
WHERE user_id = :user_id
  AND device_id = :device_id;   -- deviceId JWT ichida bor
```

Shunda chiqib ketgan foydalanuvchiga push yuborilmaydi va telefonda akkaunt
almashtirilganda push egasi chalkashmaydi.

### 5.5 Bir martalik tozalash migratsiyasi — ustuvor №3

Har foydalanuvchi uchun bir xil tokenli yozuvlardan eng yangisini qoldirib,
qolganlarini o'chirish; tokensiz va uzoq vaqt ko'rinmagan yozuvlarni olib
tashlash:

```sql
-- 1) Bir xil tokenli dublikatlar: eng yangisi qoladi
DELETE FROM devices d
USING devices keep
WHERE d.user_id   = keep.user_id
  AND d.fcm_token = keep.fcm_token
  AND d.fcm_token IS NOT NULL
  AND d.updated_at < keep.updated_at;

-- 2) Tokensiz va 90 kundan beri ko'rinmagan yozuvlar
DELETE FROM devices
WHERE fcm_token IS NULL
  AND last_seen_at < NOW() - INTERVAL '90 days';
```

`lastSeenAt` API javobida mavjud — mezon sifatida ishlatsa bo'ladi.

### 5.6 Ixtiyoriy: har foydalanuvchi uchun yozuv limiti

Masalan 10 ta yozuv; yangisi qo'shilganda eng eski `lastSeenAt`li yozuv siqib
chiqariladi. Bu kelajakda har qanday sababdan to'planishning oldini oladi.

### Bajarish tartibi

```
5.1            →  darhol tuzatadi (barcha mavjud foydalanuvchilar)
5.2, 5.3, 5.4  →  qayta to'planmasin / push egasi chalkashmasin
5.5            →  bazani tozalash
5.6            →  ixtiyoriy himoya
```

`DELETE /api/v1/devices/:id` ishlayotgani tekshirildi (200) — migratsiyani
API orqali ham bajarish mumkin.

---

## 6. Qanday tasdiqlash mumkin

Backend o'zgarishlaridan keyin:

1. Ko'p yozuvli test akkaunt tanlang (`GET /api/v1/devices` bilan tekshiring).
2. Obuna tugash push'ini qo'lda yuboring.
3. Telefonda **bitta** bildirishnoma kelishi kerak.
4. `GET /api/v1/devices` — 5.5 migratsiyasidan keyin yozuvlar soni kamaygan
   bo'lishi kerak.

Ilova tomonini qayta tekshirish uchun:

```bash
adb shell "run-as com.devline.falaq_nashr cat \
  /data/data/com.devline.falaq_nashr/shared_prefs/FlutterSharedPreferences.xml" \
  | grep -o 'device_id">[^<]*'
# uninstall + install + qayta ishga tushirish
# → deviceId o'zgarmasligi kerak
```
