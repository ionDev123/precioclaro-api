import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { OriginGuard } from '../auth/origin.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SessionGuard } from '../auth/session.guard';
import { CategoryDto, SupplierDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

@Controller()
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner', 'manager')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('suppliers') suppliers() { return this.catalog.suppliers(); }
  @Post('suppliers') @UseGuards(OriginGuard) saveSupplier(@Body() dto: SupplierDto) { return this.catalog.saveSupplier(dto); }
  @Patch('suppliers/:id') @UseGuards(OriginGuard) updateSupplier(@Param('id', ParseIntPipe) id: number, @Body() dto: SupplierDto) { return this.catalog.saveSupplier({ ...dto, id }); }
  @Delete('suppliers/:id') @UseGuards(OriginGuard) deleteSupplier(@Param('id', ParseIntPipe) id: number) { return this.catalog.deleteSupplier(id); }

  @Get('categories') categories() { return this.catalog.categories(); }
  @Post('categories') @UseGuards(OriginGuard) saveCategory(@Body() dto: CategoryDto) { return this.catalog.saveCategory(dto); }
  @Patch('categories/:id') @UseGuards(OriginGuard) updateCategory(@Param('id', ParseIntPipe) id: number, @Body() dto: CategoryDto) { return this.catalog.saveCategory({ ...dto, id }); }
  @Delete('categories/:id') @UseGuards(OriginGuard) deleteCategory(@Param('id', ParseIntPipe) id: number) { return this.catalog.deleteCategory(id); }
}
