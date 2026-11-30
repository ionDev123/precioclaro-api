CREATE SCHEMA IF NOT EXISTS "public";

CREATE TABLE "AppState" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "initialized" BOOLEAN NOT NULL DEFAULT false,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AppState_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Product" (
  "id" INTEGER NOT NULL,
  "nombre" VARCHAR(240) NOT NULL,
  "imagen" TEXT,
  "categoria" VARCHAR(160) NOT NULL,
  "precio" DECIMAL(12,2) NOT NULL,
  "costoPromedio" DECIMAL(12,2) NOT NULL,
  "margen" DECIMAL(8,3) NOT NULL,
  "tieneVencimiento" BOOLEAN NOT NULL,
  "fechaVencimiento" VARCHAR(10),
  "diasParaVencer" INTEGER,
  "estado" VARCHAR(16) NOT NULL,
  "lote" VARCHAR(100) NOT NULL,
  "proveedor" VARCHAR(240) NOT NULL,
  "codigoBarras" VARCHAR(100) NOT NULL DEFAULT '',
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Supplier" (
  "id" INTEGER NOT NULL,
  "nombre" VARCHAR(240) NOT NULL,
  "telefono" VARCHAR(80) NOT NULL,
  "direccion" VARCHAR(500) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Category" (
  "id" INTEGER NOT NULL,
  "nombre" VARCHAR(160) NOT NULL,
  "descripcion" VARCHAR(1000) NOT NULL,
  "cantidadProductos" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Purchase" (
  "id" INTEGER NOT NULL,
  "productoId" INTEGER NOT NULL,
  "numeroLote" VARCHAR(100) NOT NULL,
  "fechaCompra" VARCHAR(10) NOT NULL,
  "fechaVencimiento" VARCHAR(10),
  "costoUnitario" DECIMAL(12,2) NOT NULL,
  "proveedor" VARCHAR(240) NOT NULL,
  CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PriceHistory" (
  "id" INTEGER NOT NULL,
  "productoId" INTEGER,
  "fecha" VARCHAR(10) NOT NULL,
  "precio" DECIMAL(12,2) NOT NULL,
  "margen" DECIMAL(8,3) NOT NULL,
  "proveedor" VARCHAR(240) NOT NULL,
  CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ArchivedProduct" (
  "productId" INTEGER NOT NULL,
  CONSTRAINT "ArchivedProduct_pkey" PRIMARY KEY ("productId")
);

CREATE TABLE "User" (
  "id" SERIAL NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "passwordHash" VARCHAR(255) NOT NULL,
  "role" VARCHAR(32) NOT NULL DEFAULT 'owner',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Session" (
  "tokenHash" VARCHAR(64) NOT NULL,
  "userId" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

CREATE UNIQUE INDEX "Category_nombre_key" ON "Category"("nombre");
CREATE INDEX "Purchase_productoId_idx" ON "Purchase"("productoId");
CREATE INDEX "Purchase_fechaCompra_idx" ON "Purchase"("fechaCompra");
CREATE INDEX "PriceHistory_productoId_fecha_idx" ON "PriceHistory"("productoId", "fecha");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArchivedProduct" ADD CONSTRAINT "ArchivedProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
