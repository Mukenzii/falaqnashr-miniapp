# Obuna (Subscription) — dizayn hujjati

Biznes modeli **gibrid**: foydalanuvchi **obuna** sotib olib kitoblardan
foydalanadi, lekin **obuna qamramaydigan** (faqat alohida sotiladigan) premium
kitoblar ham bor. Bepul kitoblar hammaga ochiq.

> **Holat (yangilangan):** subscription moduli, `AccessService`, Purchase va
> Licensing/delivery **qurildi** (3-bosqich). To'lov hozir **mock** —
> `PaymentProvider` interfeysi orqali, Octobank keyin ulanadi. Amaliy oqim va
> endpointlar: [`LICENSING_DELIVERY.md`](LICENSING_DELIVERY.md). Bu hujjat —
> dastlabki dizayn (tarix/kontekst uchun).

## 1. Kirish modeli — `Book.accessType` (qurildi)

Har kitob aniq bitta modelda (mutually exclusive → enum, boolean emas):

| `accessType`   | `price`  | Kim ochadi                                       |
| -------------- | -------- | ------------------------------------------------ |
| `FREE`         | `null`   | Hamma                                            |
| `SUBSCRIPTION` | `null`   | Faqat **aktiv obunachi** (alohida sotilmaydi)    |
| `PURCHASE`     | majburiy | Faqat **sotib olgan** (abadiy; obuna qamramaydi) |

- **Default:** `PURCHASE` — yangi kitob obunaga "opt-in" (admin alohida belgilaydi).
- Narx faqat `PURCHASE`da; `FREE`/`SUBSCRIPTION` → `price=null`.

## 2. Kirish qoidasi (3-bosqich: `AccessService`)

```ts
canAccess(userId, book): boolean {
  if (book.status !== PUBLISHED) return false;
  switch (book.accessType) {
    case FREE:          return true;
    case PURCHASE:      return purchases.hasPaid(userId, book.id);      // permanent
    case SUBSCRIPTION:  return subscriptions.hasActiveSubscription(userId);
  }
}
// preview/namuna — hammaga ochiq, alohida (canAccessga bog'liq emas).
```

`AccessService` `purchases` (Purchase moduli) va `subscriptions`ни birlashtiradi;
content-delivery (signed URL) shu yerga tayanadi.

## 3. Subscription moduli (3-bosqich)

`src/modules/subscriptions/` — catalog/devices moduli naqshi bo'yicha.

### `SubscriptionPlan` (admin CRUD, bir nechta tarif)

- `name: LocalizedText`, `description: LocalizedText | null`
- `price: int` (UZS), `periodDays: int` (masalan 30, 365)
- `isActive: boolean`, `sortOrder: int`

### `UserSubscription` (`User 1—N UserSubscription`)

- `userId`, `planId`
- `status: SubscriptionStatus` — `PENDING | ACTIVE | EXPIRED | CANCELLED`
- `startsAt`, `expiresAt`, `autoRenew: boolean`
- (3-bosqich to'lov: `paymentCardId` / Octobank recurring token ref)

### `SubscriptionsService` (`exports`)

- `hasActiveSubscription(userId): Promise<boolean>` — `status=ACTIVE && expiresAt > now`
- `getActive(userId)`
- Plan CRUD (admin)
- `subscribe(userId, planId)` — **3-bosqich**, to'lov bilan (Octobank)
- `cancel(userId)`; cron orqali `expire`/`renew` (BullMQ)

### Endpointlar

| Metod               | Yo'l                       | Kirish                         |
| ------------------- | -------------------------- | ------------------------------ |
| `POST/PATCH/DELETE` | `/subscription-plans`      | `ADMIN`, `SUPER_ADMIN`         |
| `GET`               | `/subscriptions/plans`     | ommaviy                        |
| `GET`               | `/subscriptions/me`        | auth                           |
| `POST`              | `/subscriptions/subscribe` | auth (3-bosqich, to'lov bilan) |

## 4. To'lov va litsenziya bog'liqligi (3-bosqich)

- **Octobank "subscribe API"** (TZ §7) — recurring/tokenizatsiya uchun, obunaga mos.
  Payment moduli bilan ulanadi.
- **Offline litsenziya:** `SUBSCRIPTION` kitob litsenziyasi `expiresAt` obuna
  tugashi (yoki 30 kun — qaysi avval) bilan cheklanadi. `PURCHASE` — abadiy
  (egalik davomida 30 kunlik refresh). Licensing moduli bilan.

## 5. Qamrovdan tashqari (hozir qurilmaydi)

Subscription / Purchase / Payment / Licensing modullari, `AccessService`,
content-delivery (signed URL), Octobank recurring, BullMQ cron — barchasi 2–3-bosqich.
