-- CreateEnum
CREATE TYPE "UnitOfMeasure" AS ENUM ('UN', 'KG', 'G', 'L', 'ML', 'PCT', 'DZ');

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "brand" VARCHAR(80),
    "presentation" VARCHAR(80) NOT NULL,
    "unit_of_measure" "UnitOfMeasure" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- Regra que o esquema do Prisma não descreve.

-- O mesmo produto não pode ser cadastrado duas vezes, sem diferenciar maiúsculas.
-- O coalesce faz dois produtos sem marca contarem como iguais: em um índice
-- único, o PostgreSQL considera cada NULL diferente dos outros.
CREATE UNIQUE INDEX "products_identity_key"
ON "products"(lower("name"), lower(coalesce("brand", '')), lower("presentation"));
