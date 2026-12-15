import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { PasswordRequestDto, PasswordCompleteDto } from './password.dto';
import { OriginGuard } from './origin.guard';
import { SessionGuard } from './session.guard';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';

@Controller('auth')
@ApiTags('Autenticación')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  @UseGuards(OriginGuard)
  async login(
    @Body() credentials: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.consumeCaptcha(credentials.captchaToken, credentials.captchaAnswer);
    const session = await this.authService.login(credentials.email, credentials.password, this.accessContext(request));
    response.cookie('precio_claro_session', session.token, this.authService.cookieOptions());
    return { user: session.user, expiresAt: session.expiresAt.getTime() };
  }

  @Get('captcha')
  @Throttle({ default: { limit: 30, ttl: 15 * 60 * 1000 } })
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate')
  captcha() {
    return this.authService.issueCaptcha();
  }

  @Get('session')
  async session(@Req() request: Request) {
    const user = await this.authService.getUserFromCookie(request.headers.cookie);
    if (!user) return { authenticated: false };
    return { authenticated: true, user };
  }

  @Post('logout')
  @UseGuards(OriginGuard)
  @ApiCookieAuth('precio_claro_session')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(request.headers.cookie, this.accessContext(request));
    response.clearCookie('precio_claro_session', this.authService.clearCookieOptions());
    return { ok: true };
  }

  @Post('password/request-reset')
  @Throttle({ default: { limit: 3, ttl: 15 * 60 * 1000 } })
  @UseGuards(OriginGuard)
  async requestPasswordReset(@Body() dto: PasswordRequestDto) {
    try {
      await this.authService.requestPasswordReset(dto.email);
    } catch {
      // Respuesta deliberadamente genérica: no revela si existe el correo ni si falló SMTP.
    }
    return { ok: true, message: 'Si existe una cuenta elegible, recibirás un correo con instrucciones.' };
  }

  @Post('mobile/password/request-reset')
  @Throttle({ default: { limit: 3, ttl: 15 * 60 * 1000 } })
  async requestMobilePasswordReset(@Body() dto: PasswordRequestDto) {
    try {
      await this.authService.requestPasswordReset(dto.email);
    } catch {
      // La respuesta es genérica para no revelar si la cuenta existe o si falló el correo.
    }
    return { ok: true, message: 'Si existe una cuenta elegible, recibirás un correo con instrucciones.' };
  }

  @Post('password/complete')
  @UseGuards(OriginGuard)
  async completePassword(@Body() dto: PasswordCompleteDto) {
    await this.authService.completePasswordSetup(dto.token, dto.password);
    return { ok: true };
  }

  @Post('mobile/password/complete')
  async completeMobilePassword(@Body() dto: PasswordCompleteDto) {
    await this.authService.completePasswordSetup(dto.token, dto.password);
    return { ok: true };
  }

  @Post('mobile/login')
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  async mobileLogin(@Body() credentials: LoginDto, @Req() request: Request) {
    await this.authService.consumeCaptcha(credentials.captchaToken, credentials.captchaAnswer);
    const session = await this.authService.login(credentials.email, credentials.password, this.accessContext(request));
    return { accessToken: session.token, expiresAt: session.expiresAt.getTime(), user: session.user };
  }

  @Get('mobile/captcha')
  @Throttle({ default: { limit: 30, ttl: 15 * 60 * 1000 } })
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate')
  mobileCaptcha() {
    return this.authService.issueCaptcha();
  }

  @Get('mobile/session')
  @UseGuards(SessionGuard)
  @ApiBearerAuth()
  async mobileSession(@Req() request: Request) {
    const user = await this.authService.getUserFromBearerHeader(request.headers.authorization);
    return user ? { authenticated: true, user } : { authenticated: false };
  }

  @Post('mobile/logout')
  @UseGuards(SessionGuard)
  @ApiBearerAuth()
  async mobileLogout(@Req() request: Request) {
    await this.authService.logoutBearer(request.headers.authorization, this.accessContext(request));
    return { ok: true };
  }

  private accessContext(request: Request) {
    const forwardedFor = request.headers['x-forwarded-for'];
    const xRealIp = request.headers['x-real-ip'];
    const cloudflareIp = request.headers['cf-connecting-ip'];
    const headerIp = Array.isArray(cloudflareIp)
      ? cloudflareIp[0]
      : Array.isArray(xRealIp)
        ? xRealIp[0]
        : cloudflareIp ?? xRealIp;

    let ipAddress = typeof headerIp === 'string' && headerIp.trim()
      ? headerIp
      : typeof forwardedFor === 'string' && forwardedFor.trim()
        ? forwardedFor.split(',')[0]
        : Array.isArray(forwardedFor)
          ? forwardedFor[0]
          : request.ip;

    ipAddress = ipAddress
      ?.replace(/^"|"$/g, '')
      .replace(/^\[|\]$/g, '')
      .trim()
      .slice(0, 45);

    const userAgent = request.get('user-agent')?.trim();
    return {
      ipAddress: ipAddress || undefined,
      userAgent: userAgent ? userAgent.slice(0, 512) : undefined,
    };
  }
}