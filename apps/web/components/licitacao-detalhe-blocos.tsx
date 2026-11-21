import { fmtCurrency } from "@transparencia/ui";
import type { ReactNode } from "react";

export interface LicitacaoMetadadoItem {
  rotulo: string;
  valor: ReactNode;
  /** Destaca o valor em negrito (ex.: órgão licitante). */
  destaque?: boolean;
}

/** Bloco de metadados da licitação (órgão, modalidade, datas) usado no modal de licitação. */
export function LicitacaoMetadados({
  itens,
}: {
  itens: LicitacaoMetadadoItem[];
}) {
  return (
    <div className="border-line bg-line2 grid grid-cols-1 gap-4 rounded-md border p-3.5 sm:grid-cols-2 sm:gap-6 sm:p-4 lg:grid-cols-4">
      {itens.map((item) => (
        <div key={item.rotulo} className="min-w-0">
          <span className="text-mute2 text-xs font-semibold tracking-wider uppercase">
            {item.rotulo}
          </span>
          <p
            className={`text-ink mt-0.5 text-sm [overflow-wrap:anywhere] break-words [word-break:break-word] ${item.destaque ? "font-semibold" : "font-medium"}`}
          >
            {item.valor}
          </p>
        </div>
      ))}
    </div>
  );
}

export interface LicitacaoCartoesValorProps {
  /** Texto já formatado (ou "Não divulgado" / "Orçamento sigiloso"). */
  valorEstimado: string;
  valorHomologado: string;
  economia: { valor: number; percentual: number } | null;
}

/** Três cartões de valor da licitação: estimado, homologado e economia obtida. */
export function LicitacaoCartoesValor({
  valorEstimado,
  valorHomologado,
  economia,
}: LicitacaoCartoesValorProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      <div className="border-line bg-page min-w-0 rounded-md border p-3.5">
        <span className="text-mute2 text-xs font-medium">Valor Estimado</span>
        <p className="numeric text-ink mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
          {valorEstimado}
        </p>
      </div>
      <div className="border-line bg-page rounded-md border p-3.5">
        <span className="text-mute2 text-xs font-medium">Valor Homologado</span>
        <p className="numeric text-ink mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
          {valorHomologado}
        </p>
      </div>
      <div className="border-line bg-page rounded-md border p-3.5">
        <span className="text-mute2 text-xs font-medium">Economia Obtida</span>
        {economia ? (
          <p className="numeric text-ok-text mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
            {fmtCurrency(economia.valor)}{" "}
            <span className="font-sans text-xs">
              (-{economia.percentual.toFixed(1)}%)
            </span>
          </p>
        ) : (
          <p className="text-mute3 mt-1 text-sm font-semibold">—</p>
        )}
      </div>
    </div>
  );
}
