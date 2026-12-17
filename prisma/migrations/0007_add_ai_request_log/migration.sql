CREATE TABLE IF NOT EXISTS "AiRequestLog" (
  "id" TEXT PRIMARY KEY,
  "teamId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "AiRequestLog_teamId_createdAt_idx" ON "AiRequestLog"("teamId", "createdAt");
