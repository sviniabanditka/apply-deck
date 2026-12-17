-- AlterTable
ALTER TABLE "CoverLetter" ADD COLUMN "language" TEXT;

-- CreateTable
CREATE TABLE "JobCoverLetter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT NOT NULL,
    "coverLetterId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JobCoverLetter_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobCoverLetter_coverLetterId_fkey" FOREIGN KEY ("coverLetterId") REFERENCES "CoverLetter" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "JobCoverLetter_jobId_idx" ON "JobCoverLetter"("jobId");

-- CreateIndex
CREATE INDEX "JobCoverLetter_coverLetterId_idx" ON "JobCoverLetter"("coverLetterId");

-- CreateIndex
CREATE UNIQUE INDEX "JobCoverLetter_jobId_coverLetterId_key" ON "JobCoverLetter"("jobId", "coverLetterId");

-- Backfill existing job -> cover letter links so the new relation matches
-- the legacy Job.coverLetterId pointer.
INSERT OR IGNORE INTO "JobCoverLetter" ("id", "jobId", "coverLetterId", "createdAt")
SELECT
    lower(hex(randomblob(4))) || '-' ||
    lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    lower(hex(randomblob(6))),
    "id",
    "coverLetterId",
    CURRENT_TIMESTAMP
FROM "Job"
WHERE "coverLetterId" IS NOT NULL;

UPDATE "CoverLetter"
SET "language" = 'en'
WHERE "id" IN (SELECT "coverLetterId" FROM "Job" WHERE "coverLetterId" IS NOT NULL);
