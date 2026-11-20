"use client";

import {
  type Column,
  DenseTable,
  fmtCurrency,
  fmtDate,
  ModalDialog,
} from "@transparencia/ui";
import { useState } from "react";
import type { CompraPncpLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";

export interface ComprasPncpTableProps {
  compras: CompraPncpLinha[];
}

const SEM_VALOR = "—";

const moeda = (valor: number | null): string =>
  valor === null ? SEM_VALOR : fmtCurrency(valor);

const colunas: Column<CompraPncpLinha>[] = [
  {
    header: "Compra",
    accessorKey: "numeroExibicao",
    sortable: true,
    className: "min-w-[120px] font-semibold text-ink",
  },
  {
    header: "Objeto",
    accessorKey: "objeto",
    sortable: true,
    className: "min-w-[220px] max-w-[360px] text-ink",
    renderCell: (row) => (
      <p
        className="text-ink line-clamp-2 text-xs leading-relaxed"
        title={row.objeto ?? ""}
      >
        {row.objeto ?? SEM_VALOR}
      </p>
    ),
  },
  {
    header: "Modalidade",
    accessorKey: "modalidadeRotulo",
    sortable: true,
    className: "text-ink",
  },
  {
    header: "Situação",
    accessorKey: "situacaoRotulo",
    sortable: true,
    className: "text-ink",
  },
  {
    header: "Publicação",
    accessorKey: "dataPublicacao",
    sortable: true,
    className: "numeric text-left text-mute2 whitespace-nowrap",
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
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-ink text-sm font-bold">
                  {row.numeroExibicao}
                </span>
                <span className="numeric text-ink shrink-0 text-sm font-bold">
                  {moeda(row.valorEstimado)}
                </span>
              </div>
              <p className="text-ink line-clamp-2 text-xs leading-snug">
                {row.objeto ?? SEM_VALOR}
              </p>
              <span className="text-mute2 text-[11px]">
                {row.modalidadeRotulo} · {row.situacaoRotulo}
              </span>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div className="space-y-2">
            <p className="text-ink text-sm">{row.objeto ?? SEM_VALOR}</p>
            <button
              type="button"
              onClick={() => setSelecionada(row)}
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
          <dl className="border-line bg-line2 grid grid-cols-1 gap-4 rounded-md border p-4 sm:grid-cols-2 sm:gap-6">
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Modalidade
              </dt>
              <dd className="text-ink mt-0.5 text-sm font-medium">
                {selecionada.modalidadeRotulo}
              </dd>
            </div>
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Processo
              </dt>
              <dd className="text-ink mt-0.5 text-sm font-medium">
                {selecionada.processo ?? SEM_VALOR}
              </dd>
            </div>
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Valor estimado
              </dt>
              <dd className="numeric text-ink mt-0.5 text-sm font-medium">
                {moeda(selecionada.valorEstimado)}
              </dd>
            </div>
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Valor homologado
              </dt>
              <dd className="numeric text-ink mt-0.5 text-sm font-medium">
                {moeda(selecionada.valorHomologado)}
              </dd>
            </div>
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Publicação
              </dt>
              <dd className="numeric text-ink mt-0.5 text-sm font-medium">
                {selecionada.dataPublicacao
                  ? fmtDate(selecionada.dataPublicacao)
                  : SEM_VALOR}
              </dd>
            </div>
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Registro de preços
              </dt>
              <dd className="text-ink mt-0.5 text-sm font-medium">
                {selecionada.registroDePrecos ? "Sim" : "Não"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Objeto
              </dt>
              <dd className="text-ink mt-0.5 text-sm font-medium">
                {selecionada.objeto ?? SEM_VALOR}
              </dd>
            </div>
            {selecionada.linkSistemaOrigem && (
              <div className="sm:col-span-2">
                <a
                  href={selecionada.linkSistemaOrigem}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ver no sistema de origem
                </a>
              </div>
            )}
            <p className="caption sm:col-span-2">
              Dado declarado pela Prefeitura no Portal Nacional de Contratações
              Públicas; este site não o conferiu.
            </p>
          </dl>
        )}
      </ModalDialog>
    </>
  );
}
