-- Interview invites: calendar uid and cancellation
ALTER TABLE "DocumentSend" ADD COLUMN "icsUid" TEXT;
ALTER TABLE "DocumentSend" ADD COLUMN "cancelledAt" TIMESTAMP(3);
ALTER TABLE "DocumentSend" ADD COLUMN "cancelledById" TEXT;
