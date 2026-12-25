# Gamification katalogi — admin sozlamalari API (v2): darajalar, nishonlar, sovg'alar, sovg'a qutilari, avatarlar

> Auditoriya: backend dasturchi. Holat: 2026-10-20. Avval umumiy hujjatni o'qing: [`../ADMIN_API.md`](../ADMIN_API.md).
> Talablar: `falaq_nashr/docs/v2/ADMIN_PANEL.md` §2.7–2.11, §3, §4; `BACKEND_API.md` §3.6, §3.7, §3.11, §3.12, §4.8, §5 (Q1, Q2, Q8, Q9, Q11, Q15).
> Admin sahifalar: Gamification → Darajalar, Nishonlar, Sovg'alar, Sovg'a qutilari, Avatarlar va ramkalar (`src/features/gamification/{Levels,Badges,Rewards,GiftBoxes,Avatars}Page.tsx`).
> Kod: `catalog.defaults.ts` (turlar, standart qiymatlar va dizayn dalillari), `catalog.model.ts` (normalize / clean / **validate** — serverdagi tekshiruv shu qoidalar bilan bir xil bo'lsin), `catalog.hooks.ts`, `catalog.ui.tsx`, `mock.catalog.ts`.
> Quyidagi JSON'lar `catalog.defaults.ts` dan generatsiya qilingan; qisqalik uchun matnlarda faqat `uz` ko'rsatilgan — admin “Standart qiymatlar → Saqlash” bosganda to'rt tilni (`uz`, `uz-Cyrl`, `ru`, `en`) yuboradi.

---

## 1. Umumiy shartnoma

`gamification-core.md` §1 bilan bir xil: `GET /admin/settings/:key` → `{ key, value }` (`value: null` — hali saqlanmagan), `PUT` ← `{ value }` (butun qiymat almashadi), `GET` va `PUT` ikkalasi `404/405/501` → admin “backend tayyor bo'lgach ishlaydi” holatida, `400 + errors[]`, hujjat so'zma-so'z saqlanadi — backend noma'lum maydonni olib tashlamaydi va rad etmaydi (D4, `ADMIN_API.md` §1.6), ko'p tilli matn (`uz` majburiy, bo'sh tarjima yuborilmaydi, bo'sh ixtiyoriy matn — `null`), har PUT — audit + `configVersion++`. Bu fayldagi kalitlarga xos qoidalar:

| | |
|---|---|
| Kod (`code`) | `^[A-Z][A-Z0-9_]{1,39}$`, ro'yxat ichida yagona. **O'zgarmaydi** — ilova, analitika va boshqa hujjatlar shunga tayanadi; admin saqlangan kodni qulflaydi. Server: PUT'da avval bor kod yo'qolsa → `400` (“o'chirish o'rniga `isActive: false`”). Format talabidan oldin saqlangan kod (masalan `av-olmaxon`) qabul qilinadi. |
| Arxiv | O'chirish o'rniga `isActive: false`. Ilovaga faqat faollari boradi; foydalanuvchiga berilgan narsa (nishon, inventar, ochilgan avatar) unda qoladi. Istisno — `levels` (§3). |
| Tartib | Massiv tartibi = ko'rsatish tartibi; admin har saqlashda `sortOrder` ni 1, 2, 3 … qilib qayta yozadi. `rewards.road` — `atAcorns`, `rewards.streak` — `streakDays` bo'yicha (admin saralab yuboradi). |
| Rasm | URL satr yoki `null`; fayl oldindan `POST /admin/uploads` bilan yuklanadi (§8). |
| Rang | `"#RRGGBB"` (katta harf) yoki `null`. |
| Kross-havolalar | Hujjatlar alohida saqlanadi, havola — `code` bo'yicha (§2). Server PUT'da havolani tekshirsin → `400`. Admin ham tekshiradi (boshqa hujjat yuklangan bo'lsa). |
| Qayta hisoblash | Yo'q (ADMIN_PANEL §4.7): o'zgarish faqat keyingi hodisalarga ta'sir qiladi. Berilgan sovg'a — berilgan paytdagi nusxa (`user_rewards.payload`): katalog keyin o'zgarsa ham inventar o'zgarmaydi. |
| Rol (Tavsiya) | `gamification_admin` yoki `super_admin` (§2.32). |

| Key | Admin sahifa | Ilovaga | `app-config` yo'li | Jadval (BACKEND_API §4.8) |
|---|---|---|---|---|
| `levels` | Darajalar | ochiq | `levels` | `level_defs` |
| `badges` | Nishonlar | ochiq (yashirinlarisiz) | `badges` | `badge_defs` |
| `rewards` | Sovg'alar | **aralash**: `road`, `streak`, `rules` — ochiq; `catalog` — faqat server | `rewards` | `reward_defs` |
| `giftBoxes` | Sovg'a qutilari | **aralash**: sarlavhalar ochiq; tarkib va og'irliklar — faqat server | `giftBoxes` | `gift_box_defs` |
| `avatars` | Avatarlar va ramkalar | ochiq | `avatars`, `frames` | `avatar_defs`, `frame_defs` |

Sozlama hujjati — yagona manba. `*_defs` jadvallari kerak bo'lsa, PUT paytida hujjatdan sinxronlanadi; admin faqat `/admin/settings/:key` bilan ishlaydi.

---

## 2. `GET /app-config` ni yig'ish va havolalar

```js
levels    = settings.levels                                            // hammasi (darajada arxiv yo'q)
badges    = settings.badges.filter((b) => b.isActive && !b.isHidden)  // yashirini — faqat /me/badges da, ochilgach
rewards   = {
  road:   settings.rewards.road.filter((s) => s.isActive),            // atAcorns bo'yicha tartiblangan
  streak: settings.rewards.streak.filter((s) => s.isActive),
  rules:  settings.rewards.rules,
}                                                                      // catalog — faqat server
giftBoxes = settings.giftBoxes.filter((b) => b.isActive)
                              .map((b) => pick(b, ['code', 'title', 'eyebrow', 'iconUrl']))
avatars   = settings.avatars.avatars.filter((a) => a.isActive)
frames    = settings.avatars.frames.filter((f) => f.isActive)
```

Server ichida (sovg'a berish, nishon tekshirish, inventar ko'rsatish) arxivlanganlar ham kerak — tarixdagi yozuvlar ularga ishora qiladi.

| Maydon | Ishora qiladi |
|---|---|
| `levels[].unlocks[].refId` | `type` bo'yicha: `AVATAR` → `avatars.avatars[].code`; `FRAME` → `avatars.frames[].code`; `GIFT_BOX` → `giftBoxes[].code`; `BADGE` → `badges[].code`; `FEATURE` → erkin kalit; `null` — faqat matn |
| `rewards.catalog[].params.avatarCodes[]` | `avatars.avatars[].code` |
| `rewards.catalog[].params.frameCode` | `avatars.frames[].code` |
| `rewards.catalog[].params.badgeCode` | `badges[].code` |
| `rewards.catalog[].params.boxCode` | `giftBoxes[].code` |
| `rewards.catalog[].params.planIds[]` | `GET /subscription-plans` → `id` (bo'sh — barcha tariflar) |
| `rewards.road[].rewardCode`, `rewards.streak[].rewardCode` | `rewards.catalog[].code` (shu hujjat) |
| `rewards.streak[].giftBoxCode` | `giftBoxes[].code` |
| `giftBoxes[].contents[].rewardCode` | `rewards.catalog[].code` |
| `giftBoxes[].triggerValue` (`LEVEL_UP`), `avatars.*[].unlockLevel` | daraja raqami (`levels[].number`) |
| Boshqa bo'limlardan | `yearlyChallenge.completionBadgeCode` → `badges`; sovrinlar (§2.15) → `badges`, `avatars.frames`, `rewards.catalog` |

**Hujjatlardagi nomuvofiqliklar** (shu hujjat bo'yicha hal qilingan):
1. §3 namunasidagi `levels[3].minAcorns: 5000` → **3000** (Q1). Oltin ramka — **Bilimdon** (3-daraja).
2. §2.9.2 / §3 dagi yo'l qadami `1 000 — Oltin profil ramkasi (FRAME_GOLD)` → **sovg'a qutisi** (`GIFT_BOX_ROAD` → `ROAD_BOX`) — BACKEND_API §3.6 Q1 va ilova mock'i bo'yicha.
3. Havolalar faqat `code` bilan: §3 dagi `refId: "fr-gold"`, `avatars[].id: "av-olmaxon"`, `frames[].id: "fr-gold"` o'rniga `FRAME_GOLD`, `OLMAXON`. `PATCH /users/me { avatarId, frameId }` qiymati — shu `code`. Admin eski `id` maydonini ham o'qiy oladi (kod sifatida).
4. Sovg'a parametrlari: §2.9.1 dagi `avatarIds[]`, `frameId`, BACKEND_API §3.11 dagi `boxId`, `activateBefore` → `avatarCodes[]`, `frameCode`, `boxCode`, `activateWithinDays` (nisbiy; aniq sana `activateBefore` sovg'a berilganda hisoblanadi).
5. `rewards.rulesText` (bitta matn, §2.9/§3) → `rewards.rules: LocalizedText[]` — ilova “Qoidalar” oynasini band-band chizadi (`rewards_page.dart`).
6. Nishon ikonkasi: §2.8 da `iconUrl` majburiy → `icon` (ilova ichidagi ikonka kaliti, majburiy) + `iconUrl` (ixtiyoriy, ustun). Ilova `GamBadge` allaqachon ikkalasini o'qiydi; boshlang'ich holatda rasm yuklash shart emas.
7. §2.10 `trigger + param` → `trigger` + `triggerValue`.
8. **Ochiq savol (dizayn ziddiyati, `ADMIN_API.md` §6):** 2-daraja “+2 mascot avatars” va yo'ldagi 300 “Kitobxon avatarlari”, §4 esa “3 ta avatar ochiq” deydi. Standartda `AVATARS_KITOBXON` → `KITOBXON`, `BOGBON` (ular boshidan ochiq — sovg'a hech narsa o'zgartirmaydi; admin Darajalar sahifasida “avatar yo'q” ogohlantirishini ko'rsatadi). Nashriyot hal qiladi: ikkalasini `unlockType: "REWARD"` qilsa, 300 yong'oq sovg'asi ularni ochadi (dizayndagi Kitobxon foydalanuvchisida baribir 3 ta ochiq ko'rinadi).
9. Avatar nomlari yakuniy dizayn bo'yicha (AvatarSheet / EditProfile: ochiq — Olmaxon, Kitobxon, Bog'bon; “Hayratda — 3-darajada ochiladi”). Ilovadagi mock (`profile_avatars.dart`: Xursand, O'ychan ochiq) bundan farq qiladi — `app-config.avatars` kelgach ilova shunga o'tadi.

---

## 3. `levels` — darajalar (ochiq)

ADMIN_PANEL §2.7, BACKEND_API §3.6. Massiv; tartib = daraja raqami.

```json
[
  {
    "number": 1,
    "code": "HAVASKOR",
    "name": { "uz": "Havaskor" },
    "minAcorns": 0,
    "iconUrl": null,
    "color": null,
    "unlockDescription": { "uz": "Boshlang'ich avatarlar" },
    "unlocks": []
  },
  {
    "number": 2,
    "code": "KITOBXON",
    "name": { "uz": "Kitobxon" },
    "minAcorns": 300,
    "iconUrl": null,
    "color": null,
    "unlockDescription": { "uz": "2 ta yangi avatar" },
    "unlocks": [{ "type": "AVATAR", "refId": null, "title": { "uz": "2 ta yangi maskot avatari" } }]
  },
  {
    "number": 3,
    "code": "BILIMDON",
    "name": { "uz": "Bilimdon" },
    "minAcorns": 1500,
    "iconUrl": null,
    "color": null,
    "unlockDescription": { "uz": "Oltin profil ramkasi · 2 ta avatar · sovg'a qutisi" },
    "unlocks": [
      { "type": "FRAME", "refId": "FRAME_GOLD", "title": { "uz": "Profil uchun oltin ramka" } },
      { "type": "AVATAR", "refId": null, "title": { "uz": "2 ta yangi avatar" } },
      { "type": "GIFT_BOX", "refId": "LEVEL_BOX", "title": { "uz": "Yangi sovg'a qutisi tayyor" } }
    ]
  },
  {
    "number": 4,
    "code": "DONISHMAND",
    "name": { "uz": "Donishmand" },
    "minAcorns": 3000,
    "iconUrl": null,
    "color": null,
    "unlockDescription": { "uz": "2 ta avatar · erta kirish nishoni" },
    "unlocks": [
      { "type": "AVATAR", "refId": null, "title": { "uz": "2 ta yangi avatar" } },
      { "type": "BADGE", "refId": null, "title": { "uz": "Erta kirish nishoni" } }
    ]
  },
  {
    "number": 5,
    "code": "ALLOMA",
    "name": { "uz": "Alloma" },
    "minAcorns": 15000,
    "iconUrl": null,
    "color": null,
    "unlockDescription": { "uz": "Maxsus pozadagi avatar · yillik karta" },
    "unlocks": [{ "type": "AVATAR", "refId": "FAYLASUF", "title": { "uz": "Maxsus pozadagi avatar" } }]
  }
]
```

| Maydon | Tur | Qoida |
|---|---|---|
| `number` | int | `1..N`, massiv tartibi (admin yozadi) |
| `code` | string | §1 |
| `name` | i18n | `uz` majburiy (atoqli nom — boshqa tillar ixtiyoriy) |
| `minAcorns` | int | 1-daraja `0`; keyingilari qat'iy o'suvchi |
| `iconUrl` | url \| null | ixtiyoriy |
| `color` | `#RRGGBB` \| null | ixtiyoriy |
| `unlockDescription` | i18n \| null | darajalar ro'yxatidagi qisqa matn |
| `unlocks[]` | `{ type, refId, title }` | `type`: `AVATAR \| FRAME \| GIFT_BOX \| BADGE \| FEATURE`; `title.uz` majburiy; `refId` — §2 (bo'lsa mavjud kod bo'lsin) |

Server qoidalari:
- `level = max(number | minAcorns ≤ acornsTotal)`. Daraja **hech qachon pasaymaydi** (admin manfiy tuzatsa ham `levelNumber` faqat oshadi).
- Ko'tarilganda: `LEVEL_UP` celebration (`prev`, `level`, `acorns`, `unlocks[]`) va `refId` li ochilishlar: `GIFT_BOX` → inventarga yopiq quti (`readyGifts[].source = "LEVEL_UP"`), `BADGE` → nishon, `FRAME`/`AVATAR` — katalogda `unlockType: "LEVEL"` bo'lsa o'zi ochiq (qo'shimcha yozuv shart emas). `refId: null` — faqat LevelUp matni. Bir hodisada bir nechta daraja oshsa — har biri uchun.
- Chegara pasaytirilsa — foydalanuvchi keyingi yong'oq hodisasida ko'tariladi (backfill yo'q). **Tavsiya:** `GET /admin/gamification/levels/preview?number=3&minAcorns=1200` → `{ affectedUsers }` (“Bu o'zgarish N foydalanuvchini X-darajaga ko'taradi”, §2.7).
- Darajada `isActive` yo'q. Admin faqat **oxiriga** qo'shadi va faqat **oxirgisini** olib tashlaydi; unga yetgan foydalanuvchi bo'lsa → `409`. Mavjud `code` ning `number` i o'zgarsa → `400`.
- Ilova: Profil (“2-daraja · Kitobxon”, “Bilimdon'gacha 260”), Yutuqlar, AvatarSheet (“Bilimdon darajasiga 260 yong'oq qoldi”), LevelUp (“OCHILDI”, “Keyingisi: Donishmand · 3 000”).

---

## 4. `badges` — nishonlar (ochiq, yashirinlarisiz)

ADMIN_PANEL §2.8, BACKEND_API §3.7. 12 ta dizayn nishoni (“12 at launch”) + 4 ta reyting nishoni (`PRIZE`, yashirin).

| # | `code` | Nom | `icon` / `style` | `awardType` | Shart (`conditionType`, `conditionParams`) | `target` |
|---|---|---|---|---|---|---|
| 1 | `FIRST_STEP` | Ilk qadam | book / GOLD | AUTO | `BOOKS_OPENED` | 1 |
| 2 | `FIRST_BOOK` | Birinchi kitob | check / GOLD | AUTO | `BOOKS_FINISHED` | 1 |
| 3 | `STREAK_7` | 7 kun | flame / GOLD | AUTO | `STREAK_DAYS` | 7 |
| 4 | `NIGHT_READER` | Tungi kitobxon (Q2) | moon / BLUE | AUTO | `SESSIONS_AFTER_TIME` `{ time: "22:00", distinctNights: true }` | 5 |
| 5 | `QUOTE_LOVER` | Iqtibosshunos | quote / BLUE | AUTO | `HIGHLIGHTS_COUNT` | 25 |
| 6 | `REVIEWER` | Sharhchi | star / GOLD | AUTO | `REVIEWS_APPROVED` | 5 |
| 7 | `LISTENER` | Tinglovchi | headphones / GOLD | AUTO | `AUDIOBOOKS_FINISHED` | 5 |
| 8 | `STREAK_30` | 30 kun | flame / GOLD | AUTO | `STREAK_DAYS` | 30 |
| 9 | `BOOKS_5` | 5 kitob | book / GOLD | AUTO | `BOOKS_FINISHED` | 5 |
| 10 | `EARLY_BIRD` | Tong yulduzi | spark / BLUE | AUTO | `SESSIONS_BEFORE_TIME` `{ time: "07:00" }` | 5 |
| 11 | `STREAK_100` | 100 kun | flame / GOLD | AUTO | `STREAK_DAYS` | 100 |
| 12 | `MARATHONER` | Marafonchi | trophy / GOLD | AUTO | `YEARLY_CHALLENGE_DONE` | 1 |
| 13 | `FRIENDS_CHAMPION` | Do'stlar chempioni | trophy / BLUE | PRIZE | `LEADERBOARD_RANK` `{ FRIENDS, WEEK, 1–1 }` | 1 |
| 14 | `MONTH_SILVER` | Oy kumushi | trophy / BLUE | PRIZE | `LEADERBOARD_RANK` `{ GLOBAL, MONTH, 2–2 }` | 1 |
| 15 | `MONTH_BRONZE` | Oy bronzasi | trophy / GOLD | PRIZE | `LEADERBOARD_RANK` `{ GLOBAL, MONTH, 3–3 }` | 1 |
| 16 | `ALLOMA_2026` | Alloma 2026 | star / GOLD | PRIZE | `LEADERBOARD_RANK` `{ GLOBAL, YEAR, 1–100 }` | 1 |

Hammasida: `iconUrl: null`, `rewardAcorns: 20` (V2Badge “+20 yong'oq”), `isActive: true`; `showProgressWhenLocked` — `true` (PRIZE — `false`); `isHidden` — PRIZE nishonlarda `true`.

<details>
<summary>To'liq JSON (16 ta)</summary>

```json
[
  {
    "code": "FIRST_STEP",
    "name": { "uz": "Ilk qadam" },
    "description": { "uz": "Birinchi kitobni oching" },
    "icon": "book",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "BOOKS_OPENED",
    "conditionParams": {},
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 1
  },
  {
    "code": "FIRST_BOOK",
    "name": { "uz": "Birinchi kitob" },
    "description": { "uz": "Birinchi kitobni tugating" },
    "icon": "check",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "BOOKS_FINISHED",
    "conditionParams": {},
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 2
  },
  {
    "code": "STREAK_7",
    "name": { "uz": "7 kun" },
    "description": { "uz": "7 kunlik seriya" },
    "icon": "flame",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "STREAK_DAYS",
    "conditionParams": {},
    "target": 7,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 3
  },
  {
    "code": "NIGHT_READER",
    "name": { "uz": "Tungi kitobxon" },
    "description": { "uz": "Soat 22:00 dan keyin 5 kecha o'qing" },
    "icon": "moon",
    "iconUrl": null,
    "style": "BLUE",
    "awardType": "AUTO",
    "conditionType": "SESSIONS_AFTER_TIME",
    "conditionParams": { "time": "22:00", "distinctNights": true },
    "target": 5,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 4
  },
  {
    "code": "QUOTE_LOVER",
    "name": { "uz": "Iqtibosshunos" },
    "description": { "uz": "25 ta iqtibos saqlang" },
    "icon": "quote",
    "iconUrl": null,
    "style": "BLUE",
    "awardType": "AUTO",
    "conditionType": "HIGHLIGHTS_COUNT",
    "conditionParams": {},
    "target": 25,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 5
  },
  {
    "code": "REVIEWER",
    "name": { "uz": "Sharhchi" },
    "description": { "uz": "5 ta sharh yozing" },
    "icon": "star",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "REVIEWS_APPROVED",
    "conditionParams": {},
    "target": 5,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 6
  },
  {
    "code": "LISTENER",
    "name": { "uz": "Tinglovchi" },
    "description": { "uz": "5 ta audiokitob tinglang" },
    "icon": "headphones",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "AUDIOBOOKS_FINISHED",
    "conditionParams": {},
    "target": 5,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 7
  },
  {
    "code": "STREAK_30",
    "name": { "uz": "30 kun" },
    "description": { "uz": "30 kunlik seriya" },
    "icon": "flame",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "STREAK_DAYS",
    "conditionParams": {},
    "target": 30,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 8
  },
  {
    "code": "BOOKS_5",
    "name": { "uz": "5 kitob" },
    "description": { "uz": "5 ta kitobni tugating" },
    "icon": "book",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "BOOKS_FINISHED",
    "conditionParams": {},
    "target": 5,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 9
  },
  {
    "code": "EARLY_BIRD",
    "name": { "uz": "Tong yulduzi" },
    "description": { "uz": "Soat 07:00 gacha 5 marta o'qing" },
    "icon": "spark",
    "iconUrl": null,
    "style": "BLUE",
    "awardType": "AUTO",
    "conditionType": "SESSIONS_BEFORE_TIME",
    "conditionParams": { "time": "07:00" },
    "target": 5,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 10
  },
  {
    "code": "STREAK_100",
    "name": { "uz": "100 kun" },
    "description": { "uz": "100 kunlik seriya" },
    "icon": "flame",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "STREAK_DAYS",
    "conditionParams": {},
    "target": 100,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 11
  },
  {
    "code": "MARATHONER",
    "name": { "uz": "Marafonchi" },
    "description": { "uz": "Yillik marafonni bajaring" },
    "icon": "trophy",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "AUTO",
    "conditionType": "YEARLY_CHALLENGE_DONE",
    "conditionParams": {},
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": true,
    "isHidden": false,
    "isActive": true,
    "sortOrder": 12
  },
  {
    "code": "FRIENDS_CHAMPION",
    "name": { "uz": "Do'stlar chempioni" },
    "description": { "uz": "Haftalik do'stlar reytingida 1-o'rin" },
    "icon": "trophy",
    "iconUrl": null,
    "style": "BLUE",
    "awardType": "PRIZE",
    "conditionType": "LEADERBOARD_RANK",
    "conditionParams": { "scope": "FRIENDS", "period": "WEEK", "rankFrom": 1, "rankTo": 1 },
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": false,
    "isHidden": true,
    "isActive": true,
    "sortOrder": 13
  },
  {
    "code": "MONTH_SILVER",
    "name": { "uz": "Oy kumushi" },
    "description": { "uz": "Oylik reytingda 2-o'rin" },
    "icon": "trophy",
    "iconUrl": null,
    "style": "BLUE",
    "awardType": "PRIZE",
    "conditionType": "LEADERBOARD_RANK",
    "conditionParams": { "scope": "GLOBAL", "period": "MONTH", "rankFrom": 2, "rankTo": 2 },
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": false,
    "isHidden": true,
    "isActive": true,
    "sortOrder": 14
  },
  {
    "code": "MONTH_BRONZE",
    "name": { "uz": "Oy bronzasi" },
    "description": { "uz": "Oylik reytingda 3-o'rin" },
    "icon": "trophy",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "PRIZE",
    "conditionType": "LEADERBOARD_RANK",
    "conditionParams": { "scope": "GLOBAL", "period": "MONTH", "rankFrom": 3, "rankTo": 3 },
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": false,
    "isHidden": true,
    "isActive": true,
    "sortOrder": 15
  },
  {
    "code": "ALLOMA_2026",
    "name": { "uz": "Alloma 2026" },
    "description": { "uz": "2026-yil reytingida Top 100" },
    "icon": "star",
    "iconUrl": null,
    "style": "GOLD",
    "awardType": "PRIZE",
    "conditionType": "LEADERBOARD_RANK",
    "conditionParams": { "scope": "GLOBAL", "period": "YEAR", "rankFrom": 1, "rankTo": 100 },
    "target": 1,
    "rewardAcorns": 20,
    "showProgressWhenLocked": false,
    "isHidden": true,
    "isActive": true,
    "sortOrder": 16
  }
]
```

</details>

| Maydon | Tur | Qoida |
|---|---|---|
| `code` | string | §1 |
| `name`, `description` | i18n | `uz` majburiy; `description` — shart matni (“5 ta audiokitob tinglang”) |
| `icon` | enum | `flame \| check \| moon \| headphones \| book \| quote \| star \| spark \| trophy` — ilova ichidagi ikonka (`v2_icons.dart`) |
| `iconUrl` | url \| null | SVG/PNG/WebP — bo'lsa `icon` o'rniga |
| `style` | enum | `GOLD \| BLUE` (dizayndagi `on` / `blue`; qulfli ko'rinish — ilovada) |
| `awardType` | enum | `AUTO` — dvigatel; `MANUAL` — admin (§2.17, sabab majburiy); `PRIZE` — g'oliblar tasdiqlanganda (§2.15) |
| `conditionType` | enum \| null | `AUTO` da majburiy; `MANUAL` da `null` bo'lishi mumkin |
| `conditionParams` | object | quyidagi jadval; boshqa turlarda `{}` |
| `target` | int | 1–100 000; progress `current / target` |
| `rewardAcorns` | int | 0–10 000; ochilganda ledger'ga (reytingga kirmaydi — Q4) |
| `showProgressWhenLocked` | bool | `false` — `/me/badges` da qulfli nishonga `progress` berilmaydi |
| `isHidden` | bool | `app-config.badges` da yo'q; `/me/badges` da faqat ochilgandan keyin |
| `isActive`, `sortOrder` | — | §1 |

| `conditionType` | `conditionParams` | Hisoblash (server) |
|---|---|---|
| `BOOKS_OPENED` | — | ochilgan alohida kitoblar (preview hisoblanmaydi — Q16) |
| `BOOKS_FINISHED` | — | tugatilgan alohida kitoblar, e-kitob yoki audio (≥ 95% — Q3) |
| `AUDIOBOOKS_FINISHED` | — | tinglab tugatilgan audio nashrlar |
| `STREAK_DAYS` | — | `streak.current` ≥ `target` |
| `SESSIONS_AFTER_TIME` | `time` (`HH:mm`), `distinctNights` (bool) | `time` dan kun chegarasigacha (03:00) boshlangan hisoblangan sessiyalar; `distinctNights` — bir kecha = 1 (Q2) |
| `SESSIONS_BEFORE_TIME` | `time` (`HH:mm`) | kun chegarasidan (03:00) `time` gacha boshlangan sessiyalar |
| `HIGHLIGHTS_COUNT` | — | saqlangan iqtiboslar |
| `REVIEWS_APPROVED` | — | tasdiqlangan sharhlar |
| `YEARLY_CHALLENGE_DONE` | — | bajarilgan yillik marafonlar (`target` odatda 1) |
| `MINUTES_TOTAL` | — | jami hisoblangan o'qish/tinglash daqiqasi |
| `LEADERBOARD_RANK` | `scope` (`FRIENDS \| GLOBAL`), `period` (`WEEK \| MONTH \| YEAR`), `rankFrom`, `rankTo` (`1 ≤ from ≤ to`) | avtomatik emas — davr yakunida g'olib tasdiqlanganda beriladi |

Server qoidalari:
- Nishon faqat server hodisalarida tekshiriladi (sessiya yakuni, kitob tugashi, sharh tasdiqlanishi, iqtibos, seriya yangilanishi, marafon, reyting yakuni). Ochilganda: `BADGE_UNLOCKED` celebration + `rewardAcorns` ledger'ga.
- `GET /me/badges` (`unlocked`, `total`, `items[]`): `total` = yashirin bo'lmagan faol nishonlar + ochilgan yashirinlar (“6 / 12”). `rarityPercent` — kunlik cron.
- Shart o'zgarsa — qayta hisoblash yo'q, berilgan nishon olib qo'yilmaydi. **Tavsiya:** keyin “qayta hisoblash” tugmasi.
- **Statistika (ixtiyoriy, faqat o'qish):** admin “Egalari” ustuni uchun —
  `GET /admin/gamification/badges/stats` → `{ "items": [{ "code": "STREAK_7", "holders": 570, "rarityPercent": 31 }], "activeUsers": 1840, "updatedAt": "2026-10-20T03:10:00Z" }`. Endpoint bo'lmasa ustunda “—”.

---

## 5. `rewards` — sovg'alar: katalog, yo'l, seriya sovg'alari, qoidalar (aralash)

ADMIN_PANEL §2.9, BACKEND_API §3.11. Bitta hujjat, to'rt qism: `catalog` (faqat server), `road`, `streak`, `rules` (ilovaga).

**Katalog** (sovg'a ta'riflari):

| `code` | `type` | Nom | `params` | Ishlatiladi |
|---|---|---|---|---|
| `FREEZE_1` | `STREAK_FREEZE` | Seriya muzlatgich × 1 | `{ count: 1 }` | `STREAK_7_BOX`, `ROAD_BOX` |
| `AVATARS_KITOBXON` | `AVATAR_PACK` | Kitobxon avatarlari | `{ avatarCodes: ["KITOBXON", "BOGBON"] }` | yo'l 300 (§2, 8-band) |
| `GOLD_TRIAL_3D` | `SUBSCRIPTION_TRIAL` | 3 kunlik Gold sinovi | `{ tier: "GOLD", days: 3, activateWithinDays: 30 }` | yo'l 700, `ROAD_BOX` |
| `GOLD_TRIAL_7D` | `SUBSCRIPTION_TRIAL` | 7 kunlik Gold sinovi | `{ tier: "GOLD", days: 7, activateWithinDays: 30 }` | `LEVEL_BOX` |
| `GIFT_BOX_ROAD` | `GIFT_BOX` | Sovg'a qutisi | `{ boxCode: "ROAD_BOX" }` | yo'l 1 000 (Q1) |
| `PROMO_10` | `PROMO_CODE` | Obunaga 10% chegirma | `{ percent: 10, planIds: [], validDays: 30 }` | yo'l 1 500, `ROAD_BOX` |
| `GOLD_7D` | `SUBSCRIPTION_GRANT` | 7 kun Gold bepul | `{ tier: "GOLD", days: 7 }` | yo'l 2 500 |
| `PRINTED_BOOK` | `PHYSICAL_ITEM` | Falaq Nashr bosma kitobi | `{ requiresAddress: true }`, `stockLimit: null` | yo'l 5 000 |
| `SIGNED_BOOK` | `PHYSICAL_ITEM` | Muallif imzosi bilan kitob | `{ requiresAddress: true }`, `stockLimit: null` | yo'l 15 000 |
| `PROMO_50` | `PROMO_CODE` | Obunaga 50% chegirma | `{ percent: 50, planIds: [], validDays: 30 }` | seriya 30 |
| `GOLD_30D` | `SUBSCRIPTION_GRANT` | 1 oy Gold | `{ tier: "GOLD", days: 30 }` | seriya 100 |

`activateWithinDays: 30`, `validDays: 30`, `ROAD_BOX` og'irliklari — **Tavsiya** (dizaynda yo'q).

**Yo'l** (`road`, “Sovg'alar yo'li · yong'oq yig'ilgani sari”): 300 → `AVATARS_KITOBXON`, 700 → `GOLD_TRIAL_3D`, 1 000 → `GIFT_BOX_ROAD`, 1 500 → `PROMO_10`, 2 500 → `GOLD_7D`, 5 000 → `PRINTED_BOOK`, 15 000 → `SIGNED_BOOK` (“Alloma darajasi sovg'asi”).
**Seriya** (`streak`): 7 → quti `STREAK_7_BOX` (takrorlanadi: 7, 14, 21 … — Q8), 30 → `PROMO_50`, 100 → `GOLD_30D` (bir seriyada bir marta).

<details>
<summary>To'liq JSON</summary>

```json
{
  "catalog": [
    {
      "code": "FREEZE_1",
      "type": "STREAK_FREEZE",
      "title": { "uz": "Seriya muzlatgich × 1" },
      "subtitle": { "uz": "O'tkazib yuborilgan kunda avtomatik ishlaydi" },
      "params": { "count": 1 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 1
    },
    {
      "code": "AVATARS_KITOBXON",
      "type": "AVATAR_PACK",
      "title": { "uz": "Kitobxon avatarlari" },
      "subtitle": { "uz": "2 ta yangi maskot avatari" },
      "params": { "avatarCodes": ["KITOBXON", "BOGBON"] },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 2
    },
    {
      "code": "GOLD_TRIAL_3D",
      "type": "SUBSCRIPTION_TRIAL",
      "title": { "uz": "3 kunlik Gold sinovi" },
      "subtitle": { "uz": "Audiokitoblarni bepul sinab ko'ring" },
      "params": { "tier": "GOLD", "days": 3, "activateWithinDays": 30 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 3
    },
    {
      "code": "GOLD_TRIAL_7D",
      "type": "SUBSCRIPTION_TRIAL",
      "title": { "uz": "7 kunlik Gold sinovi" },
      "subtitle": { "uz": "«Mening sovg'alarim» bo'limidan faollashtiring" },
      "params": { "tier": "GOLD", "days": 7, "activateWithinDays": 30 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 4
    },
    {
      "code": "GIFT_BOX_ROAD",
      "type": "GIFT_BOX",
      "title": { "uz": "Sovg'a qutisi" },
      "subtitle": { "uz": "Ichida tasodifiy sovg'a bor" },
      "params": { "boxCode": "ROAD_BOX" },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 5
    },
    {
      "code": "PROMO_10",
      "type": "PROMO_CODE",
      "title": { "uz": "Obunaga 10% chegirma" },
      "subtitle": { "uz": "Istalgan tarif uchun promokod" },
      "params": { "percent": 10, "planIds": [], "validDays": 30 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 6
    },
    {
      "code": "GOLD_7D",
      "type": "SUBSCRIPTION_GRANT",
      "title": { "uz": "7 kun Gold bepul" },
      "subtitle": { "uz": "Barcha audiokitoblar bir hafta" },
      "params": { "tier": "GOLD", "days": 7 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 7
    },
    {
      "code": "PRINTED_BOOK",
      "type": "PHYSICAL_ITEM",
      "title": { "uz": "Falaq Nashr bosma kitobi" },
      "subtitle": { "uz": "Tanlangan kitob uyingizga yetkaziladi" },
      "params": { "requiresAddress": true },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 8
    },
    {
      "code": "SIGNED_BOOK",
      "type": "PHYSICAL_ITEM",
      "title": { "uz": "Muallif imzosi bilan kitob" },
      "subtitle": { "uz": "Uyingizga yetkaziladi" },
      "params": { "requiresAddress": true },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 9
    },
    {
      "code": "PROMO_50",
      "type": "PROMO_CODE",
      "title": { "uz": "Obunaga 50% chegirma" },
      "subtitle": { "uz": "Istalgan tarif uchun promokod" },
      "params": { "percent": 50, "planIds": [], "validDays": 30 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 10
    },
    {
      "code": "GOLD_30D",
      "type": "SUBSCRIPTION_GRANT",
      "title": { "uz": "1 oy Gold" },
      "subtitle": { "uz": "Barcha audiokitoblar bir oy" },
      "params": { "tier": "GOLD", "days": 30 },
      "iconUrl": null,
      "stockLimit": null,
      "isActive": true,
      "sortOrder": 11
    }
  ],
  "road": [
    {
      "atAcorns": 300,
      "rewardCode": "AVATARS_KITOBXON",
      "title": { "uz": "Kitobxon avatarlari" },
      "subtitle": { "uz": "2 ta yangi maskot avatari" },
      "isActive": true,
      "sortOrder": 1
    },
    {
      "atAcorns": 700,
      "rewardCode": "GOLD_TRIAL_3D",
      "title": { "uz": "3 kunlik Gold sinovi" },
      "subtitle": { "uz": "Audiokitoblarni bepul sinab ko'ring" },
      "isActive": true,
      "sortOrder": 2
    },
    {
      "atAcorns": 1000,
      "rewardCode": "GIFT_BOX_ROAD",
      "title": { "uz": "Sovg'a qutisi" },
      "subtitle": { "uz": "Ichida tasodifiy sovg'a bor" },
      "isActive": true,
      "sortOrder": 3
    },
    {
      "atAcorns": 1500,
      "rewardCode": "PROMO_10",
      "title": { "uz": "Obunaga 10% chegirma" },
      "subtitle": { "uz": "Istalgan tarif uchun promokod" },
      "isActive": true,
      "sortOrder": 4
    },
    {
      "atAcorns": 2500,
      "rewardCode": "GOLD_7D",
      "title": { "uz": "7 kun Gold bepul" },
      "subtitle": { "uz": "Barcha audiokitoblar bir hafta" },
      "isActive": true,
      "sortOrder": 5
    },
    {
      "atAcorns": 5000,
      "rewardCode": "PRINTED_BOOK",
      "title": { "uz": "Falaq Nashr bosma kitobi" },
      "subtitle": { "uz": "Tanlangan kitob uyingizga yetkaziladi" },
      "isActive": true,
      "sortOrder": 6
    },
    {
      "atAcorns": 15000,
      "rewardCode": "SIGNED_BOOK",
      "title": { "uz": "Muallif imzosi bilan kitob" },
      "subtitle": { "uz": "Alloma darajasi sovg'asi" },
      "isActive": true,
      "sortOrder": 7
    }
  ],
  "streak": [
    {
      "streakDays": 7,
      "rewardCode": null,
      "giftBoxCode": "STREAK_7_BOX",
      "title": { "uz": "Muzlatgich" },
      "repeatable": true,
      "isActive": true,
      "sortOrder": 1
    },
    {
      "streakDays": 30,
      "rewardCode": "PROMO_50",
      "giftBoxCode": null,
      "title": { "uz": "50% chegirma" },
      "repeatable": false,
      "isActive": true,
      "sortOrder": 2
    },
    {
      "streakDays": 100,
      "rewardCode": "GOLD_30D",
      "giftBoxCode": null,
      "title": { "uz": "1 oy Gold" },
      "repeatable": false,
      "isActive": true,
      "sortOrder": 3
    }
  ],
  "rules": [
    { "uz": "Yong'oq hech qachon sarflanmaydi — jami yig'ilgani sari sovg'alar o'zi ochiladi." },
    { "uz": "Seriya sovg'alari ketma-ket kunlar uchun beriladi: 7 kunlik quti har 7 kunda takrorlanadi." },
    { "uz": "Muzlatgich o'tkazib yuborilgan kunda avtomatik ishlaydi, ko'pi bilan 2 ta saqlanadi." }
  ]
}
```

</details>

| `type` | `params` | Validatsiya | Berilganda (server) |
|---|---|---|---|
| `STREAK_FREEZE` | `count` | 1–10 | `freezesAvailable += count`, `streak.freezeMaxStored` dan oshmaydi (Q8) |
| `SUBSCRIPTION_TRIAL` | `tier`, `days`, `activateWithinDays` | `SILVER \| GOLD`; 1–365; `null` yoki 1–365 | inventarga `READY`, `activateBefore = berilgan vaqt + activateWithinDays`; “Faollashtirish” → obuna (Q11) |
| `SUBSCRIPTION_GRANT` | `tier`, `days` | `SILVER \| GOLD`; 1–3 650 | darhol obuna / uzaytirish (Q11) |
| `PROMO_CODE` | `percent`, `planIds[]`, `validDays` | 1–100; `[]` — barcha tariflar; `null` yoki ≥ 1 | shaxsiy bir martalik promokod: `source: "REWARD"`, `ownerUserId`, `validUntil` (§2.25) |
| `AVATAR_PACK` | `avatarCodes[]` | ≥ 1, `avatars` da bor | avatarlar ochiladi |
| `PROFILE_FRAME` | `frameCode` | `avatars.frames` da bor | ramka ochiladi |
| `PHYSICAL_ITEM` | `requiresAddress` (+ yuqori darajadagi `stockLimit`) | bool; `null` yoki ≥ 1 | inventar → `claim` (manzil) → yetkazib berish navbati (§2.15.3); `stockLimit` kamayadi |
| `ACORN_BONUS` | `amount` | 1–100 000 | ledger'ga `GIFT_ACORN_BONUS` tizim kodi bilan (D5; reytingga kirmaydi — Q4) |
| `BADGE` | `badgeCode` | `badges` da bor | nishon beriladi |
| `GIFT_BOX` | `boxCode` | `giftBoxes` da bor | yopiq quti inventarga |

Faqat shu turga tegishli `params` kalitlari yuboriladi. `stockLimit` — faqat `PHYSICAL_ITEM` da (boshqasida `null`).

| Qism | Maydonlar | Validatsiya |
|---|---|---|
| `catalog[]` | `code`, `type`, `title` (i18n), `subtitle` (i18n \| null), `params`, `iconUrl`, `stockLimit`, `isActive`, `sortOrder` | §1; `title.uz` majburiy; `params` — yuqoridagi jadval |
| `road[]` | `atAcorns`, `rewardCode`, `title`, `subtitle`, `isActive`, `sortOrder` | `atAcorns` ≥ 1 butun, faollar orasida takrorlanmaydi; `rewardCode` katalogda bor, faol qadam uchun sovg'a ham faol; `title.uz` majburiy |
| `streak[]` | `streakDays`, `rewardCode`, `giftBoxCode`, `title`, `repeatable`, `isActive`, `sortOrder` | `streakDays` 1–3 650, faollar orasida takrorlanmaydi; `rewardCode` va `giftBoxCode` dan **aynan bittasi**; `title.uz` majburiy |
| `rules[]` | i18n | har bandda `uz` majburiy |

`road[].title/subtitle` va `streak[].title` — ilovadagi yozuv (katalogdagidan farq qilishi mumkin: “Alloma darajasi sovg'asi”); admin katalogdan nusxa olib beradi.

Server qoidalari:
- Yo'l sovg'asi `acornsTotal` chegaradan oshganda **avtomatik** beriladi (yong'oq kamaymaydi). `GET /me/rewards` holatlari (`LOCKED | NEXT | READY | CLAIMED | EXPIRED`) va “KEYINGI SOVG'A” (yo'ldagi keyingi faol qadam) — server hisoblaydi.
- Seriya sovg'asi `streak.current` `streakDays` ga yetganda; `repeatable: true` — har karrali kunda (7, 14, 21 …) va seriya uzilib qayta yetganda ham (Q8); `false` — bir seriyada bir marta.
- Arxivlangan sovg'a yangi berilmaydi; faol qadam arxivlangan sovg'aga ishora qilsa → `400`.

---

## 6. `giftBoxes` — sovg'a qutilari (aralash)

ADMIN_PANEL §2.10, BACKEND_API §3.11, Q9.

```json
[
  {
    "code": "STREAK_7_BOX",
    "title": { "uz": "7 kunlik seriya sovg'asi" },
    "eyebrow": { "uz": "7 KUNLIK SERIYA" },
    "trigger": "STREAK_DAYS",
    "triggerValue": 7,
    "contents": [{ "rewardCode": "FREEZE_1", "weight": 100 }],
    "openWithinDays": null,
    "resultMessage": { "uz": "Bir kun o'qiy olmasangiz ham, {streakDays} kunlik seriyangiz saqlanib qoladi." },
    "iconUrl": null,
    "isActive": true,
    "sortOrder": 1
  },
  {
    "code": "LEVEL_BOX",
    "title": { "uz": "Yangi daraja sovg'asi" },
    "eyebrow": { "uz": "YANGI DARAJA" },
    "trigger": "LEVEL_UP",
    "triggerValue": 3,
    "contents": [{ "rewardCode": "GOLD_TRIAL_7D", "weight": 100 }],
    "openWithinDays": null,
    "resultMessage": { "uz": "«Mening sovg'alarim» bo'limidan istalgan vaqtda faollashtiring." },
    "iconUrl": null,
    "isActive": true,
    "sortOrder": 2
  },
  {
    "code": "ROAD_BOX",
    "title": { "uz": "Sovg'a qutisi" },
    "eyebrow": { "uz": "SOVG'ALAR YO'LI" },
    "trigger": "MANUAL",
    "triggerValue": null,
    "contents": [
      { "rewardCode": "FREEZE_1", "weight": 50 },
      { "rewardCode": "GOLD_TRIAL_3D", "weight": 30 },
      { "rewardCode": "PROMO_10", "weight": 20 }
    ],
    "openWithinDays": null,
    "resultMessage": null,
    "iconUrl": null,
    "isActive": true,
    "sortOrder": 3
  }
]
```

| Maydon | Tur | Qoida |
|---|---|---|
| `code` | string | §1 |
| `title` | i18n | `uz` majburiy (“7 kunlik seriya sovg'asi”) |
| `eyebrow` | i18n \| null | “7 KUNLIK SERIYA” |
| `trigger` | enum | `STREAK_DAYS \| LEVEL_UP \| MANUAL \| CAMPAIGN` — qutining manbasi (`readyGifts[].source`, analitika) |
| `triggerValue` | int \| null | `STREAK_DAYS` — kun (majburiy, ≥ 1); `LEVEL_UP` — daraja raqami yoki `null` (istalgan); boshqalarida `null` |
| `contents[]` | `{ rewardCode, weight }` | ≥ 1 ta; `rewardCode` katalogda bor, quti ichida takrorlanmaydi, o'zi-o'zini o'z ichiga olmaydi; `weight` > 0 |
| `openWithinDays` | int \| null | `null` — muddatsiz; 1–365 |
| `resultMessage` | i18n \| null | o'zgaruvchi `{streakDays}`; `null` — chiqqan sovg'aning `subtitle`i |
| `iconUrl` | url \| null | `null` — ilovadagi standart quti |
| `isActive`, `sortOrder` | — | §1 |

Server qoidalari:
- Quti beriladigan joylar: `rewards.streak[].giftBoxCode`, `levels[].unlocks[type=GIFT_BOX].refId`, `GIFT_BOX` turidagi sovg'a (`rewards.catalog`, masalan yo'ldagi 1 000), admin qo'lda (§2.17). `trigger` — faqat manba belgisi.
- **Ochish** (`POST /me/gifts/:id/open`, idempotent): `contents` dan arxivlangan va zaxirasi tugagan (`PHYSICAL_ITEM`, `stockLimit`) sovg'alar chiqariladi, qolganlari og'irlik bo'yicha (`weight / Σ weight`) tasodifiy tanlanadi; natija saqlanadi — qayta ochishda o'zgarmaydi. Hammasi chiqarilsa → `409` va admin'ga signal (Tavsiya: har qutida cheksiz raqamli sovg'a qoldiring).
- Javob: `result.title` — sovg'a nomi (“Seriya muzlatgich × 1”), `result.message` — `resultMessage` (`{streakDays}` server qiymati bilan) yoki sovg'a `subtitle`i.
- Ilova faqat sarlavhalarni o'qiydi (§2); tarkib va ehtimollar faqat serverda.

---

## 7. `avatars` — avatarlar va profil ramkalari (ochiq)

ADMIN_PANEL §2.11, BACKEND_API §3.12, Q15. `{ avatars: [], frames: [] }` → `app-config.avatars`, `app-config.frames`.

| # | `code` | Nom | `unlockType` | `unlockLevel` | |
|---|---|---|---|---|---|
| 1 | `OLMAXON` | Olmaxon | `DEFAULT` | 1 | `isDefault: true` |
| 2 | `KITOBXON` | Kitobxon | `DEFAULT` | 1 | |
| 3 | `BOGBON` | Bog'bon | `DEFAULT` | 1 | |
| 4 | `HAYRATDA` | Hayratda | `LEVEL` | 3 | |
| 5 | `XURSAND` | Xursand | `LEVEL` | 3 | |
| 6 | `OYCHAN` | O'ychan | `LEVEL` | 4 | |
| 7 | `SAYYOH` | Sayyoh | `LEVEL` | 4 | |
| 8 | `FAYLASUF` | Faylasuf | `LEVEL` | 5 | “Special pose avatar” |

Ramkalar: `FRAME_GOLD` “Oltin ramka” — `LEVEL` 3, `#FBC539`; `FRAME_TOP10` “«Top 10» ramkasi” — `PRIZE`, `#4D7DDD`; `FRAME_ALLOMA_2026` “«Alloma 2026» ramkasi” — `PRIZE`, `#F08C14` (sovrin ranglari — Tavsiya).

<details>
<summary>To'liq JSON</summary>

```json
{
  "avatars": [
    {
      "code": "OLMAXON",
      "name": { "uz": "Olmaxon" },
      "imageUrl": null,
      "unlockType": "DEFAULT",
      "unlockLevel": 1,
      "isDefault": true,
      "isActive": true,
      "sortOrder": 1
    },
    {
      "code": "KITOBXON",
      "name": { "uz": "Kitobxon" },
      "imageUrl": null,
      "unlockType": "DEFAULT",
      "unlockLevel": 1,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 2
    },
    {
      "code": "BOGBON",
      "name": { "uz": "Bog'bon" },
      "imageUrl": null,
      "unlockType": "DEFAULT",
      "unlockLevel": 1,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 3
    },
    {
      "code": "HAYRATDA",
      "name": { "uz": "Hayratda" },
      "imageUrl": null,
      "unlockType": "LEVEL",
      "unlockLevel": 3,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 4
    },
    {
      "code": "XURSAND",
      "name": { "uz": "Xursand" },
      "imageUrl": null,
      "unlockType": "LEVEL",
      "unlockLevel": 3,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 5
    },
    {
      "code": "OYCHAN",
      "name": { "uz": "O'ychan" },
      "imageUrl": null,
      "unlockType": "LEVEL",
      "unlockLevel": 4,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 6
    },
    {
      "code": "SAYYOH",
      "name": { "uz": "Sayyoh" },
      "imageUrl": null,
      "unlockType": "LEVEL",
      "unlockLevel": 4,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 7
    },
    {
      "code": "FAYLASUF",
      "name": { "uz": "Faylasuf" },
      "imageUrl": null,
      "unlockType": "LEVEL",
      "unlockLevel": 5,
      "isDefault": false,
      "isActive": true,
      "sortOrder": 8
    }
  ],
  "frames": [
    {
      "code": "FRAME_GOLD",
      "name": { "uz": "Oltin ramka" },
      "imageUrl": null,
      "color": "#FBC539",
      "unlockType": "LEVEL",
      "unlockLevel": 3,
      "isActive": true,
      "sortOrder": 1
    },
    {
      "code": "FRAME_TOP10",
      "name": { "uz": "«Top 10» ramkasi" },
      "imageUrl": null,
      "color": "#4D7DDD",
      "unlockType": "PRIZE",
      "unlockLevel": null,
      "isActive": true,
      "sortOrder": 2
    },
    {
      "code": "FRAME_ALLOMA_2026",
      "name": { "uz": "«Alloma 2026» ramkasi" },
      "imageUrl": null,
      "color": "#F08C14",
      "unlockType": "PRIZE",
      "unlockLevel": null,
      "isActive": true,
      "sortOrder": 3
    }
  ]
}
```

</details>

| Maydon | Tur | Qoida |
|---|---|---|
| `avatars[].code` | string | §1; `PATCH /users/me { avatarId }` qiymati |
| `avatars[].name` | i18n | `uz` majburiy |
| `avatars[].imageUrl` | url \| null | PNG/WebP, kvadrat, ≥ 256 px. `null` faqat ilovada rasmi bor 8 ta kod uchun (yuqoridagi jadval) — yangi avatar uchun majburiy |
| `avatars[].unlockType` | enum | `DEFAULT \| LEVEL \| REWARD \| PRIZE` |
| `avatars[].unlockLevel` | int \| null | `DEFAULT` → `1`; `LEVEL` → 1..N (majburiy); `REWARD`/`PRIZE` → `null` |
| `avatars[].isDefault` | bool | faollar orasida **aynan bitta**, `unlockType: "DEFAULT"` |
| `frames[].code` | string | §1; `PATCH /users/me { frameId }` qiymati |
| `frames[].name` | i18n | `uz` majburiy |
| `frames[].imageUrl` / `color` | url \| null / `#RRGGBB` \| null | kamida bittasi; rasm — shaffof PNG/SVG, avatar ustiga; bo'lmasa rangli halqa |
| `frames[].unlockType` | enum | `LEVEL \| REWARD \| PRIZE` |
| `frames[].unlockLevel` | int \| null | `LEVEL` da majburiy, aks holda `null` |
| `isActive`, `sortOrder` | — | §1; tartib = AvatarSheet tartibi (4 ustun; EditProfile — birinchi 4 tasi) |

Server qoidalari:
- Mavjudlik: `DEFAULT` — hammaga; `LEVEL` — `level ≥ unlockLevel`; `REWARD` — foydalanuvchida shu kodni o'z ichiga olgan `AVATAR_PACK` / `PROFILE_FRAME` sovg'asi bor; `PRIZE` — sovrin sifatida berilgan.
- `PATCH /users/me { avatarId, frameId }` — mavjud bo'lmasa `403 AVATAR_LOCKED` / `FRAME_LOCKED`. `UserDto` ga `avatarId`, `avatarUrl` (`imageUrl`, bo'sh bo'lsa `null`), `frameId`, `frameUrl`.
- Yangi foydalanuvchi — `isDefault` avatar. Avatari arxivlangan foydalanuvchida u qoladi (majburan almashtirilmaydi, §2.17 bundan mustasno), lekin uni boshqalar tanlay olmaydi.
- `imageUrl: null` (ilova ichidagi maskot): ilova `code.toLowerCase()` bo'yicha bundle'dagi rasmni ko'rsatadi (`profile_avatars.dart` id'lari) — mobil bilan kelishilgan qoida.
- Shaxsiy rasm yuklash (`POST/DELETE /users/me/avatar`) ham qoladi (Q15).

---

## 8. Rasm yuklash — `POST /admin/uploads`

Admin rasm tanlanishi bilan darhol yuklaydi va hujjatga faqat URL yozadi (`src/lib/v2/upload.ts`, `UploadUrlInput`).

```
POST /admin/uploads
Content-Type: multipart/form-data
  file    — majburiy
  folder  — ixtiyoriy: levels | badges | rewards | gift-boxes | avatars | frames
→ 200 { data: { "url": "https://cdn.falaq.uz/v2/badges/9f2c….svg", "name": "moon.svg", "size": 1834, "mimeType": "image/svg+xml" } }
```

| Papka | Formatlar | Izoh |
|---|---|---|
| `levels`, `rewards`, `gift-boxes` | PNG, WebP, SVG, JPEG | — |
| `badges`, `frames` | SVG, PNG, WebP | shaffof fon |
| `avatars` | PNG, WebP | kvadrat, ≥ 256 px |

- Hajm: admin ≤ 2 MB tekshiradi; server ham cheklasin (`413`). MIME turi tekshirilsin; SVG ichidagi skriptlar tozalansin (Tavsiya).
- URL **doimiy va ochiq** bo'lsin (R2/CDN; muddatli imzolangan havola emas) — ilova uni keshlaydi.
- Eski faylni o'chirish endpointi kerak emas; hujjatlarda ishlatilmayotgan fayllarni vaqti-vaqti bilan tozalash — Tavsiya.

---

## 9. Lokal sinov va keyingi bosqich

- Admin panel `VITE_V2_MOCK=true` bilan bu kalitlarni brauzerda (localStorage) saqlaydi; nishon statistikasi mock'i — `mock.catalog.ts`.
- Keyingi bosqich (Tavsiya): daraja chegarasi preview'i (§3), nishon “qayta hisoblash” (§4), qoralama → nashr (`effectiveFrom`, ADMIN_PANEL §1.2).
