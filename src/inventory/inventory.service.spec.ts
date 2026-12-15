import { BadRequestException } from '@nestjs/common';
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
      category: { findUnique: jest.fn().mockResolvedValue({ id: 2 }) },
      supplier: { findFirst: jest.fn().mockResolvedValue({ id: 3 }) },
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

describe('InventoryService createProduct', () => {
  const productInput = {
    nombre: '  Arroz 1 kg  ',
    imagen: '',
    categoria: 'Abarrotes',
    precio: 12,
    precioPromocional: 10,
    fechaInicioPromocion: '2026-12-15',
    fechaFinPromocion: '2026-12-20',
    costoPromedio: 8,
    margen: 999,
    stock: 5,
    stockMinimo: 2,
    tieneVencimiento: false,
    fechaVencimiento: null,
    diasParaVencer: null,
    estado: 'rojo',
    lote: ' LOTE-1 ',
    proveedor: ' Proveedor A ',
    codigoBarras: ' 123456 ',
  };

  function makeCreateService() {
    const transaction = {
      category: { findUnique: jest.fn().mockResolvedValue({ id: 2 }) },
      supplier: { findFirst: jest.fn().mockResolvedValue({ id: 3 }) },
      product: {
        findFirst: jest.fn().mockResolvedValue({ id: 8 }),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 9, ...data })),
      },
      auditEvent: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async (work: (tx: typeof transaction) => unknown) => work(transaction)) };
    return { service: new InventoryService(prisma as never), transaction };
  }

  it('creates exactly the persisted product fields and derives margin/status', async () => {
    const { service, transaction } = makeCreateService();
    const result = await service.createProduct(productInput as never, { id: 11, email: 'owner@example.test', role: 'owner' } as never);

    expect(transaction.product.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: 9,
        nombre: 'Arroz 1 kg',
        imagen: null,
        categoria: 'Abarrotes',
        proveedor: 'Proveedor A',
        codigoBarras: '123456',
        margen: expect.closeTo((12 - 8) / 12 * 100),
        estado: 'verde',
      }),
    });
    expect(result.id).toBe(9);
    expect(result.precioPromocional).toBe(10);
  });

  it('rejects a sale price lower than product cost before opening a transaction', async () => {
    const { service, transaction } = makeCreateService();
    await expect(service.createProduct({ ...productInput, precio: 7 } as never, { id: 11, email: 'owner@example.test', role: 'owner' } as never))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.product.create).not.toHaveBeenCalled();
  });

  it('rejects promotional price greater than or equal to the normal price', async () => {
    const { service, transaction } = makeCreateService();
    await expect(service.createProduct({ ...productInput, precioPromocional: 12 } as never, { id: 11, email: 'owner@example.test', role: 'owner' } as never))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.product.create).not.toHaveBeenCalled();
  });

  it('rejects a product whose category or supplier is not in the database catalogs', async () => {
    const { service, transaction } = makeCreateService();
    transaction.supplier.findFirst.mockResolvedValue(null as never);

    await expect(service.createProduct(productInput as never, { id: 11, email: 'owner@example.test', role: 'owner' } as never))
      .rejects.toThrow('proveedor seleccionado no existe');
    expect(transaction.product.create).not.toHaveBeenCalled();
  });
});