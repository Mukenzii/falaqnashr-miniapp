# Falaq backend — STAGING nusxasi

- Manba: `v2` branch, commit `3aa4c02`.
- Stagingdagi kod (`604ae3f`) + undan keyingi ikki hujjat commit'i (admin panel va so'rovnoma kodlari). Prodga hali chiqmagan ishlar shu yerda: dekabr funksiyalari va auth tuzatishlari — farqi `docs/v2/MOBILGA_OZGARISHLAR_2026-12.md`, `docs/v2/ADMINKAGA_OZGARISHLAR_2026-12.md`.

## Arxivda yo'q narsalar (ataylab)

- **`.env`** — maxfiy kalitlar (baza, JWT, `CONTENT_MASTER_KEK`, Payme, R2, Eskiz,
  Telegram) alohida, xavfsiz kanal orqali beriladi. Namuna: `.env.example`.
- **Git tarixi** — faqat kodning joriy holati. Tarix GitHub repozitoriysida.
- `node_modules`, `dist` — `npm ci && npm run build` bilan quriladi.
- Hujjatlarda staging domeni `<STAGING_DOMEN>`, server manzili `<SERVER_IP>` deb
  almashtirilgan — haqiqiy qiymatlar alohida beriladi.

## Boshlash

`CLAUDE.md` (buyruqlar va arxitektura), `docs/v2/STAGING_SETUP.md` (muhit),
`docs/v2/PROD_MIGRATSIYA.md` (prodga chiqarish tartibi).
Deployda **to'liq `npm ci`** (`--omit=dev` buildni yiqitadi).
