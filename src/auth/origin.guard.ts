import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';

@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.headers.origin;
    const allowedOrigin = process.env.APP_ORIGIN
      ? new URL(process.env.APP_ORIGIN).origin
      : `${request.protocol}://${request.get('host')}`;

    let originValue = '';
    try { originValue = origin ? new URL(origin).origin : ''; } catch { originValue = ''; }
    if (!originValue || originValue !== allowedOrigin) {
      throw new ForbiddenException('Origen de solicitud no permitido.');
    }
    return true;
  }
}