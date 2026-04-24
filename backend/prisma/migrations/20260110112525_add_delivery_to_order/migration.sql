-- CreateEnum
CREATE TYPE "DeliveryType" AS ENUM ('NP', 'MANUAL');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveryType" "DeliveryType" NOT NULL DEFAULT 'MANUAL',
ALTER COLUMN "email" DROP NOT NULL;
