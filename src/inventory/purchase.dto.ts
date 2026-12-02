import { IsBoolean, IsDateString, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class PurchaseDto {
  @IsInt() @Min(1) productoId!: number;
  @IsString() @MaxLength(100) numeroLote!: string;
  @IsDateString({ strict: true }) fechaCompra!: string;
  @IsOptional() @IsDateString({ strict: true }) fechaVencimiento?: string | null;
  @IsInt() @Min(1) cantidad!: number;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0.01) costoUnitario!: number;
  @IsOptional() @IsString() @MaxLength(100) numeroFactura?: string;
  @IsString() @MaxLength(240) proveedor!: string;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0.01)
  nuevoPrecioVenta?: number;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0.01)
  precio?: number;

  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0.01)
  precioVenta?: number;

  @IsOptional() @IsBoolean()
  actualizarPrecio?: boolean;
}
