import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService, AuthenticatedUser } from '../auth/auth.service';
import { InviteUserDto } from './user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async list() {
    return this.prisma.user.findMany({
      select: { id: true, email: true, role: true, isActive: true, createdAt: true, passwordHash: true },
      orderBy: [{ role: 'asc' }, { email: 'asc' }],
    }).then((users) => users.map(({ passwordHash, ...user }) => ({
      ...user,
      pendingActivation: !passwordHash,
    })));
  }

  async invite(dto: InviteUserDto, requester: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw existing.isActive
        ? new ConflictException('Ya existe una cuenta con este correo.')
        : new ConflictException('Ya existe una invitación pendiente para este correo.');
    }

    const user = await this.prisma.user.create({
      data: { email, role: dto.role, passwordHash: null, isActive: false },
      select: { id: true, email: true, role: true, isActive: true },
    });
    try {
      await this.auth.sendPasswordLink(user.id, user.email, 'invite');
      await this.prisma.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: 'invitar_usuario',
          entidad: 'usuario',
          entidadId: String(user.id),
          detalle: `Invitación enviada a ${user.email}.`,
        },
      });
      return { ...user, pendingActivation: true, emailDelivery: 'sent' };
    } catch (error) {
      await this.prisma.user.delete({ where: { id: user.id } });
      throw error;
    }
  }

  async resend(userId: number, requester: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, isActive: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    await this.auth.sendPasswordLink(user.id, user.email, user.passwordHash ? 'reset' : 'invite');
    await this.prisma.auditEvent.create({
      data: {
        usuario: requester.email,
        accion: user.passwordHash ? 'reenviar_restablecimiento' : 'reenviar_invitacion',
        entidad: 'usuario',
        entidadId: String(user.id),
        detalle: `Correo enviado a ${user.email}.`,
      },
    });
    return { ok: true, emailDelivery: 'sent' };
  }

  async setStatus(userId: number, active: boolean, requester: AuthenticatedUser) {
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('Usuario no encontrado.');
    if (target.id === requester.id) throw new BadRequestException('No puedes desactivar tu propia sesión.');

    if (!active && target.role === 'owner') {
      const ownersActive = await this.prisma.user.count({ where: { role: 'owner', isActive: true } });
      if (ownersActive <= 1) throw new BadRequestException('Debe existir al menos un propietario activo.');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { isActive: active } }),
      ...(active ? [] : [this.prisma.session.deleteMany({ where: { userId } })]),
      this.prisma.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: active ? 'activar_usuario' : 'desactivar_usuario',
          entidad: 'usuario',
          entidadId: String(target.id),
          detalle: `${active ? 'Activada' : 'Desactivada'} la cuenta ${target.email}.`,
        },
      }),
    ]);
    return { ok: true };
  }

  async resetPassword(userId: number, requester: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, isActive: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    if (!user.isActive) throw new ForbiddenException('Activa al usuario antes de restablecer su contraseña.');
    await this.auth.sendPasswordLink(user.id, user.email, 'reset');
    await this.prisma.auditEvent.create({
      data: {
        usuario: requester.email,
        accion: 'restablecer_contrasena',
        entidad: 'usuario',
        entidadId: String(user.id),
        detalle: `Enlace de restablecimiento enviado a ${user.email}.`,
      },
    });
    return { ok: true };
  }

  async cancelInvite(userId: number, requester: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, isActive: true, passwordHash: true, role: true },
    });
    if (!user) throw new NotFoundException('Usuario no encontrado.');
    if (user.isActive || user.passwordHash) {
      throw new BadRequestException('Solo puedes cancelar invitaciones pendientes.');
    }

    await this.prisma.$transaction([
      this.prisma.passwordToken.deleteMany({ where: { userId } }),
      this.prisma.user.delete({ where: { id: userId } }),
      this.prisma.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: 'cancelar_invitacion',
          entidad: 'usuario',
          entidadId: String(user.id),
          detalle: `Invitación cancelada para ${user.email}.`,
        },
      }),
    ]);
    return { ok: true };
  }
}
