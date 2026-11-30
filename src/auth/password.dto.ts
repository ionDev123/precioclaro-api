import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class PasswordRequestDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class PasswordCompleteDto {
  @IsString()
  @MinLength(12)
  @MaxLength(1024)
  password!: string;

  @IsString()
  @MaxLength(128)
  token!: string;
}
