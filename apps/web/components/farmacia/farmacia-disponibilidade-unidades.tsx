import { fmtNumber } from "@transparencia/ui";

export interface FarmaciaDisponibilidadeUnidadesProps {
  unidadesComRegistro: number;
  totalUnidadesAtivas: number;
}

/** Acima disso, a fileira de quadradinhos vira uma barra proporcional de largura fixa. */
export const LIMITE_QUADRADINHOS_UNIDADES = 12;

/**
 * Até o limite, um quadradinho por unidade ativa (os preenchidos informaram
 * estoque do remédio); acima dele, uma barra proporcional, para não estourar a coluna.
 */
export function FarmaciaDisponibilidadeUnidades({
  unidadesComRegistro,
  totalUnidadesAtivas,
}: FarmaciaDisponibilidadeUnidadesProps) {
  const proporcaoPreenchida =
    totalUnidadesAtivas > 0
      ? Math.min(100, (unidadesComRegistro / totalUnidadesAtivas) * 100)
      : 0;
  return (
    <>
      {totalUnidadesAtivas > LIMITE_QUADRADINHOS_UNIDADES ? (
        <span
          data-testid="disponibilidade-barra"
          className="bg-line block h-2 w-20 max-w-full"
          aria-hidden="true"
        >
          <span
            className={`bg-brand-fill block h-full ${unidadesComRegistro > 0 ? "min-w-1" : ""}`}
            style={{ width: `${proporcaoPreenchida}%` }}
          />
        </span>
      ) : (
        <span className="flex gap-[3px]" aria-hidden="true">
          {Array.from({ length: totalUnidadesAtivas }, (_, indice) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: quadradinhos posicionais, sem identidade própria
              key={indice}
              className={`h-2 w-2 rounded-sm ${indice < unidadesComRegistro ? "bg-brand-fill" : "bg-line"}`}
            />
          ))}
        </span>
      )}
      <span className="text-mute text-[11px] whitespace-nowrap tabular-nums">
        {fmtNumber(unidadesComRegistro)} de {fmtNumber(totalUnidadesAtivas)}{" "}
        unidades
      </span>
    </>
  );
}
