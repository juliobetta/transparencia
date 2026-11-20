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
import { ContratoDetalhesModal } from "./contrato-detalhes-modal";

export interface ContratosTceTableProps {
  contratos: ContratoTceLinha[];
}

const SEM_VALOR = "—";

const colunas: Column<ContratoTceLinha>[] = [
  {
    header: "Fornecedor",
    accessorKey: "fornecedorExibicao",
    sortable: true,
    className: "min-w-[180px] max-w-[240px] font-semibold text-ink",
    renderCell: (row) => (
      <span className="flex flex-col">
        <span>{row.fornecedorExibicao}</span>
        {row.fornecedorDocumento && (
          <span className="caption numeric">{row.fornecedorDocumento}</span>
        )}
      </span>
    ),
  },
  {
    header: "Contrato",
    accessorKey: "numeroExibicao",
    sortable: true,
    className: "numeric text-left text-mute2",
  },
  {
    header: "Modalidade",
    accessorKey: "modalidadeRotulo",
    sortable: true,
    className: "text-ink",
  },
  {
    header: "Assinatura",
    accessorKey: "dataAssinatura",
    sortable: true,
    className: "numeric text-left text-mute2 whitespace-nowrap",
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
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-ink text-sm font-bold">
                  {row.fornecedorExibicao}
                </span>
                <span className="numeric text-ink shrink-0 text-sm font-bold">
                  {fmtCurrency(row.pagoContrato)}
                </span>
              </div>
              <p className="text-ink line-clamp-2 text-xs leading-snug">
                {row.objeto ?? SEM_VALOR}
              </p>
              <div className="text-mute2 flex items-center justify-between gap-3 text-[11px]">
                <span>{row.modalidadeRotulo}</span>
                {row.valorAConferir && <Badge>{row.situacaoValorRotulo}</Badge>}
              </div>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div className="space-y-2">
            <p className="text-ink text-sm">{row.objeto ?? SEM_VALOR}</p>
            <button
              type="button"
              onClick={() => setSelecionado(row)}
              className="text-brand-text inline-flex min-h-11 cursor-pointer items-center underline underline-offset-2"
            >
              Ver detalhes
            </button>
          </div>
        )}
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
