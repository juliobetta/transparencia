import type { LicitacaoEmAndamentoDTO } from "@transparencia/db";
import { fmtCompact, fmtCurrency } from "@transparencia/ui";

export interface TotaisDosEmpenhosPanelProps {
  licitacoes: LicitacaoEmAndamentoDTO[];
}

/** Soma dos empenhos destas compras (não de contrato): o valor abreviado vem com o valor exato logo abaixo. */
export function TotaisDosEmpenhosPanel({
  licitacoes,
}: TotaisDosEmpenhosPanelProps) {
  const totais = licitacoes.reduce(
    (acumulado, item) => ({
      empenhado: acumulado.empenhado + (item.valorEmpenhadoLiquido ?? 0),
      liquidado: acumulado.liquidado + (item.valorLiquidado ?? 0),
      pago: acumulado.pago + (item.valorPago ?? 0),
    }),
    { empenhado: 0, liquidado: 0, pago: 0 },
  );

  return (
    <dl
      aria-label="Total empenhado, entregue e pago nestas compras"
      className="border-line grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4 border-l-2 pl-4"
    >
      <div>
        <dt className="eyebrow">Compras</dt>
        <dd className="stat-value">{licitacoes.length}</dd>
      </div>
      <div>
        <dt className="eyebrow">Empenhado (soma dos empenhos)</dt>
        <dd className="stat-value">
          {fmtCompact(totais.empenhado)}
          <span className="caption numeric block text-left font-normal">
            {fmtCurrency(totais.empenhado)}
          </span>
        </dd>
      </div>
      <div>
        <dt className="eyebrow">Entregue e conferido</dt>
        <dd className="stat-value">
          {fmtCompact(totais.liquidado)}
          <span className="caption numeric block text-left font-normal">
            {fmtCurrency(totais.liquidado)}
          </span>
        </dd>
      </div>
      <div>
        <dt className="eyebrow">Pago</dt>
        <dd className="stat-value">
          {fmtCompact(totais.pago)}
          <span className="caption numeric block text-left font-normal">
            {fmtCurrency(totais.pago)}
          </span>
        </dd>
      </div>
    </dl>
  );
}
