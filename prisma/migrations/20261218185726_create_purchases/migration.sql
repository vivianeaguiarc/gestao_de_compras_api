-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('ACTIVE', 'CANCELED');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'PIX', 'DEBIT_CARD', 'CREDIT_CARD', 'MEAL_VOUCHER', 'OTHER');

-- CreateTable
CREATE TABLE "purchases" (
    "id" UUID NOT NULL,
    "supermarket_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "purchase_date" DATE NOT NULL,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "addition_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_items" (
    "id" UUID NOT NULL,
    "purchase_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "product_id" UUID,
    "original_description" VARCHAR(200),
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_of_measure" "UnitOfMeasure" NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "total_price" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchase_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_payments" (
    "id" UUID NOT NULL,
    "purchase_id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchase_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "purchases_purchase_date_idx" ON "purchases"("purchase_date");

-- CreateIndex
CREATE INDEX "purchases_supermarket_id_idx" ON "purchases"("supermarket_id");

-- CreateIndex
CREATE INDEX "purchases_created_by_id_idx" ON "purchases"("created_by_id");

-- CreateIndex
CREATE INDEX "purchase_items_product_id_idx" ON "purchase_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_items_purchase_id_position_key" ON "purchase_items"("purchase_id", "position");

-- CreateIndex
CREATE INDEX "purchase_payments_purchase_id_idx" ON "purchase_payments"("purchase_id");

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supermarket_id_fkey" FOREIGN KEY ("supermarket_id") REFERENCES "supermarkets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "purchase_payments" ADD CONSTRAINT "purchase_payments_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Regras que o esquema do Prisma não descreve.

-- Protegem os relatórios de valores impossíveis, venham de onde vierem.
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_amounts_valid"
CHECK ("total_amount" > 0 AND "discount_amount" >= 0 AND "addition_amount" >= 0);

ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_amounts_valid"
CHECK ("position" > 0 AND "quantity" > 0 AND "unit_price" >= 0 AND "total_price" >= 0);

ALTER TABLE "purchase_payments" ADD CONSTRAINT "purchase_payments_amount_valid"
CHECK ("amount" > 0);

-- Todo item é identificado: pelo produto do catálogo ou pela descrição. O
-- coalesce é necessário porque um CHECK aceita resultado nulo.
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_identified"
CHECK ("product_id" IS NOT NULL OR btrim(coalesce("original_description", '')) <> '');
