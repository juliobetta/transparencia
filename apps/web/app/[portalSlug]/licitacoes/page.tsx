import { getPortalConfig } from "@transparencia/db";
import {
  AlertBox,
  fmtCompact,
  fmtCurrency,
  fmtNumber,
  fmtPercent,
  Indicator,
  IndicatorPanel,
} from "@transparencia/ui";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { ContratosServicosVigentesSection } from "@/components/contratos-servicos-vigentes-section";
import { DetalhesRecolhiveis } from "@/components/detalhes-recolhiveis";
import { HeroDoisValores } from "@/components/hero-dois-valores";
import { LicitacoesEmAndamentoSection } from "@/components/licitacoes-em-andamento-section";
import { LicitacoesSearchBar } from "@/components/licitacoes-search-bar";
import { LicitacoesTable } from "@/components/licitacoes-table";
import { LicitacoesTempoNaPagina } from "@/components/licitacoes-tempo-na-pagina";
import { PageEyebrow } from "@/components/page-eyebrow";
import {
  cidadeSemProvedorMunicipal,
  SecaoIndisponivel,
} from "@/components/secao-indisponivel";
import { TotaisDosEmpenhosPanel } from "@/components/totais-dos-empenhos-panel";
import { urlLegislacao } from "@/lib/constants/legislacao";
import { createPortalMetadata } from "@/lib/metadata";
import { ContratosTcePage } from "./contratos-tce-page";
import { loadLicitacoesData } from "./loader";
import { loadContratosTceData } from "./loader-tce";
import { buildLicitacoesViewModel } from "./view-model";
import { buildContratosTceViewModel } from "./view-model-tce";

export const dynamic = "force-dynamic";

interface LicitacoesPageProps {
  params: Promise<{ portalSlug: string }>;
  searchParams: Promise<{
    ano?: string;
    entidades?: string;
    q?: string | string[];
  }>;
}

export async function generateMetadata({
  params,
}: LicitacoesPageProps): Promise<Metadata> {
  const { portalSlug } = await params;
  return createPortalMetadata("Licitações", portalSlug, {
    description:
      "Consulta e transparência dos processos licitatórios, contratos públicos e modalidades de contratação municipal.",
    path: "/licitacoes",
    keywords: [
      "licitações municipais",
      "contratos públicos",
      "pregão eletrônico",
      "concorrência",
      "dispensa de licitação",
      "inexigibilidade",
      "compras públicas",
    ],
  });
}

export default async function LicitacoesPage({
  params,
  searchParams,
}: LicitacoesPageProps) {
  const { portalSlug } = await params;
  const resolvedSearchParams = await searchParams;
  if (await cidadeSemProvedorMunicipal(portalSlug)) {
    const dadosTce = await loadContratosTceData(
      portalSlug,
      resolvedSearchParams,
    );
    // Falha da consulta do Tribunal de Contas: página neutra, sem 404.
    if (!dadosTce.tce) {
      return (
        <SecaoIndisponivel
          portalSlug={portalSlug}
          titulo="Licitações e contratos"
        />
      );
    }
    return (
      <ContratosTcePage
        viewModel={buildContratosTceViewModel({
          ...dadosTce,
          tce: dadosTce.tce,
        })}
      />
    );
  }
  const rawData = await loadLicitacoesData(portalSlug, resolvedSearchParams);
  const portalConfig = await getPortalConfig(portalSlug);
  const termoBruto = Array.isArray(resolvedSearchParams.q)
    ? resolvedSearchParams.q[0]
    : resolvedSearchParams.q;
  const termoInicial = termoBruto?.trim().slice(0, 100) || undefined;
  const viewModel = buildLicitacoesViewModel(rawData);

  const {
    selectedYear,
    isCurrentYear,
    partialPeriod,
    gaps,
    adesao,
    adesaoExterna,
    acimaLimiteGaps,
    limiteDispensaComprasServicos,
    fracionamentoVendorsMap,
    numCasosFracionamento,
    contratosServicosVigentes,
    licitacoesEmAndamento,
    licitacoesDerivadasDosEmpenhos,
    itensByLicitacao,
    alertaDispensa,
    taxaContratacaoDireta,
    hasAnomaliaDispensa,
    isFilteredByEntidade,
    quantidadeLicitacoesAtivas,
    quantidadeContratosVigentes,
    totalEmpenhadoContratosVigentes,
  } = viewModel;

  return (
    <div className="space-y-8 pb-10">
      <LicitacoesTempoNaPagina />
      {/* Header & Subtitle */}
      <div className="space-y-2">
        <PageEyebrow>
          Administrativo · Exercício {selectedYear}
          {isCurrentYear && partialPeriod ? ` (parcial, ${partialPeriod})` : ""}
        </PageEyebrow>
        <h1>Licitações e Contratos</h1>
        <p className="text-mute2 max-w-4xl text-xs leading-relaxed sm:text-sm">
          Contratos sem licitação são comuns e frequentemente legais — dispensas
          de baixo valor e inexigibilidades são permitidas por lei. O ponto de
          atenção são os contratos{" "}
          <strong className="text-ink font-semibold">
            acima de {fmtCurrency(limiteDispensaComprasServicos)} sem licitação
          </strong>
          , que exigem justificativa formal.
        </p>
      </div>

      <LicitacoesSearchBar
        portalSlug={portalSlug}
        ano={selectedYear}
        termoInicial={termoInicial}
      />

      <section className="space-y-6" data-testid="licitacoes-destaque">
        <HeroDoisValores
          primeiro={{
            testId: "licitacoes-destaque-ativas",
            pergunta: isCurrentYear
              ? "Quantas licitações estão ativas agora?"
              : `Quantas licitações estiveram ativas em ${selectedYear}?`,
            valor: fmtNumber(quantidadeLicitacoesAtivas),
            legenda: (() => {
              if (quantidadeLicitacoesAtivas > 0)
                return "licitações ativas, abertas ou em andamento";
              return isCurrentYear
                ? "nenhuma licitação ativa no momento"
                : `nenhuma licitação ativa em ${selectedYear}`;
            })(),
          }}
          segundo={{
            testId: "licitacoes-destaque-empenhado",
            pergunta: `${
              isCurrentYear ? "Quanto já foi reservado" : "Quanto foi reservado"
            } para pagar contratos vigentes em ${selectedYear}?`,
            valor:
              quantidadeContratosVigentes > 0
                ? fmtCompact(totalEmpenhadoContratosVigentes)
                : undefined,
            legenda:
              quantidadeContratosVigentes > 0
                ? `reservado (empenhado) em contratos vigentes em ${selectedYear}`
                : `sem contratos vigentes em ${selectedYear}`,
          }}
        />

        <IndicatorPanel>
          <Indicator
            label="Taxa de Contratação Direta"
            value={fmtPercent(taxaContratacaoDireta)}
          />
          <Indicator
            label="Acima do limite s/ licitação"
            value={acimaLimiteGaps.length}
            tone={acimaLimiteGaps.length > 0 ? "warn" : "default"}
          />
          <Indicator label="Sem processo licitatório" value={gaps.length} />
          <Indicator
            label="Adesões de ata (carona)"
            value={adesao.quantidade}
          />
          <Indicator
            label="Empenhos via ata externa"
            value={adesaoExterna.quantidade}
          />
        </IndicatorPanel>
      </section>

      {hasAnomaliaDispensa && (
        <div className="space-y-3">
          <AlertBox type="info" title="Muitas compras sem concorrência">
            {isFilteredByEntidade
              ? `Nas entidades selecionadas em ${selectedYear}, boa parte do valor das compras foi contratada diretamente, sem licitação aberta.`
              : `Em ${selectedYear}, uma parte grande das compras da prefeitura foi feita diretamente, sem licitação aberta. Isso é permitido em alguns casos, mas pede conferência.`}
          </AlertBox>
          <details className="group">
            <summary className="text-ink flex cursor-pointer items-center gap-2 text-sm font-semibold select-none">
              <ChevronDown
                aria-hidden="true"
                className="text-mute2 h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
              />
              <span>Ver detalhes</span>
            </summary>
            <div className="text-ink mt-3 space-y-2 text-sm leading-relaxed">
              <p>
                {isFilteredByEntidade
                  ? `Nas entidades selecionadas, ${fmtPercent(taxaContratacaoDireta)} do valor apurado foi contratado por dispensa, inexigibilidade ou adesão a ata`
                  : `Contratações diretas somam ${fmtPercent(taxaContratacaoDireta)} do valor apurado em ${selectedYear}${
                      alertaDispensa?.valorObservado != null
                        ? ` e ${fmtPercent(alertaDispensa.valorObservado)} dos processos`
                        : ""
                    }, por dispensa, inexigibilidade ou adesão a ata`}
                {alertaDispensa?.valorEsperado != null
                  ? ` (média histórica de referência: ${fmtPercent(alertaDispensa.valorEsperado)})`
                  : ""}
                .
              </p>
              <p>
                Compras sem concorrência aberta exigem justificativa formal,
                conforme a Lei Federal nº 14.133/2021:{" "}
                <a
                  href={urlLegislacao("lei14133", "art74")}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Art. 74 da Lei Federal nº 14.133/2021 (Inexigibilidade)"
                  className="text-brand-text hover:text-ink inline-flex items-center gap-0.5 font-medium underline underline-offset-2"
                >
                  Art. 74 (Inexigibilidade)
                  <ExternalLink
                    className="ml-0.5 inline h-3 w-3"
                    aria-hidden="true"
                  />
                </a>
                {", "}
                <a
                  href={urlLegislacao("lei14133", "art75")}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Art. 75 da Lei Federal nº 14.133/2021 (Dispensa)"
                  className="text-brand-text hover:text-ink inline-flex items-center gap-0.5 font-medium underline underline-offset-2"
                >
                  Art. 75 (Dispensa)
                  <ExternalLink
                    className="ml-0.5 inline h-3 w-3"
                    aria-hidden="true"
                  />
                </a>
                {" e "}
                <a
                  href={urlLegislacao("lei14133", "art86")}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Art. 86 da Lei Federal nº 14.133/2021 (Adesão a Ata)"
                  className="text-brand-text hover:text-ink inline-flex items-center gap-0.5 font-medium underline underline-offset-2"
                >
                  Art. 86 (Adesão a Ata)
                  <ExternalLink
                    className="ml-0.5 inline h-3 w-3"
                    aria-hidden="true"
                  />
                </a>
                .
              </p>
            </div>
          </details>
        </div>
      )}

      {/* Warning Alert Banner - Fracionamento */}
      {numCasosFracionamento > 0 && (
        <div className="bg-warn-fill/10 text-ink flex items-start gap-3 rounded-md p-4 text-xs sm:text-sm">
          <span className="mt-0.5 shrink-0 text-base">⚠️</span>
          <div>
            <span className="text-warn-text font-bold">
              {numCasosFracionamento}{" "}
              {numCasosFracionamento === 1 ? "caso" : "casos"} de possível
              fracionamento.
            </span>{" "}
            Fornecedores com 3+ contratos próximos ao limite de dispensa no
            mesmo órgão, sugerindo divisão artificial de compras para evitar
            licitação.
          </div>
        </div>
      )}

      {/* Section: Licitações Abertas e em Andamento */}
      <LicitacoesEmAndamentoSection
        licitacoes={licitacoesEmAndamento}
        itensByLicitacao={itensByLicitacao}
        portalSlug={portalSlug}
        ano={selectedYear}
        municipio={
          portalConfig
            ? {
                nome: portalConfig.displayName,
                uf: portalConfig.uf,
                codIbge: portalConfig.codIbge,
              }
            : undefined
        }
      />

      {/* Section: Contratos de Serviços Vigentes */}
      <ContratosServicosVigentesSection
        contratos={contratosServicosVigentes}
        portalSlug={portalSlug}
        ano={selectedYear}
      />

      {/* Section 2: Contratos acima do limite, sem licitação */}
      {acimaLimiteGaps.length > 0 && (
        <section className="space-y-4">
          <div className="border-ink border-t-2 pt-8">
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
              <h2>Contratos acima do limite, sem licitação</h2>
              <span className="text-mute3 text-xs font-medium">
                {acimaLimiteGaps.length} contratos · exige justificativa formal
              </span>
            </div>

            <p className="text-mute2 mb-4 text-xs leading-relaxed sm:text-sm">
              Cada linha merece análise da justificativa oficial. Quando o mesmo
              fornecedor aparece várias vezes com valores próximos ao teto de{" "}
              {fmtCurrency(limiteDispensaComprasServicos)}, pode indicar{" "}
              <strong className="text-ink font-semibold">fracionamento</strong>.
            </p>
          </div>

          <LicitacoesTable
            data={acimaLimiteGaps}
            fracionamentoVendors={fracionamentoVendorsMap}
          />
        </section>
      )}

      {/* Section 3 (especialista): processos que só aparecem nos empenhos */}
      {licitacoesDerivadasDosEmpenhos.length > 0 && (
        <section
          className="space-y-4"
          aria-labelledby="compras-so-nos-empenhos-heading"
        >
          <div className="border-ink border-t-2 pt-8">
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
              <h2 id="compras-so-nos-empenhos-heading">
                Compras que só aparecem nos empenhos
              </h2>
              <span className="text-mute3 text-xs font-medium">
                {licitacoesDerivadasDosEmpenhos.length} processos
              </span>
            </div>
            <p className="text-mute2 text-xs leading-relaxed sm:text-sm">
              A Prefeitura pagou compras de processos que não estão na lista de
              licitações publicada. Montamos a ficha de cada um a partir dos
              empenhos. Pode ser só uma falha de publicação; vale consultar o
              processo.
            </p>
          </div>
          <TotaisDosEmpenhosPanel licitacoes={licitacoesDerivadasDosEmpenhos} />
          <DetalhesRecolhiveis>
            <LicitacoesEmAndamentoSection
              licitacoes={licitacoesDerivadasDosEmpenhos}
              portalSlug={portalSlug}
              ano={selectedYear}
              sectionId="compras-so-nos-empenhos"
              observarUrl={false}
              hideHeader
              municipio={
                portalConfig
                  ? {
                      nome: portalConfig.displayName,
                      uf: portalConfig.uf,
                      codIbge: portalConfig.codIbge,
                    }
                  : undefined
              }
            />
          </DetalhesRecolhiveis>
        </section>
      )}
    </div>
  );
}
