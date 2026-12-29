-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'OUT_FOR_DELIVERY';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

-- AlterTable Customer
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "deliveryAddress" TEXT;
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "deliveryCity" TEXT;
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "dataConsentAcceptedAt" TIMESTAMP(3);
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "dataConsentSource" TEXT;

-- AlterTable Order
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentMethodCode" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentMethodLabel" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "outForDeliveryAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "rejectedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "cancelledBy" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "cancelReason" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "statusUpdatedByTelegramId" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "statusUpdatedByName" TEXT;

-- AlterTable Notification
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "recipientChatId" TEXT;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "recipientTelegramId" TEXT;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "telegramMessageId" TEXT;
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "dedupeKey" TEXT;
ALTER TABLE "Notification" ALTER COLUMN "orderId" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "Notification_dedupeKey_idx" ON "Notification"("dedupeKey");
