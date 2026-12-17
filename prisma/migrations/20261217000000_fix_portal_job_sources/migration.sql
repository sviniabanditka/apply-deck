-- Multi-source automations used the automation's primary board for every
-- discovered job, so jobs fetched from other configured portals (Jobico,
-- DOU, etc.) were saved with the primary board's JobSource. Repair existing
-- automated jobs by URL host and ensure the matching JobSource row exists.

-- Jobico
INSERT INTO "JobSource" ("id", "label", "value", "createdBy")
SELECT
    lower(hex(randomblob(4))) || '-' ||
    lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    lower(hex(randomblob(6))),
    'Jobico', 'jobico', u."id"
FROM "User" u
WHERE EXISTS (
    SELECT 1 FROM "Job" j
    WHERE j."userId" = u."id"
      AND j."automationId" IS NOT NULL
      AND (j."jobUrl" LIKE '%://jobico.io/%' OR j."jobUrl" LIKE '%://www.jobico.io/%')
)
AND NOT EXISTS (
    SELECT 1 FROM "JobSource" s
    WHERE s."createdBy" = u."id" AND s."value" = 'jobico'
);
UPDATE "Job"
SET "jobSourceId" = (
    SELECT s."id" FROM "JobSource" s
    WHERE s."createdBy" = "Job"."userId" AND s."value" = 'jobico'
)
WHERE "automationId" IS NOT NULL
  AND ("jobUrl" LIKE '%://jobico.io/%' OR "jobUrl" LIKE '%://www.jobico.io/%');

-- DOU
INSERT INTO "JobSource" ("id", "label", "value", "createdBy")
SELECT
    lower(hex(randomblob(4))) || '-' ||
    lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    lower(hex(randomblob(6))),
    'DOU', 'dou', u."id"
FROM "User" u
WHERE EXISTS (
    SELECT 1 FROM "Job" j
    WHERE j."userId" = u."id"
      AND j."automationId" IS NOT NULL
      AND (j."jobUrl" LIKE '%://jobs.dou.ua/%' OR j."jobUrl" LIKE '%://dou.ua/%')
)
AND NOT EXISTS (
    SELECT 1 FROM "JobSource" s
    WHERE s."createdBy" = u."id" AND s."value" = 'dou'
);
UPDATE "Job"
SET "jobSourceId" = (
    SELECT s."id" FROM "JobSource" s
    WHERE s."createdBy" = "Job"."userId" AND s."value" = 'dou'
)
WHERE "automationId" IS NOT NULL
  AND ("jobUrl" LIKE '%://jobs.dou.ua/%' OR "jobUrl" LIKE '%://dou.ua/%');

-- Djinni
INSERT INTO "JobSource" ("id", "label", "value", "createdBy")
SELECT
    lower(hex(randomblob(4))) || '-' ||
    lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    lower(hex(randomblob(6))),
    'Djinni', 'djinni', u."id"
FROM "User" u
WHERE EXISTS (
    SELECT 1 FROM "Job" j
    WHERE j."userId" = u."id"
      AND j."automationId" IS NOT NULL
      AND (j."jobUrl" LIKE '%://djinni.co/%' OR j."jobUrl" LIKE '%://www.djinni.co/%')
)
AND NOT EXISTS (
    SELECT 1 FROM "JobSource" s
    WHERE s."createdBy" = u."id" AND s."value" = 'djinni'
);
UPDATE "Job"
SET "jobSourceId" = (
    SELECT s."id" FROM "JobSource" s
    WHERE s."createdBy" = "Job"."userId" AND s."value" = 'djinni'
)
WHERE "automationId" IS NOT NULL
  AND ("jobUrl" LIKE '%://djinni.co/%' OR "jobUrl" LIKE '%://www.djinni.co/%');

-- Work.ua
INSERT INTO "JobSource" ("id", "label", "value", "createdBy")
SELECT
    lower(hex(randomblob(4))) || '-' ||
    lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    lower(hex(randomblob(6))),
    'Work.ua', 'workua', u."id"
FROM "User" u
WHERE EXISTS (
    SELECT 1 FROM "Job" j
    WHERE j."userId" = u."id"
      AND j."automationId" IS NOT NULL
      AND j."jobUrl" LIKE '%://work.ua/%'
)
AND NOT EXISTS (
    SELECT 1 FROM "JobSource" s
    WHERE s."createdBy" = u."id" AND s."value" = 'workua'
);
UPDATE "Job"
SET "jobSourceId" = (
    SELECT s."id" FROM "JobSource" s
    WHERE s."createdBy" = "Job"."userId" AND s."value" = 'workua'
)
WHERE "automationId" IS NOT NULL
  AND "jobUrl" LIKE '%://work.ua/%';

-- Robota.ua
INSERT INTO "JobSource" ("id", "label", "value", "createdBy")
SELECT
    lower(hex(randomblob(4))) || '-' ||
    lower(hex(randomblob(2))) || '-4' ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    substr('89ab', 1 + (abs(random()) % 4), 1) ||
    substr(lower(hex(randomblob(2))), 2) || '-' ||
    lower(hex(randomblob(6))),
    'Robota.ua', 'robotaua', u."id"
FROM "User" u
WHERE EXISTS (
    SELECT 1 FROM "Job" j
    WHERE j."userId" = u."id"
      AND j."automationId" IS NOT NULL
      AND j."jobUrl" LIKE '%://robota.ua/%'
)
AND NOT EXISTS (
    SELECT 1 FROM "JobSource" s
    WHERE s."createdBy" = u."id" AND s."value" = 'robotaua'
);
UPDATE "Job"
SET "jobSourceId" = (
    SELECT s."id" FROM "JobSource" s
    WHERE s."createdBy" = "Job"."userId" AND s."value" = 'robotaua'
)
WHERE "automationId" IS NOT NULL
  AND "jobUrl" LIKE '%://robota.ua/%';
