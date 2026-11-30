ALTER TABLE "Product"
  ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "stockMinimo" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Purchase"
  ADD COLUMN "cantidad" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "costoTotal" DECIMAL(12,2),
  ADD COLUMN "numeroFactura" VARCHAR(100) NOT NULL DEFAULT '';

UPDATE "Purchase"
SET "costoTotal" = "costoUnitario" * "cantidad"
WHERE "costoTotal" IS NULL;

ALTER TABLE "Purchase" ALTER COLUMN "costoTotal" SET NOT NULL;

CREATE TABLE "StockMovement" (
  "id" SERIAL NOT NULL,
  "productoId" INTEGER NOT NULL,
  "tipo" VARCHAR(16) NOT NULL,
  "cantidad" INTEGER NOT NULL,
  "stockAnterior" INTEGER NOT NULL,
  "stockNuevo" INTEGER NOT NULL,
  "motivo" VARCHAR(500) NOT NULL,
  "usuario" VARCHAR(254) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditEvent" (
  "id" SERIAL NOT NULL,
  "usuario" VARCHAR(254) NOT NULL,
  "accion" VARCHAR(80) NOT NULL,
  "entidad" VARCHAR(80) NOT NULL,
  "entidadId" VARCHAR(80) NOT NULL,
  "detalle" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StockMovement_productoId_createdAt_idx" ON "StockMovement"("productoId", "createdAt");
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");
CREATE INDEX "AuditEvent_usuario_createdAt_idx" ON "AuditEvent"("usuario", "createdAt");

ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
