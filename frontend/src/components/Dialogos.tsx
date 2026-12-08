import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ouvirDialogos, type PedidoDialogo } from "../lib/dialogo";

/**
 * Desenha os diálogos pedidos por confirmar / avisar / escolher / perguntar
 * (lib/dialogo.ts). Montado uma vez, fora das rotas.
 */
export function Dialogos() {
  const [fila, setFila] = useState<PedidoDialogo[]>([]);
  useEffect(() => ouvirDialogos(setFila), []);

  const atual = fila[0];
  if (!atual) return null;
  // key: cada pedido monta a janela do zero (foco, campo de texto).
  return <JanelaDialogo key={atual.id} pedido={atual} />;
}

function cancelar(pedido: PedidoDialogo) {
  if (pedido.tipo === "confirmar") pedido.responder(false);
  else if (pedido.tipo === "avisar") pedido.responder();
  else pedido.responder(null);
}

const BOTAO_SECUNDARIO =
  "rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2";
const BOTAO_PRIMARIO =
  "rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:opacity-40";
const BOTAO_PERIGO =
  "rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2";

function JanelaDialogo({ pedido }: { pedido: PedidoDialogo }) {
  const idTitulo = useId();
  const idMensagem = useId();
  const painel = useRef<HTMLDivElement>(null);
  const focoInicial = useRef<HTMLButtonElement & HTMLInputElement>(null);
  const [texto, setTexto] = useState(pedido.tipo === "perguntar" ? pedido.valorInicial : "");

  const perigo =
    (pedido.tipo === "confirmar" && pedido.tom === "perigo") || (pedido.tipo === "avisar" && pedido.erro);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    // Na escolha, o foco vai para a janela: nenhuma opção parece já escolhida.
    if (pedido.tipo === "escolher") painel.current?.focus();
    else focoInicial.current?.focus();
    if (pedido.tipo === "perguntar") focoInicial.current?.select();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      anterior?.focus?.();
    };
  }, [pedido]);

  function teclas(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      cancelar(pedido);
      return;
    }
    // Mantém o Tab dentro da janela.
    if (e.key === "Tab" && painel.current) {
      const focaveis = painel.current.querySelectorAll<HTMLElement>("button, input");
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
  }

  function enviarTexto(e: FormEvent) {
    e.preventDefault();
    if (pedido.tipo !== "perguntar") return;
    const valor = texto.trim();
    if (pedido.obrigatorio && !valor) return;
    pedido.responder(valor);
  }

  return (
    <div
      className="dialogo-fundo fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && cancelar(pedido)}
      onKeyDown={teclas}
    >
      <div
        ref={painel}
        role={perigo ? "alertdialog" : "dialog"}
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={idTitulo}
        aria-describedby={pedido.mensagem ? idMensagem : undefined}
        className="dialogo-painel w-full outline-none max-w-md overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className={`h-1 ${perigo ? "bg-red-600" : "bg-slate-900"}`} />

        <div className="px-5 pb-5 pt-4">
          <h2 id={idTitulo} className="text-base font-semibold text-slate-900">
            {pedido.titulo}
          </h2>
          {pedido.mensagem && (
            <p id={idMensagem} className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {pedido.mensagem}
            </p>
          )}
          {pedido.destaques && pedido.destaques.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {pedido.destaques.map((d) => (
                <li
                  key={d}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {d}
                </li>
              ))}
            </ul>
          )}

          {pedido.tipo === "escolher" && (
            <div className="mt-4 flex flex-col gap-2">
              {pedido.opcoes.map((opcao) => (
                <button
                  key={opcao.valor}
                  type="button"
                  onClick={() => pedido.responder(opcao.valor)}
                  className={`rounded-lg border px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                    opcao.perigo
                      ? "border-red-200 hover:border-red-300 hover:bg-red-50 focus-visible:ring-red-600"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-slate-900"
                  }`}
                >
                  <span className={`block text-sm font-medium ${opcao.perigo ? "text-red-700" : "text-slate-900"}`}>
                    {opcao.rotulo}
                  </span>
                  {opcao.descricao && <span className="mt-0.5 block text-xs text-slate-500">{opcao.descricao}</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {pedido.tipo === "perguntar" ? (
          <form onSubmit={enviarTexto}>
            <div className="px-5 pb-5">
              {pedido.rotuloCampo && (
                <label htmlFor={idTitulo + "-campo"} className="mb-1 block text-xs font-medium text-slate-600">
                  {pedido.rotuloCampo}
                </label>
              )}
              <input
                id={idTitulo + "-campo"}
                ref={focoInicial}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              />
            </div>
            <Rodape>
              <button type="button" onClick={() => pedido.responder(null)} className={BOTAO_SECUNDARIO}>
                Cancelar
              </button>
              <button type="submit" disabled={pedido.obrigatorio && !texto.trim()} className={BOTAO_PRIMARIO}>
                {pedido.rotuloConfirmar}
              </button>
            </Rodape>
          </form>
        ) : (
          <Rodape>
            {pedido.tipo === "confirmar" && (
              <>
                <button
                  type="button"
                  ref={perigo ? focoInicial : undefined}
                  onClick={() => pedido.responder(false)}
                  className={BOTAO_SECUNDARIO}
                >
                  {pedido.rotuloCancelar}
                </button>
                <button
                  type="button"
                  ref={perigo ? undefined : focoInicial}
                  onClick={() => pedido.responder(true)}
                  className={perigo ? BOTAO_PERIGO : BOTAO_PRIMARIO}
                >
                  {pedido.rotuloConfirmar}
                </button>
              </>
            )}
            {pedido.tipo === "escolher" && (
              <button type="button" onClick={() => pedido.responder(null)} className={BOTAO_SECUNDARIO}>
                {pedido.rotuloCancelar}
              </button>
            )}
            {pedido.tipo === "avisar" && (
              <button type="button" ref={focoInicial} onClick={() => pedido.responder()} className={BOTAO_PRIMARIO}>
                OK
              </button>
            )}
          </Rodape>
        )}
      </div>
    </div>
  );
}

function Rodape({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 sm:flex-row sm:justify-end">
      {children}
    </div>
  );
}
