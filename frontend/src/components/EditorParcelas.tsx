import { useEffect, useState } from "react";
import { CampoMoeda } from "./CampoMoeda";

export interface Parcela {
  vencimento: string; // AAAA-MM-DD
  valor: string; // "1234.56"
}

type Intervalo = "mensal" | "quinzenal" | "semanal" | "dias";

function somarDias(iso: string, dias: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function somarMeses(iso: string, meses: number) {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(ano, mes - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1 + meses, Math.min(dia, ultimoDia))).toISOString().slice(0, 10);
}

/** Divide o total em centavos; a diferença do arredondamento vai para a 1ª parcela. */
function dividir(total: number, qtd: number) {
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / qtd);
  return Array.from({ length: qtd }, (_, i) => ((i === 0 ? base + (centavos - base * qtd) : base) / 100).toFixed(2));
}

export function gerarParcelas(opcoes: {
  quantidade: number;
  primeiroVencimento: string;
  intervalo: Intervalo;
  diasEntre: number;
  valor: number;
  valorEhTotal: boolean;
}): Parcela[] {
  const { quantidade, primeiroVencimento, intervalo, diasEntre, valor, valorEhTotal } = opcoes;
  const valores = valorEhTotal ? dividir(valor, quantidade) : Array(quantidade).fill(valor.toFixed(2));
  return Array.from({ length: quantidade }, (_, i) => ({
    vencimento:
      intervalo === "mensal"
        ? somarMeses(primeiroVencimento, i)
        : somarDias(primeiroVencimento, i * (intervalo === "quinzenal" ? 15 : intervalo === "semanal" ? 7 : Math.max(1, diasEntre))),
    valor: valores[i],
  }));
}

const formatar = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const campo = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900";

/**
 * Parcelamento com vencimentos livres: gera as parcelas por um padrão (mensal,
 * quinzenal, semanal, a cada X dias) e depois cada data e valor pode ser editado.
 */
export function EditorParcelas({
  valor,
  primeiroVencimento,
  parcelas,
  onChange,
}: {
  /** Valor do formulário (total ou por parcela, conforme a escolha abaixo). */
  valor: string;
  primeiroVencimento: string;
  parcelas: Parcela[];
  onChange: (parcelas: Parcela[]) => void;
}) {
  const [quantidade, setQuantidade] = useState("2");
  const [intervalo, setIntervalo] = useState<Intervalo>("mensal");
  const [diasEntre, setDiasEntre] = useState("30");
  const [valorEhTotal, setValorEhTotal] = useState(true);

  function gerar() {
    const qtd = Math.min(120, Math.max(1, Number(quantidade) || 1));
    onChange(
      gerarParcelas({
        quantidade: qtd,
        primeiroVencimento: primeiroVencimento || new Date().toISOString().slice(0, 10),
        intervalo,
        diasEntre: Number(diasEntre) || 30,
        valor: Number(valor) || 0,
        valorEhTotal,
      }),
    );
  }

  // Gera na primeira vez e sempre que o padrão mudar; edições à mão ficam até o próximo "Gerar".
  useEffect(() => {
    gerar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantidade, intervalo, diasEntre, valorEhTotal, valor, primeiroVencimento]);

  function alterar(i: number, mudanca: Partial<Parcela>) {
    onChange(parcelas.map((p, j) => (j === i ? { ...p, ...mudanca } : p)));
  }

  const total = parcelas.reduce((s, p) => s + (Number(p.valor) || 0), 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Parcelas</label>
          <input type="number" min={1} max={120} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className={campo} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Intervalo</label>
          <select value={intervalo} onChange={(e) => setIntervalo(e.target.value as Intervalo)} className={campo}>
            <option value="mensal">Mensal</option>
            <option value="quinzenal">Quinzenal</option>
            <option value="semanal">Semanal</option>
            <option value="dias">A cada X dias</option>
          </select>
        </div>
        {intervalo === "dias" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Dias entre parcelas</label>
            <input type="number" min={1} value={diasEntre} onChange={(e) => setDiasEntre(e.target.value)} className={campo} />
          </div>
        )}
        <div className="col-span-2 flex items-end sm:col-span-1">
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input type="checkbox" checked={valorEhTotal} onChange={(e) => setValorEhTotal(e.target.checked)} />
            Valor é o total
          </label>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="grid grid-cols-[2rem_1fr_1fr_2rem] items-center gap-2 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500">
          <span>#</span>
          <span>Vencimento</span>
          <span>Valor</span>
          <span />
        </div>
        <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {parcelas.map((p, i) => (
            <div key={i} className="grid grid-cols-[2rem_1fr_1fr_2rem] items-center gap-2 px-3 py-1.5">
              <span className="text-xs text-slate-400">{i + 1}</span>
              <input
                type="date"
                value={p.vencimento}
                onChange={(e) => alterar(i, { vencimento: e.target.value })}
                className="w-full min-w-0 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
              />
              <CampoMoeda
                value={p.valor}
                onChange={(v) => alterar(i, { valor: v })}
                className="w-full min-w-0 rounded-md border border-slate-300 px-2 py-1.5 text-right text-sm"
              />
              <button
                type="button"
                onClick={() => onChange(parcelas.filter((_, j) => j !== i))}
                disabled={parcelas.length <= 1}
                className="text-slate-400 hover:text-red-600 disabled:opacity-30"
                aria-label={`Remover parcela ${i + 1}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2 text-sm">
          <button
            type="button"
            onClick={() => {
              const ultima = parcelas[parcelas.length - 1];
              onChange([
                ...parcelas,
                { vencimento: ultima ? somarMeses(ultima.vencimento, 1) : primeiroVencimento, valor: ultima?.valor ?? valor },
              ]);
            }}
            className="text-xs font-medium text-slate-700 hover:underline"
          >
            + Adicionar parcela
          </button>
          <span className="font-medium text-slate-900" style={{ fontVariantNumeric: "tabular-nums" }}>
            {parcelas.length} {parcelas.length === 1 ? "parcela" : "parcelas"} · total {formatar(total)}
          </span>
        </div>
      </div>
      <p className="text-xs text-slate-500">Mude qualquer data ou valor direto na lista.</p>
    </div>
  );
}
