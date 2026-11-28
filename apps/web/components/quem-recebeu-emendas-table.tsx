"use client";

import { DenseTable, fmtCpfCnpj, fmtCurrency } from "@transparencia/ui";
import type { FornecedorEmendaLinha } from "@/app/[portalSlug]/emendas/view-model";

export interface QuemRecebeuEmendasTableProps {
  fornecedores: FornecedorEmendaLinha[];
}

/** Empresas e entidades que receberam das emendas; cliente porque as colunas usam funções de renderização. */
export function QuemRecebeuEmendasTable({
  fornecedores,
}: QuemRecebeuEmendasTableProps) {
  return (
    <DenseTable
      data={fornecedores}
      rowKey="documentoFavorecido"
      enableExportCsv={false}
      columns={[
        {
          header: "Empresa ou entidade",
          accessorKey: "nomeExibicao",
          renderCell: (linha) => (
            <span>
              {linha.nomeExibicao}
              <span className="caption numeric block">
                {linha.categoriaRotulo} ·{" "}
                {fmtCpfCnpj(linha.documentoFavorecido)}
              </span>
            </span>
          ),
        },
        { header: "Emenda", accessorKey: "codigoEmenda" },
        {
          header: "Recebido",
          accessorKey: "recebidoFavorecido",
          align: "right",
          renderCell: (linha) => fmtCurrency(linha.recebidoFavorecido),
        },
      ]}
    />
  );
}
