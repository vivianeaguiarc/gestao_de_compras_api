-- CreateTable
CREATE TABLE "supermarkets" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "cnpj" VARCHAR(14),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "supermarkets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "supermarkets_cnpj_key" ON "supermarkets"("cnpj");

-- AddForeignKey
ALTER TABLE "supermarkets" ADD CONSTRAINT "supermarkets_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Regras que o esquema do Prisma não descreve.

-- O CNPJ é guardado sem pontuação e em maiúsculas. Sem isso, o mesmo CNPJ
-- escrito de duas formas passaria pelo índice único.
ALTER TABLE "supermarkets" ADD CONSTRAINT "supermarkets_cnpj_format"
CHECK ("cnpj" ~ '^[0-9A-Z]{12}[0-9]{2}$');

-- Sem CNPJ, o nome é o que identifica o supermercado e não pode se repetir,
-- sem diferenciar maiúsculas. Com CNPJ pode: são filiais da mesma rede.
CREATE UNIQUE INDEX "supermarkets_name_without_cnpj_key"
ON "supermarkets"(lower("name")) WHERE "cnpj" IS NULL;
