import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
    if (process.env.NODE_ENV !== 'production') return;
    await this.$executeRawUnsafe(`
      ALTER TABLE "Product"
      ADD COLUMN IF NOT EXISTS "precioPromocional" DECIMAL(12,2),
      ADD COLUMN IF NOT EXISTS "fechaInicioPromocion" VARCHAR(10),
      ADD COLUMN IF NOT EXISTS "fechaFinPromocion" VARCHAR(10)
    `);
    await this.$executeRawUnsafe(`
      ALTER TABLE "User"
      ADD COLUMN IF NOT EXISTS "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "loginBlockedUntil" TIMESTAMP(3)
    `);
    await this.$executeRawUnsafe(`
      ALTER TABLE "AuditEvent"
      ADD COLUMN IF NOT EXISTS "ipAddress" VARCHAR(45),
      ADD COLUMN IF NOT EXISTS "userAgent" VARCHAR(512)
    `);
    await this.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CaptchaChallenge" (
        "tokenHash" VARCHAR(64) NOT NULL PRIMARY KEY,
        "answerHash" VARCHAR(64) NOT NULL,
        "expiresAt" TIMESTAMP(3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await this.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "CaptchaChallenge_expiresAt_idx"
      ON "CaptchaChallenge"("expiresAt")
    `);
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}