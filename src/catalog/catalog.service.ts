import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CategoryDto, SupplierDto } from './catalog.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  suppliers() {
    return this.prisma.supplier.findMany({ orderBy: { nombre: 'asc' } });
  }

  async saveSupplier(dto: SupplierDto) {
    const email = dto.email.trim().toLowerCase();
    const existingEmail = await this.prisma.supplier.findFirst({ where: { email, ...(dto.id ? { id: { not: dto.id } } : {}) } });
    if (existingEmail) throw new ConflictException('Ya existe un proveedor con este correo.');

    if (dto.id) {
      const result = await this.prisma.supplier.update({
        where: { id: dto.id },
        data: { nombre: dto.nombre.trim(), telefono: dto.telefono.trim(), direccion: dto.direccion.trim(), email },
      });
      await this.prisma.auditEvent.create({ data: { usuario: 'propietario', accion: 'actualizar', entidad: 'proveedor', entidadId: String(result.id), detalle: result.nombre } });
      return result;
    }

    const last = await this.prisma.supplier.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
    const result = await this.prisma.supplier.create({
      data: { id: (last?.id ?? 0) + 1, nombre: dto.nombre.trim(), telefono: dto.telefono.trim(), direccion: dto.direccion.trim(), email },
    });
    await this.prisma.auditEvent.create({ data: { usuario: 'propietario', accion: 'crear', entidad: 'proveedor', entidadId: String(result.id), detalle: result.nombre } });
    return result;
  }

  async deleteSupplier(id: number) {
    const inUse = await this.prisma.product.count({ where: { proveedor: { equals: (await this.prisma.supplier.findUnique({ where: { id } }))?.nombre ?? '' } } });
    if (inUse > 0) throw new BadRequestException('No puedes eliminar un proveedor asociado a productos.');
    const result = await this.prisma.supplier.delete({ where: { id } }).catch(() => { throw new NotFoundException('Proveedor no encontrado.'); });
    await this.prisma.auditEvent.create({ data: { usuario: 'propietario', accion: 'eliminar', entidad: 'proveedor', entidadId: String(id), detalle: result.nombre } });
    return { ok: true };
  }

  categories() {
    return this.prisma.category.findMany({ orderBy: { nombre: 'asc' } });
  }

  async saveCategory(dto: CategoryDto) {
    if (dto.id) {
      const old = await this.prisma.category.findUnique({ where: { id: dto.id } });
      if (!old) throw new NotFoundException('Categoría no encontrada.');
      const duplicate = await this.prisma.category.findFirst({ where: { nombre: dto.nombre.trim(), id: { not: dto.id } } });
      if (duplicate) throw new ConflictException('Ya existe una categoría con ese nombre.');
      const result = await this.prisma.category.update({
        where: { id: dto.id },
        data: { nombre: dto.nombre.trim(), descripcion: dto.descripcion.trim() },
      });
      await this.prisma.product.updateMany({ where: { categoria: old.nombre }, data: { categoria: result.nombre } });
      await this.prisma.auditEvent.create({ data: { usuario: 'propietario', accion: 'actualizar', entidad: 'categoría', entidadId: String(result.id), detalle: result.nombre } });
      return result;
    }

    const duplicate = await this.prisma.category.findUnique({ where: { nombre: dto.nombre.trim() } });
    if (duplicate) throw new ConflictException('Ya existe una categoría con ese nombre.');
    const last = await this.prisma.category.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
    const result = await this.prisma.category.create({ data: { id: (last?.id ?? 0) + 1, nombre: dto.nombre.trim(), descripcion: dto.descripcion.trim(), cantidadProductos: 0 } });
    await this.prisma.auditEvent.create({ data: { usuario: 'propietario', accion: 'crear', entidad: 'categoría', entidadId: String(result.id), detalle: result.nombre } });
    return result;
  }

  async deleteCategory(id: number) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Categoría no encontrada.');
    const inUse = await this.prisma.product.count({ where: { categoria: category.nombre } });
    if (inUse > 0) throw new BadRequestException('No puedes eliminar una categoría utilizada por productos.');
    await this.prisma.category.delete({ where: { id } });
    await this.prisma.auditEvent.create({ data: { usuario: 'propietario', accion: 'eliminar', entidad: 'categoría', entidadId: String(id), detalle: category.nombre } });
    return { ok: true };
  }
}
