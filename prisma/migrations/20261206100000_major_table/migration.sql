UPDATE "Major"
SET "description" = ''
WHERE "description" IS NULL;

ALTER TABLE "Major"
  ADD COLUMN "shortDescription" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "careerProspects" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ALTER COLUMN "description" SET NOT NULL,
  ALTER COLUMN "description" SET DEFAULT '',
  ALTER COLUMN "quota" SET DEFAULT 40;

UPDATE "Major"
SET "quota" = 40
WHERE "code" IN ('RPL', 'TKJ') AND "quota" = 120;

CREATE INDEX "Major_sortOrder_idx" ON "Major"("sortOrder");
