-- CreateTable
CREATE TABLE "CorpusChunk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "embedding" TEXT,
    "embeddingModel" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CorpusChunk_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "CorpusChunk_userId_sourceType_idx" ON "CorpusChunk"("userId", "sourceType");

-- CreateIndex
CREATE UNIQUE INDEX "CorpusChunk_userId_sourceType_sourceId_hash_key" ON "CorpusChunk"("userId", "sourceType", "sourceId", "hash");
