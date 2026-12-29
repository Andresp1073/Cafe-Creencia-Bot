-- AlterTable
ALTER TABLE "Order" ADD COLUMN "orderDate" TEXT,
ADD COLUMN "dailyNumber" INTEGER,
ADD COLUMN "readyAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "OrderDailyCounter" (
    "orderDate" TEXT NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderDailyCounter_pkey" PRIMARY KEY ("orderDate")
);

-- Backfill daily numbers for existing orders using the Colombia business day.
WITH numbered AS (
    SELECT
        "id",
        to_char(
            "placedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bogota',
            'YYYYMMDD'
        ) AS order_date,
        row_number() OVER (
            PARTITION BY to_char(
                "placedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bogota',
                'YYYYMMDD'
            )
            ORDER BY "placedAt" ASC, "id" ASC
        )::INTEGER AS daily_number
    FROM "Order"
)
UPDATE "Order" AS orders
SET
    "orderDate" = numbered.order_date,
    "dailyNumber" = numbered.daily_number
FROM numbered
WHERE orders."id" = numbered."id";

-- Seed counters so the next order of each day continues the sequence.
INSERT INTO "OrderDailyCounter" ("orderDate", "lastNumber", "updatedAt")
SELECT "orderDate", MAX("dailyNumber"), CURRENT_TIMESTAMP
FROM "Order"
WHERE "orderDate" IS NOT NULL
GROUP BY "orderDate"
ON CONFLICT ("orderDate") DO UPDATE
SET
    "lastNumber" = GREATEST("OrderDailyCounter"."lastNumber", EXCLUDED."lastNumber"),
    "updatedAt" = CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "Order_orderDate_dailyNumber_key" ON "Order"("orderDate", "dailyNumber");
