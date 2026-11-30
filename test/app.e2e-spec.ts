import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { json } from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/auth/auth.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Precio Claro API (e2e)', () => {
  let app: INestApplication;
  const prismaMock = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
  const authMock = {
    getUserFromCookie: jest.fn().mockResolvedValue(null),
    login: jest.fn().mockResolvedValue({
      token: 'opaque-session-token',
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      user: { id: 1, email: 'owner@example.test', role: 'owner' },
    }),
    logout: jest.fn().mockResolvedValue(undefined),
    cookieOptions: jest.fn().mockReturnValue({ httpOnly: true, sameSite: 'strict', path: '/', maxAge: 28_800_000 }),
    clearCookieOptions: jest.fn().mockReturnValue({ httpOnly: true, sameSite: 'strict', path: '/', maxAge: 0 }),
  };

  beforeAll(async () => {
    process.env.APP_ORIGIN = 'http://localhost';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prismaMock)
      .overrideProvider(AuthService).useValue(authMock)
      .compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(json({ limit: '25mb' }));
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde health y requiere sesión para los datos', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok', database: 'postgresql' });

    await request(app.getHttpServer())
      .get('/api/data')
      .expect(401);
  });

  it('crea cookie HttpOnly al iniciar sesión y bloquea origen ajeno', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'https://otro-sitio.example')
      .send({ email: 'owner@example.test', password: 'a-valid-password-123' })
      .expect(403);

    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost')
      .send({ email: 'owner@example.test', password: 'a-valid-password-123' })
      .expect(201);

    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(response.headers['set-cookie'][0]).toContain('SameSite=Strict');
    expect(response.body.user.email).toBe('owner@example.test');
  });

  it('rechaza propiedades adicionales en credenciales', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost')
      .send({ email: 'owner@example.test', password: 'a-valid-password-123', admin: true })
      .expect(400);
  });
});
