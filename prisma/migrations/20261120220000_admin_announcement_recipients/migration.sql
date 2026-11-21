CREATE TYPE "AnnouncementCategory" AS ENUM ('GENERAL', 'SCHEDULE', 'PAYMENT', 'SELECTION');

CREATE TYPE "AnnouncementTargetType" AS ENUM ('ALL', 'WAVE', 'MAJOR', 'STATUS');

CREATE TYPE "AnnouncementEmailStatus" AS ENUM ('SKIPPED', 'PENDING', 'SENT', 'FAILED');

ALTER TABLE "Announcement"
ADD COLUMN "category" "AnnouncementCategory" NOT NULL DEFAULT 'GENERAL',
ADD COLUMN "targetType" "AnnouncementTargetType" NOT NULL DEFAULT 'ALL',
ADD COLUMN "targetValue" TEXT,
ADD COLUMN "attachmentPath" TEXT,
ADD COLUMN "attachmentName" TEXT,
ADD COLUMN "attachmentType" TEXT,
ADD COLUMN "attachmentBytes" INTEGER;

CREATE TABLE "AnnouncementRecipient" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "notificationId" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),
    "emailStatus" "AnnouncementEmailStatus" NOT NULL DEFAULT 'SKIPPED',
    "emailSentAt" TIMESTAMP(3),

    CONSTRAINT "AnnouncementRecipient_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnnouncementRecipient_notificationId_key"
ON "AnnouncementRecipient"("notificationId");

CREATE UNIQUE INDEX "AnnouncementRecipient_announcementId_userId_key"
ON "AnnouncementRecipient"("announcementId", "userId");

CREATE INDEX "AnnouncementRecipient_announcementId_readAt_idx"
ON "AnnouncementRecipient"("announcementId", "readAt");

CREATE INDEX "AnnouncementRecipient_userId_sentAt_idx"
ON "AnnouncementRecipient"("userId", "sentAt");

CREATE INDEX "AnnouncementRecipient_emailStatus_idx"
ON "AnnouncementRecipient"("emailStatus");

CREATE INDEX "Announcement_category_idx" ON "Announcement"("category");

CREATE INDEX "Announcement_targetType_targetValue_idx"
ON "Announcement"("targetType", "targetValue");

ALTER TABLE "AnnouncementRecipient"
ADD CONSTRAINT "AnnouncementRecipient_announcementId_fkey"
FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnnouncementRecipient"
ADD CONSTRAINT "AnnouncementRecipient_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnnouncementRecipient"
ADD CONSTRAINT "AnnouncementRecipient_notificationId_fkey"
FOREIGN KEY ("notificationId") REFERENCES "Notification"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
