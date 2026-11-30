import { IsEmail, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class SupplierDto {
  @IsOptional() @IsInt() @Min(1) id?: number;
  @IsString() @MaxLength(240) nombre!: string;
  @IsString() @MaxLength(80) telefono!: string;
  @IsString() @MaxLength(500) direccion!: string;
  @IsEmail() @MaxLength(254) email!: string;
}

export class CategoryDto {
  @IsOptional() @IsInt() @Min(1) id?: number;
  @IsString() @MaxLength(160) nombre!: string;
  @IsString() @MaxLength(1000) descripcion!: string;
}
