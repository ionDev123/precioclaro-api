import { createHash } from 'node:crypto';
import { HttpException, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';

describe('AuthService security flows', () => {
  it('consumes a CAPTCHA challenge once and rejects reuse', async () => {
    let challenge: { answerHash: string; expiresAt: Date } | null = null;
    let consumed = false;
    const prisma = {
      captchaChallenge: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn(({ data }) => { challenge = data; return Promise.resolve(data); }),
      },
      $transaction: jest.fn(async (work: (tx: unknown) => Promise<unknown>) => work({
        captchaChallenge: {
          findUnique: jest.fn(async () => challenge),
          deleteMany: jest.fn(async () => {
            if (consumed || !challenge) return { count: 0 };
            consumed = true;
            return { count: 1 };
          }),
        },
      })),
    };
    const service = new AuthService(prisma as never, {} as never);
    const issued = await service.issueCaptcha();
    const match = issued.question.match(/(\d+) ([+×]) (\d+)/);
    expect(match).not.toBeNull();
    const left = Number(match?.[1]);
    const right = Number(match?.[3]);
    const answer = match?.[2] === '+' ? left + right : left * right;
    const expectedHash = createHash('sha256').update(`${issued.captchaToken}:${answer}`).digest('hex');
    challenge = { answerHash: expectedHash, expiresAt: new Date(Date.now() + 60_000) };

    await expect(service.consumeCaptcha(issued.captchaToken, String(answer))).resolves.toBeUndefined();
    await expect(service.consumeCaptcha(issued.captchaToken, String(answer))).rejects.toThrow('CAPTCHA');
  });

  it('blocks an account after three invalid passwords for fifteen minutes', async () => {
    const user = {
      id: 8,
      email: 'person@example.test',
      role: 'staff',
      isActive: true,
      passwordHash: 'invalid-hash',
      failedLoginAttempts: 0,
      loginBlockedUntil: null as Date | null,
    };
    const transaction = {
      user: {
        update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          if (data.failedLoginAttempts && typeof data.failedLoginAttempts === 'object') {
            user.failedLoginAttempts += 1;
          }
          if (typeof data.failedLoginAttempts === 'number') user.failedLoginAttempts = data.failedLoginAttempts;
          if ('loginBlockedUntil' in data) user.loginBlockedUntil = data.loginBlockedUntil as Date | null;
          return { ...user, failedLoginAttempts: user.failedLoginAttempts };
        }),
      },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      user: { findUnique: jest.fn(async () => ({ ...user })) },
      $transaction: jest.fn(async (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction)),
    };
    const service = new AuthService(prisma as never, {} as never);

    for (let attempt = 0; attempt < 3; attempt++) {
      await expect(service.login(user.email, 'incorrect-password')).rejects.toThrow('Credenciales inválidas');
    }
    expect(user.loginBlockedUntil?.getTime()).toBeGreaterThan(Date.now());
    const blockedError = await service.login(user.email, 'incorrect-password').catch((error: unknown) => error);
    expect(blockedError).toBeInstanceOf(HttpException);
    expect((blockedError as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });
});