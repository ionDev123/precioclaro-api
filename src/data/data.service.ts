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
        productos: productos.map(({ imagen, precio, precioPromocional, costoPromedio, margen, ...product }) => ({
          ...product,
          precio: Number(precio),
          precioPromocional: precioPromocional != null ? Number(precioPromocional) : null,
          costoPromedio: Number(costoPromedio),
          margen: Number(margen),
          tieneVencimiento: false,
          fechaVencimiento: null,
          diasParaVencer: null,
          estado: product.stock <= product.stockMinimo ? 'rojo' : 'verde',
          ...(imagen ? { imagen } : {}),
        })),
        proveedores,
        categorias,
        compras: compras.map(({ costoUnitario, costoTotal, ...purchase }) => ({
          ...purchase,
          fechaVencimiento: null,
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
        if (!current?.initialized && requester.role !== 'owner') {
          throw new ForbiddenException('Solo Propietario puede inicializar los datos del negocio.');
        }

        const [currentProducts, currentSuppliers, currentCategories, currentPurchases, currentHistory, currentArchived, currentMovements] = await Promise.all([
          transaction.product.findMany({ orderBy: { id: 'asc' } }),
          transaction.supplier.findMany({ orderBy: { id: 'asc' } }),
          transaction.category.findMany({ orderBy: { id: 'asc' } }),
          transaction.purchase.findMany({ orderBy: { id: 'asc' } }),
          transaction.priceHistory.findMany({ orderBy: { id: 'asc' } }),
          transaction.archivedProduct.findMany({ orderBy: { productId: 'asc' } }),
          transaction.stockMovement.findMany({ orderBy: { id: 'asc' } }),
        ]);

        if (requester.role !== 'owner' && current?.initialized) {
          const ensureExistingIds = (collection: string, existingIds: number[], incomingIds: number[]) => {
            const incoming = new Set(incomingIds);
            if (existingIds.some((id) => !incoming.has(id))) {
              throw new ForbiddenException(`El rol ${requester.role} no puede eliminar registros de ${collection}.`);
            }
          };
          ensureExistingIds('productos', currentProducts.map((item) => item.id), data.productos.map((item) => item.id));
          ensureExistingIds('proveedores', currentSuppliers.map((item) => item.id), data.proveedores.map((item) => item.id));
          ensureExistingIds('categorías', currentCategories.map((item) => item.id), data.categorias.map((item) => item.id));
          ensureExistingIds('compras', currentPurchases.map((item) => item.id), data.compras.map((item) => item.id));
          ensureExistingIds('historial de precios', currentHistory.map((item) => item.id), data.historialPrecios.map((item) => item.id));
        }

        if (requester.role === 'staff') {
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
          if (JSON.stringify([...data.productosArchivados].sort((a, b) => a - b))
            !== JSON.stringify(currentArchived.map((item) => item.productId).sort((a, b) => a - b))) {
            throw new ForbiddenException('El rol Personal no puede archivar ni restaurar productos.');
          }

          const newPurchaseProducts = new Set(data.compras
            .filter((purchase) => !currentPurchases.some((existing) => existing.id === purchase.id))
            .map((purchase) => purchase.productoId));
          const existingIds = new Set(currentProducts.map((item) => item.id));
          if (data.productos.some((product) => existingIds.has(product.id) && !newPurchaseProducts.has(product.id))) {
            const previousById = new Map(currentProducts.map((item) => [item.id, item]));
            for (const product of data.productos) {
              const previous = previousById.get(product.id);
              if (!previous || newPurchaseProducts.has(product.id)) continue;
              if (Number(previous.stock) !== product.stock) {
                throw new ForbiddenException('Personal debe registrar entradas, salidas o ajustes desde el detalle del producto.');
              }
            }
          }
          const incomingProducts = new Map(data.productos.map((product) => [product.id, product]));
          for (const previous of currentProducts) {
            const next = incomingProducts.get(previous.id);
            if (!next) continue;
            const fixedFieldsChanged = previous.nombre !== next.nombre
              || (previous.imagen ?? null) !== (next.imagen ?? null)
              || previous.categoria !== next.categoria
              || previous.codigoBarras !== next.codigoBarras
              || previous.lote !== next.lote
              || Number(previous.margen) !== next.margen
              || previous.stockMinimo !== next.stockMinimo;
            const purchaseFieldsChanged = Number(previous.costoPromedio) !== next.costoPromedio
              || Number(previous.precio) !== next.precio
              || previous.proveedor !== next.proveedor;
            if (fixedFieldsChanged || (purchaseFieldsChanged && !newPurchaseProducts.has(previous.id))) {
              throw new ForbiddenException('Personal puede registrar productos y operaciones de stock; para editar datos o precios contacta a un Supervisor.');
            }
          }
        }

        const auditRows: Prisma.AuditEventCreateManyInput[] = [];
        const logChange = (accion: string, entidad: string, id: number, detalle: string) => {
          auditRows.push({ usuario: requester.email, accion, entidad, entidadId: String(id), detalle });
        };
        const oldProducts = new Map(currentProducts.map((item) => [item.id, item]));
        for (const product of data.productos) {
          const previous = oldProducts.get(product.id);
          if (!previous) {
            logChange('crear_producto', 'producto', product.id, `Creó ${product.nombre}; código ${product.codigoBarras || 'sin código'}, stock ${product.stock}, mínimo ${product.stockMinimo}, precio Bs. ${product.precio.toFixed(2)}.`);
            continue;
          }
          const changes: string[] = [];
          const addChange = (label: string, before: string | number, after: string | number) => {
            if (before !== after) changes.push(`${label}: ${before} → ${after}`);
          };
          addChange('nombre', previous.nombre, product.nombre);
          addChange('código', previous.codigoBarras, product.codigoBarras);
          addChange('categoría', previous.categoria, product.categoria);
          addChange('proveedor', previous.proveedor, product.proveedor);
          addChange('costo', Number(previous.costoPromedio), product.costoPromedio);
          addChange('precio', Number(previous.precio), product.precio);
          addChange('margen', Number(previous.margen), product.margen);
          addChange('stock', previous.stock, product.stock);
          addChange('stock mínimo', previous.stockMinimo, product.stockMinimo);
          if ((previous.imagen ?? null) !== (product.imagen ?? null)) changes.push('imagen actualizada');
          if (changes.length) logChange('actualizar_producto', 'producto', product.id, `${product.nombre}: ${changes.join('; ')}.`);
        }
        for (const previous of currentProducts) {
          if (!data.productos.some((item) => item.id === previous.id)) {
            logChange('eliminar_producto', 'producto', previous.id, `Eliminó el producto ${previous.nombre}.`);
          }
        }
        for (const supplier of data.proveedores) {
          const previous = currentSuppliers.find((item) => item.id === supplier.id);
          if (!previous) logChange('crear_proveedor', 'proveedor', supplier.id, `Creó proveedor ${supplier.nombre}.`);
          else if (previous.nombre !== supplier.nombre || previous.telefono !== supplier.telefono || previous.direccion !== supplier.direccion || previous.email !== supplier.email) {
            logChange('actualizar_proveedor', 'proveedor', supplier.id, `Actualizó ${previous.nombre}: nombre, teléfono, dirección o correo modificados.`);
          }
        }
        for (const category of data.categorias) {
          const previous = currentCategories.find((item) => item.id === category.id);
          if (!previous) logChange('crear_categoria', 'categoría', category.id, `Creó categoría ${category.nombre}.`);
          else if (previous.nombre !== category.nombre || previous.descripcion !== category.descripcion) {
            logChange('actualizar_categoria', 'categoría', category.id, `Actualizó categoría ${previous.nombre} → ${category.nombre}; descripción modificada.`);
          }
        }
        for (const previous of currentSuppliers) {
          if (!data.proveedores.some((item) => item.id === previous.id)) logChange('eliminar_proveedor', 'proveedor', previous.id, `Eliminó el proveedor ${previous.nombre}.`);
        }
        for (const previous of currentCategories) {
          if (!data.categorias.some((item) => item.id === previous.id)) logChange('eliminar_categoria', 'categoría', previous.id, `Eliminó la categoría ${previous.nombre}.`);
        }
        const archivedBefore = new Set(currentArchived.map((item) => item.productId));
        const archivedAfter = new Set(data.productosArchivados);
        for (const productId of new Set([...archivedBefore, ...archivedAfter])) {
          if (archivedBefore.has(productId) !== archivedAfter.has(productId)) {
            const product = data.productos.find((item) => item.id === productId);
            logChange(archivedAfter.has(productId) ? 'archivar_producto' : 'restaurar_producto', 'producto', productId, `${product?.nombre ?? `Producto ${productId}`} ${archivedAfter.has(productId) ? 'archivado' : 'restaurado'}.`);
          }
        }

        if (requester.role === 'owner') {
          await transaction.priceHistory.deleteMany();
          await transaction.purchase.deleteMany();
          await transaction.stockMovement.deleteMany();
        }
        await transaction.archivedProduct.deleteMany();
        await transaction.product.deleteMany();
        await transaction.supplier.deleteMany();
        await transaction.category.deleteMany();

        if (data.productos.length) await transaction.product.createMany({ data: data.productos.map((item) => ({
          ...item,
          tieneVencimiento: false,
          fechaVencimiento: null,
          diasParaVencer: null,
          estado: item.stock <= item.stockMinimo ? 'rojo' : 'verde',
        })) });
        if (data.proveedores.length) await transaction.supplier.createMany({ data: data.proveedores });
        if (data.categorias.length) await transaction.category.createMany({ data: data.categorias });
        if (requester.role === 'owner' && data.compras.length) {
          await transaction.purchase.createMany({
            data: data.compras.map((item) => ({
              ...item,
              fechaVencimiento: null,
              cantidad: item.cantidad ?? 1,
              costoTotal: item.costoTotal ?? item.cantidad * item.costoUnitario,
              numeroFactura: item.numeroFactura ?? '',
            })),
          });
        } else if (requester.role !== 'owner' && currentPurchases.length) {
          await transaction.purchase.createMany({ data: currentPurchases });
        }
        if (requester.role === 'owner' && data.historialPrecios.length) {
          await transaction.priceHistory.createMany({
            data: data.historialPrecios.map((item) => ({ ...item, productoId: item.productoId ?? null })),
          });
        } else if (requester.role !== 'owner' && currentHistory.length) {
          await transaction.priceHistory.createMany({ data: currentHistory });
        }
        if (data.productosArchivados.length) {
          await transaction.archivedProduct.createMany({ data: data.productosArchivados.map((productId) => ({ productId })) });
        }
        if (requester.role === 'owner' && data.movimientosStock?.length) {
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
        } else if (requester.role !== 'owner' && currentMovements.length) {
          await transaction.stockMovement.createMany({ data: currentMovements });
        }
        if (auditRows.length) await transaction.auditEvent.createMany({ data: auditRows });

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