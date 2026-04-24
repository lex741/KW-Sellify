-- Stage 9: Orders (statuses + statusUpdatedAt + safe delivery columns naming)
-- NOTE: DeliveryType enum may already exist from Stage 8. Do NOT recreate it.

-- 0) Ensure DeliveryType exists (safe no-op if it already exists)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DeliveryType') THEN
    EXECUTE 'CREATE TYPE "DeliveryType" AS ENUM (''NP'', ''MANUAL'')';
END IF;
END $$;

-- 1) Make OrderStatus canonical:
-- NEW, CONFIRMED, PAID, SHIPPED, COMPLETED, CANCELLED
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OrderStatus_new') THEN
    EXECUTE 'CREATE TYPE "OrderStatus_new" AS ENUM (''NEW'',''CONFIRMED'',''PAID'',''SHIPPED'',''COMPLETED'',''CANCELLED'')';
END IF;
END $$;

-- Convert status column to new enum (mapping legacy values if present)
ALTER TABLE "Order" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "Order"
ALTER COLUMN "status" TYPE "OrderStatus_new"
USING (
  CASE
    WHEN "status"::text = 'PROCESSING' THEN 'CONFIRMED'
    WHEN "status"::text = 'DELIVERED' THEN 'COMPLETED'
    WHEN "status"::text = 'CANCELED' THEN 'CANCELLED'
    ELSE "status"::text
  END
)::"OrderStatus_new";

ALTER TABLE "Order" ALTER COLUMN "status" SET DEFAULT 'NEW';

-- Drop old OrderStatus type if exists and rename new type
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OrderStatus') THEN
    -- only drop if it's not already our canonical renamed version
    -- In our flow, Order.status no longer references OrderStatus at this point.
    EXECUTE 'DROP TYPE "OrderStatus"';
END IF;
EXCEPTION WHEN dependent_objects_still_exist THEN
  -- If something still depends on OrderStatus, we skip dropping to avoid breaking.
  NULL;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'OrderStatus_new') THEN
    EXECUTE 'ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus"';
END IF;
END $$;

-- 2) Rename columns to canonical names (ONLY IF they exist)
DO $$
BEGIN
  -- phone -> customerPhone
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='phone'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='customerPhone'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "phone" TO "customerPhone"';
END IF;

  -- email -> customerEmail
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='email'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='customerEmail'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "email" TO "customerEmail"';
END IF;

  -- deliveryCityRef -> npCityRef
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='deliveryCityRef'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='npCityRef'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "deliveryCityRef" TO "npCityRef"';
END IF;

  -- deliveryCityName -> npCityName
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='deliveryCityName'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='npCityName'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "deliveryCityName" TO "npCityName"';
END IF;

  -- deliveryBranchRef -> npWarehouseRef
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='deliveryBranchRef'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='npWarehouseRef'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "deliveryBranchRef" TO "npWarehouseRef"';
END IF;

  -- deliveryBranchName -> npWarehouseAddress
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='deliveryBranchName'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='npWarehouseAddress'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "deliveryBranchName" TO "npWarehouseAddress"';
END IF;

  -- deliveryAddressManual -> manualAddress
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='deliveryAddressManual'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='manualAddress'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" RENAME COLUMN "deliveryAddressManual" TO "manualAddress"';
END IF;
END $$;

-- Make customerEmail nullable (safe)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Order' AND column_name='customerEmail'
  ) THEN
    EXECUTE 'ALTER TABLE "Order" ALTER COLUMN "customerEmail" DROP NOT NULL';
END IF;
END $$;

-- 3) Add Stage 9 columns (safe)
ALTER TABLE "Order"
    ADD COLUMN IF NOT EXISTS "deliveryType" "DeliveryType",
    ADD COLUMN IF NOT EXISTS "comment" TEXT,
    ADD COLUMN IF NOT EXISTS "statusUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS "currency" "Currency" NOT NULL DEFAULT 'UAH';

-- 4) Backfill deliveryType for existing rows (if null)
UPDATE "Order"
SET "deliveryType" = CASE
                         WHEN "npCityRef" IS NOT NULL
                             OR "npCityName" IS NOT NULL
                             OR "npWarehouseRef" IS NOT NULL
                             OR "npWarehouseAddress" IS NOT NULL
                             THEN 'NP'::"DeliveryType"
                         ELSE 'MANUAL'::"DeliveryType"
    END
WHERE "deliveryType" IS NULL;

-- Enforce not null on deliveryType
ALTER TABLE "Order" ALTER COLUMN "deliveryType" SET NOT NULL;

-- 5) Index for merchant filters
CREATE INDEX IF NOT EXISTS "Order_storeId_status_createdAt_idx"
    ON "Order"("storeId", "status", "createdAt");
