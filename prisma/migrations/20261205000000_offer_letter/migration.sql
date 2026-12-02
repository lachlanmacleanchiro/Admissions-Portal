-- Built-in document templates (the offer letter)
ALTER TABLE "DocumentTemplate" ADD COLUMN "systemKey" TEXT;
CREATE UNIQUE INDEX "DocumentTemplate_systemKey_key" ON "DocumentTemplate"("systemKey");

-- The offer letter as sent with each offer
ALTER TABLE "Offer" ADD COLUMN "letterTitle" TEXT;
ALTER TABLE "Offer" ADD COLUMN "letterMarkdown" TEXT;

-- Images used in document templates
CREATE TABLE "TemplateImage" (
    "id" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TemplateImage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TemplateImage_storageKey_key" ON "TemplateImage"("storageKey");
