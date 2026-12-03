-- Margem na mão de obra e nas outras despesas do orçamento de calhas.
-- Registros existentes ficam com margem 0 e preço = custo (nenhum orçamento muda de valor).
ALTER TABLE "orcamento_calha_mao_de_obra" ADD COLUMN IF NOT EXISTS "acrescimo_percentual" DECIMAL(6,2) NOT NULL DEFAULT 0;
ALTER TABLE "orcamento_calha_mao_de_obra" ADD COLUMN IF NOT EXISTS "preco_total" DECIMAL(12,2) NOT NULL DEFAULT 0;
UPDATE "orcamento_calha_mao_de_obra" SET "preco_total" = "custo_total";

ALTER TABLE "orcamento_calha_despesas" ADD COLUMN IF NOT EXISTS "acrescimo_percentual" DECIMAL(6,2) NOT NULL DEFAULT 0;
ALTER TABLE "orcamento_calha_despesas" ADD COLUMN IF NOT EXISTS "preco_total" DECIMAL(12,2) NOT NULL DEFAULT 0;
UPDATE "orcamento_calha_despesas" SET "preco_total" = "valor";
