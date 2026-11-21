"use client";

import {
  Badge,
  type Column,
  DenseTable,
  fmtCurrency,
  fmtDate,
} from "@transparencia/ui";
import { useState } from "react";
import type { ContratoTceLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";
import { CelulaAbreDetalhes } from "./celula-abre-detalhes";
import { ContratoDetalhesModal } from "./contrato-detalhes-modal";

export interface ContratosTceTableProps {
  contratos: ContratoTceLinha[];
}

const SEM_VALOR = "—";

const criarColunas = (
  aoAbrirDetalhes: (row: ContratoTceLinha) => void,
): Column<ContratoTceLinha>[] => [
  {
    header: "Fornecedor",
    accessorKey: "fornecedorExibicao",
    sortable: true,
    className: "min-w-[180px] max-w-[240px]",
    renderCell: (row) => (
      <span>
        <CelulaAbreDetalhes onClick={() => aoAbrirDetalhes(row)}>
          {row.fornecedorExibicao}
        </CelulaAbreDetalhes>
        {row.fornecedorDocumento && (
          <span className="caption numeric block">
            {row.fornecedorDocumento}
          </span>
        )}
      </span>
    ),
  },
  {
    header: "Contrato",
    accessorKey: "numeroExibicao",
    sortable: true,
    className: "numeric",
  },
  { header: "Modalidade", accessorKey: "modalidadeRotulo", sortable: true },
  {
    header: "Assinatura",
    accessorKey: "dataAssinatura",
    sortable: true,
    className: "numeric whitespace-nowrap",
    renderCell: (row) =>
      row.dataAssinatura ? fmtDate(row.dataAssinatura) : SEM_VALOR,
  },
  {
    header: "Valor do contrato",
    accessorKey: "valorContrato",
    align: "right",
    sortable: true,
    format: "currency",
  },
  {
    header: "Pago",
    accessorKey: "pagoContrato",
    align: "right",
    sortable: true,
    format: "currency",
  },
  {
    header: "Situação do valor",
    accessorKey: "situacaoValorRotulo",
    sortable: true,
    renderCell: (row) =>
      row.valorAConferir ? <Badge>{row.situacaoValorRotulo}</Badge> : null,
  },
];

/** Contratos declarados ao Tribunal de Contas do Estado: busca, ordenação e CSV como nas demais listas. */
export function ContratosTceTable({ contratos }: ContratosTceTableProps) {
  const [selecionado, setSelecionado] = useState<ContratoTceLinha | null>(null);
  const colunas = criarColunas(setSelecionado);

  return (
    <>
      <DenseTable
        data={contratos}
        columns={colunas}
        rowKey="idRegistro"
        searchPlaceholder="Buscar por fornecedor, contrato ou objeto..."
        searchableKeys={[
          "fornecedorExibicao",
          "numeroExibicao",
          "objeto",
          "modalidadeRotulo",
        ]}
        renderMobileRow={(row) => ({
          resumo: (
            <div>
              <strong>{row.fornecedorExibicao}</strong>
              <span className="numeric"> {fmtCurrency(row.pagoContrato)}</span>
              <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
              <span className="caption">{row.modalidadeRotulo}</span>
              {row.valorAConferir && <Badge>{row.situacaoValorRotulo}</Badge>}
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div>
            <p>{row.objeto ?? SEM_VALOR}</p>
            <AcaoVerDetalhes onClick={() => setSelecionado(row)} />
          </div>
        )}
        defaultSortKey="valorContrato"
        defaultSortDir="desc"
        pageSize={10}
        sortable
        enableExportCsv
        hideCsvOnMobile
        exportFilename="contratos_declarados.csv"
        recordLabel="contratos"
        emptyMessage="Nenhum contrato encontrado."
      />
      <ContratoDetalhesModal
        contrato={selecionado?.detalhes ?? null}
        isOpen={selecionado !== null}
        onClose={() => setSelecionado(null)}
        ano={selecionado?.ano}
        portalSlug={selecionado?.detalhes.portalSlug}
      />
    </>
  );
}
