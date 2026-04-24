-- CreateEnum
CREATE TYPE "ServicePointType" AS ENUM ('WAREHOUSE', 'POSTOMAT');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "servicePointType" "ServicePointType";
