import {
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
  OnModuleInit,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import {
  createHash,
  randomInt,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailerService } from '../mailer/mailer.service';
import { isAcceptableNewPassword } from './password-strength';

const scrypt = (password: string, salt: Buffer, keyLength: number, options: object) =>
  new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey as Buffer);
    });
  });
const scryptOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const cookieName = 'precio_claro_session';

export interface AuthenticatedUser {
  id: number;
  email: string;
  role: string;
}

export interface AuthAccessContext {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly ttlHours = Number(process.env.SESSION_TTL_HOURS ?? 8);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
  ) {}

  async onModuleInit() {
    const userCount = await this.prisma.user.count();
    if (userCount > 0) return;

    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    let password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Configura ADMIN_EMAIL y ADMIN_PASSWORD para crear la cuenta propietaria inicial.');
      }
      password = randomBytes(24).toString('base64url');
      this.logger.warn('Cuenta local inicial: admin@localhost.test');
      this.logger.warn(`Contraseña temporal local: ${password}`);
      await this.createOwner('admin@localhost.test', password);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !isAcceptableNewPassword(password)) {
      throw new Error('ADMIN_EMAIL debe ser válido y ADMIN_PASSWORD tener fortaleza intermedia o fuerte.');
    }
    await this.createOwner(email, password);
    this.logger.log(`Cuenta propietaria inicial creada para ${email}.`);
  }

  private async createOwner(email: string, password: string) {
    const passwordHash = await this.hashPassword(password);
    await this.prisma.user.create({ data: { email, passwordHash, role: 'owner' } });
  }

  async hashPassword(password: string) {
    const salt = randomBytes(16);
    const derivedKey = await scrypt(password, salt, 64, scryptOptions);
    return `scrypt$32768$8$1$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
  }

  private async passwordMatches(password: string, encoded: string) {
    const [algorithm, n, r, p, saltHex, hashHex] = encoded.split('$');
    if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false;
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await scrypt(password, salt, expected.length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: scryptOptions.maxmem,
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  async issueCaptcha() {
    const left = randomInt(2, 13);
    const right = randomInt(2, 13);
    const operator = randomInt(0, 2) === 0 ? '+' : '×';
    const answer = operator === '+' ? left + right : left * right;
    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.digest(token);
    const answerHash = this.digest(`${token}:${answer}`);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await this.prisma.captchaChallenge.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    await this.prisma.captchaChallenge.create({ data: { tokenHash, answerHash, expiresAt } });
    return { captchaToken: token, question: `Resuelve: ${left} ${operator} ${right} = ?`, expiresAt: expiresAt.getTime() };
  }

  async consumeCaptcha(token: string, answer: string) {
    const normalizedToken = token.trim();
    const normalizedAnswer = answer.trim();
    const accepted = await this.prisma.$transaction(async (transaction) => {
      const tokenHash = this.digest(normalizedToken);
      const challenge = await transaction.captchaChallenge.findUnique({ where: { tokenHash } });
      const consumed = await transaction.captchaChallenge.deleteMany({ where: { tokenHash } });
      if (!challenge || challenge.expiresAt <= new Date() || consumed.count !== 1) return false;
      const actual = Buffer.from(this.digest(`${normalizedToken}:${normalizedAnswer}`), 'hex');
      const expected = Buffer.from(challenge.answerHash, 'hex');
      return actual.length === expected.length && timingSafeEqual(actual, expected);
    });

    if (!accepted) throw new BadRequestException('El CAPTCHA es incorrecto o venció. Solicita uno nuevo.');
  }

  async login(email: string, password: string, context: AuthAccessContext = {}) {
    const normalizedEmail = email.trim().toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    const now = new Date();
    if (user?.loginBlockedUntil && user.loginBlockedUntil > now) {
      throw new HttpException('Acceso temporalmente bloqueado. Intenta nuevamente en 15 minutos.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (user?.loginBlockedUntil && user.loginBlockedUntil <= now) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, loginBlockedUntil: null },
      });
    }

    if (!user || !user.isActive || !user.passwordHash) {
      await scrypt(password, Buffer.alloc(16), 64, scryptOptions);
      await this.recordFailedLogin(normalizedEmail, user?.id, context);
      throw new UnauthorizedException('Credenciales inválidas.');
    }
    if (!(await this.passwordMatches(password, user.passwordHash))) {
      await this.recordFailedLogin(user.email, user.id, context);
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const rawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlHours * 60 * 60 * 1000);
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, loginBlockedUntil: null },
      });
      await transaction.session.deleteMany({ where: { expiresAt: { lte: now } } });
      await transaction.session.create({
        data: { tokenHash: this.digest(rawToken), userId: user.id, expiresAt },
      });
      await transaction.auditEvent.create({
        data: {
          usuario: user.email,
          accion: 'iniciar_sesion',
          entidad: 'sesion',
          entidadId: String(user.id),
          detalle: 'Inicio de sesión exitoso.',
          ipAddress: context.ipAddress,
          userAgent: context.userAgent?.slice(0, 512),
        },
      });
    });
    return {
      token: rawToken,
      expiresAt,
      user: { id: user.id, email: user.email, role: user.role } satisfies AuthenticatedUser,
    };
  }

  async getUserFromCookie(cookieHeader?: string): Promise<AuthenticatedUser | null> {
    const token = this.readCookie(cookieHeader, cookieName);
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: this.digest(token) },
      include: { user: { select: { id: true, email: true, role: true } } },
    });
    if (!session || session.expiresAt <= new Date()) return null;
    return session.user;
  }

  async getUserFromToken(rawToken: string): Promise<AuthenticatedUser | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: this.digest(rawToken) },
      include: { user: { select: { id: true, email: true, role: true, isActive: true } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.isActive) return null;
    return { id: session.user.id, email: session.user.email, role: session.user.role };
  }

  async getUserFromBearerHeader(authorization?: string): Promise<AuthenticatedUser | null> {
    const token = this.readBearer(authorization);
    return token ? this.getUserFromToken(token) : null;
  }

  async logout(cookieHeader?: string, context: AuthAccessContext = {}) {
    const token = this.readCookie(cookieHeader, cookieName);
    if (!token) return;

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: this.digest(token) },
      include: { user: { select: { id: true, email: true, role: true } } },
    });
    await this.prisma.session.deleteMany({ where: { tokenHash: this.digest(token) } });

    if (session?.user) {
      await this.prisma.auditEvent.create({
        data: {
          usuario: session.user.email,
          accion: 'cerrar_sesion',
          entidad: 'sesion',
          entidadId: String(session.user.id),
          detalle: 'Cierre de sesión.',
          ipAddress: context.ipAddress,
          userAgent: context.userAgent?.slice(0, 512),
        },
      });
    }
  }

  async logoutBearer(authorization?: string, context: AuthAccessContext = {}) {
    const token = this.readBearer(authorization);
    if (!token) return;
    const tokenHash = this.digest(token);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, email: true } } },
    });
    await this.prisma.session.deleteMany({ where: { tokenHash } });
    if (session?.user) {
      await this.prisma.auditEvent.create({
        data: {
          usuario: session.user.email,
          accion: 'cerrar_sesion',
          entidad: 'sesion',
          entidadId: String(session.user.id),
          detalle: 'Cierre de sesión móvil.',
          ipAddress: context.ipAddress,
          userAgent: context.userAgent?.slice(0, 512),
        },
      });
    }
  }

  private async recordFailedLogin(email: string, userId: number | undefined, context: AuthAccessContext) {
    await this.prisma.$transaction(async (transaction) => {
      let blocked = false;
      if (userId !== undefined) {
        const updated = await transaction.user.update({
          where: { id: userId },
          data: { failedLoginAttempts: { increment: 1 } },
          select: { failedLoginAttempts: true },
        });
        blocked = updated.failedLoginAttempts >= 3;
        if (blocked) {
          await transaction.user.update({
            where: { id: userId },
            data: { loginBlockedUntil: new Date(Date.now() + 15 * 60 * 1000) },
          });
        }
      }
      await transaction.auditEvent.create({
        data: {
          usuario: email,
          accion: 'login_fallido',
          entidad: 'sesion',
          entidadId: userId === undefined ? 'desconocido' : String(userId),
          detalle: blocked ? 'Intento fallido; cuenta bloqueada temporalmente.' : 'Intento de inicio de sesión fallido.',
          ipAddress: context.ipAddress,
          userAgent: context.userAgent?.slice(0, 512),
        },
      });
    });
  }

  async sendPasswordLink(userId: number, email: string, purpose: 'invite' | 'reset') {
    const rawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + (purpose === 'invite' ? 24 : 1) * 60 * 60 * 1000);
    await this.prisma.$transaction([
      this.prisma.passwordToken.deleteMany({ where: { userId, purpose } }),
      this.prisma.passwordToken.create({
        data: { tokenHash: this.digest(rawToken), userId, purpose, expiresAt },
      }),
    ]);

    const origin = process.env.APP_ORIGIN;
    if (!origin) throw new Error('APP_ORIGIN debe estar configurado para enviar enlaces de cuenta.');
    const link = new URL('/restablecer-contrasena', origin);
    link.searchParams.set('token', rawToken);
    try {
      await this.mailer.sendAccountLink(email, link.toString(), purpose);
    } catch (error) {
      await this.prisma.passwordToken.deleteMany({ where: { tokenHash: this.digest(rawToken) } });
      throw error;
    }
  }

  async requestPasswordReset(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user?.isActive || !user.passwordHash) return;
    try {
      await this.sendPasswordLink(user.id, user.email, 'reset');
    } catch (error) {
      this.logger.error('No se pudo enviar un correo de recuperación.');
      throw error;
    }
  }

  async completePasswordSetup(token: string, password: string) {
    const tokenHash = this.digest(token);
    const passwordToken = await this.prisma.passwordToken.findUnique({ where: { tokenHash } });
    if (!passwordToken || passwordToken.expiresAt <= new Date()) {
      if (passwordToken) await this.prisma.passwordToken.deleteMany({ where: { tokenHash } });
      throw new BadRequestException('El enlace venció o ya fue utilizado. Solicita uno nuevo.');
    }

    const passwordHash = await this.hashPassword(password);
    await this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordToken.deleteMany({
        where: { tokenHash, expiresAt: { gt: new Date() } },
      });
      if (consumed.count !== 1) throw new BadRequestException('El enlace venció o ya fue utilizado. Solicita uno nuevo.');
      await transaction.user.update({
        where: { id: passwordToken.userId },
        data: { passwordHash, isActive: true, failedLoginAttempts: 0, loginBlockedUntil: null },
      });
      await transaction.session.deleteMany({ where: { userId: passwordToken.userId } });
    }, { isolationLevel: 'Serializable' });
  }

  cookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict' as const,
      path: '/',
      maxAge: this.ttlHours * 60 * 60 * 1000,
    };
  }

  clearCookieOptions() {
    return { ...this.cookieOptions(), maxAge: 0 };
  }

  private digest(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private readCookie(header: string | undefined, name: string) {
    const pair = header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
    if (!pair) return null;
    try { return decodeURIComponent(pair.slice(name.length + 1)); } catch { return null; }
  }

  private readBearer(authorization?: string) {
    if (!authorization?.startsWith('Bearer ')) return null;
    return authorization.slice(7, authorization.length);
  }
}