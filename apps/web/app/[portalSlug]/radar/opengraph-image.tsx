import {
  getPortalConfig,
  getRadarCivicoAlertas,
  portalSemProvedorMunicipal,
} from "@transparencia/db";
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

async function fetchOgRadarData(portalSlug: string) {
  const portalConfig = await getPortalConfig(portalSlug);
  // Cidade sem portal municipal não mostra contagem do Radar (mesma regra do menu).
  const semContagem =
    portalConfig !== null && portalSemProvedorMunicipal(portalConfig);
  const alertas = semContagem ? [] : await getRadarCivicoAlertas(portalSlug);
  return { portalConfig, alertas };
}

const loadOgRadarData = createCachedDataLoader(fetchOgRadarData, "og-radar");

export default async function Image({
  params,
}: {
  params: Promise<{ portalSlug: string }>;
}) {
  const { portalSlug } = await params;

  try {
    const { portalConfig, alertas } = await loadOgRadarData(portalSlug);

    const portalDisplayName =
      portalConfig?.displayName?.trim() || "Prefeitura Municipal";
    const portalUf = portalConfig?.uf;

    const totalAlertas = alertas.length;
    const criticosCount = alertas.filter(
      (a) => a.grauSeveridade === "critico",
    ).length;
    const altosCount = alertas.filter(
      (a) => a.grauSeveridade === "alto",
    ).length;
    const anosCount = new Set(alertas.map((a) => a.ano)).size;

    const metrics: OGMetricItem[] = [
      {
        label: "Total de Alertas",
        value: String(totalAlertas),
        detail: "Histórico consolidado",
        variant: totalAlertas > 0 ? "warning" : "success",
      },
      {
        label: "Alertas Críticos",
        value: String(criticosCount),
        detail: "Prioridade máxima",
        variant: criticosCount > 0 ? "danger" : "default",
      },
      {
        label: "Alertas de Atenção",
        value: String(altosCount),
        detail: "Desvios relevantes",
        variant: "default",
      },
      {
        label: "Exercícios com Alertas",
        value: String(anosCount),
        detail: "Anos com ocorrências",
        variant: "default",
      },
    ];

    const badgeText = criticosCount > 0 ? "🚨 Alerta Crítico" : "Radar Cívico";
    const subtitle = (() => {
      if (criticosCount > 0) {
        return `${criticosCount} anomalia(s) de severidade crítica identificada(s) nas contas municipais`;
      }
      return "Histórico Consolidado de Controle Social e Alertas Fiscais";
    })();

    return new ImageResponse(
      <OGCardTemplate
        portalDisplayName={portalDisplayName}
        portalUf={portalUf}
        pageTitle="Radar Cívico Municipal"
        subtitle={subtitle}
        badgeText={badgeText}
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
          page: "radar-og-image",
        },
      });
    }

    return new ImageResponse(
      <OGCardTemplate
        portalDisplayName="Portal da Transparência"
        pageTitle="Radar Cívico Municipal"
        subtitle="Histórico de Alertas e Controle Social"
        badgeText="Radar Cívico"
        metrics={[
          {
            label: "Radar Cívico",
            value: "Ativo",
            detail: "Histórico consolidado",
            variant: "default",
          },
        ]}
      />,
      { ...size },
    );
  }
}
