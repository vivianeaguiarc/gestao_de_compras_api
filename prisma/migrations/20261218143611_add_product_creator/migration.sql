-- AlterTable
ALTER TABLE "products" ADD COLUMN "created_by_id" UUID;

-- Preenche os produtos já cadastrados com o autor registrado na auditoria.
UPDATE "products" SET "created_by_id" = "audit_logs"."user_id"
FROM "audit_logs"
WHERE "audit_logs"."action" = 'PRODUCT_CREATED'
  AND "audit_logs"."entity_id" = "products"."id";

ALTER TABLE "products" ALTER COLUMN "created_by_id" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
