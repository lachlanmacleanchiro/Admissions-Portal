-- Interviews the applicant cancelled from their portal
ALTER TABLE "DocumentSend" ADD COLUMN "cancelledByStudent" BOOLEAN NOT NULL DEFAULT false;
