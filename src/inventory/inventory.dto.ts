import { IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class StockMovementDto {
  @IsInt() @Min(1) productoId!: number;
  @IsIn(['entrada', 'salida', 'ajuste', 'perdida']) tipo!: 'entrada' | 'salida' | 'ajuste' | 'perdida';
  @IsInt() @Min(1) cantidad!: number;
  @IsString() @MaxLength(500) motivo!: string;
}

export class CreateProductDto {
  @IsOptional() @IsInt() @Min(1)
  id?: number;

  @IsString() @MaxLength(240)
  @IsNotEmpty()
  nombre!: string;

  @IsOptional() @IsString() @MaxLength(8_000_000)
  imagen?: string | null;

  @IsString() @MaxLength(160)
  @IsNotEmpty()
  categoria!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0)
  precio!: number;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0)
  precioPromocional?: number | null;

  @IsOptional() @IsDateString({ strict: true })
  fechaInicioPromocion?: string | null;

  @IsOptional() @IsDateString({ strict: true })
  fechaFinPromocion?: string | null;

  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0)
  costoPromedio!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(100_000)
  margen!: number;

  @IsInt() @Min(0) @Max(1_000_000)
  stock!: number;

  @IsInt() @Min(0) @Max(1_000_000)
  stockMinimo!: number;

  @IsString() @MaxLength(100)
  @IsNotEmpty()
  lote!: string;

  @IsString() @MaxLength(240)
  @IsNotEmpty()
  proveedor!: string;

  @IsString() @MaxLength(100)
  codigoBarras!: string;

  @IsOptional() @IsBoolean()
  tieneVencimiento?: boolean;

  @IsOptional() @IsString()
  fechaVencimiento?: string | null;

  @IsOptional() @IsInt()
  diasParaVencer?: number | null;

  @IsOptional() @IsIn(['verde', 'amarillo', 'rojo'])
  estado?: 'verde' | 'amarillo' | 'rojo';
}

export class UpdateProductDto {
  @IsOptional() @IsString() @MaxLength(240)
  nombre?: string;

  @IsOptional() @IsString() @MaxLength(8_000_000)
  imagen?: string | null;

  @IsOptional() @IsString() @MaxLength(160)
  categoria?: string;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0)
  precio?: number;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0)
  precioPromocional?: number | null;

  @IsOptional() @IsDateString({ strict: true })
  fechaInicioPromocion?: string | null;

  @IsOptional() @IsDateString({ strict: true })
  fechaFinPromocion?: string | null;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0)
  costoPromedio?: number;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(100_000)
  margen?: number;

  @IsOptional() @IsInt() @Min(0) @Max(1_000_000)
  stock?: number;

  @IsOptional() @IsInt() @Min(0) @Max(1_000_000)
  stockMinimo?: number;

  @IsOptional() @IsString() @MaxLength(100)
  lote?: string;

  @IsOptional() @IsString() @MaxLength(240)
  proveedor?: string;

  @IsOptional() @IsString() @MaxLength(100)
  codigoBarras?: string;

  @IsOptional() @IsBoolean()
  tieneVencimiento?: boolean;

  @IsOptional() @IsString()
  fechaVencimiento?: string | null;

  @IsOptional() @IsInt()
  diasParaVencer?: number | null;

  @IsOptional() @IsIn(['verde', 'amarillo', 'rojo'])
  estado?: 'verde' | 'amarillo' | 'rojo';
}

export class ProductPromotionDto {
  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0.01)
  precioPromocional?: number | null;

  @IsOptional() @IsDateString({ strict: true })
  fechaInicioPromocion?: string | null;

  @IsOptional() @IsDateString({ strict: true })
  fechaFinPromocion?: string | null;
}
