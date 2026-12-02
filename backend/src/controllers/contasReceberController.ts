import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";

// Contas a receber = contas avulsas (ContaReceber) + parcelas das OS (Pagamento).
// A lista e o resumo juntam as duas origens; cada uma tem sua própria baixa.

const dataSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
const paraData = (valor: string) => new Date(`${valor}T00:00:00.000Z`);

const diaBrasilia = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const hojeIso = () => diaBrasilia.format(new Date());
const diaDeColunaDate = (d: Date) => d.toISOString().slice(0, 10);

export type SituacaoReceber = "aberta" | "vencida" | "recebida";

export interface ItemReceber {
  id: string;
  origem: "avulsa" | "os";
  descricao: string;
  cliente: string | null;
  clienteId: string | null;
  valor: number;
  vencimento: string | null;
  recebidoEm: string | null;
  forma: string | null;
  observacao: string | null;
  situacao: SituacaoReceber;
  parcela: number | null;
  totalParcelas: number | null;
  grupoParcelasId: string | null;
  os: { id: string; numero: number; faturaNumero: number } | null;
}

function situacao(recebidoEm: string | null, vencimento: string | null): SituacaoReceber {
  if (recebidoEm) return "recebida";
  return vencimento && vencimento < hojeIso() ? "vencida" : "aberta";
}

async function montarLista(empresaId: string): Promise<ItemReceber[]> {
  const [avulsas, pagamentos] = await Promise.all([
    prisma.contaReceber.findMany({ where: { empresaId } }),
    prisma.pagamento.findMany({
      where: { status: { in: ["pendente", "pago"] }, fatura: { ordemServico: { empresaId } } },
      include: {
        fatura: {
          select: {
            numero: true,
            _count: { select: { pagamentos: true } },
            ordemServico: { select: { id: true, numero: true, cliente: { select: { id: true, nome: true } } } },
          },
        },
      },
    }),
  ]);

  const lista: ItemReceber[] = [
    ...avulsas.map((c) => {
      const vencimento = diaDeColunaDate(c.vencimento);
      const recebidoEm = c.recebidoEm ? diaDeColunaDate(c.recebidoEm) : null;
      return {
        id: c.id,
        origem: "avulsa" as const,
        descricao: c.descricao,
        cliente: c.clienteNome,
        clienteId: c.clienteId,
        valor: Number(c.valor),
        vencimento,
        recebidoEm,
        forma: c.formaRecebimento,
        observacao: c.observacao,
        situacao: situacao(recebidoEm, vencimento),
        parcela: c.parcela,
        totalParcelas: c.totalParcelas,
        grupoParcelasId: c.grupoParcelasId,
        os: null,
      };
    }),
    ...pagamentos.map((p) => {
      const vencimento = p.vencimento ? diaDeColunaDate(p.vencimento) : null;
      const recebidoEm = p.status === "pago" && p.pagoEm ? diaBrasilia.format(p.pagoEm) : null;
      const os = p.fatura.ordemServico;
      return {
        id: p.id,
        origem: "os" as const,
        descricao: `OS #${os.numero} · fatura #${p.fatura.numero}`,
        cliente: os.cliente.nome,
        clienteId: os.cliente.id,
        valor: Number(p.valor),
        vencimento,
        recebidoEm,
        forma: p.metodo,
        observacao: null,
        situacao: situacao(recebidoEm, vencimento),
        parcela: null,
        totalParcelas: null,
        grupoParcelasId: null,
        os: { id: os.id, numero: os.numero, faturaNumero: p.fatura.numero },
      };
    }),
  ];

  // Data de referência para ordenar e filtrar: vencimento; sem ele, o dia do recebimento.
  return lista.sort((a, b) => (a.vencimento ?? a.recebidoEm ?? "").localeCompare(b.vencimento ?? b.recebidoEm ?? ""));
}

export async function listar(req: Request, res: Response) {
  const filtros = z
    .object({
      status: z.enum(["aberta", "vencida", "recebida"]).optional(),
      origem: z.enum(["avulsa", "os"]).optional(),
      de: dataSchema.optional(),
      ate: dataSchema.optional(),
    })
    .parse(req.query);

  const lista = (await montarLista(req.usuario!.empresaId)).filter((item) => {
    if (filtros.status && item.situacao !== filtros.status) return false;
    if (filtros.origem && item.origem !== filtros.origem) return false;
    const ref = item.vencimento ?? item.recebidoEm;
    if (filtros.de && (!ref || ref < filtros.de)) return false;
    if (filtros.ate && (!ref || ref > filtros.ate)) return false;
    return true;
  });
  res.json(lista);
}

export async function resumo(req: Request, res: Response) {
  const lista = await montarLista(req.usuario!.empresaId);
  const hoje = hojeIso();
  const em7 = new Date(`${hoje}T00:00:00Z`);
  em7.setUTCDate(em7.getUTCDate() + 7);
  const limite7 = em7.toISOString().slice(0, 10);
  const mes = hoje.slice(0, 7);

  const somar = (itens: ItemReceber[]) => ({ valor: itens.reduce((s, i) => s + i.valor, 0), quantidade: itens.length });
  const abertas = lista.filter((i) => i.situacao === "aberta");
  res.json({
    emAberto: somar(abertas),
    vencido: somar(lista.filter((i) => i.situacao === "vencida")),
    proximos7Dias: somar(abertas.filter((i) => i.vencimento && i.vencimento <= limite7)),
    recebidoNoMes: somar(lista.filter((i) => i.recebidoEm?.startsWith(mes))),
  });
}

const contaSchema = z.object({
  descricao: z.string().trim().min(1, "Informe a descrição"),
  clienteId: z.string().nullable().optional(),
  clienteNome: z.string().trim().nullable().optional(),
  valor: z.number().positive("Informe um valor maior que zero"),
  vencimento: dataSchema,
  formaRecebimento: z.string().trim().nullable().optional(),
  observacao: z.string().trim().nullable().optional(),
});

async function nomeDoCliente(empresaId: string, clienteId?: string | null) {
  if (!clienteId) return null;
  const cliente = await prisma.cliente.findFirst({ where: { id: clienteId, empresaId }, select: { nome: true } });
  return cliente?.nome ?? null;
}

export async function criar(req: Request, res: Response) {
  const resultado = contaSchema
    .extend({
      parcelas: z
        .array(z.object({ vencimento: dataSchema, valor: z.number().positive() }))
        .min(1)
        .max(120)
        .optional(),
      jaRecebida: z.boolean().optional(),
      recebidoEm: dataSchema.optional(),
    })
    .safeParse(req.body);
  if (!resultado.success) {
    return res.status(400).json({ erro: resultado.error.issues[0]?.message ?? "Dados inválidos" });
  }
  const { parcelas, jaRecebida, recebidoEm, vencimento, valor, ...resto } = resultado.data;
  const empresaId = req.usuario!.empresaId;
  const clienteNome = (await nomeDoCliente(empresaId, resto.clienteId)) ?? resto.clienteNome ?? null;

  const lista = parcelas ?? [{ vencimento, valor }];
  const total = lista.length;
  const grupoParcelasId = total > 1 ? randomUUID() : null;

  await prisma.contaReceber.createMany({
    data: lista.map((p, i) => ({
      ...resto,
      clienteNome,
      empresaId,
      valor: p.valor,
      vencimento: paraData(p.vencimento),
      recebidoEm: jaRecebida && i === 0 ? paraData(recebidoEm ?? hojeIso()) : null,
      grupoParcelasId,
      parcela: total > 1 ? i + 1 : null,
      totalParcelas: total > 1 ? total : null,
    })),
  });
  res.status(201).json({ criadas: total });
}

function buscarConta(req: Request) {
  return prisma.contaReceber.findFirst({ where: { id: req.params.id, empresaId: req.usuario!.empresaId } });
}

export async function atualizar(req: Request, res: Response) {
  const resultado = contaSchema.partial().safeParse(req.body);
  if (!resultado.success) {
    return res.status(400).json({ erro: resultado.error.issues[0]?.message ?? "Dados inválidos" });
  }
  const conta = await buscarConta(req);
  if (!conta) return res.status(404).json({ erro: "Conta não encontrada" });

  const { vencimento, ...resto } = resultado.data;
  const clienteNome =
    resto.clienteId !== undefined
      ? (await nomeDoCliente(conta.empresaId, resto.clienteId)) ?? resto.clienteNome ?? null
      : resto.clienteNome;
  await prisma.contaReceber.update({
    where: { id: conta.id },
    data: { ...resto, clienteNome, ...(vencimento ? { vencimento: paraData(vencimento) } : {}) },
  });
  res.json({ ok: true });
}

export async function receber(req: Request, res: Response) {
  const resultado = z
    .object({ recebidoEm: dataSchema.optional(), formaRecebimento: z.string().trim().nullable().optional() })
    .safeParse(req.body ?? {});
  if (!resultado.success) return res.status(400).json({ erro: "Data inválida" });
  const conta = await buscarConta(req);
  if (!conta) return res.status(404).json({ erro: "Conta não encontrada" });
  await prisma.contaReceber.update({
    where: { id: conta.id },
    data: {
      recebidoEm: paraData(resultado.data.recebidoEm ?? hojeIso()),
      ...(resultado.data.formaRecebimento !== undefined ? { formaRecebimento: resultado.data.formaRecebimento } : {}),
    },
  });
  res.json({ ok: true });
}

export async function reabrir(req: Request, res: Response) {
  const conta = await buscarConta(req);
  if (!conta) return res.status(404).json({ erro: "Conta não encontrada" });
  await prisma.contaReceber.update({ where: { id: conta.id }, data: { recebidoEm: null } });
  res.json({ ok: true });
}

export async function remover(req: Request, res: Response) {
  const { proximas } = z.object({ proximas: z.enum(["true", "false"]).optional() }).parse(req.query);
  const conta = await buscarConta(req);
  if (!conta) return res.status(404).json({ erro: "Conta não encontrada" });

  if (proximas === "true" && conta.grupoParcelasId) {
    const { count } = await prisma.contaReceber.deleteMany({
      where: {
        empresaId: conta.empresaId,
        grupoParcelasId: conta.grupoParcelasId,
        vencimento: { gte: conta.vencimento },
        recebidoEm: null,
      },
    });
    if (conta.recebidoEm) await prisma.contaReceber.delete({ where: { id: conta.id } });
    return res.json({ removidas: count + (conta.recebidoEm ? 1 : 0) });
  }

  await prisma.contaReceber.delete({ where: { id: conta.id } });
  res.json({ removidas: 1 });
}
