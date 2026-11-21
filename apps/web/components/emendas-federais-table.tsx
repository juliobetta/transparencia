"use client";

import {
  type Column,
  DenseTable,
  fmtCpfCnpj,
  fmtCurrency,
  ModalDialog,
} from "@transparencia/ui";
import { useState } from "react";
import type { EmendaFederalLinha } from "@/app/[portalSlug]/emendas/view-model";
import { mesEAno } from "@/lib/rotulos-emendas-federais";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";
import { CelulaAbreDetalhes } from "./celula-abre-detalhes";

export interface EmendasFederaisTableProps {
  emendas: EmendaFederalLinha[];
  rotuloRecebido: string;
  rotuloPago: string;
  rotuloNaoInformado: string;
}

const SEM_VALOR = "—";

/** Lista de emendas com busca; os fornecedores de cada emenda ficam no modal "Detalhes da emenda". */
export function EmendasFederaisTable({
  emendas,
  rotuloRecebido,
  rotuloPago,
  rotuloNaoInformado,
}: EmendasFederaisTableProps) {
  const [selecionada, setSelecionada] = useState<EmendaFederalLinha | null>(
    null,
  );

  // O total soma todas as emendas do ano exibido (a tabela pagina); recebido nulo conta como 0 e o pago não entra.
  const totalRecebido = emendas.reduce(
    (total, emenda) => total + (emenda.recebidoFavorecido ?? 0),
    0,
  );
  const colunas: Column<EmendaFederalLinha>[] = [
    {
      header: "Emenda",
      accessorKey: "codigoEmenda",
      sortable: true,
      className: "whitespace-nowrap",
      footer: `Total de ${emendas.length} ${emendas.length === 1 ? "emenda" : "emendas"}`,
      renderCell: (row) => (
        <CelulaAbreDetalhes onClick={() => setSelecionada(row)}>
          <span className="numeric">{row.codigoEmenda}</span>
        </CelulaAbreDetalhes>
      ),
    },
    { header: "Tipo", accessorKey: "tipoRotulo", sortable: true },
    {
      header: "Recebido",
      accessorKey: "recebidoFavorecido",
      align: "right",
      sortable: true,
      footer: fmtCurrency(totalRecebido),
      renderCell: (row) =>
        row.recebidoFavorecido === null
          ? SEM_VALOR
          : fmtCurrency(row.recebidoFavorecido),
    },
    // Só no CSV: o detalhe expansível mostra estes campos na tela.
    { header: "Ano da emenda", accessorKey: "ano", exportOnly: true },
    { header: rotuloPago, accessorKey: "pagoEmenda", exportOnly: true },
  ];

  return (
    <>
      <DenseTable
        data={emendas}
        columns={colunas}
        rowKey="codigoEmenda"
        searchPlaceholder="Buscar por número ou tipo da emenda..."
        searchableKeys={["codigoEmenda", "tipoRotulo"]}
        renderMobileRow={(row) => ({
          resumo: (
            <div>
              <strong className="numeric">{row.codigoEmenda}</strong>
              <span className="caption block">
                {row.tipoRotulo} · {row.ano}
              </span>
              <span className="numeric block">
                {rotuloRecebido}:{" "}
                {row.recebidoFavorecido === null
                  ? SEM_VALOR
                  : fmtCurrency(row.recebidoFavorecido)}
              </span>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="eyebrow">Ano da emenda</dt>
                <dd className="numeric">{row.ano}</dd>
              </div>
              <div>
                <dt className="eyebrow">{rotuloPago}</dt>
                <dd className="numeric">
                  {row.pagoEmenda === null
                    ? SEM_VALOR
                    : fmtCurrency(row.pagoEmenda)}
                </dd>
              </div>
            </dl>
            {!row.valorInformadoPorMunicipio && (
              <p className="caption">{rotuloNaoInformado}</p>
            )}
            <AcaoVerDetalhes onClick={() => setSelecionada(row)} />
          </div>
        )}
        defaultSortKey="recebidoFavorecido"
        defaultSortDir="desc"
        pageSize={10}
        sortable
        enableExportCsv
        hideCsvOnMobile
        exportFilename="emendas_federais.csv"
        recordLabel="emendas"
        emptyMessage="Nenhuma emenda encontrada."
      />
      <ModalDialog
        isOpen={selecionada !== null}
        onClose={() => setSelecionada(null)}
        title="Detalhes da emenda"
        subtitle={
          selecionada
            ? `${selecionada.codigoEmenda} · ${selecionada.tipoRotulo}`
            : undefined
        }
      >
        {selecionada && (
          <div className="space-y-4">
            {selecionada.objetoPlano && <p>{selecionada.objetoPlano}</p>}
            {selecionada.fornecedores.length === 0 ? (
              <p className="caption">
                Nenhuma empresa ou entidade da cidade aparece como favorecida
                desta emenda.
              </p>
            ) : (
              <ul>
                {selecionada.fornecedores.map((fornecedor) => (
                  <li
                    key={`${fornecedor.documentoFavorecido}`}
                    className="border-line border-b py-2"
                  >
                    <strong>{fornecedor.nomeExibicao}</strong>
                    <span className="caption numeric block">
                      {fornecedor.categoriaRotulo} ·{" "}
                      {fmtCpfCnpj(fornecedor.documentoFavorecido)}
                    </span>
                    <span className="numeric">
                      {fmtCurrency(fornecedor.recebidoFavorecido)}
                    </span>
                    <span className="caption block">
                      {fornecedor.primeiroMesPagamento ===
                      fornecedor.ultimoMesPagamento
                        ? `Pago em ${mesEAno(fornecedor.primeiroMesPagamento)}`
                        : `Pago entre ${mesEAno(fornecedor.primeiroMesPagamento)} e ${mesEAno(fornecedor.ultimoMesPagamento)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </ModalDialog>
    </>
  );
}
