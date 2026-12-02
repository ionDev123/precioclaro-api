import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PurchaseDto } from './purchase.dto';
import { UpdateProductDto } from './inventory.dto';

describe('mobile purchase request contracts', () => {
  const validationOptions = { whitelist: true, forbidNonWhitelisted: true };

  it('accepts the mobile purchase payload and its explicit price aliases', async () => {
    const request = plainToInstance(PurchaseDto, {
      productoId: 7,
      numeroLote: 'LOTE-20261202',
      fechaCompra: '2026-12-02',
      cantidad: 4,
      costoUnitario: 8.5,
      numeroFactura: 'F-12',
      proveedor: 'Proveedor Uno',
      nuevoPrecioVenta: 12,
      precio: 12,
      precioVenta: 12,
      actualizarPrecio: true,
    });

    await expect(validate(request, validationOptions)).resolves.toHaveLength(0);
  });

  it('still rejects unrecognized purchase properties', async () => {
    const request = plainToInstance(PurchaseDto, {
      productoId: 7,
      numeroLote: 'LOTE-20261202',
      fechaCompra: '2026-12-02',
      cantidad: 4,
      costoUnitario: 8.5,
      proveedor: 'Proveedor Uno',
      ignorarValidacion: true,
    });

    const errors = await validate(request, validationOptions);
    expect(errors.map((error) => error.property)).toContain('ignorarValidacion');
  });

  it('accepts the mobile partial product-pricing update', async () => {
    const request = plainToInstance(UpdateProductDto, {
      precio: 12,
      costoPromedio: 8.5,
      proveedor: 'Proveedor Uno',
      margen: 29.1667,
    });

    await expect(validate(request, validationOptions)).resolves.toHaveLength(0);
  });
});