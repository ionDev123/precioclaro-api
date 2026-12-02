import { InventoryService } from './inventory.service';

describe('InventoryService purchase', () => {
  it('uses the mobile price aliases and commits purchase, stock, and price together', async () => {
    const product = {
      id: 7,
      stock: 5,
      stockMinimo: 2,
      precio: 10,
      margen: 20,
    };
    const transaction = {
      product: {
        findUnique: jest.fn().mockResolvedValue(product),
        update: jest.fn().mockResolvedValue({ ...product, stock: 9, precio: 12 }),
      },
      purchase: {
        findFirst: jest.fn().mockResolvedValue({ id: 2 }),
        create: jest.fn().mockResolvedValue({ id: 3, numeroLote: 'LOTE-1', numeroFactura: 'F-1' }),
      },
      priceHistory: {
        findFirst: jest.fn().mockResolvedValue({ id: 4 }),
        create: jest.fn().mockResolvedValue({}),
      },
      stockMovement: { create: jest.fn().mockResolvedValue({}) },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async (work: (tx: typeof transaction) => unknown) => work(transaction)) };
    const service = new InventoryService(prisma as never);

    const result = await service.purchase({
      productoId: 7,
      numeroLote: 'LOTE-1',
      fechaCompra: '2026-12-02',
      cantidad: 4,
      costoUnitario: 8.5,
      numeroFactura: 'F-1',
      proveedor: 'Proveedor Uno',
      precio: 12,
      precioVenta: 12,
      actualizarPrecio: true,
    }, { id: 11, email: 'owner@example.test', role: 'owner' } as never);

    expect(result).toEqual(expect.objectContaining({ stock: 9, precio: 12 }));
    expect(transaction.product.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ stock: 9, precio: 12, costoPromedio: 8.5, proveedor: 'Proveedor Uno' }),
    }));
    expect(transaction.priceHistory.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ precio: 12, margen: expect.closeTo((12 - 8.5) / 12 * 100) }),
    }));
  });

  it('preserves product values omitted from a partial update and derives margin from price and cost', async () => {
    const existing = {
      id: 7,
      nombre: 'Producto',
      precio: 10,
      costoPromedio: 7,
      margen: 30,
      stock: 5,
    };
    const transaction = {
      product: {
        findUnique: jest.fn().mockResolvedValue(existing),
        update: jest.fn().mockResolvedValue({ ...existing, precio: 12 }),
      },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async (work: (tx: typeof transaction) => unknown) => work(transaction)) };
    const service = new InventoryService(prisma as never);

    await service.updateProduct(7, { precio: 12, costoPromedio: 8.5, margen: 999 }, { id: 11, email: 'owner@example.test', role: 'owner' } as never);

    expect(transaction.product.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { precio: 12, costoPromedio: 8.5, margen: expect.closeTo((12 - 8.5) / 12 * 100) },
    });
  });
});