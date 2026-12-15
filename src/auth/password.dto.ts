import { IsEmail, IsString, MaxLength, MinLength, Validate, ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';
import { isAcceptableNewPassword } from './password-strength';

@ValidatorConstraint({ name: 'acceptablePasswordStrength', async: false })
class AcceptablePasswordStrengthConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && isAcceptableNewPassword(value);
  }

  defaultMessage() {
    return 'La contraseña debe tener fortaleza intermedia o fuerte.';
  }
}

export class PasswordRequestDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class PasswordCompleteDto {
  @IsString()
  @MinLength(12)
  @MaxLength(1024)
  @Validate(AcceptablePasswordStrengthConstraint)
  password!: string;

  @IsString()
  @MaxLength(128)
  token!: string;
}
