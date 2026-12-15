import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { OriginGuard } from '../auth/origin.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { CategoryDto, SupplierDto } from './catalog.dto';
import { CatalogService } from './catalog.service';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';

@Controller()
@ApiTags('Catálogo')
@ApiCookieAuth('precio_claro_session')
@ApiBearerAuth()
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner', 'manager')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('suppliers') suppliers() { return this.catalog.suppliers(); }
  @Post('suppliers') @UseGuards(OriginGuard) saveSupplier(@Body() dto: SupplierDto, @Req() request: AuthenticatedRequest) { return this.catalog.saveSupplier(dto, request.user); }
  @Patch('suppliers/:id') @UseGuards(OriginGuard) updateSupplier(@Param('id', ParseIntPipe) id: number, @Body() dto: SupplierDto, @Req() request: AuthenticatedRequest) { return this.catalog.saveSupplier({ ...dto, id }, request.user); }
  @Delete('suppliers/:id') @Roles('owner') @UseGuards(RolesGuard, OriginGuard) deleteSupplier(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.catalog.deleteSupplier(id, request.user); }

  @Get('categories') categories() { return this.catalog.categories(); }
  @Post('categories') @UseGuards(OriginGuard) saveCategory(@Body() dto: CategoryDto, @Req() request: AuthenticatedRequest) { return this.catalog.saveCategory(dto, request.user); }
  @Patch('categories/:id') @UseGuards(OriginGuard) updateCategory(@Param('id', ParseIntPipe) id: number, @Body() dto: CategoryDto, @Req() request: AuthenticatedRequest) { return this.catalog.saveCategory({ ...dto, id }, request.user); }
  @Delete('categories/:id') @Roles('owner') @UseGuards(RolesGuard, OriginGuard) deleteCategory(@Param('id', ParseIntPipe) id: number, @Req() request: AuthenticatedRequest) { return this.catalog.deleteCategory(id, request.user); }
}
