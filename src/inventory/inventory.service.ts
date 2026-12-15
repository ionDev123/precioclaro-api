import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/auth.service';
import { StockMovementDto, CreateProductDto, UpdateProductDto } from './inventory.dto';
import { PurchaseDto } from './purchase.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  movimientos(productoId?: number) {
    return this.prisma.stockMovement.findMany({
      where: productoId ? { productoId } : undefined,
      include: { producto: { select: { nombre: true } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }

  async move(dto: StockMovementDto, requester: AuthenticatedUser) {
    const result = await this.prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findUnique({ where: { id: dto.productoId } });
      if (!product) throw new NotFoundException('Producto no encontrado.');

      const stockAnterior = product.stock;
      const salida = dto.tipo === 'salida' || dto.tipo === 'perdida';
      const stockNuevo = dto.tipo === 'ajuste'
        ? dto.cantidad
        : salida ? stockAnterior - dto.cantidad : stockAnterior + dto.cantidad;
      if (stockNuevo < 0) throw new BadRequestException('No hay stock suficiente para este movimiento.');

      await transaction.product.update({ where: { id: dto.productoId }, data: { stock: stockNuevo } });
      await transaction.stockMovement.create({
        data: {
          productoId: dto.productoId,
          tipo: dto.tipo,
          cantidad: dto.cantidad,
          stockAnterior,
          stockNuevo,
          motivo: dto.motivo.trim(),
          usuario: requester.email,
        },
      });
      await transaction.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: 'movimiento_stock',
          entidad: 'producto',
          entidadId: String(dto.productoId),
          detalle: `${dto.tipo}: ${dto.cantidad} unidades (${stockAnterior} -> ${stockNuevo}). ${dto.motivo.trim()}`,
        },
      });
      return { stock: stockNuevo, stockAnterior, stockNuevo };
    });
    return result;
  }

  async purchase(dto: PurchaseDto, requester: AuthenticatedUser) {
    const costoTotal = dto.costoUnitario * dto.cantidad;
    return this.prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findUnique({ where: { id: dto.productoId } });
      if (!product) throw new NotFoundException('Producto no encontrado.');

      const stockAnterior = product.stock;
      const stockNuevo = stockAnterior + dto.cantidad;
      const precioSolicitado = dto.nuevoPrecioVenta ?? dto.precioVenta ?? dto.precio;
      const precio = dto.actualizarPrecio === false || precioSolicitado == null
        ? product.precio
        : precioSolicitado;

      const margenCalculado = Number(precio) > 0
        ? ((Number(precio) - dto.costoUnitario) / Number(precio)) * 100
        : 0;

      await transaction.product.update({
        where: { id: dto.productoId },
        data: {
          stock: stockNuevo,
          costoPromedio: dto.costoUnitario,
          precio,
          margen: margenCalculado,
          tieneVencimiento: false,
          fechaVencimiento: null,
          diasParaVencer: null,
          estado: stockNuevo <= product.stockMinimo ? 'rojo' : 'verde',
          proveedor: dto.proveedor,
        },
      });

      const lastPurchase = await transaction.purchase.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
      const purchase = await transaction.purchase.create({
        data: {
          id: (lastPurchase?.id ?? 0) + 1,
          productoId: dto.productoId,
          numeroLote: dto.numeroLote,
          fechaCompra: dto.fechaCompra,
          fechaVencimiento: null,
          cantidad: dto.cantidad,
          costoUnitario: dto.costoUnitario,
          costoTotal,
          numeroFactura: dto.numeroFactura ?? '',
          proveedor: dto.proveedor,
        },
      });

      const lastHistory = await transaction.priceHistory.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
      await transaction.priceHistory.create({
        data: {
          id: (lastHistory?.id ?? 0) + 1,
          productoId: dto.productoId,
          fecha: dto.fechaCompra,
          precio,
          margen: margenCalculado,
          proveedor: dto.proveedor,
        },
      });

      await transaction.stockMovement.create({
        data: {
          productoId: dto.productoId,
          tipo: 'entrada',
          cantidad: dto.cantidad,
          stockAnterior,
          stockNuevo,
          motivo: `Compra ${purchase.numeroLote}${purchase.numeroFactura ? ` · Factura ${purchase.numeroFactura}` : ''}`,
          usuario: requester.email,
        },
      });
      await transaction.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: 'registrar_compra',
          entidad: 'compra',
          entidadId: String(purchase.id),
          detalle: `${dto.cantidad} unidades de producto ${dto.productoId}; total Bs. ${costoTotal.toFixed(2)}`,
        },
      });

      return { purchase, stock: stockNuevo, precio };
    });
  }

  async createProduct(dto: CreateProductDto, requester: AuthenticatedUser) {
    const nombre = dto.nombre.trim();
    const categoria = dto.categoria.trim();
    const proveedor = dto.proveedor.trim();
    const lote = dto.lote.trim();
    const codigoBarras = dto.codigoBarras.trim();
    if (!nombre || !categoria || !proveedor || !lote) {
      throw new BadRequestException('Nombre, categoría, proveedor y lote son obligatorios.');
    }
    if (dto.precio <= 0 || dto.precio < dto.costoPromedio) {
      throw new BadRequestException('El precio de venta debe ser mayor que cero e igual o superior al costo.');
    }
    if (dto.precioPromocional != null && dto.precioPromocional >= dto.precio) {
      throw new BadRequestException('El precio promocional debe ser menor que el precio normal.');
    }
    if (dto.fechaInicioPromocion && dto.fechaFinPromocion && dto.fechaFinPromocion < dto.fechaInicioPromocion) {
      throw new BadRequestException('La fecha final de la promoción debe ser posterior a la fecha inicial.');
    }
    if (dto.tieneVencimiento && !dto.fechaVencimiento) {
      throw new BadRequestException('Indica la fecha de vencimiento del producto.');
    }

    const margen = ((dto.precio - dto.costoPromedio) / dto.precio) * 100;
    const estado = dto.stock <= dto.stockMinimo ? 'rojo' : (dto.diasParaVencer != null && dto.diasParaVencer <= 7 ? 'amarillo' : 'verde');

    return this.prisma.$transaction(async (transaction) => {
      const [categoriaRegistrada, proveedorRegistrado] = await Promise.all([
        transaction.category.findUnique({ where: { nombre: categoria }, select: { id: true } }),
        transaction.supplier.findFirst({
          where: { nombre: { equals: proveedor, mode: 'insensitive' } },
          select: { id: true },
        }),
      ]);
      if (!categoriaRegistrada) throw new BadRequestException('La categoría seleccionada no existe en el catálogo.');
      if (!proveedorRegistrado) throw new BadRequestException('El proveedor seleccionado no existe en el catálogo.');

      const last = await transaction.product.findFirst({
        orderBy: { id: 'desc' },
        select: { id: true },
      });
      const product = await transaction.product.create({
        data: {
          id: (last?.id ?? 0) + 1,
          nombre,
          imagen: dto.imagen?.trim() || null,
          categoria,
          precio: dto.precio,
          precioPromocional: dto.precioPromocional ?? null,
          fechaInicioPromocion: dto.fechaInicioPromocion ?? null,
          fechaFinPromocion: dto.fechaFinPromocion ?? null,
          costoPromedio: dto.costoPromedio,
          margen,
          tieneVencimiento: dto.tieneVencimiento ?? false,
          fechaVencimiento: dto.fechaVencimiento ?? null,
          diasParaVencer: dto.diasParaVencer ?? null,
          estado,
          lote,
          proveedor,
          codigoBarras,
          stock: dto.stock,
          stockMinimo: dto.stockMinimo,
        },
      });
      await transaction.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: 'crear_producto',
          entidad: 'producto',
          entidadId: String(product.id),
          detalle: `Creó ${product.nombre}; stock ${product.stock}, costo Bs. ${dto.costoPromedio.toFixed(2)}, precio Bs. ${dto.precio.toFixed(2)}.`,
        },
      });
      return {
        ...product,
        precio: Number(product.precio),
        precioPromocional: product.precioPromocional == null ? null : Number(product.precioPromocional),
        costoPromedio: Number(product.costoPromedio),
        margen: Number(product.margen),
      };
    }, { isolationLevel: 'Serializable' });
  }

  async updateProduct(id: number, dto: UpdateProductDto, requester: AuthenticatedUser) {
    return this.prisma.$transaction(async (transaction) => {
      const previous = await transaction.product.findUnique({ where: { id } });
      if (!previous) throw new NotFoundException('Producto no encontrado.');
      const precioActualizado = dto.precio ?? Number(previous.precio);
      const costoActualizado = dto.costoPromedio ?? Number(previous.costoPromedio);
      const margenActualizado = dto.precio !== undefined || dto.costoPromedio !== undefined
        ? precioActualizado > 0 ? ((precioActualizado - costoActualizado) / precioActualizado) * 100 : 0
        : dto.margen;
      const data = {
        ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
        ...(dto.imagen !== undefined ? { imagen: dto.imagen } : {}),
        ...(dto.categoria !== undefined ? { categoria: dto.categoria } : {}),
        ...(dto.precio !== undefined ? { precio: dto.precio } : {}),
        ...(dto.precioPromocional !== undefined ? { precioPromocional: dto.precioPromocional } : {}),
        ...(dto.fechaInicioPromocion !== undefined ? { fechaInicioPromocion: dto.fechaInicioPromocion } : {}),
        ...(dto.fechaFinPromocion !== undefined ? { fechaFinPromocion: dto.fechaFinPromocion } : {}),
        ...(dto.costoPromedio !== undefined ? { costoPromedio: dto.costoPromedio } : {}),
        ...(margenActualizado !== undefined ? { margen: margenActualizado } : {}),
        ...(dto.stock !== undefined ? { stock: dto.stock } : {}),
        ...(dto.stockMinimo !== undefined ? { stockMinimo: dto.stockMinimo } : {}),
        ...(dto.lote !== undefined ? { lote: dto.lote } : {}),
        ...(dto.proveedor !== undefined ? { proveedor: dto.proveedor } : {}),
        ...(dto.codigoBarras !== undefined ? { codigoBarras: dto.codigoBarras } : {}),
        ...(dto.tieneVencimiento !== undefined ? { tieneVencimiento: dto.tieneVencimiento } : {}),
        ...(dto.fechaVencimiento !== undefined ? { fechaVencimiento: dto.fechaVencimiento } : {}),
        ...(dto.diasParaVencer !== undefined ? { diasParaVencer: dto.diasParaVencer } : {}),
        ...(dto.estado !== undefined ? { estado: dto.estado } : {}),
      };
      const product = await transaction.product.update({
        where: { id },
        data,
      });
      await transaction.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: 'actualizar_producto',
          entidad: 'producto',
          entidadId: String(product.id),
          detalle: `Actualizó ${product.nombre}; stock ${previous.stock} → ${product.stock}, costo o precio actualizado.`,
        },
      });
      return {
        ...product,
        precio: Number(product.precio),
        costoPromedio: Number(product.costoPromedio),
        margen: Number(product.margen),
      };
    }, { isolationLevel: 'Serializable' });
  }

  async setProductArchived(id: number, archived: boolean, requester: AuthenticatedUser) {
    return this.prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findUnique({ where: { id } });
      if (!product) throw new NotFoundException('Producto no encontrado.');
      if (archived) {
        await transaction.archivedProduct.upsert({
          where: { productId: id },
          create: { productId: id },
          update: {},
        });
      } else {
        await transaction.archivedProduct.deleteMany({ where: { productId: id } });
      }
      await transaction.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: archived ? 'archivar_producto' : 'restaurar_producto',
          entidad: 'producto',
          entidadId: String(id),
          detalle: `${product.nombre} fue ${archived ? 'archivado' : 'restaurado'} por ${requester.email}.`,
        },
      });
      return { productId: id, archived };
    }, { isolationLevel: 'Serializable' });
  }

  async setProductPromotion(id: number, dto: { precioPromocional?: number | null; fechaInicioPromocion?: string | null; fechaFinPromocion?: string | null }, requester: AuthenticatedUser) {
    return this.prisma.$transaction(async (transaction) => {
      const product = await transaction.product.findUnique({ where: { id } });
      if (!product) throw new NotFoundException('Producto no encontrado.');
      if (dto.precioPromocional != null && dto.precioPromocional >= Number(product.precio)) {
        throw new BadRequestException('El precio promocional debe ser menor que el precio normal.');
      }
      if (dto.fechaInicioPromocion && dto.fechaFinPromocion && dto.fechaFinPromocion < dto.fechaInicioPromocion) {
        throw new BadRequestException('La fecha final debe ser posterior a la fecha inicial.');
      }
      const result = await transaction.product.update({
        where: { id },
        data: {
          precioPromocional: dto.precioPromocional ?? null,
          fechaInicioPromocion: dto.fechaInicioPromocion ?? null,
          fechaFinPromocion: dto.fechaFinPromocion ?? null,
        },
      });
      await transaction.auditEvent.create({
        data: {
          usuario: requester.email,
          accion: dto.precioPromocional != null ? 'aplicar_promocion' : 'retirar_promocion',
          entidad: 'producto',
          entidadId: String(id),
          detalle: dto.precioPromocional != null
            ? `Promoción fija aplicada a ${product.nombre}: Bs. ${dto.precioPromocional.toFixed(2)}.`
            : `Promoción retirada de ${product.nombre}.`,
        },
      });
      return {
        ...result,
        precio: Number(result.precio),
        precioPromocional: result.precioPromocional != null ? Number(result.precioPromocional) : null,
      };
    }, { isolationLevel: 'Serializable' });
  }
}
