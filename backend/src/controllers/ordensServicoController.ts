import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";

const usuarioResumoSelect = { id: true, nome: true, papel: true } as const;

const criarOsSchema = z.object({
  clienteId: z.string().uuid(),
  itemId: z.string().uuid().optional(),
  tecnicoId: z.string().uuid().optional(),
  problemaRelatado: z.string().min(1),
  prioridade: z.enum(["baixa", "normal", "alta", "urgente"]).optional(),
});

export async function listar(req: Request, res: Response) {
  const { status } = req.query;

  const ordens = await prisma.ordemServico.findMany({
    where: {
      empresaId: req.usuario!.empresaId,
      excluidaEm: null,
      status: status ? (status as any) : undefined,
    },
    include: {
      cliente: true,
      tecnico: { select: usuarioResumoSelect },
      // Para a confirmação de exclusão na lista dizer o que acontece com a OS.
      _count: { select: { faturas: true, pecasUtilizadas: true, orcamentosCalha: true } },
      faturas: {
        select: { numero: true, valorTotal: true, _count: { select: { pagamentos: { where: { status: "pago" } } } } },
      },
    },
    orderBy: { criadoEm: "desc" },
  });

  // "faturas" é a lista completa no detalhe da OS; aqui vai só o resumo.
  res.json(
    ordens.map(({ faturas, ...os }) => ({
      ...os,
      faturasResumo: faturas.map((f) => ({ numero: f.numero, valorTotal: f.valorTotal, pagamentosRecebidos: f._count.pagamentos })),
    })),
  );
}

export async function buscarPorId(req: Request, res: Response) {
  const { id } = req.params;

  const os = await prisma.ordemServico.findFirst({
    where: { id, empresaId: req.usuario!.empresaId, excluidaEm: null },
    include: {
      cliente: true,
      item: true,
      atendente: { select: usuarioResumoSelect },
      tecnico: { select: usuarioResumoSelect },
      diagnosticos: true,
      orcamentos: { include: { itens: true } },
      orcamentosCalha: {
        select: { id: true, numero: true, status: true, precoTotal: true, criadoEm: true, _count: { select: { itens: true } } },
        orderBy: { criadoEm: "asc" },
      },
      pecasUtilizadas: { include: { peca: true }, orderBy: { criadoEm: "desc" } },
      faturas: { include: { pagamentos: { orderBy: { criadoEm: "asc" } } } },
      entregas: true,
      garantias: true,
      fotos: { orderBy: { criadoEm: "desc" } },
      statusHistorico: { orderBy: { criadoEm: "asc" } },
    },
  });

  if (!os) {
    return res.status(404).json({ erro: "Ordem de serviço não encontrada" });
  }

  res.json(os);
}

export async function criar(req: Request, res: Response) {
  const dados = criarOsSchema.parse(req.body);

  const os = await prisma.ordemServico.create({
    data: {
      ...dados,
      empresaId: req.usuario!.empresaId,
      atendenteId: req.usuario!.usuarioId,
      status: "aberta",
    },
  });

  await prisma.osStatusHistorico.create({
    data: {
      osId: os.id,
      statusNovo: "aberta",
      usuarioId: req.usuario!.usuarioId,
    },
  });

  res.status(201).json(os);
}

const mudarStatusSchema = z.object({
  status: z.enum([
    "aberta",
    "em_diagnostico",
    "aguardando_aprovacao",
    "aprovada",
    "em_execucao",
    "em_qa",
    "concluida",
    "faturada",
    "entregue",
    "cancelada",
    "aguardando_peca",
    "reaberta",
  ]),
  observacao: z.string().optional(),
});

export async function mudarStatus(req: Request, res: Response) {
  const { id } = req.params;
  const { status, observacao } = mudarStatusSchema.parse(req.body);

  const osAtual = await prisma.ordemServico.findFirst({
    where: { id, empresaId: req.usuario!.empresaId, excluidaEm: null },
  });
  if (!osAtual) {
    return res.status(404).json({ erro: "Ordem de serviço não encontrada" });
  }

  const os = await prisma.ordemServico.update({
    where: { id },
    data: { status },
  });

  await prisma.osStatusHistorico.create({
    data: {
      osId: id,
      statusAnterior: osAtual.status,
      statusNovo: status,
      usuarioId: req.usuario!.usuarioId,
      observacao,
    },
  });

  res.json(os);
}

/**
 * Exclui a OS para o usuário (exclusão lógica: só marca excluidaEm). As peças
 * lançadas voltam para o estoque e os orçamentos de calhas vinculados ficam sem
 * OS. A fatura sem pagamento recebido é excluída junto (com as parcelas
 * pendentes); com pagamento recebido a OS não é excluída, para não sumir
 * dinheiro do financeiro.
 */
export async function excluir(req: Request, res: Response) {
  const { id } = req.params;

  const os = await prisma.ordemServico.findFirst({
    where: { id, empresaId: req.usuario!.empresaId, excluidaEm: null },
    include: {
      pecasUtilizadas: true,
      faturas: { select: { id: true, numero: true, _count: { select: { pagamentos: { where: { status: "pago" } } } } } },
    },
  });
  if (!os) {
    return res.status(404).json({ erro: "Ordem de serviço não encontrada" });
  }
  const faturaComRecebimento = os.faturas.find((f) => f._count.pagamentos > 0);
  if (faturaComRecebimento) {
    return res.status(409).json({
      erro: `A fatura #${faturaComRecebimento.numero} desta OS já tem pagamento recebido. Estorne os pagamentos antes de excluir a OS.`,
    });
  }

  await prisma.$transaction(async (tx) => {
    for (const item of os.pecasUtilizadas) {
      await tx.peca.update({
        where: { id: item.pecaId },
        data: { quantidadeEstoque: { increment: item.quantidade } },
      });
      await tx.movimentacaoEstoque.create({
        data: {
          pecaId: item.pecaId,
          usuarioId: req.usuario!.usuarioId,
          tipo: "entrada",
          quantidade: item.quantidade,
          motivo: `Estorno - OS #${os.numero} excluída`,
        },
      });
    }
    await tx.orcamentoCalha.updateMany({ where: { osId: os.id }, data: { osId: null } });
    // Sem pagamento recebido: a fatura e as parcelas pendentes saem junto.
    await tx.fatura.deleteMany({ where: { osId: os.id } });
    await tx.ordemServico.update({
      where: { id: os.id },
      data: { excluidaEm: new Date(), excluidaPorId: req.usuario!.usuarioId },
    });
  });

  res.status(204).send();
}
