-- What staff edited and typed when they sent a document, so it can be reviewed again
ALTER TABLE "DocumentSend" ADD COLUMN "editorSubject" TEXT;
ALTER TABLE "DocumentSend" ADD COLUMN "editorBody" TEXT;
ALTER TABLE "DocumentSend" ADD COLUMN "fieldValues" JSONB;
