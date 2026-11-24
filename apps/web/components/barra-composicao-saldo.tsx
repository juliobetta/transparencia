import { cn } from "@transparencia/ui";

/** Cores da composição do saldo; a legenda usa as mesmas, para o rótulo seguir a cor do segmento. */
export const COR_SALDO_LIVRE = "bg-ok-fill";
export const COR_SALDO_VINCULADO = "bg-warn-fill";

/** Barra de composição do saldo em caixa: livres primeiro, vinculados depois, com um espaço entre os segmentos. */
export function BarraComposicaoSaldo({
  percentualLivres,
  percentualVinculados,
  className,
}: {
  percentualLivres: number | null;
  percentualVinculados: number | null;
  className?: string;
}) {
  // Só desenha quando os dois percentuais fazem sentido (0 a 100); do contrário a tela mostra os valores em reais.
  if (
    percentualLivres === null ||
    percentualVinculados === null ||
    percentualLivres < 0 ||
    percentualLivres > 100 ||
    percentualVinculados < 0 ||
    percentualVinculados > 100
  ) {
    return null;
  }
  return (
    <div
      className={cn(
        "bg-track flex h-2 w-full gap-0.5 overflow-hidden",
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(percentualLivres)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Composição do saldo: ${Math.round(percentualLivres)}% livres, ${Math.round(percentualVinculados)}% vinculados`}
    >
      <div
        className={cn("transition-all duration-300", COR_SALDO_LIVRE)}
        style={{ width: `${percentualLivres}%` }}
      />
      <div
        className={cn("transition-all duration-300", COR_SALDO_VINCULADO)}
        style={{ width: `${percentualVinculados}%` }}
      />
    </div>
  );
}
