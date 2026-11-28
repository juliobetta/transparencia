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
          Esta cidade ainda não tem o portal da Prefeitura neste site. As
          licitações vêm do portal nacional de compras públicas e os contratos
          do Tribunal de Contas do Estado, em listas separadas.
        </p>
      </div>
      <LicitacoesPncpSection
        pncp={viewModel.pncp}
        compras={viewModel.comprasPncp}
        semCompras={viewModel.semComprasPncp}
        selectedYear={viewModel.selectedYear}
        portalSlug={viewModel.portalSlug}
        ultimoAnoComCompras={viewModel.ultimoAnoComComprasPncp}
        filters={viewModel.filtrosPncp}
        options={viewModel.opcoesFiltroPncp}
        primeiroAno={viewModel.primeiroAnoPncp}
        compraEmDestaque={viewModel.compraEmDestaque}
        compraNaoEncontrada={viewModel.compraNaoEncontrada}
      />
      <ContratosTceSection viewModel={viewModel} />
    </div>
  );
}
