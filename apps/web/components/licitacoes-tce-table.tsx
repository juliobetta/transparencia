"use client";

import {
  Badge,
  type Column,
  DenseTable,
  fmtCurrency,
  fmtDate,
  ModalDialog,
} from "@transparencia/ui";
import { useState } from "react";
import type { LicitacaoTceLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";
import { CelulaAbreDetalhes } from "./celula-abre-detalhes";
import {
  LicitacaoCartoesValor,
  LicitacaoMetadados,
} from "./licitacao-detalhe-blocos";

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

const situacaoValor = (row: LicitacaoTceLinha): string => {
  if (row.orcamentoSigiloso) return ORCAMENTO_SIGILOSO;
  return row.valorEstimado === null
    ? "Sem valor informado"
    : "Valor estimado informado";
};

const criarColunas = (
  aoAbrirDetalhes: (row: LicitacaoTceLinha) => void,
): Column<LicitacaoTceLinha>[] => [
  {
    header: "Processo",
    accessorKey: "processoExibicao",
    sortable: true,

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
    className: "max-w-[360px]",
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
          <div className="space-y-4">
            <p>{row.objeto ?? SEM_VALOR}</p>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="eyebrow">Edital</dt>
                <dd className="numeric">{row.numeroEdital ?? SEM_VALOR}</dd>
              </div>
              <div>
                <dt className="eyebrow">Homologação</dt>
                <dd className="numeric">
                  {row.dataHomologacao
                    ? fmtDate(row.dataHomologacao)
                    : SEM_VALOR}
                </dd>
              </div>
              <div>
                <dt className="eyebrow">Situação do valor</dt>
                <dd>{situacaoValor(row)}</dd>
              </div>
            </dl>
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
        title={`Processo ${selecionada?.processoExibicao ?? ""}`}
        subtitle={selecionada?.unidadeGestora ?? "Licitação declarada"}
        badge={
          selecionada?.dataHomologacao ? (
            <Badge variant="success">Homologada</Badge>
          ) : undefined
        }
        maxWidth="5xl"
      >
        {selecionada && (
          <div className="space-y-6 py-2">
            <LicitacaoMetadados
              itens={[
                {
                  rotulo: "Órgão Licitante",
                  valor: selecionada.unidadeGestora ?? SEM_VALOR,
                  destaque: true,
                },
                { rotulo: "Modalidade", valor: selecionada.modalidadeRotulo },
                {
                  rotulo: "Publicação",
                  valor: selecionada.dataPublicacao
                    ? fmtDate(selecionada.dataPublicacao)
                    : SEM_VALOR,
                },
                { rotulo: "Exercício", valor: selecionada.ano },
              ]}
            />
            <div className="min-w-0">
              <span className="text-mute2 text-xs font-semibold tracking-wider uppercase">
                Objeto Integral da Licitação
              </span>
              <div className="border-line bg-page text-ink mt-1.5 rounded-md border p-3.5 text-sm leading-relaxed [overflow-wrap:anywhere] break-words whitespace-pre-wrap sm:p-4">
                {selecionada.objeto ?? "Objeto não informado."}
              </div>
            </div>
            <LicitacaoCartoesValor
              valorEstimado={valorExibicao(selecionada)}
              valorHomologado={SEM_VALOR}
              economia={null}
            />
            <p className="caption">
              Dado declarado pela Prefeitura ao Tribunal de Contas do Estado;
              este site não o conferiu. O Tribunal não informa o valor
              homologado nem os itens licitados.
            </p>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
