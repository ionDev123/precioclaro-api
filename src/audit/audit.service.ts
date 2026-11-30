import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  list(filtros?: { usuario?: string; entidad?: string }) {
    return this.prisma.auditEvent.findMany({
      where: {
        ...(filtros?.usuario ? { usuario: { contains: filtros.usuario, mode: 'insensitive' } } : {}),
        ...(filtros?.entidad ? { entidad: filtros.entidad } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }
}
