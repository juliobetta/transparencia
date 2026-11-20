import type { Metadata } from "next";
import { EmendasFederaisSection } from "@/components/emendas-federais-section";
import { PageEyebrow } from "@/components/page-eyebrow";
import {
  cidadeSemProvedorMunicipal,
  SecaoIndisponivel,
} from "@/components/secao-indisponivel";
import { createPortalMetadata } from "@/lib/metadata";
import { loadEmendasFederaisData } from "./loader";
import { buildEmendasFederaisViewModel } from "./view-model";

export const dynamic = "force-dynamic";

interface EmendasPageProps {
  params: Promise<{ portalSlug: string }>;
}

export async function generateMetadata({
  params,
}: EmendasPageProps): Promise<Metadata> {
  const { portalSlug } = await params;
  return createPortalMetadata("Emendas federais", portalSlug, {
    description:
      "Quanto dinheiro de emendas parlamentares federais chegou à cidade e para quem, segundo o Portal da Transparência da União.",
    path: "/emendas",
    keywords: ["emendas parlamentares", "emendas federais", "transferências"],
  });
}

/** Só existe para cidade sem provedor municipal: as demais veem as emendas em Receitas. */
export default async function EmendasPage({ params }: EmendasPageProps) {
  const { portalSlug } = await params;
  const titulo = "Emendas federais";
  if (!(await cidadeSemProvedorMunicipal(portalSlug))) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo={titulo} />;
  }
  const dados = await loadEmendasFederaisData(portalSlug);
  // Falha da consulta principal: página neutra, sem 404.
  if (!dados.emendas) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo={titulo} />;
  }
  const viewModel = buildEmendasFederaisViewModel({
    ...dados,
    emendas: dados.emendas,
  });
  return (
    <div className="space-y-8 pb-10">
      <div className="space-y-2">
        <PageEyebrow>Transferências da União</PageEyebrow>
        <h1>{titulo}</h1>
        <p>
          Esta cidade ainda não tem o portal da Prefeitura neste site. Os dados
          abaixo vêm do Portal da Transparência da União.
        </p>
      </div>
      <EmendasFederaisSection viewModel={viewModel} />
    </div>
  );
}
