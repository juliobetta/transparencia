import {
  getPrevidenciaPatrimonioHistoricoMetrics,
  getSiconfiPosicaoFinanceira,
} from "@transparencia/db";
import { PageEyebrow } from "@/components/page-eyebrow";
import { PrevidenciaPatrimonioHistoricoSection } from "@/components/previdencia-patrimonio-historico-section";
import { PrevidenciaSaldoCaixaCard } from "@/components/previdencia-saldo-caixa-card";
import { SecaoIndisponivel } from "@/components/secao-indisponivel";
import { parsePrevidenciaContext } from "./loader";
import { buildPatrimonioHistoricoBase } from "./view-model";

export interface PrevidenciaSemProvedorProps {
  portalSlug: string;
  searchParams: { ano?: string; empresa?: string };
}

/** Cidade sem portal municipal: o RPPS aparece pelo caixa que a Prefeitura enviou ao Tesouro (SICONFI). */
export async function PrevidenciaSemProvedor({
  portalSlug,
  searchParams,
}: PrevidenciaSemProvedorProps) {
  const { selectedYear, isCurrentYear } = parsePrevidenciaContext(searchParams);
  const [posicaoFinanceira, patrimonioHistorico] = await Promise.all([
    getSiconfiPosicaoFinanceira(portalSlug, selectedYear).catch(() => null),
    getPrevidenciaPatrimonioHistoricoMetrics(portalSlug).catch(() => []),
  ]);

  if (!posicaoFinanceira || posicaoFinanceira.previdencia.length === 0) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Previdência" />;
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="space-y-2">
        <PageEyebrow>Administrativo · Exercício {selectedYear}</PageEyebrow>
        <h1>
          Quanto dinheiro o instituto de aposentadoria dos servidores tem em
          caixa?
        </h1>
      </div>
      <PrevidenciaSaldoCaixaCard
        posicaoFinanceira={posicaoFinanceira}
        ano={selectedYear}
        isCurrentYear={isCurrentYear}
        portalSlug={portalSlug}
      />
      {patrimonioHistorico.length > 0 ? (
        <PrevidenciaPatrimonioHistoricoSection
          resumo={buildPatrimonioHistoricoBase(
            patrimonioHistorico.map((ponto) => ({
              ano: ponto.ano,
              patrimonioFinanceiroTotal: ponto.patrimonioTotal,
              inconsistenciaDeclaracaoFlag: ponto.inconsistenciaDeclaracaoFlag,
              variacaoPatrimonioAbs: ponto.variacaoAbs,
              variacaoPatrimonioPct: ponto.variacaoPct,
            })),
            selectedYear,
          )}
          selectedYear={selectedYear}
        />
      ) : null}
      <p className="caption">
        Os dados atuariais do instituto vêm do portal da cidade e ainda não
        estão aqui.
      </p>
    </div>
  );
}
