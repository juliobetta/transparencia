import type { Metadata } from "next";
import { AberturaHome } from "@/components/abertura-home";
import { BlocoCobertura } from "@/components/bloco-cobertura";
import { DinheiroPublicoSection } from "@/components/dinheiro-publico-section";
import { DinheiroQueEntraSection } from "@/components/dinheiro-que-entra-section";
import { EmendasFederaisSection } from "@/components/emendas-federais-section";
import { FaixaCobertura } from "@/components/faixa-cobertura";
import { MaisDetalhesSection } from "@/components/mais-detalhes-section";
import { OrcamentoPagoSection } from "@/components/orcamento-pago-section";
import { SituacaoCidadeSection } from "@/components/situacao-cidade-section";
import { createPortalMetadata } from "@/lib/metadata";
import { loadVisaoGeralData } from "./loader";
import { buildVisaoGeralViewModel } from "./view-model";

export const dynamic = "force-dynamic";

interface VisaoGeralPageProps {
  params: Promise<{ portalSlug: string }>;
  searchParams: Promise<{ ano?: string; entidades?: string }>;
}

export async function generateMetadata({
  params,
}: VisaoGeralPageProps): Promise<Metadata> {
  const { portalSlug } = await params;
  return createPortalMetadata("Visão Geral", portalSlug, {
    description:
      "Visão geral da posição fiscal e financeira do município, incluindo arrecadação, despesas e saldo orçamentário.",
    path: "",
    keywords: [
      "posição fiscal",
      "visão geral",
      "contas públicas",
      "execução orçamentária",
    ],
  });
}

export default async function VisaoGeralPage({
  params,
  searchParams,
}: VisaoGeralPageProps) {
  const { portalSlug } = await params;
  const resolvedSearchParams = await searchParams;

  const rawData = await loadVisaoGeralData(portalSlug, resolvedSearchParams);
  const viewModel = buildVisaoGeralViewModel(rawData);

  return (
    <div className="bg-page space-y-12 md:space-y-16">
      {/* A abertura fica colada à primeira seção (32px), que é a resposta à pergunta do título. */}
      <div className="space-y-8">
        <AberturaHome
          title={viewModel.openingTitle}
          lead={viewModel.openingLead}
          periodLabel={viewModel.periodLabel}
        />

        {viewModel.somenteFederalEstadual ? (
          <FaixaCobertura linksToCoverage={viewModel.coverageGaps.length > 0} />
        ) : null}

        <SituacaoCidadeSection
          title={viewModel.situacaoTitle}
          situacao={viewModel.situacaoHome}
          ano={viewModel.selectedYear}
          farmaciaStatus={viewModel.farmaciaStatus}
          farmaciaDataPosicao={viewModel.farmaciaDataPosicao}
          isCurrentYear={viewModel.isCurrentYear}
          minimoSaude={viewModel.minimoSaude}
          resumoObras={viewModel.resumoObras}
          educacaoResumo={viewModel.educacaoResumo}
          minimoEducacao={viewModel.minimoEducacao}
          saudeDetailUrl={viewModel.saudeDetailUrl}
          obrasDetailUrl={viewModel.obrasDetailUrl}
          educacaoDetailUrl={viewModel.educacaoDetailUrl}
          farmaciaDetailUrl={viewModel.farmaciaDetailUrl}
          farmaciaIndiceUrl={viewModel.farmaciaIndiceUrl}
          farmaciaRequerimento={viewModel.farmaciaRequerimento}
          farmaciaTextoWhatsApp={viewModel.farmaciaTextoWhatsApp}
          farmaciaExemplos={viewModel.farmaciaExemplos}
          obrasMarkers={viewModel.obrasMiniMapMarkers}
          obrasCenter={viewModel.obrasMapCenter}
        />
      </div>

      {viewModel.somenteFederalEstadual ? null : (
        <>
          {viewModel.decimoTerceiroHome ? (
            <DinheiroQueEntraSection {...viewModel.decimoTerceiroHome} />
          ) : null}

          <DinheiroPublicoSection
            arrecadadoTitle={viewModel.arrecadadoTitle}
            totalArrecadado={viewModel.totalArrecadado}
            previstoTotal={viewModel.previstoTotal}
            percentualPrevisto={viewModel.realizationPercent}
            receitasDetailUrl={viewModel.receitasDetailUrl}
          />

          <OrcamentoPagoSection
            pagoTitle={viewModel.pagoTitle}
            {...viewModel.execucaoPaga}
            posicaoFinanceira={viewModel.posicaoFinanceira}
            ano={viewModel.selectedYear}
            orcamentoDetailUrl={viewModel.orcamentoDetailUrl}
            hasEntityFilter={viewModel.hasEntityFilter}
          />
        </>
      )}

      {viewModel.somenteFederalEstadual && viewModel.coverageGaps.length > 0 ? (
        <BlocoCobertura
          lacunas={viewModel.coverageGaps}
          hrefContratosLicitacoes={`/${portalSlug}/licitacoes`}
          hrefEmendas={`#emendas-federais`}
        />
      ) : null}

      {viewModel.detailShortcuts.length > 0 ? (
        <MaisDetalhesSection shortcuts={viewModel.detailShortcuts} />
      ) : null}

      {viewModel.emendasFederais ? (
        <EmendasFederaisSection
          viewModel={viewModel.emendasFederais}
          recolhida
        />
      ) : null}
    </div>
  );
}
