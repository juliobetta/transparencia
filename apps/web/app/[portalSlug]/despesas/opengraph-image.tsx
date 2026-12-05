import {
  getAnaliseDespesasMetrics,
  getEntidades,
  getOpacidadeContabilMetrics,
  getPortalConfig,
  getRadarGastosSensiveisMetrics,
} from "@transparencia/db";
import { fmtCompact, fmtPercent } from "@transparencia/ui";
import { ImageResponse } from "next/og";
import {
  OGCardTemplate,
  type OGMetricItem,
} from "@/components/og/og-card-template";
import { createCachedDataLoader } from "@/lib/cache";
import { getPostHogServer } from "@/posthog-server";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function fetchOgDespesasData(portalSlug: string, currentYear: number) {
  const portalConfig = await getPortalConfig(portalSlug);
  const entidades = await getEntidades(portalSlug);
  const empresaIds = entidades.map((e) => e.id).filter(Boolean);
  const analiseDespesas =
    empresaIds.length > 0
      ? await getAnaliseDespesasMetrics(portalSlug, currentYear, empresaIds)
      : [];
  const opacidade = await getOpacidadeContabilMetrics(portalSlug, currentYear);
  const radarSensiveis =
    empresaIds.length > 0
      ? await getRadarGastosSensiveisMetrics(
          portalSlug,
          currentYear,
          empresaIds,
        )
      : null;
  return { portalConfig, analiseDespesas, opacidade, radarSensiveis };
}

const loadOgDespesasData = createCachedDataLoader(
  fetchOgDespesasData,
  "og-despesas",
);

export default async function Image({
  params,
}: {
  params: Promise<{ portalSlug: string }>;
}) {
  const { portalSlug } = await params;
  const currentYear = new Date().getFullYear();

  try {
    const { portalConfig, analiseDespesas, opacidade, radarSensiveis } =
      await loadOgDespesasData(portalSlug, currentYear);

    const portalDisplayName =
      portalConfig?.displayName?.trim() || "Prefeitura Municipal";
    const portalUf = portalConfig?.uf;

    const totalPago = analiseDespesas.reduce(
      (acc, item) => acc + item.totalPago,
      0,
    );
    const totalEmpenhado = analiseDespesas.reduce(
      (acc, item) => acc + item.totalEmpenhado,
      0,
    );
    const taxaPagamento =
      totalEmpenhado > 0 ? (totalPago / totalEmpenhado) * 100 : 0;

    const percentualOpacidade =
      opacidade?.exercicioAtual?.taxaValorOpacidadePct ?? 0;
    const valorOutrosServicos = opacidade?.exercicioAtual?.pagoResidual99 ?? 0;

    const itemCombustivel = radarSensiveis?.itens.find(
      (item) => item.categoria === "combustivel_frota",
    );
    const valorCombustivel = itemCombustivel?.valorPagoAnoAtual ?? 0;

    const metrics: OGMetricItem[] = [
      {
        label: "Total Pago",
        value: fmtCompact(totalPago),
        detail: `${fmtPercent(taxaPagamento)} de execução`,
        variant: "default",
      },
      {
        label: "Opacidade .99",
        value: fmtPercent(percentualOpacidade),
        detail: `${fmtCompact(valorOutrosServicos)} em Outros Serviços`,
        variant: (() => {
          if (percentualOpacidade < 10) return "success";
          if (percentualOpacidade < 20) return "warning";
          return "danger";
        })(),
      },
      {
        label: "Combustíveis & Frotas",
        value: fmtCompact(valorCombustivel),
        detail: "Radar de Gastos Sensíveis",
        variant: "warning",
      },
      {
        label: "Total Empenhado",
        value: fmtCompact(totalEmpenhado),
        detail: "Compromissos do Exercício",
        variant: "default",
      },
    ];

    return new ImageResponse(
      <OGCardTemplate
        portalDisplayName={portalDisplayName}
        portalUf={portalUf}
        pageTitle="Despesas & Controle de Gastos"
        subtitle={`Exercício ${currentYear} • Acompanhamento de Despesas e Contas Sensíveis`}
        badgeText="Radar de Despesas"
        metrics={metrics}
        lastExtractionDate={portalConfig?.dataExtracao}
        brasaoAsset={portalConfig?.brasaoAsset}
      />,
      { ...size },
    );
  } catch (_error) {
    const posthog = getPostHogServer();
    if (posthog) {
      posthog.captureException(_error as Error, {
        properties: {
          portalSlug,
          route: "og:despesas",
        },
      });
    }

    return new ImageResponse(
      <OGCardTemplate
        portalDisplayName="Portal de Transparência"
        pageTitle="Despesas & Controle de Gastos"
        subtitle={`Exercício ${currentYear}`}
        metrics={[
          {
            label: "Painel de Despesas",
            value: "Disponível",
            detail: "Acesse para consultar despesas detalhadas",
            variant: "default",
          },
        ]}
      />,
      { ...size },
    );
  }
}
