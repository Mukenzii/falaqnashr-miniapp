# Kirish, to'lov va to'liq kontent delivery (3-bosqich)

Bu hujjat foydalanuvchi kitobni qanday **sotib oladi / obuna bo'ladi**, kirish
qanday **hal qilinadi** va himoyalangan **to'liq kontent** mobil ilovaga qanday
**yetkaziladi** (per-qurilma shifrlangan kalit + signed URL) — shularni tavsiflaydi.

Asosiy tamoyil (TZ §6.5): **server faqat "darvozabon"** — kirishni tekshiradi,
kalitni qurilma uchun o'rab beradi va signed URL qaytaradi. **Kontentning o'zi
server orqali oqmaydi** (R2/CDN ko'taradi) — performance va masshtab uchun.

## Kirish modeli — `AccessService`

```ts
resolveAccess(userId, book) → { allowed, accessExpiresAt }
  book.status !== PUBLISHED        → { false, null }
  FREE                            → { true,  null }
  PURCHASE     → hasPaid(user,book) → { …,    null }       // abadiy egalik
  SUBSCRIPTION → getActive(user)    → { …,    obuna.expiresAt }
```

`accessExpiresAt` litsenziya muddatini cheklaydi (SUBSCRIPTION uchun obuna
tugashi). Preview (bepul namuna) bunga bog'liq emas — alohida, hammaga ochiq.

## To'lov (hozir mock — Octobank keyin)

To'lov `PaymentProvider` interfeysi orqali. Hozir `MockPaymentProvider` (har doim
muvaffaqiyat) — zanjirni uchma-uch sinash uchun. Octobank integratsiyasi shu
interfeysni almashtiradi; purchase/subscription kodi o'zgarmaydi.

### Xarid (`PURCHASE` kitob) — bir martalik, abadiy

| Metod  | Yo'l                     | Izoh                                   |
| ------ | ------------------------ | -------------------------------------- |
| `POST` | `/purchases` `{bookId}`  | PENDING xarid yaratadi (narx snapshot) |
| `POST` | `/purchases/:id/confirm` | to'lov (mock) → PAID                   |
| `GET`  | `/purchases/me`          | mening xaridlarim                      |

### Obuna (`SUBSCRIPTION` kitoblar)

| Metod                   | Yo'l                                  | Kirish  | Izoh                                          |
| ----------------------- | ------------------------------------- | ------- | --------------------------------------------- |
| `GET/POST/PATCH/DELETE` | `/subscription-plans`                 | admin   | tarif CRUD                                    |
| `GET`                   | `/subscriptions/plans`                | ommaviy | faol tariflar                                 |
| `POST`                  | `/subscriptions/subscribe` `{planId}` | auth    | PENDING obuna                                 |
| `POST`                  | `/subscriptions/:id/confirm`          | auth    | to'lov (mock) → ACTIVE (+periodDays)          |
| `POST`                  | `/subscriptions/cancel`               | auth    | avto-yangilanmaydi (muddatigacha amal qiladi) |
| `GET`                   | `/subscriptions/me`                   | auth    | mening obunalarim                             |

## To'liq kontent delivery (litsenziya)

```
POST /books/:bookId/content   { deviceId, format }   (auth)
→ { url, wrappedKey, iv, algo: "aes-256-ctr", expiresAt, urlExpiresIn }
```

Server qadamlari:

1. Kitob + edition(format) + `CONTENT` asset (READY) topiladi.
2. **Kirish** tekshiriladi (`AccessService`) — yo'q bo'lsa `403`.
3. **Qurilma** (userId+deviceId) va uning **RSA ochiq kaliti** topiladi (yo'q bo'lsa
   qurilmani qayta ro'yxatdan o'tkazish kerak).
4. Kontent DEK'i KEK bilan ochiladi → **qurilma ochiq kaliti bilan qayta o'raladi**
   (RSA-OAEP / SHA-256) → `wrappedKey`.
5. **License** (user, book, device) yangilanadi: `expiresAt = min(30 kun, obuna tugashi)`.
6. `r2Key`'ga **signed GET URL** beriladi.

Ilova: `url`'dan shifrlangan faylni yuklaydi → `wrappedKey`'ni **qurilma maxfiy
kaliti** bilan ochib DEK'ni oladi → `iv` bilan **AES-256-CTR** deshifrlaydi.
CTR seekable — audio HTTP Range bilan suriladi.

### Offline va litsenziya

- `License.expiresAt` (30 kun) ichida ilova **internetsiz** ishlaydi (kalit va
  ciphertext lokal saqlanadi).
- Muddat tugagach ilova qayta `POST .../content` chaqiradi → yangi 30 kun.
- Obuna bekor qilinsa/tugasa — keyingi delivery rad etiladi (`403`), lekin amaldagi
  litsenziya muddatigacha ishlaydi.
- `GET /licenses/me` — faol litsenziyalar (kutubxona: "yuklab olingan").

## Xavfsizlik xulosasi

- DEK bazada **ochiq saqlanmaydi**; delivery'da har qurilma uchun alohida o'raladi.
- Bitta qurilmaning kaliti boshqasiniki bilan ochilmaydi (per-device RSA).
- Signed URL **qisqa muddatli**; kontent R2'da faqat ciphertext.
- To'lov, kalit berish (delivery) audit uchun loglanadi.

## Sozlash (env)

```
LICENSE_DAYS=30                 # offline litsenziya muddati
CONTENT_DELIVERY_URL_TTL=3600   # to'liq kontent signed URL muddati (sekund)
```

Qurilma ro'yxatdan o'tishda `publicKey` (RSA, PEM/SPKI) yuborilishi shart —
delivery uchun zarur. To'lov hozir mock; Octobank `PaymentProvider`ni almashtiradi.

## Qamrovdan tashqari (keyingi)

- Octobank real integratsiyasi (karta tokenization, callback), `PaymentCard`.
- Obuna avto-yangilash / muddat tugashi cron (BullMQ).
- Kutubxona (Saved/Now reading) va o'qish progressi (reading position).
