-- Payme tranzaksiyalari jadvali.
-- Production'da DB_SYNCHRONIZE=false bo'lgani uchun jadval avtomatik yaratilmaydi.
-- Bu skript idempotent — serverda bir marta bajariladi:
--   psql -h 127.0.0.1 -U postgres -d falaq -f deploy/sql/payme_transactions.sql
-- (yoki: PGPASSWORD=... psql ... -f ...)

-- orderType uchun enum tur (TypeORM nomlash konvensiyasiga mos).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payme_transactions_ordertype_enum') THEN
    CREATE TYPE payme_transactions_ordertype_enum AS ENUM ('book', 'subscription');
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS payme_transactions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  "paymeId"     varchar NOT NULL,
  "orderType"   payme_transactions_ordertype_enum NOT NULL,
  "orderId"     uuid NOT NULL,
  "userId"      uuid NOT NULL,
  amount        integer NOT NULL,
  state         integer NOT NULL DEFAULT 1,
  reason        integer,
  "createTime"  bigint NOT NULL,
  "performTime" bigint NOT NULL DEFAULT 0,
  "cancelTime"  bigint NOT NULL DEFAULT 0
);

-- paymeId takrorlanmas (idempotentlik uchun).
CREATE UNIQUE INDEX IF NOT EXISTS "IDX_payme_transactions_paymeId"
  ON payme_transactions ("paymeId");

-- Buyurtma bo'yicha qidiruv (faol tranzaksiya tekshiruvi).
CREATE INDEX IF NOT EXISTS "IDX_payme_transactions_order"
  ON payme_transactions ("orderType", "orderId");

-- Fiskalizatsiya (soliq cheki) maydonlari — kitob va tariflarga.
ALTER TABLE books ADD COLUMN IF NOT EXISTS "mxikCode" varchar;
ALTER TABLE books ADD COLUMN IF NOT EXISTS "packageCode" varchar;
ALTER TABLE books ADD COLUMN IF NOT EXISTS "vatPercent" integer;

ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS "mxikCode" varchar;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS "packageCode" varchar;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS "vatPercent" integer;
