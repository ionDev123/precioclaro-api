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
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}