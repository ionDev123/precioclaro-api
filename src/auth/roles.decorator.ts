import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'precio-claro-roles';
export type UserRole = 'owner' | 'manager' | 'staff';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
