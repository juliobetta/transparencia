"use client";

import {
  type Column,
  DenseTable,
  fmtCurrency,
  fmtDate,
  ModalDialog,
} from "@transparencia/ui";
import { useState } from "react";
import type { LicitacaoTceLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";

export interface LicitacoesTceTableProps {
  licitacoes: LicitacaoTceLinha[];
}

const SEM_VALOR = "—";
const ORCAMENTO_SIGILOSO = "Orçamento sigiloso";

const colunas: Column<LicitacaoTceLinha>[] = [
  {
    header: "Processo",
    accessorKey: "processoExibicao",
    sortable: true,
    className: "min-w-[140px] font-semibold text-ink",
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
    renderCell: (row) =>
      row.orcamentoSigiloso
        ? ORCAMENTO_SIGILOSO
        : fmtCurrency(row.valorEstimado),
    exportValue: (row) =>
      row.orcamentoSigiloso ? ORCAMENTO_SIGILOSO : row.valorEstimado,
  },
];

/** Licitações declaradas ao Tribunal de Contas do Estado: busca, ordenação e CSV como nas demais listas. */
export function LicitacoesTceTable({ licitacoes }: LicitacoesTceTableProps) {
  const [selecionada, setSelecionada] = useState<LicitacaoTceLinha | null>(
    null,
  );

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
            <div className="space-y-1">
              <span className="text-ink text-sm font-bold">
                {row.processoExibicao}
              </span>
              <p className="text-ink line-clamp-2 text-xs leading-snug">
                {row.objeto ?? SEM_VALOR}
              </p>
              <span className="text-mute2 text-[11px]">
                {row.modalidadeRotulo}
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
          <dl className="border-line bg-line2 grid grid-cols-1 gap-4 rounded-md border p-4 sm:grid-cols-2 sm:gap-6">
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Edital
              </dt>
              <dd className="text-ink mt-0.5 text-sm font-medium">
                {selecionada.numeroEdital ?? SEM_VALOR}
              </dd>
            </div>
            <div>
              <dt className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Valor estimado
              </dt>
              <dd className="numeric text-ink mt-0.5 text-sm font-medium">
                {selecionada.orcamentoSigiloso
                  ? ORCAMENTO_SIGILOSO
                  : fmtCurrency(selecionada.valorEstimado)}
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
                Homologação
              </dt>
              <dd className="numeric text-ink mt-0.5 text-sm font-medium">
                {selecionada.dataHomologacao
                  ? fmtDate(selecionada.dataHomologacao)
                  : SEM_VALOR}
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
            <p className="caption sm:col-span-2">
              Dado declarado pela Prefeitura ao Tribunal de Contas do Estado;
              este site não o conferiu.
            </p>
          </dl>
        )}
      </ModalDialog>
    </>
  );
}
