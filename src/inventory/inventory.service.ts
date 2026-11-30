import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedUser } from '../auth/auth.service';
import { StockMovementDto } from './inventory.dto';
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
      const diasParaVencer = dto.fechaVencimiento
        ? Math.ceil((new Date(`${dto.fechaVencimiento}T00:00:00`).getTime() - Date.now()) / 86400000)
        : null;
      const estado = diasParaVencer === null || diasParaVencer > 10
        ? 'verde'
        : diasParaVencer <= 3 ? 'rojo' : 'amarillo';
      const precio = dto.costoUnitario * (1 + Number(product.margen) / 100);

      await transaction.product.update({
        where: { id: dto.productoId },
        data: {
          stock: stockNuevo,
          costoPromedio: dto.costoUnitario,
          precio,
          fechaVencimiento: dto.fechaVencimiento ?? product.fechaVencimiento,
          diasParaVencer: dto.fechaVencimiento ? diasParaVencer : product.diasParaVencer,
          estado: dto.fechaVencimiento ? estado : product.estado,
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
          fechaVencimiento: dto.fechaVencimiento ?? null,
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
          margen: product.margen,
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
}
