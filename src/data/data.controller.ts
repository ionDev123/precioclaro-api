import {
  Body,
  Controller,
  Get,
  Headers,
  Put,
  UseGuards,
} from '@nestjs/common';
import { OriginGuard } from '../auth/origin.guard';
import { SessionGuard } from '../auth/session.guard';
import { DatabaseDto } from './data.dto';
import { DataService } from './data.service';

@Controller('data')
@UseGuards(SessionGuard)
export class DataController {
  constructor(private readonly dataService: DataService) {}

  @Get()
  read() {
    return this.dataService.read();
  }

  @Put()
  @UseGuards(OriginGuard)
  async replace(
    @Body() data: DatabaseDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    if (!ifMatch || !/^\d+$/.test(ifMatch)) {
      return this.dataService.throwPreconditionRequired();
    }
    return this.dataService.replace(data, Number(ifMatch));
  }
}