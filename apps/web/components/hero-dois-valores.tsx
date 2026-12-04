export interface HeroValorProps {
  /** Pergunta do cidadão que o número responde. */
  pergunta: string;
  /** Valor já formatado (ex.: `fmtCompact`). Sem valor, só a legenda aparece. */
  valor?: string;
  legenda: string;
  testId?: string;
}

export interface HeroDoisValoresProps {
  primeiro: HeroValorProps;
  segundo: HeroValorProps;
}

function HeroValor({ pergunta, valor, legenda, testId }: HeroValorProps) {
  return (
    <div className="space-y-2" data-testid={testId}>
      <p className="eyebrow">{pergunta}</p>
      {valor !== undefined && (
        <p className="stat-value-lg text-brand-text">{valor}</p>
      )}
      <p className="caption">{legenda}</p>
    </div>
  );
}

/** Hero de dois valores em destaque, lado a lado a partir de `sm` (molde de /licitacoes). */
export function HeroDoisValores({ primeiro, segundo }: HeroDoisValoresProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <HeroValor {...primeiro} />
      <HeroValor {...segundo} />
    </div>
  );
}
