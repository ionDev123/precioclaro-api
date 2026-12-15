import { Body, Controller, Get, Param, ParseIntPipe, Post, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { OriginGuard } from '../auth/origin.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { InventoryService } from './inventory.service';
import { StockMovementDto, CreateProductDto, UpdateProductDto, ProductPromotionDto } from './inventory.dto';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PurchaseDto } from './purchase.dto';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';

@Controller('inventory')
@ApiTags('Inventario y compras')
@ApiCookieAuth('precio_claro_session')
@ApiBearerAuth()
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

  @Post('products')
  @UseGuards(OriginGuard, RolesGuard)
  @Roles('owner', 'manager')
  createProduct(@Body() dto: CreateProductDto, @Req() request: AuthenticatedRequest) {
    return this.inventory.createProduct(dto, request.user);
  }

  @Post('products/:id')
  @UseGuards(OriginGuard, RolesGuard)
  @Roles('owner', 'manager')
  updateProduct(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.updateProduct(id, dto, request.user);
  }

  @Post('products/:id/archive')
  @UseGuards(OriginGuard, RolesGuard)
  @Roles('owner', 'manager')
  archiveProduct(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.setProductArchived(id, true, request.user);
  }

  @Post('products/:id/restore')
  @UseGuards(OriginGuard, RolesGuard)
  @Roles('owner', 'manager')
  restoreProduct(
    @Param('id', ParseIntPipe) id: number,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.setProductArchived(id, false, request.user);
  }

  @Patch('products/:id/promotion')
  @UseGuards(OriginGuard, RolesGuard)
  @Roles('owner', 'manager')
  setProductPromotion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ProductPromotionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.setProductPromotion(id, dto, request.user);
  }
}
