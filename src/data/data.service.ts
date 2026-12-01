import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DatabaseDto } from './data.dto';
import { AuthenticatedUser } from '../auth/auth.service';

@Injectable()
export class DataService {
  constructor(private readonly prisma: PrismaService) {}

  async read() {
    const state = await this.prisma.appState.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
    const [productos, proveedores, categorias, compras, historialPrecios, archivados, movimientos, auditoria] = await this.prisma.$transaction([
      this.prisma.product.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.supplier.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.category.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.purchase.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.priceHistory.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.archivedProduct.findMany({ select: { productId: true }, orderBy: { productId: 'asc' } }),
      this.prisma.stockMovement.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.auditEvent.findMany({ orderBy: { id: 'asc' } }),
    ]);

    return {
      initialized: state.initialized,
      revision: state.revision,
      data: {
        productos: productos.map(({ imagen, precio, costoPromedio, margen, ...product }) => ({
          ...product,
          precio: Number(precio),
          costoPromedio: Number(costoPromedio),
          margen: Number(margen),
          ...(imagen ? { imagen } : {}),
        })),
        proveedores,
        categorias,
        compras: compras.map(({ costoUnitario, costoTotal, ...purchase }) => ({
          ...purchase,
          costoUnitario: Number(costoUnitario),
          costoTotal: Number(costoTotal),
        })),
        historialPrecios: historialPrecios.map(({ precio, margen, ...history }) => ({
          ...history,
          precio: Number(precio),
          margen: Number(margen),
        })),
        movimientosStock: movimientos.map((item) => ({
          ...item,
          fecha: item.createdAt.toISOString(),
        })),
        auditEventos: auditoria.map((item) => ({
          id: item.id,
          usuario: item.usuario,
          accion: item.accion,
          entidad: item.entidad,
          entidadId: item.entidadId,
          detalle: item.detalle,
          fecha: item.createdAt.toISOString(),
        })),
        productosArchivados: archivados.map(({ productId }) => productId),
      },
    };
  }

  throwPreconditionRequired(): never {
    throw new HttpException('Se requiere la revisión de datos en If-Match.', HttpStatus.PRECONDITION_REQUIRED);
  }

  async replace(data: DatabaseDto, expectedRevision: number, requester: AuthenticatedUser) {
    this.validateRelations(data);
    try {
      const state = await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.appState.findUnique({ where: { id: 1 } });
        const currentRevision = current?.revision ?? 0;
        if (currentRevision !== expectedRevision) {
          throw new ConflictException({
            error: 'Los datos fueron modificados en otra sesión. Recarga antes de guardar.',
            revision: currentRevision,
          });
        }

        if (requester.role === 'staff') {
          const [currentSuppliers, currentCategories] = await Promise.all([
            transaction.supplier.findMany({ orderBy: { id: 'asc' } }),
            transaction.category.findMany({ orderBy: { id: 'asc' } }),
          ]);
          const suppliersUnchanged = JSON.stringify(data.proveedores
            .map(({ id, nombre, telefono, direccion, email }) => ({ id, nombre, telefono, direccion, email }))
            .sort((left, right) => left.id - right.id))
            === JSON.stringify(currentSuppliers.sort((left, right) => left.id - right.id));
          const categoriesUnchanged = JSON.stringify(data.categorias
            .map(({ id, nombre, descripcion, cantidadProductos }) => ({ id, nombre, descripcion, cantidadProductos }))
            .sort((left, right) => left.id - right.id))
            === JSON.stringify(currentCategories.sort((left, right) => left.id - right.id));
          if (!suppliersUnchanged || !categoriesUnchanged) {
            throw new ForbiddenException('El rol Personal no puede modificar proveedores ni categorías.');
          }
        }

        await transaction.priceHistory.deleteMany();
        await transaction.purchase.deleteMany();
        await transaction.archivedProduct.deleteMany();
        await transaction.stockMovement.deleteMany();
        await transaction.product.deleteMany();
        await transaction.supplier.deleteMany();
        await transaction.category.deleteMany();

        if (data.productos.length) await transaction.product.createMany({ data: data.productos });
        if (data.proveedores.length) await transaction.supplier.createMany({ data: data.proveedores });
        if (data.categorias.length) await transaction.category.createMany({ data: data.categorias });
        if (data.compras.length) {
          await transaction.purchase.createMany({
            data: data.compras.map((item) => ({
              ...item,
              cantidad: item.cantidad ?? 1,
              costoTotal: item.costoTotal ?? item.cantidad * item.costoUnitario,
              numeroFactura: item.numeroFactura ?? '',
            })),
          });
        }
        if (data.historialPrecios.length) {
          await transaction.priceHistory.createMany({
            data: data.historialPrecios.map((item) => ({ ...item, productoId: item.productoId ?? null })),
          });
        }
        if (data.productosArchivados.length) {
          await transaction.archivedProduct.createMany({ data: data.productosArchivados.map((productId) => ({ productId })) });
        }
        if (data.movimientosStock?.length) {
          await transaction.stockMovement.createMany({
            data: data.movimientosStock.map((item) => ({
              id: item.id,
              productoId: item.productoId,
              tipo: item.tipo,
              cantidad: item.cantidad,
              stockAnterior: item.stockAnterior,
              stockNuevo: item.stockNuevo,
              motivo: item.motivo,
              usuario: item.usuario,
              createdAt: new Date(item.fecha),
            })),
          });
        }
        await transaction.auditEvent.create({
          data: {
            usuario: requester.email,
            accion: current?.initialized ? 'actualizar_datos' : 'inicializar_datos',
            entidad: 'inventario',
            entidadId: 'general',
            detalle: `${data.productos.length} productos, ${data.compras.length} compras, ${data.proveedores.length} proveedores y ${data.categorias.length} categorías guardados.`,
          },
        });

        return transaction.appState.upsert({
          where: { id: 1 },
          create: { id: 1, initialized: true, revision: 1 },
          update: { initialized: true, revision: { increment: 1 } },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return { ok: true, revision: state.revision, updatedAt: state.updatedAt };
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Los datos fueron modificados en otra sesión. Recarga antes de guardar.');
      }
      throw error;
    }
  }

  private validateRelations(data: DatabaseDto) {
    const collections = [
      ['productos', data.productos.map((item) => item.id)],
      ['proveedores', data.proveedores.map((item) => item.id)],
      ['categorías', data.categorias.map((item) => item.id)],
      ['compras', data.compras.map((item) => item.id)],
      ['historiales', data.historialPrecios.map((item) => item.id)],
    ] as const;
    for (const [name, ids] of collections) {
      if (new Set(ids).size !== ids.length) throw new ConflictException(`Hay ${name} con identificadores duplicados.`);
    }
    const productIds = new Set(data.productos.map((item) => item.id));
    if (new Set(data.categorias.map((item) => item.nombre.trim().toLocaleLowerCase())).size !== data.categorias.length) {
      throw new ConflictException('Hay nombres de categoría duplicados.');
    }
    if (new Set(data.proveedores.map((item) => item.email.trim().toLocaleLowerCase())).size !== data.proveedores.length) {
      throw new ConflictException('Hay correos de proveedor duplicados.');
    }
    if (data.compras.some((item) => !productIds.has(item.productoId))) {
      throw new ConflictException('Una compra hace referencia a un producto inexistente.');
    }
    if (data.historialPrecios.some((item) => item.productoId != null && !productIds.has(item.productoId))) {
      throw new ConflictException('Un historial hace referencia a un producto inexistente.');
    }
    if (data.productosArchivados.some((productId) => !productIds.has(productId))) {
      throw new ConflictException('El archivado hace referencia a un producto inexistente.');
    }
    if (new Set(data.productosArchivados).size !== data.productosArchivados.length) {
      throw new ConflictException('Hay productos archivados duplicados.');
    }
  }
}