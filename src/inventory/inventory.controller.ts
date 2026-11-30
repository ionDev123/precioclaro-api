import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { OriginGuard } from '../auth/origin.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { InventoryService } from './inventory.service';
import { StockMovementDto } from './inventory.dto';
import { PurchaseDto } from './purchase.dto';

@Controller('inventory')
@UseGuards(SessionGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('movements')
  movements(@Query('productoId') productoId?: string) {
    const parsed = productoId ? Number(productoId) : undefined;
    return this.inventory.movimientos(Number.isInteger(parsed) ? parsed : undefined);
  }

  @Post('movements')
  @UseGuards(OriginGuard)
  move(@Body() dto: StockMovementDto, @Req() request: AuthenticatedRequest) {
    return this.inventory.move(dto, request.user);
  }

  @Post('purchases')
  @UseGuards(OriginGuard)
  purchase(@Body() dto: PurchaseDto, @Req() request: AuthenticatedRequest) {
    return this.inventory.purchase(dto, request.user);
  }
}
