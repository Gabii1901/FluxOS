/**
 * Diálogos do sistema (no lugar de window.confirm / alert / prompt).
 * Cada função abre uma janela e devolve uma Promise com a resposta; se
 * várias forem pedidas ao mesmo tempo, aparecem uma depois da outra.
 * A janela em si é desenhada por <Dialogos />, montado uma vez em main.tsx.
 */

export type TomDialogo = "normal" | "perigo";

export interface OpcaoEscolha<T extends string = string> {
  valor: T;
  rotulo: string;
  descricao?: string;
  perigo?: boolean;
}

interface Base {
  titulo: string;
  mensagem?: string;
  /** Itens afetados, mostrados em destaque (ex.: "#72", "#73"). */
  destaques?: string[];
}

export type PedidoDialogo = { id: number } & (
  | (Base & {
      tipo: "confirmar";
      rotuloConfirmar: string;
      rotuloCancelar: string;
      tom: TomDialogo;
      responder: (ok: boolean) => void;
    })
  | (Base & { tipo: "avisar"; erro: boolean; responder: () => void })
  | (Base & {
      tipo: "escolher";
      opcoes: OpcaoEscolha[];
      rotuloCancelar: string;
      responder: (valor: string | null) => void;
    })
  | (Base & {
      tipo: "perguntar";
      rotuloCampo?: string;
      valorInicial: string;
      rotuloConfirmar: string;
      obrigatorio: boolean;
      responder: (valor: string | null) => void;
    })
);

type Ouvinte = (fila: PedidoDialogo[]) => void;

let fila: PedidoDialogo[] = [];
let proximoId = 1;
const ouvintes = new Set<Ouvinte>();

function avisarOuvintes() {
  for (const ouvinte of ouvintes) ouvinte(fila);
}

type SemId<T> = T extends unknown ? Omit<T, "id"> : never;

function enfileirar<R>(montar: (responder: (r: R) => void) => SemId<PedidoDialogo>): Promise<R> {
  return new Promise<R>((resolve) => {
    const pedido: PedidoDialogo = { id: proximoId++, ...montar((resposta) => {
      fila = fila.filter((p) => p !== pedido);
      avisarOuvintes();
      resolve(resposta);
    }) } as PedidoDialogo;
    fila = [...fila, pedido];
    avisarOuvintes();
  });
}

export function ouvirDialogos(ouvinte: Ouvinte) {
  ouvintes.add(ouvinte);
  ouvinte(fila);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

/** Pergunta sim/não. Resolve true se a pessoa confirmar. */
export function confirmar(opcoes: Base & { rotuloConfirmar?: string; rotuloCancelar?: string; perigo?: boolean }) {
  return enfileirar<boolean>((responder) => ({
    tipo: "confirmar",
    titulo: opcoes.titulo,
    mensagem: opcoes.mensagem,
    destaques: opcoes.destaques,
    rotuloConfirmar: opcoes.rotuloConfirmar ?? "Confirmar",
    rotuloCancelar: opcoes.rotuloCancelar ?? "Cancelar",
    tom: opcoes.perigo ? "perigo" : "normal",
    responder,
  }));
}

/** Mensagem com um único botão. Use erro: true para falhas. */
export function avisar(opcoes: Base & { erro?: boolean }) {
  return enfileirar<void>((responder) => ({
    tipo: "avisar",
    titulo: opcoes.titulo,
    mensagem: opcoes.mensagem,
    destaques: opcoes.destaques,
    erro: !!opcoes.erro,
    responder: () => responder(),
  }));
}

/** Mostra o erro devolvido pela API (ou o texto padrão) numa janela de erro. */
export function avisarErro(titulo: string, e: unknown, padrao: string) {
  const mensagem = (e as { response?: { data?: { erro?: string } } })?.response?.data?.erro ?? padrao;
  return avisar({ titulo, mensagem, erro: true });
}

/** Várias saídas possíveis. Resolve o valor da opção escolhida, ou null se cancelar. */
export function escolher<T extends string>(opcoes: Base & { opcoes: OpcaoEscolha<T>[]; rotuloCancelar?: string }) {
  return enfileirar<T | null>((responder) => ({
    tipo: "escolher",
    titulo: opcoes.titulo,
    mensagem: opcoes.mensagem,
    destaques: opcoes.destaques,
    opcoes: opcoes.opcoes,
    rotuloCancelar: opcoes.rotuloCancelar ?? "Cancelar",
    responder: responder as (valor: string | null) => void,
  }));
}

/** Pede um texto. Resolve o texto (sem espaços nas pontas), ou null se cancelar. */
export function perguntar(
  opcoes: Base & { rotuloCampo?: string; valorInicial?: string; rotuloConfirmar?: string; obrigatorio?: boolean },
) {
  return enfileirar<string | null>((responder) => ({
    tipo: "perguntar",
    titulo: opcoes.titulo,
    mensagem: opcoes.mensagem,
    destaques: opcoes.destaques,
    rotuloCampo: opcoes.rotuloCampo,
    valorInicial: opcoes.valorInicial ?? "",
    rotuloConfirmar: opcoes.rotuloConfirmar ?? "Salvar",
    obrigatorio: opcoes.obrigatorio ?? true,
    responder,
  }));
}
