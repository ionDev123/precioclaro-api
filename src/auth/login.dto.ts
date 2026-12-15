import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(1024)
  password!: string;

  @IsString()
  @MaxLength(128)
  captchaToken!: string;

  @IsString()
  @MaxLength(8)
  captchaAnswer!: string;
}