-- Contas a receber avulsas
CREATE TABLE IF NOT EXISTS "contas_receber" (
    "id" TEXT NOT NULL,
    "empresa_id" TEXT NOT NULL,
    "cliente_id" TEXT,
    "cliente_nome" TEXT,
    "descricao" TEXT NOT NULL,
    "valor" DECIMAL(12,2) NOT NULL,
    "vencimento" DATE NOT NULL,
    "recebido_em" DATE,
    "forma_recebimento" TEXT,
    "observacao" TEXT,
    "grupo_parcelas_id" TEXT,
    "parcela" INTEGER,
    "total_parcelas" INTEGER,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "contas_receber_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "contas_receber_empresa_id_vencimento_idx" ON "contas_receber"("empresa_id", "vencimento");
CREATE INDEX IF NOT EXISTS "contas_receber_grupo_parcelas_id_idx" ON "contas_receber"("grupo_parcelas_id");
ALTER TABLE "contas_receber" ADD CONSTRAINT "contas_receber_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
