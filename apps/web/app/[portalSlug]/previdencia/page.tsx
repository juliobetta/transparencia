import { DenseTable, fmtCurrency, SectionHeader } from "@transparencia/ui";
import { Landmark } from "lucide-react";
import type { Metadata } from "next";
import nextDynamic from "next/dynamic";
import { BarChartH } from "@/components/bar-chart-h";
import { PrevidenciaActuarialRiskSection } from "@/components/previdencia-actuarial-risk-section";
import { PrevidenciaHeroSection } from "@/components/previdencia-hero-section";
import { PrevidenciaPatrimonioHistoricoSection } from "@/components/previdencia-patrimonio-historico-section";
import { PrevidenciaSaldoCaixaCard } from "@/components/previdencia-saldo-caixa-card";
import { cidadeSemProvedorMunicipal } from "@/components/secao-indisponivel";
import { createPortalMetadata, getCachedPortalConfig } from "@/lib/metadata";
import { loadPrevidenciaData } from "./loader";
import { PrevidenciaSemProvedor } from "./previdencia-sem-provedor";
import { buildPrevidenciaViewModel } from "./view-model";

const PrevidenciaEntidadesDonut = nextDynamic(
  () =>
    import("@/components/previdencia-entidades-donut").then(
      (mod) => mod.PrevidenciaEntidadesDonut,
    ),
  {
    loading: () => <div className="bg-line2 h-[280px] w-full animate-pulse" />,
  },
);

export const dynamic = "force-dynamic";

interface PrevidenciaPageProps {
  params: Promise<{ portalSlug: string }>;
  searchParams: Promise<{ ano?: string; empresa?: string }>;
}

export async function generateMetadata({
  params,
}: PrevidenciaPageProps): Promise<Metadata> {
  const { portalSlug } = await params;
  const portalConfig = await getCachedPortalConfig(portalSlug);
  const isHabilitado = portalConfig?.previdencia?.habilitado !== false;
  const sigla = portalConfig?.previdencia?.sigla || "Previdência";
  const nome = portalConfig?.previdencia?.nome || "Previdência Municipal";

  if (!isHabilitado) {
    return createPortalMetadata("Previdência", portalSlug, {
      description:
        "O município não possui Regime Próprio de Previdência Social (RPPS) ativo ou municipalizado.",
      path: "/previdencia",
      keywords: ["previdência", "RPPS", "RGPS", "INSS"],
    });
  }

  return createPortalMetadata(`${sigla}`, portalSlug, {
    description: `Prestação de contas e saúde atuarial do fundo previdenciário municipal (${sigla} - ${nome}), contribuições patronais e dos servidores.`,
    path: "/previdencia",
    keywords: [
      sigla,
      nome,
      "previdência municipal",
      "fundo previdenciário",
      "contribuição previdenciária",
      "saúde atuarial",
      "RPPS",
    ],
  });
}

export default async function PrevidenciaPage({
  params,
  searchParams,
}: PrevidenciaPageProps) {
  const { portalSlug } = await params;
  const sParams = await searchParams;
  if (await cidadeSemProvedorMunicipal(portalSlug)) {
    return (
      <PrevidenciaSemProvedor portalSlug={portalSlug} searchParams={sParams} />
    );
  }
  const rawData = await loadPrevidenciaData(portalSlug, sParams);
  const viewModel = buildPrevidenciaViewModel(rawData);
  const {
    selectedYear,
    isCurrentYear,
    previdencia,
    naturezaCols,
    naturezaChartData,
    previdenciaSigla,
    previdenciaNome,
    portalConfig,
  } = viewModel;

  if (
    portalConfig?.previdencia &&
    portalConfig.previdencia.habilitado === false
  ) {
    return (
      <div className="space-y-6 pb-12">
        <SectionHeader
          title={`Previdência Municipal (${previdenciaSigla})`}
          description="Informações sobre o regime previdenciário municipal."
        />
        <div className="border-line border-y py-8 text-center">
          <Landmark
            className="text-mute mx-auto h-10 w-10"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h3 className="mt-4">
            Este município não tem fundo próprio de aposentadoria dos servidores
          </h3>
          <p className="text-mute mx-auto mt-2 max-w-lg">
            Os servidores contribuem para o INSS (Regime Geral de Previdência
            Social), que é federal. Por isso não há um fundo municipal para
            acompanhar nesta página.
          </p>
        </div>
      </div>
    );
  }

  const safeSigla = previdenciaSigla.toLowerCase().replace(/[^a-z0-9_-]/g, "_");

  return (
    <div className="space-y-12 pb-12">
      {/* Seção 1: Hero Especializado do Tema */}
      <PrevidenciaHeroSection
        ano={selectedYear}
        isCurrentYear={isCurrentYear}
        totalEmpenhado={previdencia.totalEmpenhado}
        totalLiquidado={previdencia.totalLiquidado}
        totalPago={previdencia.totalPago}
        taxaExecucao={previdencia.taxaExecucao}
        totalAporteAtuarial={previdencia.totalAporteAtuarial}
        totalDividaResgatada={previdencia.totalDividaResgatada}
        previdenciaSigla={previdenciaSigla}
        previdenciaNome={previdenciaNome}
        dataExtracao={
          viewModel.portalConfig?.dataExtracaoDate ??
          viewModel.portalConfig?.dataExtracao
        }
      />

      {previdencia.entidades.length > 0 && (
        <section>
          <PrevidenciaEntidadesDonut
            data={previdencia.entidades}
            ano={selectedYear}
            previdenciaSigla={previdenciaSigla}
          />
        </section>
      )}

      {/* Seção de Disponibilidade em Caixa e Aplicações do RPPS (SICONFI / STN) */}
      <PrevidenciaSaldoCaixaCard
        posicaoFinanceira={viewModel.posicaoFinanceira}
        ano={selectedYear}
        isCurrentYear={isCurrentYear}
        portalSlug={portalSlug}
        previdenciaSigla={previdenciaSigla}
      />

      {/* Seção: Trajetória do Patrimônio Financeiro da Previdência */}
      {viewModel.patrimonioHistoricoResumo && (
        <PrevidenciaPatrimonioHistoricoSection
          resumo={viewModel.patrimonioHistoricoResumo}
          selectedYear={selectedYear}
          previdenciaSigla={previdenciaSigla}
        />
      )}

      {/* Seção: Acordos de Parcelamento e Dívidas Previdenciárias (CADPREV / Ministério da Previdência) */}
      <PrevidenciaActuarialRiskSection
        ano={selectedYear}
        trend={previdencia.actuarialTrend}
        cadprev={previdencia.cadprevParcelamentos}
        previdenciaSigla={previdenciaSigla}
      />

      {/* Seção 5: Composição Contábil dos Repasses (Gráfico Barras + Tabela Paginada) */}
      {previdencia.natureza.length > 0 && (
        <section className="space-y-6">
          <SectionHeader
            title={`Para onde foi o dinheiro repassado à previdência em ${selectedYear}?`}
            description="Detalhamento das obrigações por elemento de despesa (Contribuições patronais ordinárias, aportes de equilíbrio atuarial, amortização de dívidas e previdência)"
          />

          {naturezaChartData.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4>
                  Distribuição por Destino Contábil e Regime ({selectedYear})
                </h4>
                <span className="caption">
                  Total repassado: {fmtCurrency(previdencia.totalPago)}
                </span>
              </div>
              <BarChartH data={naturezaChartData} />
            </div>
          )}

          <div className="space-y-3">
            <h4>Detalhamento de Lançamentos Contábeis (Paginado)</h4>
            <DenseTable
              data={previdencia.natureza.map((item) => ({
                ...item,
                descricao: `${item.elemento} - ${item.descricao}`,
              }))}
              columns={naturezaCols}
              searchableKeys={["descricao", "elemento", "destino"]}
              pageSize={10}
              sortable
              exportFilename={`lancamentos_contabeis_${safeSigla}_${selectedYear}.csv`}
            />
          </div>
        </section>
      )}
    </div>
  );
}
