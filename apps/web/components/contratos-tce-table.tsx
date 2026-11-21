"use client";

import {
  Badge,
  type Column,
  DenseTable,
  fmtCpfCnpj,
  fmtCurrency,
  fmtDate,
  fmtPercent,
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

const vigencia = (row: ContratoTceLinha): string => {
  if (row.dataAssinatura && row.dataVencimento) {
    return `${fmtDate(row.dataAssinatura)} – ${fmtDate(row.dataVencimento)}`;
  }
  if (row.dataVencimento) return `Até ${fmtDate(row.dataVencimento)}`;
  if (row.dataAssinatura) return `A partir de ${fmtDate(row.dataAssinatura)}`;
  return SEM_VALOR;
};

const criarColunas = (
  aoAbrirDetalhes: (row: ContratoTceLinha) => void,
): Column<ContratoTceLinha>[] => [
  {
    header: "Fornecedor",
    accessorKey: "fornecedorExibicao",
    sortable: true,
    className: "max-w-[240px]",
    renderCell: (row) => (
      <span>
        <CelulaAbreDetalhes onClick={() => aoAbrirDetalhes(row)}>
          {row.fornecedorExibicao}
        </CelulaAbreDetalhes>
        {row.fornecedorDocumento && (
          <span className="caption numeric block">
            {fmtCpfCnpj(row.fornecedorDocumento)}
          </span>
        )}
      </span>
    ),
  },
  {
    header: "Objeto",
    accessorKey: "objeto",
    sortable: true,
    className: "max-w-[360px]",
    renderCell: (row) => (
      <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
    ),
  },
  {
    header: "Vigência",
    accessorKey: "dataAssinatura",
    sortable: true,
    className: "whitespace-nowrap",
    renderCell: vigencia,
    exportValue: vigencia,
  },
  {
    header: "Valor do contrato",
    accessorKey: "valorContrato",
    align: "right",
    sortable: true,
    format: "currency",
  },
  // Só no CSV: o detalhe expansível mostra estes campos na tela.
  { header: "Contrato", accessorKey: "numeroExibicao", exportOnly: true },
  { header: "Modalidade", accessorKey: "modalidadeRotulo", exportOnly: true },
  { header: "Pago", accessorKey: "pagoContrato", exportOnly: true },
  {
    header: "Situação do valor",
    accessorKey: "situacaoValorRotulo",
    exportOnly: true,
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
              <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
              <span className="caption block">{vigencia(row)}</span>
              <span className="numeric block">
                {fmtCurrency(row.valorContrato)}
              </span>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div className="space-y-4">
            {row.valorAConferir && <Badge>{row.situacaoValorRotulo}</Badge>}
            <p>{row.objeto ?? SEM_VALOR}</p>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="eyebrow">Contrato</dt>
                <dd className="numeric">{row.numeroExibicao}</dd>
              </div>
              <div>
                <dt className="eyebrow">Modalidade</dt>
                <dd>{row.modalidadeRotulo}</dd>
              </div>
              <div>
                <dt className="eyebrow">Pago</dt>
                <dd className="numeric">{fmtCurrency(row.pagoContrato)}</dd>
              </div>
            </dl>
            {row.percentualPagoContrato !== null && (
              <div className="space-y-1.5">
                <div
                  className="bg-line h-1 w-full overflow-hidden rounded-full"
                  role="progressbar"
                  aria-label="Percentual do valor do contrato já pago"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.min(100, row.percentualPagoContrato)}
                >
                  <div
                    className="bg-brand-fill h-full"
                    style={{
                      width: `${Math.min(100, row.percentualPagoContrato)}%`,
                    }}
                  />
                </div>
                <p className="caption">
                  {fmtPercent(row.percentualPagoContrato)} do valor do contrato
                  foi pago
                </p>
              </div>
            )}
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
