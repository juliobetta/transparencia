import {
  getEntidades,
  getFolhaVsServicosMetrics,
  getPercentualChefiasEfetivasMetrics,
  getPortalConfig,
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

async function fetchOgPessoalData(portalSlug: string, currentYear: number) {
  const portalConfig = await getPortalConfig(portalSlug);
  const entidades = await getEntidades(portalSlug);
  const empresaIds = entidades.map((e) => e.id).filter(Boolean);
  const folhaMetrics =
    empresaIds.length > 0
      ? await getFolhaVsServicosMetrics({
          years: [currentYear],
          empresaIds,
          portalSlug,
        })
      : [];
  const percentualChefiasEfetivas =
    empresaIds.length > 0
      ? await getPercentualChefiasEfetivasMetrics(
          portalSlug,
          currentYear,
          empresaIds,
        )
      : null;
  return {
    portalConfig,
    folhaMetrics,
    percentualChefiasEfetivas,
  };
}

const loadOgPessoalData = createCachedDataLoader(
  fetchOgPessoalData,
  "og-pessoal",
);

export default async function Image({
  params,
}: {
  params: Promise<{ portalSlug: string }>;
}) {
  const { portalSlug } = await params;
  const currentYear = new Date().getFullYear();

  try {
    const { portalConfig, folhaMetrics, percentualChefiasEfetivas } =
      await loadOgPessoalData(portalSlug, currentYear);

    const portalDisplayName =
      portalConfig?.displayName?.trim() || "Prefeitura Municipal";
    const portalUf = portalConfig?.uf;

    const folhaData = folhaMetrics[0];
    const totalFolha = folhaData?.totalFolha ?? 0;
    const totalPago = folhaData?.totalPago ?? 0;
    const rgfPessoal = folhaData?.rgf ?? null;
    const percentualFolha =
      rgfPessoal?.percentualDespesaPessoal ?? folhaData?.percentualFolha ?? 0;
    const percentualEfetivos = percentualChefiasEfetivas ?? 0;

    const metrics: OGMetricItem[] = [
      {
        label: "Total da Folha",
        value: fmtCompact(totalFolha),
        detail: "Gastos com Pessoal",
        variant: "default",
      },
      {
        label: "Limite LRF Pessoal",
        value: fmtPercent(percentualFolha),
        // Só o número oficial do RGF recebe veredito; a estimativa do portal fica neutra.
        detail: rgfPessoal
          ? (() => {
              if (!rgfPessoal.statusLrf) return "Número oficial do RGF";
              if (rgfPessoal.statusLrf === "normal")
                return "Dentro dos limites da lei";
              return "Alerta de Limite LRF";
            })()
          : "Estimativa do portal",
        variant: (() => {
          if (!rgfPessoal?.statusLrf) return "default";
          if (rgfPessoal.statusLrf === "normal") return "success";
          if (rgfPessoal.statusLrf === "excedido") return "danger";
          return "warning";
        })(),
      },
      {
        label: "Total Pago",
        value: fmtCompact(totalPago),
        detail: "Execução Financeira",
        variant: "default",
      },
      {
        label: "Chefias Efetivas",
        value: fmtPercent(percentualEfetivos),
        detail: "Servidores Concursados",
        variant: "success",
      },
    ];

    return new ImageResponse(
      <OGCardTemplate
        portalDisplayName={portalDisplayName}
        portalUf={portalUf}
        pageTitle="Quadro de Pessoal & Folha de Pagamento"
        subtitle={`Exercício ${currentYear} • Servidores Públicos e Limite da LRF`}
        badgeText="Gestão de Pessoal"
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
          route: "og:pessoal",
        },
      });
    }

    return new ImageResponse(
      <OGCardTemplate
        portalDisplayName="Portal de Transparência"
        pageTitle="Quadro de Pessoal & Folha de Pagamento"
        subtitle={`Exercício ${currentYear}`}
        metrics={[
          {
            label: "Painel de Pessoal",
            value: "Disponível",
            detail: "Acesse para consultar servidores e cargos",
            variant: "default",
          },
        ]}
      />,
      { ...size },
    );
  }
}
