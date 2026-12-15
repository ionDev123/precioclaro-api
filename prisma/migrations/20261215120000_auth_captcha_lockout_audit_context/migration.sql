ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "loginBlockedUntil" TIMESTAMP(3);

ALTER TABLE "AuditEvent"
  ADD COLUMN IF NOT EXISTS "ipAddress" VARCHAR(45),
  ADD COLUMN IF NOT EXISTS "userAgent" VARCHAR(512);

CREATE TABLE IF NOT EXISTS "CaptchaChallenge" (
  "tokenHash" VARCHAR(64) NOT NULL,
  "answerHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CaptchaChallenge_pkey" PRIMARY KEY ("tokenHash")
);

CREATE INDEX IF NOT EXISTS "CaptchaChallenge_expiresAt_idx" ON "CaptchaChallenge"("expiresAt");