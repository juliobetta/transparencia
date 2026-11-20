"use client";

import {
  type Column,
  DenseTable,
  fmtCpfCnpj,
  fmtCurrency,
  fmtDate,
  ModalDialog,
} from "@transparencia/ui";
import { useState } from "react";
import type { EmendaFederalLinha } from "@/app/[portalSlug]/emendas/view-model";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";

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

  const colunas: Column<EmendaFederalLinha>[] = [
    {
      header: "Emenda",
      accessorKey: "codigoEmenda",
      sortable: true,
      className: "numeric",
    },
    { header: "Ano", accessorKey: "ano", sortable: true, className: "numeric" },
    { header: "Tipo", accessorKey: "tipoRotulo", sortable: true },
    {
      header: rotuloRecebido,
      accessorKey: "recebidoFavorecido",
      align: "right",
      sortable: true,
      renderCell: (row) =>
        row.recebidoFavorecido === null
          ? SEM_VALOR
          : fmtCurrency(row.recebidoFavorecido),
    },
    {
      header: rotuloPago,
      accessorKey: "pagoEmenda",
      align: "right",
      sortable: true,
      renderCell: (row) =>
        row.pagoEmenda === null ? SEM_VALOR : fmtCurrency(row.pagoEmenda),
    },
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
              <span className="numeric">
                {row.recebidoFavorecido === null
                  ? SEM_VALOR
                  : fmtCurrency(row.recebidoFavorecido)}
              </span>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div>
            {!row.valorInformadoPorMunicipio && (
              <p className="caption">{rotuloNaoInformado}</p>
            )}
            <AcaoVerDetalhes onClick={() => setSelecionada(row)} />
          </div>
        )}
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
                      Pago entre {fmtDate(fornecedor.primeiroMesPagamento)} e{" "}
                      {fmtDate(fornecedor.ultimoMesPagamento)}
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
