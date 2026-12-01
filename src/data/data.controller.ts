import {
  Body,
  Controller,
  Get,
  Headers,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { OriginGuard } from '../auth/origin.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { DatabaseDto } from './data.dto';
import { DataService } from './data.service';

@Controller('data')
@UseGuards(SessionGuard, RolesGuard)
export class DataController {
  constructor(private readonly dataService: DataService) {}

  @Get()
  read() {
    return this.dataService.read();
  }

  @Put()
  @UseGuards(OriginGuard, RolesGuard)
  @Roles('owner', 'manager', 'staff')
  async replace(
    @Body() data: DatabaseDto,
    @Req() request: AuthenticatedRequest,
    @Headers('if-match') ifMatch?: string,
  ) {
    if (!ifMatch || !/^\d+$/.test(ifMatch)) {
      return this.dataService.throwPreconditionRequired();
    }
    return this.dataService.replace(data, Number(ifMatch), request.user);
  }
}