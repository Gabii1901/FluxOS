import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { DadosEmpresa } from "../types/empresa";

/**
 * Rodapé de assinaturas das impressões. Cada item de `campos` vira uma linha em
 * branco para assinar à mão; no fim vai a assinatura da empresa gravada em
 * "Minha empresa" (a mesma do recibo). Sem assinatura gravada, entra a linha
 * `rotuloEmpresaSemAssinatura`, se houver.
 */
export function AssinaturasImpressao({
  campos,
  rotuloEmpresaSemAssinatura,
}: {
  campos: string[];
  rotuloEmpresaSemAssinatura?: string;
}) {
  const [empresa, setEmpresa] = useState<DadosEmpresa | null>(null);

  useEffect(() => {
    api
      .get<DadosEmpresa>("/empresa")
      .then((r) => setEmpresa(r.data))
      .catch(() => {});
  }, []);

  const assinatura = empresa?.assinaturaRecibo;
  const linhas = [...campos, ...(!assinatura && rotuloEmpresaSemAssinatura ? [rotuloEmpresaSemAssinatura] : [])];
  const total = linhas.length + (assinatura ? 1 : 0);
  if (total === 0) return null;

  return (
    <section
      className="mt-10 grid gap-12 text-center text-sm break-inside-avoid"
      style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
    >
      {linhas.map((rotulo) => (
        <div key={rotulo}>
          <div className="h-20" />
          <div className="border-t border-slate-400 pt-2">{rotulo}</div>
        </div>
      ))}
      {assinatura && (
        <div>
          <div className="flex h-20 items-end justify-center">
            <img src={assinatura} alt="Assinatura" className="max-h-20 max-w-full object-contain" />
          </div>
          <div className="border-t border-slate-400 pt-2">
            {empresa?.assinanteNome && <p className="font-medium">{empresa.assinanteNome}</p>}
            <p className={empresa?.assinanteNome ? "text-xs text-slate-500" : undefined}>{empresa?.nome}</p>
          </div>
        </div>
      )}
    </section>
  );
}
