import type { LicitacaoEmAndamentoDTO } from "@transparencia/db";
import { fmtCompact } from "@transparencia/ui";

export interface TotaisDosEmpenhosPanelProps {
  licitacoes: LicitacaoEmAndamentoDTO[];
}

export interface TotaisDosEmpenhos {
  empenhado: number;
  liquidado: number;
  pago: number;
}

/** Soma dos empenhos de toda a lista (não de contrato); o valor exato aparece no rodapé da tabela. */
export const somarTotaisDosEmpenhos = (
  licitacoes: LicitacaoEmAndamentoDTO[],
): TotaisDosEmpenhos =>
  licitacoes.reduce<TotaisDosEmpenhos>(
    (acumulado, item) => ({
      empenhado: acumulado.empenhado + (item.valorEmpenhadoLiquido ?? 0),
      liquidado: acumulado.liquidado + (item.valorLiquidado ?? 0),
      pago: acumulado.pago + (item.valorPago ?? 0),
    }),
    { empenhado: 0, liquidado: 0, pago: 0 },
  );

/** Valores abreviados da soma dos empenhos destas compras; o valor exato fica no rodapé da tabela. */
export function TotaisDosEmpenhosPanel({
  licitacoes,
}: TotaisDosEmpenhosPanelProps) {
  const totais = somarTotaisDosEmpenhos(licitacoes);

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
        <dd className="stat-value">{fmtCompact(totais.empenhado)}</dd>
      </div>
      <div>
        <dt className="eyebrow">Entregue e conferido</dt>
        <dd className="stat-value">{fmtCompact(totais.liquidado)}</dd>
      </div>
      <div>
        <dt className="eyebrow">Pago</dt>
        <dd className="stat-value">{fmtCompact(totais.pago)}</dd>
      </div>
    </dl>
  );
}
