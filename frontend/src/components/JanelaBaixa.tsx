import { useState, type FormEvent } from "react";
import { hojeIso } from "../types/contaPagar";

/**
 * Janela de baixa (pagar / receber) com a data escolhida pelo usuário — por
 * padrão hoje, mas dá para lançar um pagamento feito em outro dia.
 */
export function JanelaBaixa({
  titulo,
  descricao,
  valor,
  rotuloData = "Data do pagamento",
  rotuloConfirmar = "Confirmar",
  formas,
  formaInicial = "",
  onConfirmar,
  onFechar,
}: {
  titulo: string;
  descricao?: string;
  valor: number;
  rotuloData?: string;
  rotuloConfirmar?: string;
  /** Quando informado, mostra a escolha da forma de pagamento. */
  formas?: string[];
  formaInicial?: string;
  onConfirmar: (data: string, forma: string | null) => Promise<void>;
  onFechar: () => void;
}) {
  const [data, setData] = useState(hojeIso());
  const [forma, setForma] = useState(formaInicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    if (!data) return setErro("Informe a data.");
    setSalvando(true);
    setErro(null);
    try {
      await onConfirmar(data, formas ? forma || null : null);
    } catch (err: any) {
      setErro(err?.response?.data?.erro ?? "Não foi possível dar baixa.");
      setSalvando(false);
    }
  }

  const campo = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-6" onClick={onFechar}>
      <form
        onSubmit={confirmar}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl"
      >
        <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
        {descricao && <p className="mt-0.5 text-sm text-slate-500">{descricao}</p>}
        <p className="mt-3 text-2xl font-semibold text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
          {valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">{rotuloData}</label>
            <input type="date" value={data} max="2100-12-31" onChange={(e) => setData(e.target.value)} className={campo} autoFocus />
          </div>
          {formas && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Forma de pagamento</label>
              <select value={forma} onChange={(e) => setForma(e.target.value)} className={campo}>
                <option value="">—</option>
                {[...new Set([formaInicial, ...formas].filter(Boolean))].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {erro && <p className="mt-3 text-sm text-red-600">{erro}</p>}

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onFechar} className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={salvando}
            className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {salvando ? "Salvando..." : rotuloConfirmar}
          </button>
        </div>
      </form>
    </div>
  );
}
