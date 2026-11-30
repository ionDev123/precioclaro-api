import { IsIn, IsInt, IsString, MaxLength, Min } from 'class-validator';

export class StockMovementDto {
  @IsInt() @Min(1) productoId!: number;
  @IsIn(['entrada', 'salida', 'ajuste', 'perdida']) tipo!: 'entrada' | 'salida' | 'ajuste' | 'perdida';
  @IsInt() @Min(1) cantidad!: number;
  @IsString() @MaxLength(500) motivo!: string;
}
