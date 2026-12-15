import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import { AuditService } from './audit.service';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';

@Controller('audit')
@ApiTags('Auditoría')
@ApiCookieAuth('precio_claro_session')
@ApiBearerAuth()
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner', 'manager')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('events')
  events(@Query('usuario') usuario?: string, @Query('entidad') entidad?: string) {
    return this.audit.list({ usuario, entidad });
  }
}
