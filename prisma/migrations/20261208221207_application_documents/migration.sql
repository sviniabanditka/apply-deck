-- CreateTable
CREATE TABLE "ApplicationDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "source" TEXT NOT NULL,
    "pdfPath" TEXT,
    "atsScore" INTEGER,
    "atsData" TEXT,
    "jobId" TEXT,
    "workflowRunId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ApplicationDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ApplicationDocument_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ApplicationDocument_userId_createdAt_idx" ON "ApplicationDocument"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ApplicationDocument_userId_kind_idx" ON "ApplicationDocument"("userId", "kind");

-- CreateIndex
CREATE INDEX "ApplicationDocument_userId_title_idx" ON "ApplicationDocument"("userId", "title");
