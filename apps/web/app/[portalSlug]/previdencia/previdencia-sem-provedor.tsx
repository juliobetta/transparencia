import { getSiconfiPosicaoFinanceira } from "@transparencia/db";
import { PageEyebrow } from "@/components/page-eyebrow";
import { PrevidenciaSaldoCaixaCard } from "@/components/previdencia-saldo-caixa-card";
import { SecaoIndisponivel } from "@/components/secao-indisponivel";
import { parsePrevidenciaContext } from "./loader";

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
  const posicaoFinanceira = await getSiconfiPosicaoFinanceira(
    portalSlug,
    selectedYear,
  ).catch(() => null);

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
      <p className="caption">
        Os dados atuariais do instituto vêm do portal da cidade e ainda não
        estão aqui.
      </p>
    </div>
  );
}
