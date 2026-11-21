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
import type { CompraPncpLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";
import { CelulaAbreDetalhes } from "./celula-abre-detalhes";

export interface ComprasPncpTableProps {
  compras: CompraPncpLinha[];
}

const SEM_VALOR = "—";

const moeda = (valor: number | null): string =>
  valor === null ? SEM_VALOR : fmtCurrency(valor);

const criarColunas = (
  aoAbrirDetalhes: (row: CompraPncpLinha) => void,
): Column<CompraPncpLinha>[] => [
  {
    header: "Compra",
    accessorKey: "numeroExibicao",
    sortable: true,
    className: "min-w-[120px]",
    renderCell: (row) => (
      <CelulaAbreDetalhes onClick={() => aoAbrirDetalhes(row)}>
        {row.numeroExibicao}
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
  { header: "Situação", accessorKey: "situacaoRotulo", sortable: true },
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
    renderCell: (row) => moeda(row.valorEstimado),
    exportValue: (row) => row.valorEstimado ?? "",
  },
  {
    header: "Valor homologado",
    accessorKey: "valorHomologado",
    align: "right",
    sortable: true,
    renderCell: (row) => moeda(row.valorHomologado),
    exportValue: (row) => row.valorHomologado ?? "",
  },
];

/** Compras do PNCP: lista própria, com a mesma busca, ordenação e CSV das demais listas. */
export function ComprasPncpTable({ compras }: ComprasPncpTableProps) {
  const [selecionada, setSelecionada] = useState<CompraPncpLinha | null>(null);
  const colunas = criarColunas(setSelecionada);

  return (
    <>
      <DenseTable
        data={compras}
        columns={colunas}
        rowKey="numeroControlePncp"
        searchPlaceholder="Buscar por compra, objeto ou modalidade..."
        searchableKeys={[
          "numeroExibicao",
          "objeto",
          "modalidadeRotulo",
          "processo",
        ]}
        renderMobileRow={(row) => ({
          resumo: (
            <div>
              <strong>{row.numeroExibicao}</strong>
              <span className="numeric"> {moeda(row.valorEstimado)}</span>
              <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
              <span className="caption">
                {row.modalidadeRotulo} · {row.situacaoRotulo}
              </span>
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
        exportFilename="compras_pncp.csv"
        recordLabel="compras"
        emptyMessage="Nenhuma compra encontrada."
      />
      <ModalDialog
        isOpen={selecionada !== null}
        onClose={() => setSelecionada(null)}
        title={`Detalhes da Compra ${selecionada?.numeroExibicao ?? ""}`}
        subtitle={selecionada?.situacaoRotulo}
        maxWidth="2xl"
      >
        {selecionada && (
          <div>
            <IndicatorPanel>
              <Indicator
                label="Modalidade"
                value={selecionada.modalidadeRotulo}
              />
              <Indicator
                label="Processo"
                value={selecionada.processo ?? SEM_VALOR}
              />
              <Indicator
                label="Valor estimado"
                value={moeda(selecionada.valorEstimado)}
              />
              <Indicator
                label="Valor homologado"
                value={moeda(selecionada.valorHomologado)}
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
                label="Registro de preços"
                value={selecionada.registroDePrecos ? "Sim" : "Não"}
              />
            </IndicatorPanel>
            <h3>Objeto</h3>
            <p>{selecionada.objeto ?? SEM_VALOR}</p>
            {selecionada.linkSistemaOrigem && (
              <p>
                <a
                  href={selecionada.linkSistemaOrigem}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ver no sistema de origem
                </a>
              </p>
            )}
            <p className="caption">
              Dado declarado pela Prefeitura no Portal Nacional de Contratações
              Públicas; este site não o conferiu.
            </p>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
