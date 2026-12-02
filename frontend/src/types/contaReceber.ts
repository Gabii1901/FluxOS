export type SituacaoReceber = "aberta" | "vencida" | "recebida";

export interface ItemReceber {
  id: string;
  origem: "avulsa" | "os";
  descricao: string;
  cliente: string | null;
  clienteId: string | null;
  valor: number;
  vencimento: string | null; // AAAA-MM-DD
  recebidoEm: string | null; // AAAA-MM-DD
  forma: string | null;
  observacao: string | null;
  situacao: SituacaoReceber;
  parcela: number | null;
  totalParcelas: number | null;
  grupoParcelasId: string | null;
  os: { id: string; numero: number; faturaNumero: number } | null;
}

interface Total {
  valor: number;
  quantidade: number;
}

export interface ResumoContasReceber {
  emAberto: Total;
  vencido: Total;
  proximos7Dias: Total;
  recebidoNoMes: Total;
}

export const SITUACAO_RECEBER_LABEL: Record<SituacaoReceber, string> = {
  aberta: "A receber",
  vencida: "Vencida",
  recebida: "Recebida",
};

export const FORMAS_RECEBIMENTO = ["PIX", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Boleto", "Transferência"];

/** Formas usadas nas parcelas de OS (mesmos valores da tela da OS). */
export const METODOS_OS = ["pix", "dinheiro", "cartao", "boleto"];
