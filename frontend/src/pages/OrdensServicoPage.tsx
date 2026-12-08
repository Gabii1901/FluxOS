import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { NovaOsForm } from "../components/NovaOsForm";
import { StatusBadge } from "../components/StatusBadge";
import { usePermissao } from "../hooks/usePermissao";
import { api } from "../lib/api";
import { avisar, avisarErro, confirmar } from "../lib/dialogo";
import { STATUS_LABEL, TODOS_STATUS, type OrdemServico, type StatusOs } from "../types/ordemServico";

export function OrdensServicoPage() {
  const navigate = useNavigate();
  const { pode } = usePermissao();
  const podeCriar = pode("ordens_servico", "criar");
  const podeApagar = pode("ordens_servico", "apagar");
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [ordens, setOrdens] = useState<OrdemServico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);

  const [filtroBusca, setFiltroBusca] = useState("");
  const [filtroTecnico, setFiltroTecnico] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState<StatusOs | "todos">("todos");

  function carregarOrdens() {
    return api
      .get<OrdemServico[]>("/ordens-servico")
      .then((resposta) => setOrdens(resposta.data))
      .catch(() => setErro("Não foi possível carregar as ordens de serviço."));
  }

  useEffect(() => {
    carregarOrdens().finally(() => setCarregando(false));
  }, []);

  const tecnicos = useMemo(() => {
    const nomes = new Set(ordens.map((os) => os.tecnico?.nome).filter((nome): nome is string => !!nome));
    return Array.from(nomes).sort();
  }, [ordens]);

  const ordensFiltradas = useMemo(() => {
    const busca = filtroBusca.trim().toLowerCase();

    return ordens.filter((os) => {
      if (filtroStatus !== "todos" && os.status !== filtroStatus) return false;
      if (filtroTecnico === "sem_tecnico" && os.tecnico) return false;
      if (filtroTecnico !== "todos" && filtroTecnico !== "sem_tecnico" && os.tecnico?.nome !== filtroTecnico) {
        return false;
      }
      if (
        busca &&
        !os.cliente.nome.toLowerCase().includes(busca) &&
        !os.problemaRelatado.toLowerCase().includes(busca) &&
        !String(os.numero).includes(busca)
      ) {
        return false;
      }
      return true;
    });
  }, [ordens, filtroBusca, filtroTecnico, filtroStatus]);

  async function excluir(evento: React.MouseEvent, os: OrdemServico) {
    evento.stopPropagation();
    const faturas = os.faturasResumo ?? [];
    const faturaComRecebimento = faturas.find((f) => f.pagamentosRecebidos > 0);
    if (faturaComRecebimento) {
      await avisar({
        titulo: `A OS #${os.numero} já tem pagamento recebido`,
        mensagem: `A fatura #${faturaComRecebimento.numero} tem pagamento recebido. Estorne os pagamentos antes de excluir a OS, para não sumir dinheiro do financeiro.`,
      });
      return;
    }
    const consequencias = [
      ...faturas.map(
        (f) =>
          `A fatura #${f.numero} (${Number(f.valorTotal).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}) e as parcelas pendentes também são excluídas.`,
      ),
      os._count?.pecasUtilizadas ? "As peças lançadas voltam para o estoque." : null,
      os._count?.orcamentosCalha ? "Os orçamentos de calhas vinculados ficam sem OS e continuam na lista de calhas." : null,
    ].filter(Boolean);
    if (
      !(await confirmar({
        titulo: `Excluir a OS #${os.numero}?`,
        mensagem: [`${os.cliente.nome} · ${os.problemaRelatado}`, ...consequencias].join("\n"),
        rotuloConfirmar: "Excluir OS",
        perigo: true,
      }))
    )
      return;
    setExcluindoId(os.id);
    try {
      await api.delete(`/ordens-servico/${os.id}`);
      setOrdens((atuais) => atuais.filter((o) => o.id !== os.id));
    } catch (e) {
      await avisarErro("Não foi possível excluir a OS", e, "Tente novamente.");
    } finally {
      setExcluindoId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Ordens de serviço</h1>
          <p className="mt-1 text-sm text-slate-500">
            Acompanhe todas as OS em andamento no FluxOS.
          </p>
        </div>
        {podeCriar && (
          <button
            onClick={() => setMostrarForm((valor) => !valor)}
            className={
              mostrarForm
                ? "rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
                : "rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            }
          >
            {mostrarForm ? "Cancelar" : "Nova OS"}
          </button>
        )}
      </header>

      {mostrarForm && (
        <NovaOsForm
          onCriada={() => {
            setMostrarForm(false);
            carregarOrdens();
          }}
          onCancelar={() => setMostrarForm(false)}
        />
      )}

      {carregando && <p className="text-sm text-slate-500">Carregando...</p>}
      {erro && <p className="text-sm text-red-600">{erro}</p>}

      {!carregando && !erro && ordens.length === 0 && (
        <p className="text-sm text-slate-500">Nenhuma ordem de serviço cadastrada ainda.</p>
      )}

      {ordens.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="tabela-cards w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">OS</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Problema relatado</th>
                <th className="px-4 py-3">Técnico</th>
                <th className="px-4 py-3">Status</th>
                {podeApagar && (
                  <th className="w-12 px-4 py-3">
                    <span className="sr-only">Excluir</span>
                  </th>
                )}
              </tr>
              <tr className="border-t border-slate-100">
                <th className="px-4 py-2" colSpan={2}>
                  <input
                    value={filtroBusca}
                    onChange={(e) => setFiltroBusca(e.target.value)}
                    placeholder="Filtrar por nº, cliente ou problema..."
                    className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs font-normal normal-case text-slate-700 outline-none focus:border-slate-400"
                  />
                </th>
                <th className="px-4 py-2"></th>
                <th className="px-4 py-2">
                  <select
                    value={filtroTecnico}
                    onChange={(e) => setFiltroTecnico(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs font-normal normal-case text-slate-700 outline-none focus:border-slate-400"
                  >
                    <option value="todos">Todos</option>
                    <option value="sem_tecnico">Sem técnico</option>
                    {tecnicos.map((nome) => (
                      <option key={nome} value={nome}>
                        {nome}
                      </option>
                    ))}
                  </select>
                </th>
                <th className="px-4 py-2">
                  <select
                    value={filtroStatus}
                    onChange={(e) => setFiltroStatus(e.target.value as StatusOs | "todos")}
                    className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs font-normal normal-case text-slate-700 outline-none focus:border-slate-400"
                  >
                    <option value="todos">Todos</option>
                    {TODOS_STATUS.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                </th>
                {podeApagar && <th className="px-4 py-2"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordensFiltradas.map((os) => (
                <tr
                  key={os.id}
                  onClick={() => navigate(`/ordens-servico/${os.id}`)}
                  className="cursor-pointer hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-mono text-slate-600">#{os.numero}</td>
                  <td className="px-4 py-3 text-slate-900">{os.cliente.nome}</td>
                  <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                    {os.problemaRelatado}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{os.tecnico?.nome ?? "—"}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={os.status} />
                  </td>
                  {podeApagar && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => excluir(e, os)}
                        disabled={excluindoId === os.id}
                        aria-label={`Excluir OS #${os.numero}`}
                        title="Excluir OS"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-40"
                      >
                        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                          <path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 5.5l.8 10.1a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L15 5.5M8.5 9v5M11.5 9v5" />
                        </svg>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {ordensFiltradas.length === 0 && (
                <tr>
                  <td colSpan={podeApagar ? 6 : 5} className="px-4 py-6 text-center text-slate-500">
                    Nenhuma ordem de serviço encontrada com esses filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
