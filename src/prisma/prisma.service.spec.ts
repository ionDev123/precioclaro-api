import { PrismaService } from './prisma.service';

describe('PrismaService production schema repair', () => {
  it('creates missing auth and CAPTCHA columns/tables idempotently before serving', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const service = new PrismaService();
    const connect = jest.spyOn(service, '$connect').mockResolvedValue(undefined);
    const execute = jest.spyOn(service, '$executeRawUnsafe').mockResolvedValue(0);

    try {
      await service.onModuleInit();
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
    }

    expect(connect).toHaveBeenCalledTimes(1);
    const statements = execute.mock.calls.map(([statement]) => String(statement));
    expect(statements.some((statement) => statement.includes('"failedLoginAttempts"') && statement.includes('IF NOT EXISTS'))).toBe(true);
    expect(statements.some((statement) => statement.includes('"ipAddress"') && statement.includes('IF NOT EXISTS'))).toBe(true);
    expect(statements.some((statement) => statement.includes('CREATE TABLE IF NOT EXISTS "CaptchaChallenge"'))).toBe(true);
    expect(statements.some((statement) => statement.includes('CREATE INDEX IF NOT EXISTS "CaptchaChallenge_expiresAt_idx"'))).toBe(true);
  });
});