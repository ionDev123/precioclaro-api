import {
  Body,
  Controller,
  Get,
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

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  @UseGuards(OriginGuard)
  async login(
    @Body() credentials: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const session = await this.authService.login(credentials.email, credentials.password);
    response.cookie('precio_claro_session', session.token, this.authService.cookieOptions());
    return { user: session.user, expiresAt: session.expiresAt.getTime() };
  }

  @Get('session')
  async session(@Req() request: Request) {
    const user = await this.authService.getUserFromCookie(request.headers.cookie);
    if (!user) return { authenticated: false };
    return { authenticated: true, user };
  }

  @Post('logout')
  @UseGuards(OriginGuard)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.authService.logout(request.headers.cookie);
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

  @Post('password/complete')
  @UseGuards(OriginGuard)
  async completePassword(@Body() dto: PasswordCompleteDto) {
    await this.authService.completePasswordSetup(dto.token, dto.password);
    return { ok: true };
  }

  @Post('mobile/login')
  @Throttle({ default: { limit: 5, ttl: 15 * 60 * 1000 } })
  async mobileLogin(@Body() credentials: LoginDto) {
    const session = await this.authService.login(credentials.email, credentials.password);
    return { accessToken: session.token, expiresAt: session.expiresAt.getTime(), user: session.user };
  }

  @Get('mobile/session')
  @UseGuards(SessionGuard)
  async mobileSession(@Req() request: Request) {
    const user = await this.authService.getUserFromBearerHeader(request.headers.authorization);
    return user ? { authenticated: true, user } : { authenticated: false };
  }

  @Post('mobile/logout')
  @UseGuards(SessionGuard)
  async mobileLogout(@Req() request: Request) {
    await this.authService.logoutBearer(request.headers.authorization);
    return { ok: true };
  }
}