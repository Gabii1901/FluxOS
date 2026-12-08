import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { aguardarDescarteOrcamentoCalha } from "../lib/descarteOrcamentoCalha";
import { STATUS_ORCAMENTO_CALHA_LABEL, type OrcamentoCalhaResumo, type StatusOrcamentoCalha } from "../types/calha";
import { confirmar, avisarErro } from "../lib/dialogo";

function formatarMoeda(valor: string) {
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const STATUS_STYLE: Record<StatusOrcamentoCalha, string> = {
  rascunho: "bg-slate-100 text-slate-600",
  enviado: "bg-amber-100 text-amber-800",
  aprovado: "bg-emerald-100 text-emerald-700",
  recusado: "bg-red-100 text-red-700",
};

export function CalhaOrcamentosPage() {
  const navigate = useNavigate();
  const [orcamentos, setOrcamentos] = useState<OrcamentoCalhaResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [criando, setCriando] = useState(false);
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [unificando, setUnificando] = useState(false);

  const orcamentosSelecionados = orcamentos.filter((o) => selecionados.includes(o.id));
  const totalSelecionado = orcamentosSelecionados.reduce((soma, o) => soma + Number(o.precoTotal), 0);

  useEffect(() => {
    carregar();
  }, []);

  function carregar() {
    setCarregando(true);
    return aguardarDescarteOrcamentoCalha()
      .then(() => api.get<OrcamentoCalhaResumo[]>("/calhas/orcamentos"))
      .then((resposta) => {
        setOrcamentos(resposta.data);
        setSelecionados((atuais) => atuais.filter((id) => resposta.data.some((o) => o.id === id)));
      })
      .finally(() => setCarregando(false));
  }

  async function handleNovoOrcamento() {
    setCriando(true);
    try {
      const resposta = await api.post("/calhas/orcamentos", {});
      navigate(`/orcamento-calhas/${resposta.data.id}`);
    } finally {
      setCriando(false);
    }
  }

  async function handleExcluir(evento: React.MouseEvent, id: string) {
    evento.stopPropagation();
    const numero = orcamentos.find((o) => o.id === id)?.numero;
    if (
      !(await confirmar({
        titulo: numero ? `Excluir o orçamento #${numero}?` : "Excluir esse orçamento?",
        mensagem: "Essa ação não pode ser desfeita.",
        rotuloConfirmar: "Excluir",
        perigo: true,
      }))
    )
      return;
    try {
      await api.delete(`/calhas/orcamentos/${id}`);
      carregar();
    } catch (e: any) {
      void avisarErro("Não foi possível excluir o orçamento", e, "Tente novamente.");
    }
  }

  function alternarSelecao(id: string) {
    setSelecionados((atuais) => (atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id]));
  }

  async function handleUnificar() {
    const numeros = [...orcamentosSelecionados].sort((a, b) => a.numero - b.numero).map((o) => `#${o.numero}`);
    if (
      !(await confirmar({
        titulo: `Unificar ${numeros.length} orçamentos?`,
        mensagem: `Os itens, a mão de obra e as despesas vão para o ${numeros[0]}. Os outros orçamentos são excluídos.`,
        destaques: numeros,
        rotuloConfirmar: `Unificar no ${numeros[0]}`,
      }))
    )
      return;
    setUnificando(true);
    try {
      const resposta = await api.post("/calhas/orcamentos/unificar", { ids: selecionados });
      setSelecionados([]);
      navigate(`/orcamento-calhas/${resposta.data.id}`);
    } catch (e: any) {
      void avisarErro("Não foi possível unificar os orçamentos", e, "Tente novamente.");
    } finally {
      setUnificando(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Orçamento de Calhas</h1>
          <p className="mt-1 text-sm text-slate-500">
            Orçamentos com cálculo de corte de chapa, mão de obra e margem de lucro.
          </p>
        </div>
        <button
          type="button"
          onClick={handleNovoOrcamento}
          disabled={criando}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {criando ? "Criando..." : "+ Novo orçamento"}
        </button>
      </header>

      {carregando && <p className="text-sm text-slate-500">Carregando...</p>}

      {!carregando && orcamentos.length === 0 && (
        <p className="text-sm text-slate-500">Nenhum orçamento de calhas criado ainda.</p>
      )}

      {selecionados.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-sm text-slate-700" style={{ fontVariantNumeric: "tabular-nums" }}>
            {selecionados.length} {selecionados.length === 1 ? "selecionado" : "selecionados"} · total{" "}
            <span className="font-semibold text-slate-900">{formatarMoeda(String(totalSelecionado))}</span>
          </p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSelecionados([])} className="text-sm font-medium text-slate-600 hover:text-slate-900">
              Limpar
            </button>
            <button
              type="button"
              onClick={handleUnificar}
              disabled={selecionados.length < 2 || unificando}
              title={selecionados.length < 2 ? "Marque pelo menos dois orçamentos" : undefined}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              {unificando ? "Unificando..." : "Unificar orçamentos"}
            </button>
          </div>
        </div>
      )}

      {orcamentos.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="tabela-cards w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <span className="sr-only">Selecionar</span>
                </th>
                <th className="px-4 py-3">Nº</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">OS</th>
                <th className="px-4 py-3">Preço final</th>
                <th className="px-4 py-3">Criado em</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orcamentos.map((orcamento) => (
                <tr
                  key={orcamento.id}
                  onClick={() => navigate(`/orcamento-calhas/${orcamento.id}`)}
                  className="cursor-pointer hover:bg-slate-50"
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Selecionar orçamento #${orcamento.numero}`}
                      checked={selecionados.includes(orcamento.id)}
                      disabled={orcamento.status === "recusado"}
                      onChange={() => alternarSelecao(orcamento.id)}
                    />
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">#{orcamento.numero}</td>
                  <td className="px-4 py-3 text-slate-900">{orcamento.cliente?.nome ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{orcamento.os ? `#${orcamento.os.numero}` : "—"}</td>
                  <td className="px-4 py-3 text-slate-600" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(orcamento.precoTotal)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {new Date(orcamento.criadoEm).toLocaleDateString("pt-BR")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[orcamento.status]}`}
                    >
                      {STATUS_ORCAMENTO_CALHA_LABEL[orcamento.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <Link
                        to={`/orcamento-calhas/${orcamento.id}/imprimir`}
                        target="_blank"
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-medium text-slate-600 hover:underline"
                      >
                        Imprimir
                      </Link>
                      <button
                        type="button"
                        onClick={(e) => handleExcluir(e, orcamento.id)}
                        className="text-xs font-medium text-red-700 hover:underline"
                      >
                        Excluir
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
