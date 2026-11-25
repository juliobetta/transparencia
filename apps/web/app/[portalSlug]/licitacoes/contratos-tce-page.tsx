import { ContratosTceSection } from "@/components/contratos-tce-section";
import { LicitacoesPncpSection } from "@/components/licitacoes-pncp-section";
import { LicitacoesTempoNaPagina } from "@/components/licitacoes-tempo-na-pagina";
import { PageEyebrow } from "@/components/page-eyebrow";
import type { ContratosTceViewModel } from "./view-model-tce";

export interface ContratosTcePageProps {
  viewModel: ContratosTceViewModel;
}

/** `/licitacoes` de cidade sem provedor municipal: contratos e licitações das fontes oficiais, sem os marts municipais. */
export function ContratosTcePage({ viewModel }: ContratosTcePageProps) {
  return (
    <div className="space-y-8 pb-10">
      <LicitacoesTempoNaPagina />
      <div className="space-y-2">
        <PageEyebrow>
          Administrativo · Exercício {viewModel.selectedYear}
        </PageEyebrow>
        <h1>Licitações e Contratos</h1>
        <p>
          Esta cidade ainda não tem o portal da Prefeitura neste site. Os dados
          abaixo vêm do Tribunal de Contas do Estado e do portal nacional de
          compras públicas, em listas separadas.
        </p>
      </div>
      <ContratosTceSection viewModel={viewModel} />
      <LicitacoesPncpSection
        pncp={viewModel.pncp}
        compras={viewModel.comprasPncp}
        semCompras={viewModel.semComprasPncp}
        selectedYear={viewModel.selectedYear}
        portalSlug={viewModel.portalSlug}
        ultimoAnoComCompras={viewModel.ultimoAnoComComprasPncp}
      />
    </div>
  );
}
