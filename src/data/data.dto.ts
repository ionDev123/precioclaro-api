import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ProductDto {
  @IsInt() @Min(1) id!: number;
  @IsString() @MaxLength(240) nombre!: string;
  @IsOptional() @IsString() @MaxLength(8_000_000) imagen?: string | null;
  @IsString() @MaxLength(160) categoria!: string;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) precio!: number;
  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) precioPromocional?: number | null;
  @IsOptional() @IsDateString({ strict: true }) fechaInicioPromocion?: string | null;
  @IsOptional() @IsDateString({ strict: true }) fechaFinPromocion?: string | null;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) costoPromedio!: number;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(100_000) margen!: number;
  @IsInt() @Min(0) @Max(1_000_000) stock!: number;
  @IsInt() @Min(0) @Max(1_000_000) stockMinimo!: number;
  @IsBoolean() tieneVencimiento!: boolean;
  @IsOptional() @IsDateString({ strict: true }) fechaVencimiento?: string | null;
  @IsOptional() @IsInt() @Min(-1_000_000) @Max(1_000_000) diasParaVencer?: number | null;
  @IsIn(['verde', 'amarillo', 'rojo']) estado!: string;
  @IsString() @MaxLength(100) lote!: string;
  @IsString() @MaxLength(240) proveedor!: string;
  @IsString() @MaxLength(100) codigoBarras!: string;
}

export class SupplierDto {
  @IsInt() @Min(1) id!: number;
  @IsString() @MaxLength(240) nombre!: string;
  @IsString() @MaxLength(80) telefono!: string;
  @IsString() @MaxLength(500) direccion!: string;
  @IsEmail() @MaxLength(254) email!: string;
}

export class CategoryDto {
  @IsInt() @Min(1) id!: number;
  @IsString() @MaxLength(160) nombre!: string;
  @IsString() @MaxLength(1000) descripcion!: string;
  @IsInt() @Min(0) @Max(1_000_000) cantidadProductos!: number;
}

export class PurchaseDto {
  @IsInt() @Min(1) id!: number;
  @IsInt() @Min(1) productoId!: number;
  @IsString() @MaxLength(100) numeroLote!: string;
  @IsDateString({ strict: true }) fechaCompra!: string;
  @IsOptional() @IsDateString({ strict: true }) fechaVencimiento?: string | null;
  @IsInt() @Min(1) @Max(1_000_000) cantidad!: number;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) costoUnitario!: number;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) costoTotal!: number;
  @IsString() @MaxLength(100) numeroFactura!: string;
  @IsString() @MaxLength(240) proveedor!: string;
}

export class PriceHistoryDto {
  @IsInt() @Min(1) id!: number;
  @IsOptional() @IsInt() @Min(1) productoId?: number | null;
  @IsDateString({ strict: true }) fecha!: string;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) precio!: number;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(100_000) margen!: number;
  @IsString() @MaxLength(240) proveedor!: string;
}

export class MovimientoStockDto {
  @IsInt() @Min(1) id!: number;
  @IsInt() @Min(1) productoId!: number;
  @IsIn(['entrada', 'salida', 'ajuste', 'perdida']) tipo!: 'entrada' | 'salida' | 'ajuste' | 'perdida';
  @IsInt() @Min(1) @Max(1_000_000) cantidad!: number;
  @IsInt() @Min(0) @Max(1_000_000) stockAnterior!: number;
  @IsInt() @Min(0) @Max(1_000_000) stockNuevo!: number;
  @IsString() @MaxLength(500) motivo!: string;
  @IsString() @MaxLength(254) usuario!: string;
  @IsDateString({ strict: true }) fecha!: string;
}

export class AuditoriaDto {
  @IsInt() @Min(1) id!: number;
  @IsString() @MaxLength(254) usuario!: string;
  @IsString() @MaxLength(80) accion!: string;
  @IsString() @MaxLength(80) entidad!: string;
  @IsString() @MaxLength(80) entidadId!: string;
  @IsString() @MaxLength(5000) detalle!: string;
  @IsDateString({ strict: true }) fecha!: string;
}

export class DatabaseDto {
  @IsArray() @ArrayMaxSize(10_000) @ValidateNested({ each: true }) @Type(() => ProductDto)
  productos!: ProductDto[];

  @IsArray() @ArrayMaxSize(2_000) @ValidateNested({ each: true }) @Type(() => SupplierDto)
  proveedores!: SupplierDto[];

  @IsArray() @ArrayMaxSize(2_000) @ValidateNested({ each: true }) @Type(() => CategoryDto)
  categorias!: CategoryDto[];

  @IsArray() @ArrayMaxSize(100_000) @ValidateNested({ each: true }) @Type(() => PurchaseDto)
  compras!: PurchaseDto[];

  @IsArray() @ArrayMaxSize(100_000) @ValidateNested({ each: true }) @Type(() => PriceHistoryDto)
  historialPrecios!: PriceHistoryDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(100_000) @ValidateNested({ each: true }) @Type(() => MovimientoStockDto)
  movimientosStock?: MovimientoStockDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(100_000) @ValidateNested({ each: true }) @Type(() => AuditoriaDto)
  auditEventos?: AuditoriaDto[];

  @IsArray() @ArrayMaxSize(10_000) @IsInt({ each: true }) @Min(1, { each: true })
  productosArchivados!: number[];
}