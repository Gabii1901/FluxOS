import { useEffect, useRef, useState } from "react";
import { CampoMoeda } from "../components/CampoMoeda";
import { JanelaBaixa } from "../components/JanelaBaixa";
import { Link, useNavigate, useParams } from "react-router-dom";
import { OrcamentoForm } from "../components/OrcamentoForm";
import { StatusBadge } from "../components/StatusBadge";
import { usePermissao } from "../hooks/usePermissao";
import { api, urlArquivo } from "../lib/api";
import { aguardarDescarteOrcamentoCalha } from "../lib/descarteOrcamentoCalha";
import {
  STATUS_LABEL,
  TODOS_STATUS,
  type OrdemServicoDetalhe,
  type StatusOs,
} from "../types/ordemServico";
import { STATUS_ORCAMENTO_LABEL } from "../types/orcamento";
import { STATUS_ORCAMENTO_CALHA_LABEL, type OrcamentoCalhaResumo } from "../types/calha";
import { STATUS_PAGAMENTO_LABEL, STATUS_PARCELA_LABEL } from "../types/faturamento";
import type { Peca } from "../types/peca";
import { avisar, avisarErro, confirmar } from "../lib/dialogo";

function formatarMoeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarData(valor: string) {
  return new Date(valor).toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

export function OrdemServicoDetalhePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pode } = usePermissao();
  const podeEditarOs = pode("ordens_servico", "editar");
  const podeApagarOs = pode("ordens_servico", "apagar");
  const podeVerEstoque = pode("estoque", "ver");
  const podeVerOrcamentos = pode("orcamentos", "ver");
  const podeVerCalhas = pode("orcamento_calhas", "ver");
  const podeCriarCalhas = pode("orcamento_calhas", "criar");
  const podeEditarCalhas = pode("orcamento_calhas", "editar");
  const podeVerFinanceiro = pode("financeiro", "ver");
  const podeCriarOrcamento = pode("orcamentos", "criar");
  const podeEditarOrcamento = pode("orcamentos", "editar");
  const podeCriarFinanceiro = pode("financeiro", "criar");
  const podeEditarFinanceiro = pode("financeiro", "editar");
  const podeApagarFinanceiro = pode("financeiro", "apagar");
  const [os, setOs] = useState<OrdemServicoDetalhe | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [novoStatus, setNovoStatus] = useState<StatusOs | "">("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [pecasDisponiveis, setPecasDisponiveis] = useState<Peca[]>([]);
  const [pecaSelecionada, setPecaSelecionada] = useState("");
  const [quantidadePeca, setQuantidadePeca] = useState("1");
  const [salvandoPeca, setSalvandoPeca] = useState(false);
  const [erroPeca, setErroPeca] = useState<string | null>(null);

  const [excluindoOs, setExcluindoOs] = useState(false);
  const [mostrarFormOrcamento, setMostrarFormOrcamento] = useState(false);
  const [atualizandoOrcamentoId, setAtualizandoOrcamentoId] = useState<string | null>(null);

  const [criandoCalhas, setCriandoCalhas] = useState(false);
  const [mostrarVincularCalhas, setMostrarVincularCalhas] = useState(false);
  const [calhasDisponiveis, setCalhasDisponiveis] = useState<OrcamentoCalhaResumo[]>([]);
  const [calhasParaVincular, setCalhasParaVincular] = useState<string[]>([]);
  const [vinculandoCalhas, setVinculandoCalhas] = useState(false);
  const [unificandoCalhas, setUnificandoCalhas] = useState(false);
  const [erroCalhas, setErroCalhas] = useState<string | null>(null);

  const [gerandoFatura, setGerandoFatura] = useState(false);
  const [erroFatura, setErroFatura] = useState<string | null>(null);
  const [valorPagamento, setValorPagamento] = useState("");
  const [metodoPagamento, setMetodoPagamento] = useState("pix");
  const [vencimentoPagamento, setVencimentoPagamento] = useState("");
  const [pagoImediatamente, setPagoImediatamente] = useState(true);
  const [salvandoPagamento, setSalvandoPagamento] = useState(false);
  const [erroPagamento, setErroPagamento] = useState<string | null>(null);
  const [editandoVencimentoId, setEditandoVencimentoId] = useState<string | null>(null);
  const [novoVencimento, setNovoVencimento] = useState("");
  const [atualizandoPagamentoId, setAtualizandoPagamentoId] = useState<string | null>(null);
  const [baixaPagamento, setBaixaPagamento] = useState<{ id: string; valor: string; metodo: string } | null>(null);

  const [confirmadoPorCliente, setConfirmadoPorCliente] = useState(false);
  const [garantiaDias, setGarantiaDias] = useState("90");
  const [registrandoEntrega, setRegistrandoEntrega] = useState(false);
  const [erroEntrega, setErroEntrega] = useState<string | null>(null);

  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const inputFotoRef = useRef<HTMLInputElement>(null);

  function carregar() {
    return aguardarDescarteOrcamentoCalha()
      .then(() => api.get<OrdemServicoDetalhe>(`/ordens-servico/${id}`))
      .then((resposta) => setOs(resposta.data));
  }

  useEffect(() => {
    carregar().finally(() => setCarregando(false));
    api.get<Peca[]>("/pecas").then((resposta) => setPecasDisponiveis(resposta.data)).catch(() => {});
  }, [id]);

  async function handleAdicionarPeca() {
    if (!pecaSelecionada) return;
    setErroPeca(null);
    setSalvandoPeca(true);
    try {
      await api.post(`/ordens-servico/${id}/pecas`, {
        pecaId: pecaSelecionada,
        quantidade: Number(quantidadePeca),
      });
      setPecaSelecionada("");
      setQuantidadePeca("1");
      await carregar();
    } catch (e: any) {
      setErroPeca(e?.response?.data?.erro ?? "Não foi possível adicionar a peça.");
    } finally {
      setSalvandoPeca(false);
    }
  }

  async function handleRemoverPeca(itemId: string) {
    if (
      !(await confirmar({
        titulo: "Remover essa peça da OS?",
        mensagem: "Ela volta para o estoque.",
        rotuloConfirmar: "Remover peça",
        perigo: true,
      }))
    )
      return;
    await api.delete(`/ordens-servico/${id}/pecas/${itemId}`);
    await carregar();
  }

  async function handleResponderOrcamento(orcamentoId: string, status: "aprovado" | "recusado") {
    setAtualizandoOrcamentoId(orcamentoId);
    try {
      await api.patch(`/orcamentos/${orcamentoId}/status`, { status });
      await carregar();
    } finally {
      setAtualizandoOrcamentoId(null);
    }
  }

  async function handleNovoOrcamentoCalhas() {
    setErroCalhas(null);
    setCriandoCalhas(true);
    try {
      const resposta = await api.post("/calhas/orcamentos", { osId: id });
      navigate(`/orcamento-calhas/${resposta.data.id}`);
    } catch (e: any) {
      setErroCalhas(e?.response?.data?.erro ?? "Não foi possível criar o orçamento de calhas.");
      setCriandoCalhas(false);
    }
  }

  async function handleAbrirVincularCalhas() {
    setErroCalhas(null);
    setCalhasParaVincular([]);
    setMostrarVincularCalhas(true);
    try {
      const resposta = await api.get<OrcamentoCalhaResumo[]>("/calhas/orcamentos?semOs=true");
      // Só orçamentos do mesmo cliente da OS (ou ainda sem cliente), para não trocar o cliente de um orçamento alheio.
      setCalhasDisponiveis(resposta.data.filter((o) => !o.cliente || o.cliente.id === os?.cliente.id));
    } catch {
      setCalhasDisponiveis([]);
    }
  }

  function alternarCalhaParaVincular(orcamentoId: string) {
    setCalhasParaVincular((atuais) =>
      atuais.includes(orcamentoId) ? atuais.filter((x) => x !== orcamentoId) : [...atuais, orcamentoId],
    );
  }

  async function handleVincularCalhas() {
    if (calhasParaVincular.length === 0) return;
    setErroCalhas(null);
    setVinculandoCalhas(true);
    try {
      for (const orcamentoId of calhasParaVincular) {
        await api.patch(`/calhas/orcamentos/${orcamentoId}`, { osId: id });
      }
      setMostrarVincularCalhas(false);
    } catch (e: any) {
      setErroCalhas(e?.response?.data?.erro ?? "Não foi possível vincular o orçamento.");
    } finally {
      setVinculandoCalhas(false);
      await carregar();
    }
  }

  async function handleExcluirOs() {
    if (!os) return;
    if (os.faturas.length > 0) {
      await avisar({
        titulo: "Esta OS já tem fatura",
        mensagem: "Exclua a fatura antes de excluir a OS, para não sumir nada do financeiro.",
      });
      return;
    }
    const consequencias = [
      os.pecasUtilizadas.length > 0 ? "As peças lançadas voltam para o estoque." : null,
      os.orcamentosCalha.length > 0 ? "Os orçamentos de calhas vinculados ficam sem OS e continuam na lista de calhas." : null,
    ].filter(Boolean);
    if (
      !(await confirmar({
        titulo: `Excluir a OS #${os.numero}?`,
        mensagem: ["A OS sai da lista de ordens de serviço.", ...consequencias].join("\n"),
        rotuloConfirmar: "Excluir OS",
        perigo: true,
      }))
    )
      return;
    setExcluindoOs(true);
    try {
      await api.delete(`/ordens-servico/${os.id}`);
      navigate("/ordens-servico", { replace: true });
    } catch (e) {
      setExcluindoOs(false);
      await avisarErro("Não foi possível excluir a OS", e, "Tente novamente.");
    }
  }

  async function handleUnificarCalhas(ids: string[]) {
    const numeros = (os?.orcamentosCalha ?? [])
      .filter((o) => ids.includes(o.id))
      .map((o) => o.numero)
      .sort((a, b) => a - b)
      .map((n) => `#${n}`);
    if (
      !(await confirmar({
        titulo: `Unificar ${ids.length} orçamentos de calhas?`,
        mensagem: `Os itens, a mão de obra e as despesas vão para o ${numeros[0]}. Os outros orçamentos são excluídos.`,
        destaques: numeros,
        rotuloConfirmar: `Unificar no ${numeros[0]}`,
      }))
    )
      return;
    setErroCalhas(null);
    setUnificandoCalhas(true);
    try {
      await api.post("/calhas/orcamentos/unificar", { ids });
      await carregar();
    } catch (e: any) {
      setErroCalhas(e?.response?.data?.erro ?? "Não foi possível unificar os orçamentos.");
    } finally {
      setUnificandoCalhas(false);
    }
  }

  async function handleResponderOrcamentoCalhas(orcamentoId: string, status: "aprovado" | "recusado") {
    setAtualizandoOrcamentoId(orcamentoId);
    try {
      await api.patch(`/calhas/orcamentos/${orcamentoId}`, { status });
      await carregar();
    } finally {
      setAtualizandoOrcamentoId(null);
    }
  }

  async function handleDesvincularCalhas(orcamentoId: string) {
    if (
      !(await confirmar({
        titulo: "Desvincular da OS?",
        mensagem: "O orçamento de calhas continua existindo na lista de calhas.",
        rotuloConfirmar: "Desvincular",
      }))
    )
      return;
    setAtualizandoOrcamentoId(orcamentoId);
    try {
      await api.patch(`/calhas/orcamentos/${orcamentoId}`, { osId: null });
      await carregar();
    } finally {
      setAtualizandoOrcamentoId(null);
    }
  }

  async function handleSincronizarFatura() {
    setErroFatura(null);
    setGerandoFatura(true);
    try {
      await api.patch(`/ordens-servico/${id}/faturas/sincronizar`);
      await carregar();
    } catch (e: any) {
      setErroFatura(e?.response?.data?.erro ?? "Não foi possível atualizar a fatura.");
    } finally {
      setGerandoFatura(false);
    }
  }

  async function handleGerarFatura() {
    setErroFatura(null);
    setGerandoFatura(true);
    try {
      await api.post(`/ordens-servico/${id}/faturas`);
      await carregar();
    } catch (e: any) {
      setErroFatura(e?.response?.data?.erro ?? "Não foi possível gerar a fatura.");
    } finally {
      setGerandoFatura(false);
    }
  }

  async function handleRegistrarPagamento(faturaId: string) {
    setErroPagamento(null);
    setSalvandoPagamento(true);
    try {
      const aPrazo = metodoPagamento === "boleto";
      await api.post(`/faturas/${faturaId}/pagamentos`, {
        valor: Number(valorPagamento),
        metodo: metodoPagamento,
        vencimento: aPrazo && vencimentoPagamento ? vencimentoPagamento : undefined,
        pago: aPrazo ? pagoImediatamente : true,
      });
      setValorPagamento("");
      setVencimentoPagamento("");
      setPagoImediatamente(true);
      await carregar();
    } catch (e: any) {
      setErroPagamento(e?.response?.data?.erro ?? "Não foi possível registrar o pagamento.");
    } finally {
      setSalvandoPagamento(false);
    }
  }

  async function handleAtualizarVencimento(pagamentoId: string) {
    if (!novoVencimento) return;
    setAtualizandoPagamentoId(pagamentoId);
    try {
      await api.patch(`/faturas/pagamentos/${pagamentoId}/vencimento`, { vencimento: novoVencimento });
      setEditandoVencimentoId(null);
      setNovoVencimento("");
      await carregar();
    } finally {
      setAtualizandoPagamentoId(null);
    }
  }

  async function confirmarBaixa(pagamentoId: string, pagoEm: string, metodo: string | null) {
    await api.patch(`/faturas/pagamentos/${pagamentoId}/baixa`, { pagoEm, ...(metodo ? { metodo } : {}) });
    setBaixaPagamento(null);
    await carregar();
  }

  async function handleRemoverPagamento(pagamentoId: string) {
    if (!(await confirmar({ titulo: "Remover esse pagamento agendado?", rotuloConfirmar: "Remover", perigo: true }))) return;
    setAtualizandoPagamentoId(pagamentoId);
    try {
      await api.delete(`/faturas/pagamentos/${pagamentoId}`);
      await carregar();
    } finally {
      setAtualizandoPagamentoId(null);
    }
  }

  async function handleRegistrarEntrega() {
    setErroEntrega(null);
    setRegistrandoEntrega(true);
    try {
      await api.post(`/ordens-servico/${id}/entrega`, {
        confirmadoPorCliente,
        garantiaDias: Number(garantiaDias) || 0,
      });
      await carregar();
    } catch (e: any) {
      setErroEntrega(e?.response?.data?.erro ?? "Não foi possível registrar a entrega.");
    } finally {
      setRegistrandoEntrega(false);
    }
  }

  async function handleEnviarFoto(arquivo: File) {
    setErroFoto(null);
    setEnviandoFoto(true);
    try {
      const formData = new FormData();
      formData.append("foto", arquivo);
      await api.post(`/ordens-servico/${id}/fotos`, formData);
      if (inputFotoRef.current) inputFotoRef.current.value = "";
      await carregar();
    } catch (e: any) {
      setErroFoto(e?.response?.data?.erro ?? "Não foi possível enviar a foto.");
    } finally {
      setEnviandoFoto(false);
    }
  }

  async function handleRemoverFoto(fotoId: string) {
    if (!(await confirmar({ titulo: "Remover essa foto?", rotuloConfirmar: "Remover foto", perigo: true }))) return;
    await api.delete(`/ordens-servico/${id}/fotos/${fotoId}`);
    await carregar();
  }

  async function handleMudarStatus() {
    if (!novoStatus) return;
    setErro(null);
    setSalvando(true);
    try {
      await api.patch(`/ordens-servico/${id}/status`, {
        status: novoStatus,
        observacao: observacao || undefined,
      });
      setNovoStatus("");
      setObservacao("");
      await carregar();
    } catch {
      setErro("Não foi possível mudar o status.");
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return <p className="px-6 py-10 text-sm text-slate-500">Carregando...</p>;
  }

  if (!os) {
    return <p className="px-6 py-10 text-sm text-red-600">Ordem de serviço não encontrada.</p>;
  }

  // Mesma regra do backend (valorDevidoDaOs): último orçamento normal aprovado + todos os
  // de calhas aprovados + peças utilizadas (menos as que já são itens do orçamento normal).
  const ultimoNormalAprovado = os.orcamentos
    .filter((o) => o.status === "aprovado")
    .sort((a, b) => (b.respondidoEm ?? "").localeCompare(a.respondidoEm ?? ""))[0];
  const calhasAprovados = os.orcamentosCalha.filter((o) => o.status === "aprovado");
  const temOrcamentoAprovado = !!ultimoNormalAprovado || calhasAprovados.length > 0;
  const pecasNoOrcamento = new Set(ultimoNormalAprovado?.itens.map((i) => i.pecaId).filter(Boolean));
  const valorOrcamentoNormal = Number(ultimoNormalAprovado?.valorTotal ?? 0);
  const valorCalhas = calhasAprovados.reduce((soma, o) => soma + Number(o.precoTotal), 0);
  const valorPecas = os.pecasUtilizadas
    .filter((p) => !pecasNoOrcamento.has(p.peca.id))
    .reduce((soma, p) => soma + Number(p.quantidade) * Number(p.valorUnitario), 0);
  const valorAFaturar = Math.round((valorOrcamentoNormal + valorCalhas + valorPecas) * 100) / 100;
  // Soma de todos os orçamentos da OS que ainda valem (fora recusados/expirados), aprovados ou não.
  const normaisValidos = podeVerOrcamentos
    ? os.orcamentos.filter((o) => o.status !== "recusado" && o.status !== "expirado")
    : [];
  const calhasValidos = podeVerCalhas ? os.orcamentosCalha.filter((o) => o.status !== "recusado") : [];
  const totalOrcamentos =
    Math.round(
      (normaisValidos.reduce((soma, o) => soma + Number(o.valorTotal), 0) +
        calhasValidos.reduce((soma, o) => soma + Number(o.precoTotal), 0)) *
        100,
    ) / 100;
  const quantidadeOrcamentosValidos = normaisValidos.length + calhasValidos.length;
  const totalAprovado =
    Math.round(((podeVerOrcamentos ? valorOrcamentoNormal : 0) + (podeVerCalhas ? valorCalhas : 0)) * 100) / 100;
  const calhasUnificaveis = calhasValidos.map((o) => o.id);
  const composicaoValor = [
    valorOrcamentoNormal > 0 ? `orçamento ${formatarMoeda(valorOrcamentoNormal)}` : null,
    valorCalhas > 0 ? `calhas ${formatarMoeda(valorCalhas)}` : null,
    valorPecas > 0 ? `peças ${formatarMoeda(valorPecas)}` : null,
  ]
    .filter(Boolean)
    .join(" + ");

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <Link to="/ordens-servico" className="text-sm text-slate-500 hover:text-slate-900">
        ← Ordens de serviço
      </Link>

      <header className="mb-6 mt-3 flex flex-wrap items-start justify-between gap-3 sm:mb-8">
        <div>
          <h1 className="font-mono text-sm text-slate-500">OS #{os.numero}</h1>
          <p className="mt-1 max-w-xl text-lg font-medium text-slate-900">{os.problemaRelatado}</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to={`/ordens-servico/${id}/imprimir`}
            target="_blank"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Imprimir OS
          </Link>
          {podeApagarOs && (
            <button
              type="button"
              onClick={handleExcluirOs}
              disabled={excluindoOs}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              {excluindoOs ? "Excluindo..." : "Excluir OS"}
            </button>
          )}
          <StatusBadge status={os.status} />
        </div>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Cliente</p>
          <p className="mt-1 font-medium text-slate-900">{os.cliente.nome}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Técnico</p>
          <p className="mt-1 font-medium text-slate-900">{os.tecnico?.nome ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Atendente</p>
          <p className="mt-1 font-medium text-slate-900">{os.atendente?.nome ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">Prioridade</p>
          <p className="mt-1 font-medium capitalize text-slate-900">{os.prioridade}</p>
        </div>
      </div>

      {podeEditarOs && (
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Mudar status</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Novo status</label>
            <select
              value={novoStatus}
              onChange={(e) => setNovoStatus(e.target.value as StatusOs)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
            >
              <option value="">Selecione...</option>
              {TODOS_STATUS.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Observação (opcional)
            </label>
            <input
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <button
            onClick={handleMudarStatus}
            disabled={!novoStatus || salvando}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            {salvando ? "Salvando..." : "Atualizar"}
          </button>
        </div>
        {erro && <p className="mt-3 text-sm text-red-600">{erro}</p>}
      </div>
      )}

      {podeVerEstoque && (
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Peças utilizadas</h2>

        {podeEditarOs && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Peça</label>
            <select
              value={pecaSelecionada}
              onChange={(e) => setPecaSelecionada(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
            >
              <option value="">Selecione...</option>
              {pecasDisponiveis.map((peca) => (
                <option key={peca.id} value={peca.id}>
                  {peca.nome} ({Number(peca.quantidadeEstoque)} em estoque)
                </option>
              ))}
            </select>
          </div>
          <div className="w-24">
            <label className="mb-1 block text-xs font-medium text-slate-600">Quantidade</label>
            <input
              type="number"
              min="1"
              step="1"
              value={quantidadePeca}
              onChange={(e) => setQuantidadePeca(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
            />
          </div>
          <button
            onClick={handleAdicionarPeca}
            disabled={!pecaSelecionada || salvandoPeca}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            {salvandoPeca ? "Salvando..." : "Adicionar"}
          </button>
        </div>
        )}
        {erroPeca && podeEditarOs && <p className="mb-3 text-sm text-red-600">{erroPeca}</p>}

        {os.pecasUtilizadas.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma peça registrada nesta OS.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {os.pecasUtilizadas.map((item) => (
              <li key={item.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="text-slate-900">
                    {Number(item.quantidade)}x {item.peca.nome}
                  </p>
                  <p className="text-slate-500">
                    {formatarMoeda(Number(item.valorUnitario) * Number(item.quantidade))}
                  </p>
                </div>
                {podeEditarOs && (
                  <button
                    onClick={() => handleRemoverPeca(item.id)}
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    Remover
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      )}

      {(podeVerOrcamentos || podeVerCalhas) && (
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Orçamentos</h2>
          <div className="flex flex-wrap items-center gap-4">
            {podeCriarOrcamento && (
              <button
                onClick={() => setMostrarFormOrcamento((valor) => !valor)}
                className={mostrarFormOrcamento ? "text-sm font-medium text-red-700 hover:text-red-800" : "text-sm font-medium text-slate-600 hover:text-slate-900"}
              >
                {mostrarFormOrcamento ? "Cancelar" : "+ Orçamento normal"}
              </button>
            )}
            {podeCriarCalhas && (
              <button
                onClick={handleNovoOrcamentoCalhas}
                disabled={criandoCalhas}
                className="text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40"
              >
                {criandoCalhas ? "Criando..." : "+ Orçamento de calhas"}
              </button>
            )}
            {podeEditarCalhas && !mostrarVincularCalhas && (
              <button onClick={handleAbrirVincularCalhas} className="text-sm font-medium text-slate-600 hover:text-slate-900">
                Vincular orçamento de calhas
              </button>
            )}
          </div>
        </div>

        {mostrarVincularCalhas && (
          <div className="mb-4 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <p className="mb-1 text-xs font-medium text-slate-600">
                Orçamentos de calhas sem OS <span className="font-normal text-slate-400">(marque um ou mais)</span>
              </p>
              {calhasDisponiveis.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum orçamento de calhas disponível.</p>
              ) : (
                <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-300 bg-white">
                  {calhasDisponiveis.map((o) => (
                    <li key={o.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={calhasParaVincular.includes(o.id)}
                          onChange={() => alternarCalhaParaVincular(o.id)}
                        />
                        <span className="flex-1 text-slate-700">
                          #{o.numero} · {o.cliente?.nome ?? "Sem cliente"} · {STATUS_ORCAMENTO_CALHA_LABEL[o.status]}
                        </span>
                        <span className="text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                          {formatarMoeda(Number(o.precoTotal))}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {calhasParaVincular.length > 1 && (
                <p className="mt-2 text-xs text-slate-600">
                  {calhasParaVincular.length} selecionados ·{" "}
                  <span className="font-medium text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(
                      calhasDisponiveis
                        .filter((o) => calhasParaVincular.includes(o.id))
                        .reduce((soma, o) => soma + Number(o.precoTotal), 0),
                    )}
                  </span>
                </p>
              )}
            </div>
            <button
              onClick={handleVincularCalhas}
              disabled={calhasParaVincular.length === 0 || vinculandoCalhas}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-40"
            >
              {vinculandoCalhas
                ? "Vinculando..."
                : calhasParaVincular.length > 1
                  ? `Vincular ${calhasParaVincular.length}`
                  : "Vincular"}
            </button>
            <button
              onClick={() => setMostrarVincularCalhas(false)}
              className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              Cancelar
            </button>
          </div>
        )}
        {erroCalhas && <p className="mb-3 text-sm text-red-600">{erroCalhas}</p>}

        {mostrarFormOrcamento && podeCriarOrcamento && (
          <OrcamentoForm
            osId={id!}
            pecasDisponiveis={pecasDisponiveis}
            onCriado={() => {
              setMostrarFormOrcamento(false);
              carregar();
            }}
            onCancelar={() => setMostrarFormOrcamento(false)}
          />
        )}

        {(podeVerOrcamentos ? os.orcamentos.length : 0) + (podeVerCalhas ? os.orcamentosCalha.length : 0) === 0 && (
          <p className="text-sm text-slate-500">Nenhum orçamento criado ainda.</p>
        )}

        {podeVerOrcamentos && os.orcamentos.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {os.orcamentos.map((orcamento) => (
              <li key={orcamento.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(Number(orcamento.valorTotal))}
                  </p>
                  <p className="text-xs text-slate-500">
                    {STATUS_ORCAMENTO_LABEL[orcamento.status]} · {orcamento.itens.length}{" "}
                    {orcamento.itens.length === 1 ? "item" : "itens"} · criado em{" "}
                    {new Date(orcamento.criadoEm).toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {orcamento.status === "pendente" && podeEditarOrcamento && (
                    <>
                      <button
                        onClick={() => handleResponderOrcamento(orcamento.id, "aprovado")}
                        disabled={atualizandoOrcamentoId === orcamento.id}
                        className="text-xs font-medium text-emerald-600 hover:underline disabled:opacity-40"
                      >
                        Aprovar
                      </button>
                      <button
                        onClick={() => handleResponderOrcamento(orcamento.id, "recusado")}
                        disabled={atualizandoOrcamentoId === orcamento.id}
                        className="text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                      >
                        Recusar
                      </button>
                    </>
                  )}
                  <Link
                    to={`/orcamentos/${orcamento.id}/imprimir`}
                    target="_blank"
                    className="text-xs font-medium text-slate-600 hover:underline"
                  >
                    Imprimir
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}

        {podeVerCalhas && os.orcamentosCalha.length > 0 && (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {os.orcamentosCalha.map((orcamento) => (
              <li key={orcamento.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatarMoeda(Number(orcamento.precoTotal))}
                    <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                      Calhas #{orcamento.numero}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {STATUS_ORCAMENTO_CALHA_LABEL[orcamento.status]} · {orcamento._count.itens}{" "}
                    {orcamento._count.itens === 1 ? "item" : "itens"} · criado em{" "}
                    {new Date(orcamento.criadoEm).toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {(orcamento.status === "rascunho" || orcamento.status === "enviado") && podeEditarCalhas && (
                    <>
                      <button
                        onClick={() => handleResponderOrcamentoCalhas(orcamento.id, "aprovado")}
                        disabled={atualizandoOrcamentoId === orcamento.id}
                        className="text-xs font-medium text-emerald-600 hover:underline disabled:opacity-40"
                      >
                        Aprovar
                      </button>
                      <button
                        onClick={() => handleResponderOrcamentoCalhas(orcamento.id, "recusado")}
                        disabled={atualizandoOrcamentoId === orcamento.id}
                        className="text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                      >
                        Recusar
                      </button>
                    </>
                  )}
                  <Link to={`/orcamento-calhas/${orcamento.id}`} className="text-xs font-medium text-slate-600 hover:underline">
                    Abrir
                  </Link>
                  <Link
                    to={`/orcamento-calhas/${orcamento.id}/imprimir`}
                    target="_blank"
                    className="text-xs font-medium text-slate-600 hover:underline"
                  >
                    Imprimir
                  </Link>
                  {podeEditarCalhas && os.faturas.length === 0 && (
                    <button
                      onClick={() => handleDesvincularCalhas(orcamento.id)}
                      disabled={atualizandoOrcamentoId === orcamento.id}
                      className="text-xs font-medium text-slate-400 hover:text-red-600 hover:underline disabled:opacity-40"
                    >
                      Desvincular
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {quantidadeOrcamentosValidos > 1 && (
          <div className="mt-1 flex flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                Total dos {quantidadeOrcamentosValidos} orçamentos: {formatarMoeda(totalOrcamentos)}
              </p>
              {totalAprovado > 0 && Math.abs(totalAprovado - totalOrcamentos) > 0.009 && (
                <p className="text-xs text-slate-500" style={{ fontVariantNumeric: "tabular-nums" }}>
                  Aprovado: {formatarMoeda(totalAprovado)}
                </p>
              )}
            </div>
            {podeEditarCalhas && calhasUnificaveis.length > 1 && os.faturas.length === 0 && (
              <button
                onClick={() => handleUnificarCalhas(calhasUnificaveis)}
                disabled={unificandoCalhas}
                className="self-start rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 sm:self-auto"
              >
                {unificandoCalhas ? "Unificando..." : `Unificar ${calhasUnificaveis.length} orçamentos de calhas`}
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {podeVerFinanceiro && (
      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Faturamento</h2>

        {os.faturas.length === 0 ? (
          <>
            <p className="mb-3 text-sm text-slate-500">
              {temOrcamentoAprovado
                ? `Gere a fatura a partir dos orçamentos aprovados e peças: ${formatarMoeda(valorAFaturar)} (${composicaoValor}).`
                : "É necessário um orçamento aprovado para gerar a fatura."}
            </p>
            {podeCriarFinanceiro && (
              <button
                onClick={handleGerarFatura}
                disabled={gerandoFatura || !temOrcamentoAprovado}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {gerandoFatura ? "Gerando..." : "Gerar fatura"}
              </button>
            )}
            {erroFatura && <p className="mt-3 text-sm text-red-600">{erroFatura}</p>}
          </>
        ) : (
          os.faturas.map((fatura) => {
            const totalPago = fatura.pagamentos
              .filter((p) => p.status === "pago")
              .reduce((soma, p) => soma + Number(p.valor), 0);
            const totalPendente = fatura.pagamentos
              .filter((p) => p.status === "pendente")
              .reduce((soma, p) => soma + Number(p.valor), 0);
            const saldoAReceber = Number(fatura.valorTotal) - totalPago;
            const saldoDisponivel = saldoAReceber - totalPendente;
            const aPrazo = metodoPagamento === "boleto";

            const valorDesatualizado = Math.abs(Number(fatura.valorTotal) - valorAFaturar) > 0.009;

            return (
              <div key={fatura.id}>
                {valorDesatualizado && (
                  <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                    <p>
                      O valor da OS mudou: <strong>{formatarMoeda(valorAFaturar)}</strong> ({composicaoValor}). A fatura
                      está com {formatarMoeda(Number(fatura.valorTotal))}.
                    </p>
                    {podeEditarFinanceiro && (
                      <button
                        type="button"
                        onClick={handleSincronizarFatura}
                        disabled={gerandoFatura}
                        className="mt-2 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        {gerandoFatura ? "Atualizando..." : `Atualizar fatura para ${formatarMoeda(valorAFaturar)}`}
                      </button>
                    )}
                    {erroFatura && <p className="mt-2 text-sm text-red-600">{erroFatura}</p>}
                  </div>
                )}
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                      Fatura #{fatura.numero} · {formatarMoeda(Number(fatura.valorTotal))}
                    </p>
                    <p className="text-xs text-slate-500">{STATUS_PAGAMENTO_LABEL[fatura.status]}</p>
                  </div>
                  {saldoAReceber > 0.01 && (
                    <p className="text-sm text-amber-600" style={{ fontVariantNumeric: "tabular-nums" }}>
                      Saldo: {formatarMoeda(saldoAReceber)}
                    </p>
                  )}
                </div>

                {fatura.pagamentos.length > 0 && (
                  <ul className="mb-3 divide-y divide-slate-100">
                    {fatura.pagamentos.map((pagamento) => (
                      <li key={pagamento.id} className="py-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">
                            {pagamento.metodo} ·{" "}
                            {pagamento.status === "pago" && pagamento.pagoEm
                              ? `pago em ${formatarData(pagamento.pagoEm)}`
                              : STATUS_PARCELA_LABEL[pagamento.status]}
                            {pagamento.vencimento && pagamento.status === "pendente" && (
                              <> · vence em {formatarData(pagamento.vencimento)}</>
                            )}
                          </span>
                          <span className="flex items-center gap-3">
                            {pagamento.status === "pago" && (
                              <Link
                                to={`/recibos/${pagamento.id}`}
                                target="_blank"
                                className="text-xs font-medium text-slate-600 hover:underline"
                              >
                                Recibo
                              </Link>
                            )}
                            <span className="font-medium text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                              {formatarMoeda(Number(pagamento.valor))}
                            </span>
                          </span>
                        </div>

                        {pagamento.status === "pendente" && (podeEditarFinanceiro || podeApagarFinanceiro) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            {podeEditarFinanceiro && (
                              editandoVencimentoId === pagamento.id ? (
                                <>
                                  <input
                                    type="date"
                                    value={novoVencimento}
                                    onChange={(e) => setNovoVencimento(e.target.value)}
                                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                                  />
                                  <button
                                    onClick={() => handleAtualizarVencimento(pagamento.id)}
                                    disabled={atualizandoPagamentoId === pagamento.id || !novoVencimento}
                                    className="text-xs font-medium text-green-700 hover:underline disabled:opacity-40"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    onClick={() => setEditandoVencimentoId(null)}
                                    className="text-xs font-medium text-red-700 hover:underline"
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => {
                                    setEditandoVencimentoId(pagamento.id);
                                    setNovoVencimento(pagamento.vencimento?.slice(0, 10) ?? "");
                                  }}
                                  className="text-xs font-medium text-slate-600 hover:underline"
                                >
                                  Ajustar vencimento
                                </button>
                              )
                            )}
                            {podeEditarFinanceiro && (
                              <button
                                onClick={() => setBaixaPagamento(pagamento)}
                                disabled={atualizandoPagamentoId === pagamento.id}
                                className="text-xs font-medium text-emerald-600 hover:underline disabled:opacity-40"
                              >
                                Dar baixa
                              </button>
                            )}
                            {podeApagarFinanceiro && (
                              <button
                                onClick={() => handleRemoverPagamento(pagamento.id)}
                                disabled={atualizandoPagamentoId === pagamento.id}
                                className="text-xs font-medium text-red-600 hover:underline disabled:opacity-40"
                              >
                                Remover
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {saldoDisponivel > 0.01 && podeCriarFinanceiro && (
                  <div className="flex flex-col gap-2 rounded-lg border border-slate-100 p-3 sm:flex-row sm:items-end sm:flex-wrap">
                    <div className="w-32">
                      <label className="mb-1 block text-xs font-medium text-slate-600">Valor (R$)</label>
                      <CampoMoeda
                        value={valorPagamento}
                        onChange={setValorPagamento}
                        className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                      />
                    </div>
                    <div className="w-32">
                      <label className="mb-1 block text-xs font-medium text-slate-600">Método</label>
                      <select
                        value={metodoPagamento}
                        onChange={(e) => setMetodoPagamento(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                      >
                        <option value="pix">Pix</option>
                        <option value="cartao">Cartão</option>
                        <option value="boleto">Boleto</option>
                        <option value="dinheiro">Dinheiro</option>
                      </select>
                    </div>
                    {aPrazo && (
                      <>
                        <div className="w-36">
                          <label className="mb-1 block text-xs font-medium text-slate-600">Vencimento</label>
                          <input
                            type="date"
                            value={vencimentoPagamento}
                            onChange={(e) => setVencimentoPagamento(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                          />
                        </div>
                        <label className="flex items-center gap-2 pb-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={pagoImediatamente}
                            onChange={(e) => setPagoImediatamente(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300"
                          />
                          Já foi pago
                        </label>
                      </>
                    )}
                    <button
                      onClick={() => handleRegistrarPagamento(fatura.id)}
                      disabled={salvandoPagamento || !valorPagamento}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      {salvandoPagamento ? "Salvando..." : "Registrar pagamento"}
                    </button>
                  </div>
                )}
                {erroPagamento && <p className="mt-3 text-sm text-red-600">{erroPagamento}</p>}
              </div>
            );
          })
        )}
      </div>
      )}

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Fotos</h2>

        {podeEditarOs && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <input
              ref={inputFotoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const arquivo = e.target.files?.[0];
                if (arquivo) handleEnviarFoto(arquivo);
              }}
              disabled={enviandoFoto}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputFotoRef.current?.click()}
              disabled={enviandoFoto}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:border-slate-900 disabled:opacity-60"
            >
              {enviandoFoto ? "Enviando..." : "+ Adicionar foto"}
            </button>
            <span className="text-xs text-slate-400">JPG, PNG ou WEBP</span>
          </div>
        )}
        {erroFoto && <p className="mb-3 text-sm text-red-600">{erroFoto}</p>}

        {os.fotos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma foto anexada nesta OS.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {os.fotos.map((foto) => (
              <div key={foto.id} className="group relative overflow-hidden rounded-lg border border-slate-200">
                <img src={urlArquivo(foto.url)} alt={foto.legenda ?? "Foto da OS"} className="h-28 w-full object-cover" />
                {podeEditarOs && (
                  <button
                    onClick={() => handleRemoverFoto(foto.id)}
                    className="absolute right-1 top-1 rounded-md bg-black/60 px-1.5 py-0.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    Remover
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Entrega e garantia</h2>

        {os.entregas.length === 0 ? (
          podeEditarOs ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={confirmadoPorCliente}
                  onChange={(e) => setConfirmadoPorCliente(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Confirmado pelo cliente
              </label>
              <div className="w-32">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Garantia (dias)
                </label>
                <input
                  type="number"
                  min="0"
                  value={garantiaDias}
                  onChange={(e) => setGarantiaDias(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
              <button
                onClick={handleRegistrarEntrega}
                disabled={registrandoEntrega}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {registrandoEntrega ? "Salvando..." : "Registrar entrega"}
              </button>
            </div>
            {erroEntrega && <p className="mt-3 text-sm text-red-600">{erroEntrega}</p>}
          </>
          ) : (
            <p className="text-sm text-slate-500">Ainda não há entrega registrada.</p>
          )
        ) : (
          <div className="text-sm">
            <p className="text-slate-900">
              Entregue em {new Date(os.entregas[0].entregueEm).toLocaleString("pt-BR")}
              {os.entregas[0].confirmadoPorCliente ? " · confirmado pelo cliente" : ""}
            </p>
            {os.garantias[0] && (
              <p className="mt-1 text-slate-500">
                Garantia até {new Date(os.garantias[0].prazoFim).toLocaleDateString("pt-BR")}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-900">Histórico</h2>
        <ol className="space-y-4">
          {os.statusHistorico.map((item) => (
            <li key={item.id} className="flex gap-3 text-sm">
              <div className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-slate-900" />
              <div>
                <p className="text-slate-900">
                  {item.statusAnterior ? (
                    <>
                      {STATUS_LABEL[item.statusAnterior]} → {STATUS_LABEL[item.statusNovo]}
                    </>
                  ) : (
                    STATUS_LABEL[item.statusNovo]
                  )}
                </p>
                {item.observacao && <p className="text-slate-500">{item.observacao}</p>}
                <p className="text-xs text-slate-400">
                  {new Date(item.criadoEm).toLocaleString("pt-BR")}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {baixaPagamento && (
        <JanelaBaixa
          titulo="Dar baixa no pagamento"
          descricao={`OS #${os.numero}`}
          valor={Number(baixaPagamento.valor)}
          rotuloData="Data do recebimento"
          rotuloConfirmar="Confirmar recebimento"
          formas={["pix", "dinheiro", "cartao", "boleto"]}
          formaInicial={baixaPagamento.metodo}
          onConfirmar={(dia, metodo) => confirmarBaixa(baixaPagamento.id, dia, metodo)}
          onFechar={() => setBaixaPagamento(null)}
        />
      )}
    </div>
  );
}
