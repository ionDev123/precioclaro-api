-- AlterTable
CREATE SEQUENCE IF NOT EXISTS product_id_seq;
ALTER TABLE "Product" ALTER COLUMN "id" SET DEFAULT nextval('product_id_seq');
ALTER SEQUENCE product_id_seq OWNED BY "Product"."id";

SELECT setval(
  'product_id_seq',
  GREATEST(1, (SELECT COALESCE(MAX("id"), 0) FROM "Product")::BIGINT),
  true
);
