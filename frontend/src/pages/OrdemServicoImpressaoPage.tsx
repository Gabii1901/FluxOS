import { useEffect, useState } from "react";
import { CabecalhoEmpresaImpressao } from "../components/CabecalhoEmpresaImpressao";
import { useParams } from "react-router-dom";
import { api, urlArquivo } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";
import { STATUS_LABEL, type OrdemServicoDetalhe } from "../types/ordemServico";
import { STATUS_ORCAMENTO_LABEL } from "../types/orcamento";
import { STATUS_ORCAMENTO_CALHA_LABEL, TIPO_SERVICO_LABEL, type OrcamentoCalha } from "../types/calha";

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function OrdemServicoImpressaoPage() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useAuth();
  const [os, setOs] = useState<OrdemServicoDetalhe | null>(null);
  // Serviços de cada orçamento de calhas (a OS só traz o total). Sem permissão de
  // calhas, a linha mostra só a quantidade de itens.
  const [servicosCalha, setServicosCalha] = useState<Record<string, string[]>>({});

  useEffect(() => {
    api.get<OrdemServicoDetalhe>(`/ordens-servico/${id}`).then((resposta) => {
      setOs(resposta.data);
      for (const o of resposta.data.orcamentosCalha.filter((c) => c.status !== "recusado")) {
        api
          .get<OrcamentoCalha>(`/calhas/orcamentos/${o.id}`)
          .then(({ data }) =>
            setServicosCalha((atual) => ({
              ...atual,
              [o.id]: data.itens.map(
                (item) => item.descricao?.trim() || (item.tipoServico === "venda" ? "Venda" : TIPO_SERVICO_LABEL[item.tipoServico]),
              ),
            })),
          )
          .catch(() => {});
      }
    });
  }, [id]);

  if (!os) {
    return <p className="p-10 text-sm text-slate-500">Carregando...</p>;
  }

  const totalPecas = os.pecasUtilizadas.reduce(
    (soma, item) => soma + Number(item.quantidade) * Number(item.valorUnitario),
    0,
  );

  // Mesma conta da tela da OS: entram todos os orçamentos que não foram recusados/expirados.
  const orcamentosValidos = [
    ...os.orcamentos
      .filter((o) => o.status !== "recusado" && o.status !== "expirado")
      .map((o) => ({
        id: o.id,
        nome: "Orçamento",
        servicos: o.itens.map((i) => i.descricao),
        status: STATUS_ORCAMENTO_LABEL[o.status],
        aprovado: o.status === "aprovado",
        valor: Number(o.valorTotal),
      })),
    ...os.orcamentosCalha
      .filter((o) => o.status !== "recusado")
      .map((o) => ({
        id: o.id,
        nome: `Calhas #${o.numero}`,
        servicos: servicosCalha[o.id] ?? [`${o._count.itens} ${o._count.itens === 1 ? "item" : "itens"}`],
        status: STATUS_ORCAMENTO_CALHA_LABEL[o.status],
        aprovado: o.status === "aprovado",
        valor: Number(o.precoTotal),
      })),
  ];
  const totalOrcamentos = orcamentosValidos.reduce((soma, o) => soma + o.valor, 0);
  const totalAprovado = orcamentosValidos.filter((o) => o.aprovado).reduce((soma, o) => soma + o.valor, 0);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 text-slate-900 sm:px-8 sm:py-10">
      <div className="mb-6 flex justify-end print:hidden">
        <button
          onClick={() => window.print()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Imprimir
        </button>
      </div>

      <header className="mb-8 flex items-start justify-between border-b border-slate-300 pb-6">
        <CabecalhoEmpresaImpressao nomeEmpresa={usuario?.empresaNome} />
        <div className="text-right">
          <h1 className="text-xl font-semibold">Ordem de Serviço</h1>
          <p className="font-mono text-sm text-slate-500">#{os.numero}</p>
          <p className="text-sm text-slate-500">{new Date(os.criadoEm).toLocaleDateString("pt-BR")}</p>
        </div>
      </header>

      <section className="mb-6 grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Cliente</p>
          <p className="font-medium">{os.cliente.nome}</p>
          {os.cliente.telefone && <p className="text-slate-600">{os.cliente.telefone}</p>}
          {os.cliente.email && <p className="text-slate-600">{os.cliente.email}</p>}
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Status</p>
          <p className="font-medium">{STATUS_LABEL[os.status]}</p>
          <p className="mt-2 text-xs uppercase tracking-wide text-slate-400">Técnico</p>
          <p className="font-medium">{os.tecnico?.nome ?? "—"}</p>
        </div>
      </section>

      <section className="mb-6">
        <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">Problema relatado</p>
        <p className="rounded-lg border border-slate-200 p-3 text-sm">{os.problemaRelatado}</p>
      </section>

      {orcamentosValidos.length > 0 && (
        <section className="mb-6 break-inside-avoid">
          <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Orçamentos</p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
                <th className="py-1.5">Orçamento</th>
                <th className="py-1.5">Serviços</th>
                <th className="py-1.5">Status</th>
                <th className="py-1.5 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orcamentosValidos.map((o) => (
                <tr key={o.id} className="align-top">
                  <td className="whitespace-nowrap py-1.5 pr-3 font-medium">{o.nome}</td>
                  <td className="py-1.5 pr-3 text-slate-600">{o.servicos.join(", ") || "—"}</td>
                  <td className="whitespace-nowrap py-1.5 pr-3 text-slate-600">{o.status}</td>
                  <td className="whitespace-nowrap py-1.5 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(o.valor)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {orcamentosValidos.length > 1 && (
                <tr className="border-t border-slate-300 font-semibold">
                  <td className="py-1.5" colSpan={3}>
                    Total dos orçamentos
                  </td>
                  <td className="py-1.5 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(totalOrcamentos)}
                  </td>
                </tr>
              )}
              {totalAprovado > 0 && Math.abs(totalAprovado - totalOrcamentos) > 0.009 && (
                <tr className="text-slate-600">
                  <td className="py-1" colSpan={3}>
                    Aprovado
                  </td>
                  <td className="py-1 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(totalAprovado)}
                  </td>
                </tr>
              )}
            </tfoot>
          </table>
        </section>
      )}

      {os.pecasUtilizadas.length > 0 && (
        <section className="mb-6">
          <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Peças utilizadas</p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-xs uppercase text-slate-500">
                <th className="py-1.5">Peça</th>
                <th className="py-1.5 text-right">Qtd.</th>
                <th className="py-1.5 text-right">Valor unit.</th>
                <th className="py-1.5 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {os.pecasUtilizadas.map((item) => (
                <tr key={item.id}>
                  <td className="py-1.5">{item.peca.nome}</td>
                  <td className="py-1.5 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {Number(item.quantidade)}
                  </td>
                  <td className="py-1.5 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(Number(item.valorUnitario))}
                  </td>
                  <td className="py-1.5 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(Number(item.quantidade) * Number(item.valorUnitario))}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-300 font-semibold">
                <td className="py-1.5" colSpan={3}>
                  Total em peças
                </td>
                <td className="py-1.5 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatarMoeda(totalPecas)}
                </td>
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {os.fotos.length > 0 && (
        <section className="mb-6 break-inside-avoid">
          <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Fotos</p>
          <div className="grid grid-cols-3 gap-3">
            {os.fotos.map((foto) => (
              <img
                key={foto.id}
                src={urlArquivo(foto.url)}
                alt={foto.legenda ?? "Foto da OS"}
                className="h-32 w-full rounded-lg border border-slate-200 object-cover"
              />
            ))}
          </div>
        </section>
      )}

      <section className="mt-16 grid grid-cols-2 gap-12 text-center text-sm">
        <div>
          <div className="border-t border-slate-400 pt-2">Assinatura do cliente</div>
        </div>
        <div>
          <div className="border-t border-slate-400 pt-2">Assinatura do técnico</div>
        </div>
      </section>
    </div>
  );
}
