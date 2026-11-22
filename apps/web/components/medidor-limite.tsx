import { ThresholdMeter } from "@transparencia/ui";
import type {
  DividaCardModel,
  MedidorLimiteModel,
} from "@/lib/situacao-cidade";

export const CLASSE_LINK_LEI =
  "font-medium underline underline-offset-2 hover:text-ink";

/** Barra do limite legal máximo (gasto com pessoal): par "Aplicado / Limite legal", traço no limite e os valores do RGF. */
export function MedidorLimite({ medidor }: { medidor: MedidorLimiteModel }) {
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm font-semibold tabular-nums">
        <span>Aplicado: {medidor.aplicadoTexto}</span>
        <span>Limite legal: {medidor.limiteTexto}</span>
      </p>
      <ThresholdMeter
        value={medidor.barraPercentual}
        threshold={medidor.tracoLimitePercentual}
        label={medidor.pergunta}
        valueText={medidor.texto}
        tone={medidor.acimaDoLimite ? "warn" : "brand"}
        className="my-2"
      />
      <a
        href={medidor.urlBaseLegal}
        target="_blank"
        rel="noopener noreferrer"
        className={`caption ${CLASSE_LINK_LEI}`}
      >
        {medidor.baseLegal}
      </a>
      {medidor.valoresTexto && <p>{medidor.valoresTexto}</p>}
    </div>
  );
}

/**
 * Bloco da dívida da Prefeitura: barra com o par "Dívida / Limite legal" quando há percentual confiável;
 * sem barra com a dívida líquida negativa ou com o dado a conferir.
 */
export function BlocoDivida({
  divida,
  comEyebrow = true,
}: {
  divida: DividaCardModel;
  /** O card da home abre o bloco com o eyebrow; em `/pessoal` o `h2` da seção já faz esse papel. */
  comEyebrow?: boolean;
}) {
  return (
    <div className="space-y-1.5" data-testid="bloco-divida">
      {comEyebrow && <p className="eyebrow">Dívida da Prefeitura</p>}
      {divida.barra ? (
        <>
          <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm font-semibold tabular-nums">
            <span>Dívida: {divida.barra.aplicadoTexto}</span>
            <span>Limite legal: {divida.barra.limiteTexto}</span>
          </p>
          <ThresholdMeter
            value={divida.barra.barraPercentual}
            threshold={divida.barra.tracoLimitePercentual}
            label={divida.pergunta}
            valueText={divida.texto}
            tone={divida.barra.tom}
            className="my-2"
          />
          <p className={divida.barra.tom === "warn" ? "text-warn-text" : ""}>
            {divida.texto}
          </p>
        </>
      ) : (
        <p>{divida.texto}</p>
      )}
      {divida.valoresTexto && <p>{divida.valoresTexto}</p>}
      {divida.notas.map((nota) => (
        <p key={nota} className="caption">
          {nota}
        </p>
      ))}
      {divida.links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`caption block ${CLASSE_LINK_LEI}`}
        >
          {link.texto}
        </a>
      ))}
    </div>
  );
}
