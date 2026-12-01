-- AlterEnum
ALTER TYPE "OfferResponseStatus" ADD VALUE 'DEFERRED';
ALTER TYPE "OfferResponseStatus" ADD VALUE 'SOFT_DECLINED';

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "formCategory" "StudentCategory",
ADD COLUMN     "academicYear" INTEGER,
ADD COLUMN     "depositAmount" INTEGER,
ADD COLUMN     "paymentLink" TEXT,
ADD COLUMN     "signedName" TEXT,
ADD COLUMN     "signedEmail" TEXT,
ADD COLUMN     "signatureImage" TEXT,
ADD COLUMN     "depositAcknowledged" BOOLEAN NOT NULL DEFAULT false;
