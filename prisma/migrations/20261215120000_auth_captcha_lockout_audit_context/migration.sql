ALTER TABLE "User"
  ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "loginBlockedUntil" TIMESTAMP(3);

ALTER TABLE "AuditEvent"
  ADD COLUMN "ipAddress" VARCHAR(45),
  ADD COLUMN "userAgent" VARCHAR(512);

CREATE TABLE "CaptchaChallenge" (
  "tokenHash" VARCHAR(64) NOT NULL,
  "answerHash" VARCHAR(64) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CaptchaChallenge_pkey" PRIMARY KEY ("tokenHash")
);

CREATE INDEX "CaptchaChallenge_expiresAt_idx" ON "CaptchaChallenge"("expiresAt");