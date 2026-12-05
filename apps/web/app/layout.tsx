import {
  getAllPortais,
  getEntidades,
  getRadarAnomaliasCountByYear,
  portalSemProvedorMunicipal,
} from "@transparencia/db";
import type { MultiSelectOption, PortalOption } from "@transparencia/ui";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";
import { GlobalFooter } from "@/components/global-footer";
import {
  generateDataCatalogSchema,
  generateGovernmentOrganizationSchema,
  JsonLd,
} from "@/components/json-ld";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { MobileNavProvider } from "@/components/mobile-nav-context";
import { NewsletterFeedbackBanner } from "@/components/newsletter-feedback-banner";
import { ProgressProvider } from "@/components/progress-provider";
import { PushNotificationPrompt } from "@/components/push-notification-prompt";
import { PwaInstaller } from "@/components/pwa-installer";
import { env } from "@/env";
import { loadEntidadesByPortal } from "@/lib/entidades-by-portal";
import { formatBaseUrl } from "@/lib/metadata";
import { buildRadarAlertsByPortal } from "@/lib/radar-alerts-by-portal";
import { scriptAntiFlashTema } from "@/lib/tema-script";
import { getPostHogServer } from "@/posthog-server";
import { ExtractionNotificationBanner } from "../components/extraction-notification-banner";
import { SidebarWrapper } from "./components/sidebar-wrapper";
import "./globals.css";

import { version } from "../package.json";

const defaultBaseUrl = formatBaseUrl(env.NEXT_PUBLIC_APP_URL);

// Caches do cadastro. Cache key versionada: bust automático a cada novo deploy.
// revalidate: 86400 (24h) como safety net para reextrações sem redeploy.
const getCachedEntidadesByPortal = unstable_cache(
  (slug: string) => getEntidades(slug),
  [`entidades-by-portal-v${version}`],
  { revalidate: 86400, tags: ["entidades", "portal-data"] },
);

const getCachedAllPortais = unstable_cache(
  () => getAllPortais(),
  [`all-portais-v${version}`],
  { revalidate: 86400, tags: ["all-portais", "portal-data"] },
);

const getCachedRadarAlertsCountByYear = unstable_cache(
  async (slug: string) => {
    try {
      return await getRadarAnomaliasCountByYear({ portalSlug: slug });
    } catch {
      return {};
    }
  },
  [`radar-alerts-count-by-year-v${version}`],
  { revalidate: 3600, tags: ["radar-alerts", "portal-data"] },
);

export const metadata: Metadata = {
  metadataBase: new URL(defaultBaseUrl),
  title: {
    default: "MaisTransparencia",
    template: "MaisTransparencia - %s",
  },
  description:
    "Portal de Transparência Pública Municipal - Consulta de despesas, receitas, orçamentos, licitações, pessoal e previdência pública.",
  keywords: [
    "transparência pública",
    "portal de transparência",
    "contas públicas",
    "gestão fiscal",
    "município",
  ],
  authors: [{ name: "MaisTransparencia" }],
  creator: "MaisTransparencia",
  publisher: "MaisTransparencia",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "MaisTransparencia",
    description:
      "Portal de Transparência Pública Municipal - Consulta de despesas, receitas, orçamentos, licitações, pessoal e previdência pública.",
    url: defaultBaseUrl,
    siteName: "MaisTransparencia",
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "MaisTransparencia",
    description:
      "Portal de Transparência Pública Municipal - Consulta de despesas, receitas, orçamentos, licitações, pessoal e previdência pública.",
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/favicon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ibm-plex",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-ibm-plex-mono",
});

const sourceSerif4 = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-source-serif",
});

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const portais = await getCachedAllPortais();

  const portalSlugs = portais.map((p) => p.portalSlug);

  const [radarAlertsList, entidadesByPortal] = await Promise.all([
    Promise.all(
      portalSlugs.map((slug) => getCachedRadarAlertsCountByYear(slug)),
    ),
    loadEntidadesByPortal<MultiSelectOption>(
      portalSlugs,
      getCachedEntidadesByPortal,
      (slug, error) => {
        // biome-ignore lint/suspicious/noConsole: falha do seletor de entidades não derruba o layout raiz; as páginas propagam
        console.error(
          `[layout] entidades do portal ${slug} indisponíveis`,
          error,
        );
        getPostHogServer()?.captureException(error as Error, {
          properties: {
            portalSlug: slug,
            route: "layout:entidades",
          },
        });
      },
    ),
  ]);

  const radarAlertsByPortal = buildRadarAlertsByPortal(
    portais,
    radarAlertsList,
  );

  const portalOptions: PortalOption[] = portais.map((p) => ({
    portalSlug: p.portalSlug,
    displayName: p.displayName,
    slugsLegados: p.slugsLegados,
    uf: p.uf,
    regiao: p.regiao,
    portalUrl: p.portalUrl,
    anoInicial: p.anoInicial,
    dataExtracao: p.dataExtracao,
    previdencia: p.previdencia,
    semProvedorMunicipal: portalSemProvedorMunicipal(p),
  }));

  // O layout raiz não tem município ativo: o schema fica genérico e cada página de portal complementa.
  const governmentOrganizationSchema = generateGovernmentOrganizationSchema({});

  const dataCatalogSchema = generateDataCatalogSchema({});

  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${ibmPlexSans.variable} ${ibmPlexMono.variable} ${sourceSerif4.variable}`}
    >
      <head>
        {/* Inline e síncrono: next/script beforeInteractive só executa depois do bootstrap do Next, o que causa flash do tema claro. */}
        {/* React 19 avisa de <script> renderizado no cliente: o HTML do servidor já traz o script, então o cliente não o renderiza de novo. */}
        {typeof window === "undefined" ? (
          <script
            suppressHydrationWarning
            // biome-ignore lint/security/noDangerouslySetInnerHtml: script estático anti-flash do tema
            dangerouslySetInnerHTML={{ __html: scriptAntiFlashTema }}
          />
        ) : null}
        <JsonLd schema={governmentOrganizationSchema} />
        <JsonLd schema={dataCatalogSchema} />
      </head>
      <body className="bg-page text-ink flex min-h-screen flex-col font-sans antialiased md:flex-row">
        <ProgressProvider>
          <NuqsAdapter>
            <MobileNavProvider>
              <div data-navegacao-cidade className="contents">
                <Suspense fallback={null}>
                  <SidebarWrapper
                    portais={portalOptions}
                    radarAlertsByPortal={radarAlertsByPortal}
                    entidadesByPortal={entidadesByPortal}
                  />
                </Suspense>
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <Suspense fallback={null}>
                  <NewsletterFeedbackBanner />
                </Suspense>
                <ExtractionNotificationBanner portais={portalOptions} />
                <main className="mx-auto w-full max-w-[1120px] flex-1 overflow-x-clip px-4 pt-4 pb-24 sm:px-6 md:px-10 md:py-8">
                  {children}
                </main>
                <GlobalFooter portais={portalOptions} />
              </div>
              <div data-navegacao-cidade className="contents">
                <Suspense fallback={null}>
                  <MobileBottomNav
                    portais={portalOptions}
                    radarAlertsByPortal={radarAlertsByPortal}
                  />
                </Suspense>
              </div>
            </MobileNavProvider>
          </NuqsAdapter>
          <PwaInstaller minPageViews={2} delayMs={25000} />
          <PushNotificationPrompt
            portais={portalOptions}
            minPageViews={2}
            delayMs={20000}
          />
          <Analytics />
          <SpeedInsights />
        </ProgressProvider>
      </body>
    </html>
  );
}
