import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Patch, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { OriginGuard } from '../auth/origin.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { InviteUserDto, UserStatusDto } from './user.dto';
import { UsersService } from './users.service';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';

@Controller('users')
@ApiTags('Usuarios')
@ApiCookieAuth('precio_claro_session')
@ApiBearerAuth()
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post('invite')
  @UseGuards(OriginGuard)
  invite(@Body() dto: InviteUserDto, @Req() request: AuthenticatedRequest) {
    return this.users.invite(dto, request.user);
  }

  @Post(':id/resend')
  @Throttle({ default: { limit: 3, ttl: 15 * 60 * 1000 } })
  @UseGuards(OriginGuard)
  resend(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.users.resend(id, request.user);
  }

  @Post(':id/reset-password')
  @Throttle({ default: { limit: 3, ttl: 15 * 60 * 1000 } })
  @UseGuards(OriginGuard)
  resetPassword(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) {
    return this.users.resetPassword(id, request.user);
  }

  @Patch(':id/status')
  @UseGuards(OriginGuard)
  setStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UserStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.setStatus(id, dto.active, request.user);
  }

  @Delete(':id/invite')
  @UseGuards(OriginGuard)
  cancelInvite(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.cancelInvite(id, request.user);
  }
}
