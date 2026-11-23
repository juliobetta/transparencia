import {
  getRgfDividaPorAno,
  getSiconfiEvolucaoMensal,
  getSiconfiPosicaoFinanceira,
} from "@transparencia/db";
import { PageEyebrow } from "@/components/page-eyebrow";
import { SaldoCaixaEntidadesSection } from "@/components/saldo-caixa-entidades-section";
import { SecaoDivida } from "@/components/secao-divida";
import { SecaoIndisponivel } from "@/components/secao-indisponivel";
import { lrfDividaEntrada } from "@/lib/divida-lrf";
import { parseOrcamentoContext } from "./loader";

export interface OrcamentoSemProvedorProps {
  portalSlug: string;
  searchParams: { ano?: string; entidades?: string };
}

/** Cidade sem portal municipal: só o caixa que a Prefeitura enviou ao Tesouro (SICONFI). */
export async function OrcamentoSemProvedor({
  portalSlug,
  searchParams,
}: OrcamentoSemProvedorProps) {
  const { selectedYear } = parseOrcamentoContext(searchParams);
  const [posicaoFinanceira, evolucaoMensal, dividaPorAno] = await Promise.all([
    getSiconfiPosicaoFinanceira(portalSlug, selectedYear).catch(() => null),
    getSiconfiEvolucaoMensal(portalSlug, selectedYear).catch(() => null),
    getRgfDividaPorAno({ years: [selectedYear], portalSlug }).catch(() => null),
  ]);
  const divida = lrfDividaEntrada(dividaPorAno?.get(selectedYear));

  if (!posicaoFinanceira || posicaoFinanceira.entidades.length === 0) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Orçamento" />;
  }

  return (
    <div className="space-y-8 pb-10">
      <div className="space-y-2">
        <PageEyebrow>Administrativo · Exercício {selectedYear}</PageEyebrow>
        <h1>Quanto dinheiro a Prefeitura tem em caixa e nos bancos?</h1>
      </div>
      <SaldoCaixaEntidadesSection
        posicaoFinanceira={posicaoFinanceira}
        evolucaoMensal={evolucaoMensal}
        ano={selectedYear}
      />
      {divida && (
        <div id="divida">
          <SecaoDivida divida={divida} />
        </div>
      )}
      <p className="caption">
        Fonte: Siconfi (Tesouro Nacional), contas enviadas pela Prefeitura. A
        execução do orçamento (empenhado, liquidado, pago) vem do portal da
        cidade e ainda não está aqui.
      </p>
    </div>
  );
}
