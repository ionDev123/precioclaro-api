import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { AuditService } from './audit.service';

@Controller('audit')
@UseGuards(SessionGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('events')
  events(@Query('usuario') usuario?: string, @Query('entidad') entidad?: string) {
    return this.audit.list({ usuario, entidad });
  }
}
