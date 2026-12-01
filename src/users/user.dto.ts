import { IsBoolean, IsEmail, IsIn, IsString, MaxLength } from 'class-validator';
import type { UserRole } from '../auth/roles.decorator';

export class InviteUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @IsIn(['owner', 'manager', 'staff'])
  role!: UserRole;
}

export class UserStatusDto {
  @IsBoolean()
  active!: boolean;
}
