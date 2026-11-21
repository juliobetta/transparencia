"use client";

import {
  type Column,
  DenseTable,
  fmtCurrency,
  fmtDate,
  Indicator,
  IndicatorPanel,
  ModalDialog,
} from "@transparencia/ui";
import { useState } from "react";
import type { LicitacaoTceLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";
import { CelulaAbreDetalhes } from "./celula-abre-detalhes";

export interface LicitacoesTceTableProps {
  licitacoes: LicitacaoTceLinha[];
}

const SEM_VALOR = "—";
const ORCAMENTO_SIGILOSO = "Orçamento sigiloso";

/** Sigiloso e "sem valor informado" nunca mostram número; o valor também não entra na ordenação nem no CSV. */
const valorExibicao = (row: LicitacaoTceLinha): string => {
  if (row.orcamentoSigiloso) return ORCAMENTO_SIGILOSO;
  return row.valorEstimado === null
    ? SEM_VALOR
    : fmtCurrency(row.valorEstimado);
};

const criarColunas = (
  aoAbrirDetalhes: (row: LicitacaoTceLinha) => void,
): Column<LicitacaoTceLinha>[] => [
  {
    header: "Processo",
    accessorKey: "processoExibicao",
    sortable: true,
    className: "min-w-[140px]",
    renderCell: (row) => (
      <CelulaAbreDetalhes onClick={() => aoAbrirDetalhes(row)}>
        {row.processoExibicao}
      </CelulaAbreDetalhes>
    ),
  },
  {
    header: "Objeto",
    accessorKey: "objeto",
    sortable: true,
    className: "min-w-[220px] max-w-[360px]",
    renderCell: (row) => (
      <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
    ),
  },
  { header: "Modalidade", accessorKey: "modalidadeRotulo", sortable: true },
  {
    header: "Publicação",
    accessorKey: "dataPublicacao",
    sortable: true,
    className: "numeric whitespace-nowrap",
    renderCell: (row) =>
      row.dataPublicacao ? fmtDate(row.dataPublicacao) : SEM_VALOR,
  },
  {
    header: "Valor estimado",
    accessorKey: "valorEstimado",
    align: "right",
    sortable: true,
    renderCell: valorExibicao,
    exportValue: valorExibicao,
  },
];

/** Licitações declaradas ao Tribunal de Contas do Estado: busca, ordenação e CSV como nas demais listas. */
export function LicitacoesTceTable({ licitacoes }: LicitacoesTceTableProps) {
  const [selecionada, setSelecionada] = useState<LicitacaoTceLinha | null>(
    null,
  );
  const colunas = criarColunas(setSelecionada);

  return (
    <>
      <DenseTable
        data={licitacoes}
        columns={colunas}
        rowKey="idRegistro"
        searchPlaceholder="Buscar por processo, objeto ou modalidade..."
        searchableKeys={[
          "processoExibicao",
          "objeto",
          "modalidadeRotulo",
          "numeroEdital",
        ]}
        renderMobileRow={(row) => ({
          resumo: (
            <div>
              <strong>{row.processoExibicao}</strong>
              <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
              <span className="caption">{row.modalidadeRotulo}</span>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div>
            <p>{row.objeto ?? SEM_VALOR}</p>
            <AcaoVerDetalhes onClick={() => setSelecionada(row)} />
          </div>
        )}
        defaultSortKey="valorEstimado"
        defaultSortDir="desc"
        pageSize={10}
        sortable
        enableExportCsv
        hideCsvOnMobile
        exportFilename="licitacoes_declaradas.csv"
        recordLabel="licitações"
        emptyMessage="Nenhuma licitação encontrada."
      />
      <ModalDialog
        isOpen={selecionada !== null}
        onClose={() => setSelecionada(null)}
        title={`Detalhes da Licitação ${selecionada?.processoExibicao ?? ""}`}
        subtitle={selecionada?.modalidadeRotulo}
        maxWidth="2xl"
      >
        {selecionada && (
          <div>
            <IndicatorPanel>
              <Indicator
                label="Edital"
                value={selecionada.numeroEdital ?? SEM_VALOR}
              />
              <Indicator
                label="Valor estimado"
                value={valorExibicao(selecionada)}
              />
              <Indicator
                label="Publicação"
                value={
                  selecionada.dataPublicacao
                    ? fmtDate(selecionada.dataPublicacao)
                    : SEM_VALOR
                }
              />
              <Indicator
                label="Homologação"
                value={
                  selecionada.dataHomologacao
                    ? fmtDate(selecionada.dataHomologacao)
                    : SEM_VALOR
                }
              />
            </IndicatorPanel>
            <h3>Objeto</h3>
            <p>{selecionada.objeto ?? SEM_VALOR}</p>
            <p className="caption">
              Dado declarado pela Prefeitura ao Tribunal de Contas do Estado;
              este site não o conferiu.
            </p>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
