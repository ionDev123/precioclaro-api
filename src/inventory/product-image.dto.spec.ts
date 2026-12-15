import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateProductDto } from './inventory.dto';

describe('CreateProductDto image format', () => {
  const validProduct = {
    nombre: 'Producto',
    categoria: 'Abarrotes',
    precio: 12,
    costoPromedio: 8,
    margen: 33.333,
    stock: 5,
    stockMinimo: 2,
    lote: 'LOTE-1',
    proveedor: 'Proveedor',
    codigoBarras: '',
  };

  it('accepts a JPEG data URI with Base64 JPEG signature', async () => {
    const dto = plainToInstance(CreateProductDto, {
      ...validProduct,
      imagen: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==',
    });
    await expect(validate(dto, { whitelist: true, forbidNonWhitelisted: true })).resolves.toHaveLength(0);
  });

  it.each([
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
    'data:image/jpeg;base64,ZmFrZWpwZWc=',
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==',
  ])('rejects non-JPEG or incomplete image data URI: %s', async (imagen) => {
    const dto = plainToInstance(CreateProductDto, { ...validProduct, imagen });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.some((error) => error.property === 'imagen')).toBe(true);
  });
});