import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CampoMoeda } from "../components/CampoMoeda";
import { EditorParcelas, type Parcela } from "../components/EditorParcelas";
import { JanelaBaixa } from "../components/JanelaBaixa";
import { usePermissao } from "../hooks/usePermissao";
import { api } from "../lib/api";
import type { Cliente } from "../types/cliente";
import { hojeIso } from "../types/contaPagar";
import {
  FORMAS_RECEBIMENTO,
  METODOS_OS,
  SITUACAO_RECEBER_LABEL,
  type ItemReceber,
  type ResumoContasReceber,
  type SituacaoReceber,
} from "../types/contaReceber";
import { confirmar, escolher } from "../lib/dialogo";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

const ESTILO: Record<SituacaoReceber, string> = {
  aberta: "bg-amber-100 text-amber-800",
  vencida: "bg-red-100 text-red-700",
  recebida: "bg-emerald-100 text-emerald-700",
};

const inputClass = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none";
const labelClass = "mb-1 block text-xs font-medium text-slate-600";

interface FormState {
  descricao: string;
  clienteId: string;
  clienteNome: string;
  valor: string;
  vencimento: string;
  formaRecebimento: string;
  observacao: string;
  parcelado: boolean;
  jaRecebida: boolean;
  recebidoEm: string;
}

const formVazio = (): FormState => ({
  descricao: "",
  clienteId: "",
  clienteNome: "",
  valor: "",
  vencimento: hojeIso(),
  formaRecebimento: "",
  observacao: "",
  parcelado: false,
  jaRecebida: false,
  recebidoEm: hojeIso(),
});

export function ContasReceberPage() {
  const { pode } = usePermissao();
  const podeCriar = pode("financeiro", "criar");
  const podeEditar = pode("financeiro", "editar");
  const podeApagar = pode("financeiro", "apagar");

  const [itens, setItens] = useState<ItemReceber[]>([]);
  const [resumo, setResumo] = useState<ResumoContasReceber | null>(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [carregando, setCarregando] = useState(true);

  const [filtroSituacao, setFiltroSituacao] = useState<"todas" | SituacaoReceber>("todas");
  const [filtroOrigem, setFiltroOrigem] = useState<"" | "avulsa" | "os">("");
  const [filtroDe, setFiltroDe] = useState("");
  const [filtroAte, setFiltroAte] = useState("");
  const [busca, setBusca] = useState("");

  const [formAberto, setFormAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(formVazio);
  const [parcelas, setParcelas] = useState<Parcela[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");

  const [recebendo, setRecebendo] = useState<ItemReceber | null>(null);
  const [processandoId, setProcessandoId] = useState<string | null>(null);

  function carregarLista() {
    const params: Record<string, string> = {};
    if (filtroSituacao !== "todas") params.status = filtroSituacao;
    if (filtroOrigem) params.origem = filtroOrigem;
    if (filtroDe) params.de = filtroDe;
    if (filtroAte) params.ate = filtroAte;
    return api.get<ItemReceber[]>("/contas-receber", { params }).then((r) => setItens(r.data));
  }

  const carregarResumo = () => api.get<ResumoContasReceber>("/contas-receber/resumo").then((r) => setResumo(r.data));
  const recarregar = () => Promise.all([carregarLista(), carregarResumo()]);

  useEffect(() => {
    carregarResumo();
    api.get<Cliente[]>("/clientes").then((r) => setClientes(r.data.filter((c) => c.ativo))).catch(() => {});
  }, []);

  useEffect(() => {
    carregarLista().finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtroSituacao, filtroOrigem, filtroDe, filtroAte]);

  const listados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return itens;
    return itens.filter((i) => `${i.descricao} ${i.cliente ?? ""} ${i.observacao ?? ""}`.toLowerCase().includes(termo));
  }, [itens, busca]);
  const totalListado = listados.reduce((s, i) => s + i.valor, 0);

  function atualizar<K extends keyof FormState>(campo: K, valor: FormState[K]) {
    setForm((f) => ({ ...f, [campo]: valor }));
  }

  function abrirNova() {
    setForm(formVazio());
    setParcelas([]);
    setEditandoId(null);
    setErroForm("");
    setFormAberto(true);
  }

  function abrirEdicao(item: ItemReceber) {
    setForm({
      ...formVazio(),
      descricao: item.descricao,
      clienteId: item.clienteId ?? "",
      clienteNome: item.clienteId ? "" : item.cliente ?? "",
      valor: item.valor.toFixed(2),
      vencimento: item.vencimento ?? hojeIso(),
      formaRecebimento: item.forma ?? "",
      observacao: item.observacao ?? "",
    });
    setEditandoId(item.id);
    setErroForm("");
    setFormAberto(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErroForm("");
    const valor = Number(form.valor);
    if (!form.descricao.trim()) return setErroForm("Informe a descrição.");
    if (!(valor > 0)) return setErroForm("Informe um valor maior que zero.");
    if (!form.vencimento) return setErroForm("Informe o vencimento.");
    const usarParcelas = !editandoId && form.parcelado;
    if (usarParcelas && (parcelas.length === 0 || parcelas.some((p) => !p.vencimento || !(Number(p.valor) > 0)))) {
      return setErroForm("Confira a data e o valor de todas as parcelas.");
    }

    const corpo = {
      descricao: form.descricao.trim(),
      clienteId: form.clienteId || null,
      clienteNome: form.clienteId ? null : form.clienteNome.trim() || null,
      valor,
      vencimento: form.vencimento,
      formaRecebimento: form.formaRecebimento || null,
      observacao: form.observacao.trim() || null,
    };

    setSalvando(true);
    try {
      if (editandoId) {
        await api.patch(`/contas-receber/${editandoId}`, corpo);
      } else {
        await api.post("/contas-receber", {
          ...corpo,
          parcelas: usarParcelas ? parcelas.map((p) => ({ vencimento: p.vencimento, valor: Number(p.valor) })) : undefined,
          jaRecebida: form.jaRecebida,
          recebidoEm: form.jaRecebida ? form.recebidoEm : undefined,
        });
      }
      setFormAberto(false);
      setEditandoId(null);
      await recarregar();
    } catch (err: any) {
      setErroForm(err?.response?.data?.erro ?? "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarRecebimento(item: ItemReceber, dia: string, forma: string | null) {
    if (item.origem === "avulsa") {
      await api.patch(`/contas-receber/${item.id}/receber`, { recebidoEm: dia, ...(forma ? { formaRecebimento: forma } : {}) });
    } else {
      await api.patch(`/faturas/pagamentos/${item.id}/baixa`, { pagoEm: dia, ...(forma ? { metodo: forma } : {}) });
    }
    setRecebendo(null);
    await recarregar();
  }

  async function desfazer(item: ItemReceber) {
    if (
      !(await confirmar({
        titulo: "Desfazer o recebimento?",
        mensagem: "A conta volta a ficar em aberto.",
        rotuloConfirmar: "Desfazer recebimento",
      }))
    )
      return;
    setProcessandoId(item.id);
    try {
      await api.patch(item.origem === "avulsa" ? `/contas-receber/${item.id}/reabrir` : `/faturas/pagamentos/${item.id}/estornar`, {});
      await recarregar();
    } finally {
      setProcessandoId(null);
    }
  }

  async function excluir(item: ItemReceber) {
    let proximas = false;
    if (item.grupoParcelasId) {
      const escolha = await escolher({
        titulo: "Excluir parcela",
        mensagem: `Essa é a parcela ${item.parcela}/${item.totalParcelas}.`,
        opcoes: [
          { valor: "esta", rotulo: "Excluir só esta parcela", perigo: true },
          { valor: "proximas", rotulo: "Excluir esta e as próximas em aberto", perigo: true },
        ],
      });
      if (escolha === null) return;
      proximas = escolha === "proximas";
    } else if (
      !(await confirmar({
        titulo: "Excluir conta a receber?",
        mensagem: "Essa ação não pode ser desfeita.",
        rotuloConfirmar: "Excluir",
        perigo: true,
      }))
    ) {
      return;
    }
    setProcessandoId(item.id);
    try {
      await api.delete(`/contas-receber/${item.id}`, { params: proximas ? { proximas: "true" } : {} });
      await recarregar();
    } finally {
      setProcessandoId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Contas a receber</h1>
          <p className="mt-1 text-sm text-slate-500">Parcelas das ordens de serviço e recebimentos avulsos.</p>
        </div>
        {podeCriar && (
          <button
            type="button"
            onClick={() => (formAberto && !editandoId ? setFormAberto(false) : abrirNova())}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            + Nova conta a receber
          </button>
        )}
      </header>

      {resumo && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Cartao titulo="A receber" total={resumo.emAberto} />
          <Cartao titulo="Próximos 7 dias" total={resumo.proximos7Dias} cor="text-amber-600" />
          <Cartao titulo="Vencido" total={resumo.vencido} cor="text-red-600" />
          <Cartao titulo="Recebido no mês" total={resumo.recebidoNoMes} cor="text-emerald-600" />
        </div>
      )}

      {formAberto && (
        <form onSubmit={salvar} className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-900">{editandoId ? "Editar conta a receber" : "Nova conta a receber"}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelClass}>Descrição *</label>
              <input
                value={form.descricao}
                onChange={(e) => atualizar("descricao", e.target.value)}
                placeholder="Ex.: Venda de material, serviço avulso, aluguel de equipamento"
                className={inputClass}
                autoFocus
              />
            </div>
            <div>
              <label className={labelClass}>Cliente</label>
              <select value={form.clienteId} onChange={(e) => atualizar("clienteId", e.target.value)} className={inputClass}>
                <option value="">Outro (digitar nome)</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            {!form.clienteId && (
              <div>
                <label className={labelClass}>Nome de quem vai pagar</label>
                <input value={form.clienteNome} onChange={(e) => atualizar("clienteNome", e.target.value)} className={inputClass} />
              </div>
            )}
            <div>
              <label className={labelClass}>{form.parcelado ? "Valor (R$) * — total ou por parcela" : "Valor (R$) *"}</label>
              <CampoMoeda value={form.valor} onChange={(v) => atualizar("valor", v)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>{form.parcelado ? "Vencimento da 1ª parcela *" : "Vencimento *"}</label>
              <input type="date" value={form.vencimento} onChange={(e) => atualizar("vencimento", e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Forma de recebimento</label>
              <select value={form.formaRecebimento} onChange={(e) => atualizar("formaRecebimento", e.target.value)} className={inputClass}>
                <option value="">—</option>
                {FORMAS_RECEBIMENTO.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Observação</label>
              <input value={form.observacao} onChange={(e) => atualizar("observacao", e.target.value)} className={inputClass} />
            </div>
          </div>

          {!editandoId && (
            <div className="mt-4 space-y-4 rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={form.parcelado} onChange={(e) => atualizar("parcelado", e.target.checked)} />
                  Parcelado / vários vencimentos
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={form.jaRecebida} onChange={(e) => atualizar("jaRecebida", e.target.checked)} />
                  {form.parcelado ? "1ª parcela já recebida" : "Já foi recebida"}
                </label>
                {form.jaRecebida && (
                  <label className="flex items-center gap-2 text-slate-700">
                    em
                    <input
                      type="date"
                      value={form.recebidoEm}
                      onChange={(e) => atualizar("recebidoEm", e.target.value)}
                      className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
                    />
                  </label>
                )}
              </div>
              {form.parcelado && (
                <EditorParcelas valor={form.valor} primeiroVencimento={form.vencimento} parcelas={parcelas} onChange={setParcelas} />
              )}
            </div>
          )}

          {erroForm && <p className="mt-4 text-sm text-red-600">{erroForm}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setFormAberto(false);
                setEditandoId(null);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex overflow-hidden rounded-lg border border-slate-300 text-sm">
          {(["todas", "aberta", "vencida", "recebida"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFiltroSituacao(s)}
              className={`px-3 py-1.5 font-medium ${filtroSituacao === s ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {s === "todas" ? "Todas" : SITUACAO_RECEBER_LABEL[s]}
            </button>
          ))}
        </div>
        <div>
          <label className={labelClass}>Origem</label>
          <select value={filtroOrigem} onChange={(e) => setFiltroOrigem(e.target.value as typeof filtroOrigem)} className={inputClass}>
            <option value="">Todas</option>
            <option value="os">Ordens de serviço</option>
            <option value="avulsa">Avulsas</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Vencimento de</label>
          <input type="date" value={filtroDe} onChange={(e) => setFiltroDe(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>até</label>
          <input type="date" value={filtroAte} onChange={(e) => setFiltroAte(e.target.value)} className={inputClass} />
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <label className={labelClass}>Buscar</label>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Descrição ou cliente" className={inputClass} />
        </div>
      </div>

      {carregando ? (
        <p className="text-sm text-slate-500">Carregando...</p>
      ) : listados.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          Nenhuma conta a receber com esses filtros.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="tabela-cards w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Vencimento</th>
                <th className="px-4 py-3">Descrição</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3 text-right">Valor</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listados.map((item) => {
                const ocupado = processandoId === item.id;
                return (
                  <tr key={`${item.origem}-${item.id}`}>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {item.vencimento ? data(item.vencimento) : "Sem vencimento"}
                    </td>
                    <td className="px-4 py-3">
                      {item.os ? (
                        <Link to={`/ordens-servico/${item.os.id}`} className="font-medium text-slate-900 hover:underline">
                          {item.descricao}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-900">{item.descricao}</span>
                      )}
                      {item.totalParcelas && (
                        <span className="ml-1 text-xs text-slate-500">
                          ({item.parcela}/{item.totalParcelas})
                        </span>
                      )}
                      <span className="block text-xs text-slate-400">{item.origem === "os" ? "Ordem de serviço" : "Avulsa"}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{item.cliente ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {moeda(item.valor)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${ESTILO[item.situacao]}`}>
                        {SITUACAO_RECEBER_LABEL[item.situacao]}
                      </span>
                      {item.recebidoEm && <span className="block whitespace-nowrap pt-1 text-xs text-slate-400">em {data(item.recebidoEm)}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-3 whitespace-nowrap">
                        {podeEditar && !item.recebidoEm && (
                          <button
                            type="button"
                            onClick={() => setRecebendo(item)}
                            className="text-xs font-medium text-emerald-700 hover:underline"
                          >
                            Receber
                          </button>
                        )}
                        {item.recebidoEm && item.origem === "os" && (
                          <Link to={`/recibos/${item.id}`} target="_blank" className="text-xs font-medium text-slate-600 hover:underline">
                            Recibo
                          </Link>
                        )}
                        {podeEditar && item.recebidoEm && (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => desfazer(item)}
                            className="text-xs font-medium text-slate-600 hover:underline disabled:opacity-50"
                          >
                            Desfazer
                          </button>
                        )}
                        {podeEditar && item.origem === "avulsa" && (
                          <button type="button" onClick={() => abrirEdicao(item)} className="text-xs font-medium text-slate-600 hover:underline">
                            Editar
                          </button>
                        )}
                        {podeApagar && item.origem === "avulsa" && (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => excluir(item)}
                            className="text-xs font-medium text-red-700 hover:underline disabled:opacity-50"
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 text-sm font-semibold">
                <td className="px-4 py-3" colSpan={3}>
                  Total listado ({listados.length})
                </td>
                <td className="px-4 py-3 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {moeda(totalListado)}
                </td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {recebendo && (
        <JanelaBaixa
          titulo="Registrar recebimento"
          descricao={[recebendo.descricao, recebendo.cliente].filter(Boolean).join(" · ")}
          valor={recebendo.valor}
          rotuloData="Data do recebimento"
          rotuloConfirmar="Confirmar recebimento"
          formas={recebendo.origem === "os" ? METODOS_OS : FORMAS_RECEBIMENTO}
          formaInicial={recebendo.forma ?? ""}
          onConfirmar={(dia, forma) => confirmarRecebimento(recebendo, dia, forma)}
          onFechar={() => setRecebendo(null)}
        />
      )}
    </div>
  );
}

function Cartao({ titulo, total, cor }: { titulo: string; total: { valor: number; quantidade: number }; cor?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{titulo}</p>
      <p className={`mt-1 text-lg font-semibold ${cor ?? "text-slate-900"}`} style={{ fontVariantNumeric: "tabular-nums" }}>
        {moeda(total.valor)}
      </p>
      <p className="text-xs text-slate-400">
        {total.quantidade} {total.quantidade === 1 ? "conta" : "contas"}
      </p>
    </div>
  );
}
