import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';

@Injectable()
export class OriginGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const authorization = request.headers.authorization;
    const authenticatedRequest = request as Request & { user?: { id: number } };
    if (authorization?.startsWith('Bearer ') && authenticatedRequest.user?.id) {
      return true;
    }

    const origin = request.headers.origin;
    const appOrigin = process.env.APP_ORIGIN
      ? new URL(process.env.APP_ORIGIN).origin
      : `${request.protocol}://${request.get('host')}`;

    let originValue = '';
    try { originValue = origin ? new URL(origin).origin : ''; } catch { originValue = ''; }

    const developmentOrigins = new Set([
      'http://127.0.0.1:5173',
      'http://localhost:5173',
    ]);
    const allowed = process.env.NODE_ENV === 'production'
      ? originValue === appOrigin
      : originValue === appOrigin || developmentOrigins.has(originValue);

    if (!originValue || !allowed) {
      throw new ForbiddenException('Origen de solicitud no permitido.');
    }
    return true;
  }
}