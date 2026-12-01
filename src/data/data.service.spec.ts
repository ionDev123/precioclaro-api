import { ConflictException } from '@nestjs/common';
import { DataService } from './data.service';
import { DatabaseDto } from './data.dto';

describe('DataService', () => {
  const emptyData = (): DatabaseDto => ({
    productos: [],
    proveedores: [],
    categorias: [],
    compras: [],
    historialPrecios: [],
    productosArchivados: [],
  });

  function createPrismaMock(revision = 0) {
    const transaction = {
      appState: {
        findUnique: jest.fn().mockResolvedValue({ id: 1, revision, initialized: true }),
        upsert: jest.fn().mockResolvedValue({ revision: revision + 1, updatedAt: new Date('2026-01-01T00:00:00.000Z') }),
      },
      priceHistory: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      purchase: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      archivedProduct: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      stockMovement: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      auditEvent: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), create: jest.fn().mockResolvedValue({ id: 1 }) },
      product: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      supplier: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      category: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    };
    for (const model of [transaction.priceHistory, transaction.purchase, transaction.archivedProduct,
      transaction.stockMovement, transaction.auditEvent, transaction.product, transaction.supplier, transaction.category]) {
      model.createMany.mockResolvedValue({ count: 0 });
    }
    return {
      transaction,
      prisma: {
        $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) => callback(transaction)),
      },
    };
  }

  it('reemplaza todas las colecciones en una transacción e incrementa revision', async () => {
    const { prisma, transaction } = createPrismaMock();
    const service = new DataService(prisma as never);
    const data = emptyData();
    data.productos.push({
      id: 1,
      nombre: 'Arroz',
      categoria: 'Abarrotes',
      precio: 12,
      costoPromedio: 10,
      margen: 20,
      stock: 5,
      stockMinimo: 2,
      tieneVencimiento: false,
      fechaVencimiento: null,
      diasParaVencer: null,
      estado: 'verde',
      lote: 'LOTE-1',
      proveedor: 'Proveedor',
      codigoBarras: '123',
    });

    const result = await service.replace(data, 0, { id: 1, email: 'owner@example.test', role: 'owner' });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(transaction.product.deleteMany).toHaveBeenCalled();
    expect(transaction.auditEvent.deleteMany).not.toHaveBeenCalled();
      expect(transaction.auditEvent.createMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.arrayContaining([expect.objectContaining({
          usuario: 'owner@example.test',
          accion: 'crear_producto',
          detalle: expect.stringContaining('Arroz'),
        })]),
      }));
    expect(transaction.appState.upsert).toHaveBeenCalled();
    expect(result.revision).toBe(1);
  });

  it('rechaza una revisión obsoleta sin borrar colecciones', async () => {
    const { prisma, transaction } = createPrismaMock(8);
    const service = new DataService(prisma as never);

    await expect(service.replace(emptyData(), 7, { id: 1, email: 'owner@example.test', role: 'owner' })).rejects.toBeInstanceOf(ConflictException);
    expect(transaction.product.deleteMany).not.toHaveBeenCalled();
  });

  it('rechaza relaciones a productos inexistentes antes de abrir transacción', async () => {
    const { prisma } = createPrismaMock();
    const service = new DataService(prisma as never);
    const data = emptyData();
    data.compras.push({
      id: 1,
      productoId: 99,
      numeroLote: 'LOT-1',
      fechaCompra: '2026-01-01',
      fechaVencimiento: null,
      cantidad: 1,
      costoUnitario: 1,
      costoTotal: 1,
      numeroFactura: 'FAC-001',
      proveedor: 'Proveedor',
    });

    await expect(service.replace(data, 0, { id: 1, email: 'owner@example.test', role: 'owner' })).rejects.toThrow('producto inexistente');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('impide que Personal cambie proveedores o categorías', async () => {
    const { prisma, transaction } = createPrismaMock();
    transaction.category.findMany.mockResolvedValue([{ id: 1, nombre: 'Alimentos', descripcion: '', cantidadProductos: 0 }]);
    const service = new DataService(prisma as never);
    const data = emptyData();
    data.categorias.push({ id: 1, nombre: 'Otra categoría', descripcion: '', cantidadProductos: 0 });

    await expect(service.replace(data, 0, { id: 2, email: 'staff@example.test', role: 'staff' }))
      .rejects.toThrow('Personal no puede modificar proveedores ni categorías');
    expect(transaction.product.deleteMany).not.toHaveBeenCalled();
  });

  it('expone importes Decimal como números para el contrato del frontend', async () => {
    const prisma = {
      appState: { upsert: jest.fn().mockResolvedValue({ initialized: true, revision: 3 }) },
      product: { findMany: jest.fn() },
      supplier: { findMany: jest.fn() },
      category: { findMany: jest.fn() },
      purchase: { findMany: jest.fn() },
      priceHistory: { findMany: jest.fn() },
      archivedProduct: { findMany: jest.fn() },
      stockMovement: { findMany: jest.fn() },
      auditEvent: { findMany: jest.fn() },
      $transaction: jest.fn().mockResolvedValue([
        [{ id: 1, nombre: 'Producto', imagen: null, precio: '12.30', costoPromedio: '8.10', margen: '20.000' }],
        [], [],
        [{ id: 1, costoUnitario: '8.10' }],
        [{ id: 1, precio: '12.30', margen: '20.000' }],
        [],
        [],
        [],
      ]),
    };
    const service = new DataService(prisma as never);

    const response = await service.read();

    expect(response.data.productos[0].precio).toBe(12.3);
    expect(response.data.compras[0].costoUnitario).toBe(8.1);
    expect(response.data.historialPrecios[0].margen).toBe(20);
  });
});
