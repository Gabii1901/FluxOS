-- Exclusão lógica de ordens de serviço: a OS some para o usuário, mas continua no banco.
ALTER TABLE "ordens_servico" ADD COLUMN "excluida_em" TIMESTAMP(3),
ADD COLUMN "excluida_por_id" UUID;
