const { PrismaClient } = require('@prisma/client');

const products = [
  ['Toallas de Cocina Perla UltraAbsorb', 'Abarrotes', 'Distribuidora Alimenticia', 14.00, 18.00, '7771234500112', null, null, null, null],
  ['Papel Higiénico Finesse Ultra Doble Hoja (12 rollos)', 'Abarrotes', 'Distribuidora Alimenticia', 28.00, 36.50, '7771234500228', null, 33.00, '2026-12-15', '2026-12-31'],
  ['Papel Higiénico Famipel Mega Liso Azul (12 mega rollos)', 'Abarrotes', 'Famipel', 22.00, 28.50, '7779876543210', null, null, null, null],
  ['Papel Higiénico Famipel Mega Liso Verde (12 mega rollos)', 'Abarrotes', 'Famipel', 22.00, 28.50, '', null, null, null, null],
  ['Papel Higiénico Olimpo Extra Suave Doble Hoja (20 rollos)', 'Abarrotes', 'Industria Papelera Bolivia', 34.00, 44.00, '7775554443331', null, 40.00, '2026-12-20', '2027-01-05'],
  ['Papel Higiénico Excelsior Gold Doble Hoja (20 rollos)', 'Abarrotes', 'Distribuidora Alimenticia', 38.00, 49.50, '7778889990004', null, null, null, null],
  ['Papel Higiénico Nube Mega Suavidad Total', 'Abarrotes', 'Distribuidora Alimenticia', 18.50, 24.00, '', null, 21.50, '2026-12-15', '2026-12-24'],
  ['Aceite Vegetal Fino (900 ml)', 'Abarrotes', 'Industrias de Aceite S.A.', 11.50, 14.00, '7771001002003', '2027-08-15', null, null, null],
  ['Aceite de Girasol Sao (1 L)', 'Abarrotes', 'ADM SAO S.A.', 13.00, 16.00, '7771001002010', '2027-09-20', 14.50, '2026-12-15', '2026-12-25'],
  ['Arroz Grano de Oro (1 kg)', 'Abarrotes', 'Distribuidora Alimenticia', 7.00, 9.50, '7772003004005', '2027-06-20', 8.50, '2026-12-16', '2026-12-30'],
  ['Arroz Estaquilla Seleccionado (5 kg)', 'Abarrotes', 'Molinos del Oriente', 32.00, 41.50, '7772003004012', '2027-07-12', null, null, null],
  ['Azúcar Blanca Guabirá (1 kg)', 'Abarrotes', 'Ingenio Azucarero Guabirá', 5.50, 7.00, '7774005006001', '2028-11-30', null, null, null],
  ['Azúcar Morena San Aurelio (1 kg)', 'Abarrotes', 'Compañía Industrial Azucarera', 5.80, 7.50, '7774005006018', '2028-10-15', null, null, null],
  ['Fideo Tallarín Lazzaroni (400 g)', 'Abarrotes', 'Industrias Lara Bisch', 4.20, 5.50, '7775006007002', '2027-05-14', 4.80, '2026-12-18', '2026-12-31'],
  ['Fideo Macarrón Aurora (400 g)', 'Abarrotes', 'Fideos Aurora S.R.L.', 3.80, 5.00, '7775006007019', '2027-04-01', null, null, null],
  ['Harina de Trigo Blanca Flor (1 kg)', 'Abarrotes', 'Molinos Andinos', 6.00, 8.00, '7776007008003', '2027-03-22', null, null, null],
  ['Avena Instantánea Princesa (500 g)', 'Abarrotes', 'Industrias Alimenticias Fagal', 8.50, 11.00, '7776007008010', '2027-04-19', 9.80, '2026-12-15', '2026-12-24'],
  ['Leche Entera PIL UHT (946 ml)', 'Lácteos', 'PIL Andina S.A.', 6.20, 7.50, '7773004005006', '2027-03-10', null, null, null],
  ['Leche Deslactosada PIL UHT (946 ml)', 'Lácteos', 'PIL Andina S.A.', 6.80, 8.50, '7773004005013', '2027-03-05', null, null, null],
  ['Yogurt Bebible Frutilla PIL (1 L)', 'Lácteos', 'PIL Andina S.A.', 9.00, 11.50, '7773004005020', '2027-01-12', 10.00, '2026-12-15', '2026-12-20'],
  ['Mantequilla con Sal Regia (200 g)', 'Lácteos', 'Industrias de Aceite S.A.', 8.00, 10.50, '7771001002027', '2027-02-28', null, null, null],
  ['Queso Edam Laminado Delizia (250 g)', 'Lácteos', 'Compañía de Alimentos Delizia', 16.50, 21.50, '7777008009004', '2027-01-18', null, null, null],
  ['Gaseosa Coca-Cola Original (2 L)', 'Bebidas', 'Embol S.A.', 10.50, 13.00, '7778009001005', '2027-06-15', 12.00, '2026-12-20', '2027-01-02'],
  ['Gaseosa Sprite Lima-Limón (2 L)', 'Bebidas', 'Embol S.A.', 10.50, 13.00, '7778009001012', '2027-06-10', null, null, null],
  ['Agua Mineral Vital Sin Gas (2 L)', 'Bebidas', 'Embol S.A.', 4.50, 6.00, '7778009001029', '2027-12-30', null, null, null],
  ['Jugo del Valle Durazno (1 L)', 'Bebidas', 'Embol S.A.', 7.20, 9.50, '7778009001036', '2027-04-14', null, null, null],
  ['Café Instantáneo Nescafé Tradición (170 g)', 'Bebidas', 'Nestlé Bolivia S.A.', 29.00, 37.50, '7779001002006', '2027-11-11', 34.00, '2026-12-15', '2026-12-31'],
  ['Té Windsor Canela y Clavo (25 sobres)', 'Bebidas', 'Haas Bolivia S.A.', 6.50, 8.50, '7779001002013', '2028-08-20', null, null, null],
  ['Atún en Aceite Van Camps (160 g)', 'Enlatados', 'Distribuidora Alimenticia', 11.00, 14.50, '7771102003007', '2029-09-09', 13.00, '2026-12-15', '2026-12-28'],
  ['Sardinas en Salsa de Tomate Lidita (425 g)', 'Enlatados', 'Distribuidora Alimenticia', 13.50, 17.50, '7771102003014', '2029-07-15', null, null, null],
  ['Duraznos en Almíbar Aconcagua (820 g)', 'Enlatados', 'Distribuidora Alimenticia', 15.00, 19.50, '7771102003021', '2028-12-01', 17.50, '2026-12-18', '2026-12-31'],
  ['Mayonesa Kris Doypack (500 g)', 'Salsas y Condimentos', 'Industrias Venado S.A.', 11.20, 14.50, '7771203004008', '2027-05-30', null, null, null],
  ['Kétchup Kris Doypack (500 g)', 'Salsas y Condimentos', 'Industrias Venado S.A.', 9.50, 12.50, '7771203004015', '2027-06-12', null, null, null],
  ['Sal Yodada Lobos (1 kg)', 'Salsas y Condimentos', 'Distribuidora Alimenticia', 2.20, 3.00, '', null, null, null, null],
  ["Galletas Mabel's Moraditas (130 g)", 'Snacks y Dulces', 'Industrias Alimenticias Fagal', 3.50, 4.50, '7776007008027', '2027-03-18', null, null, null],
  ["Papas Fritas Lay's Clásicas (150 g)", 'Snacks y Dulces', 'PepsiCo Alimentos', 10.00, 13.00, '7771304005009', '2027-02-05', null, null, null],
  ['Chocolate Ceibo Amargo 70% (100 g)', 'Snacks y Dulces', 'Central de Cooperativas El Ceibo', 14.50, 19.00, '7771405006000', '2027-10-10', 17.00, '2026-12-15', '2026-12-25'],
  ['Detergente en Polvo OMO Multiacción (2 kg)', 'Limpieza', 'Unilever Andina Bolivia', 26.00, 33.50, '7771506007001', null, 30.00, '2026-12-16', '2026-12-31'],
  ['Lavavajillas Líquido Ola Limón (750 ml)', 'Limpieza', 'Industrias de Aceite S.A.', 8.80, 11.50, '7771001002034', null, null, null, null],
  ['Lavandina Clorox Tradicional (1 L)', 'Limpieza', 'Clorox Bolivia S.A.', 5.20, 7.00, '7771607008002', '2027-08-20', null, null, null],
  ['Jabón en Barra Bolívar (200 g)', 'Limpieza', 'Alicorp Bolivia', 3.60, 4.80, '7771708009003', null, null, null, null],
  ['Shampoo Sedal Ceramidas (340 ml)', 'Higiene Personal', 'Unilever Andina Bolivia', 16.00, 21.00, '7771506007018', '2028-09-15', 18.50, '2026-12-15', '2026-12-30'],
  ['Pasta Dental Colgate Triple Acción (90 ml)', 'Higiene Personal', 'Colgate-Palmolive Bolivia', 8.20, 10.50, '7771809001004', '2028-11-01', null, null, null],
  ['Jabón de Tocador Protex Avena (110 g)', 'Higiene Personal', 'Colgate-Palmolive Bolivia', 4.50, 6.00, '7771809001011', '2028-07-12', null, null, null],
  ['Desodorante Rexona Men Aerosol (150 ml)', 'Higiene Personal', 'Unilever Andina Bolivia', 17.50, 22.50, '7771506007025', '2028-06-30', null, null, null],
];

const categories = [...new Set(products.map((product) => product[1]))];
const suppliers = [...new Set(products.map((product) => product[2]))];
const slug = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const applyChanges = process.argv.includes('--apply');

async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await prisma.$transaction(async (transaction) => {
      const categoryNames = new Map();
      const missingCategories = [];
      let categoriesCreated = 0;
      for (const name of categories) {
        let found = await transaction.category.findFirst({ where: { nombre: { equals: name, mode: 'insensitive' } } });
        if (!found) {
          missingCategories.push(name);
          if (applyChanges) {
            const last = await transaction.category.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
            found = await transaction.category.create({
              data: {
                id: (last?.id ?? 0) + 1,
                nombre: name,
                descripcion: 'Categoría creada durante la carga inicial de productos.',
                cantidadProductos: 0,
              },
            });
            categoriesCreated += 1;
          }
        }
        categoryNames.set(name, found?.nombre ?? name);
      }

      let nextSupplierId = (await transaction.supplier.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? 0;
      const missingSuppliers = [];
      let suppliersCreated = 0;
      for (const [supplierIndex, name] of suppliers.entries()) {
        const found = await transaction.supplier.findFirst({ where: { nombre: { equals: name, mode: 'insensitive' } } });
        if (!found) {
          missingSuppliers.push(name);
          if (applyChanges) {
            nextSupplierId += 1;
            await transaction.supplier.create({
              data: {
                id: nextSupplierId,
                nombre: name,
                telefono: 'Pendiente de registrar',
                direccion: 'Pendiente de registrar',
                email: `proveedor-${slug(name)}-${supplierIndex + 1}@catalogo.invalid`,
              },
            });
            suppliersCreated += 1;
          }
        }
      }

      let inserted = 0;
      let skipped = 0;
      const hoy = new Date();
      hoy.setUTCHours(0, 0, 0, 0);
      for (const [index, item] of products.entries()) {
        const [nombre, categoriaOriginal, proveedor, costoPromedio, precio, codigoBarras, fechaVencimiento, precioPromocional, fechaInicioPromocion, fechaFinPromocion] = item;
        const categoria = categoryNames.get(categoriaOriginal);
        const existing = codigoBarras
          ? await transaction.product.findFirst({ where: { codigoBarras } })
          : await transaction.product.findFirst({ where: { nombre, proveedor } });
        if (existing) {
          skipped += 1;
          continue;
        }

        const tieneVencimiento = Boolean(fechaVencimiento);
        const diasParaVencer = fechaVencimiento
          ? Math.ceil((new Date(`${fechaVencimiento}T00:00:00Z`).getTime() - hoy.getTime()) / 86_400_000)
          : null;
        const margen = ((precio - costoPromedio) / precio) * 100;
        if (applyChanges) {
          await transaction.product.create({
            data: {
              nombre,
              imagen: null,
              categoria,
              precio,
              precioPromocional,
              fechaInicioPromocion,
              fechaFinPromocion,
              costoPromedio,
              margen,
              tieneVencimiento,
              fechaVencimiento,
              diasParaVencer,
              estado: 'rojo',
              lote: `IMPORT-20261215-${String(index + 1).padStart(3, '0')}`,
              proveedor,
              codigoBarras,
              stock: 0,
              stockMinimo: 0,
            },
          });
        }
        inserted += 1;
      }

      for (const category of new Set(categoryNames.values())) {
        const canonical = await transaction.category.findFirst({ where: { nombre: { equals: category, mode: 'insensitive' } } });
        if (canonical && applyChanges) {
          const cantidadProductos = await transaction.product.count({ where: { categoria: canonical.nombre } });
          await transaction.category.update({ where: { id: canonical.id }, data: { cantidadProductos } });
        }
      }
      let revision = null;
      if (applyChanges) {
        const appState = await transaction.appState.upsert({
          where: { id: 1 },
          create: { id: 1, initialized: true, revision: 1 },
          update: { initialized: true, revision: { increment: 1 } },
        });
        revision = appState.revision;
      }
      if (applyChanges && (inserted > 0 || categoriesCreated > 0 || suppliersCreated > 0)) {
        await transaction.auditEvent.create({
          data: {
            usuario: 'importacion-catalogo',
            accion: 'importar_catalogo',
            entidad: 'producto',
            entidadId: 'lote-inicial-20261215',
            detalle: `Importación inicial: ${inserted} productos, ${categoriesCreated} categorías y ${suppliersCreated} proveedores creados.`,
          },
        });
        return {
          mode: 'applied',
          inserted,
          skipped,
          categoriesCreated,
          suppliersCreated,
          revision,
          stockPolicy: 'stock y stock mínimo se inicializan en 0 porque el texto fuente no permite distinguir sus cantidades con certeza',
        };
      }
      return {
        mode: applyChanges ? 'applied' : 'dry-run',
        productsToInsert: inserted,
        productsSkippedAsDuplicates: skipped,
        categoriesToCreate: applyChanges ? categoriesCreated : missingCategories.length,
        suppliersToCreate: applyChanges ? suppliersCreated : missingSuppliers.length,
        stockPolicy: 'stock y stock mínimo se inicializan en 0 porque el texto fuente no permite distinguir sus cantidades con certeza',
      };
    }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 60_000 });

    console.log(JSON.stringify(result, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('No se pudo importar el catálogo:', error instanceof Error ? error.message : 'Error desconocido');
  process.exitCode = 1;
});
