import { ThresholdMeter } from "@transparencia/ui";
import type { MedidorLimiteModel } from "@/lib/situacao-cidade";

export const CLASSE_LINK_LEI =
  "font-medium underline underline-offset-2 hover:text-ink";

/** Barra do limite legal máximo (gasto com pessoal e dívida): par "Aplicado / Limite legal", traço no limite e a base legal. */
export function MedidorLimite({ medidor }: { medidor: MedidorLimiteModel }) {
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm font-semibold tabular-nums">
        <span>
          {medidor.rotuloAplicado ?? "Aplicado"}: {medidor.aplicadoTexto}
        </span>
        <span>
          {medidor.rotuloLimite ?? "Limite legal"}: {medidor.limiteTexto}
        </span>
      </p>
      <ThresholdMeter
        value={medidor.barraPercentual}
        threshold={medidor.tracoLimitePercentual}
        label={medidor.pergunta}
        valueText={medidor.texto}
        tone={medidor.emAlerta ? "warn" : "brand"}
        className="my-2"
      />
      {medidor.urlBaseLegal ? (
        <a
          href={medidor.urlBaseLegal}
          target="_blank"
          rel="noopener noreferrer"
          className={`caption ${CLASSE_LINK_LEI}`}
        >
          {medidor.baseLegal}
        </a>
      ) : (
        <p className="caption">{medidor.baseLegal}</p>
      )}
      {medidor.valoresTexto && <p>{medidor.valoresTexto}</p>}
    </div>
  );
}
