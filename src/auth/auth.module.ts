import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OriginGuard } from './origin.guard';
import { SessionGuard } from './session.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, OriginGuard, SessionGuard],
  exports: [AuthService, OriginGuard, SessionGuard],
})
export class AuthModule {}