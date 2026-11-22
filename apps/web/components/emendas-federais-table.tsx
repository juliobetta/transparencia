"use client";

import {
  type Column,
  DenseTable,
  fmtCpfCnpj,
  fmtCurrency,
  fmtDate,
} from "@transparencia/ui";
import type {
  EmendaFederalLinha,
  FornecedorEmendaLinha,
  InstrumentoEmendaLinha,
} from "@/app/[portalSlug]/emendas/view-model";
import { mesEAno } from "@/lib/rotulos-emendas-federais";

export interface EmendasFederaisTableProps {
  emendas: EmendaFederalLinha[];
  rotuloRecebido: string;
  rotuloPago: string;
  rotuloNaoInformado: string;
}

const SEM_VALOR = "—";
const FINALIDADE_NAO_INFORMADA = (
  <span className="caption">Finalidade não informada</span>
);
const AUTOR_NAO_INFORMADO = (
  <span className="caption">Autor não informado</span>
);

/** Lista de emendas com busca; autor, valores e quem recebeu cada emenda ficam no detalhe expansível da linha. */
export function EmendasFederaisTable({
  emendas,
  rotuloRecebido,
  rotuloPago,
  rotuloNaoInformado,
}: EmendasFederaisTableProps) {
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
      // O número só identifica a emenda: clicar na linha expande ou recolhe o detalhe.
      renderCell: (row) => <span className="numeric">{row.codigoEmenda}</span>,
    },
    {
      header: "Autor da emenda",
      accessorKey: "autorExibicao",
      sortable: true,
      renderCell: (row) => row.autorExibicao ?? AUTOR_NAO_INFORMADO,
      exportValue: (row) => row.autorExibicao ?? "",
    },
    {
      header: "Finalidade",
      accessorKey: "finalidadeExibicao",
      sortable: true,
      className: "max-w-[320px]",
      renderCell: (row) => (
        <p className="line-clamp-2">
          {row.finalidadeExibicao ?? FINALIDADE_NAO_INFORMADA}
        </p>
      ),
      exportValue: (row) => row.finalidadeExibicao ?? "",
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
        searchPlaceholder="Buscar por número, autor, finalidade ou tipo da emenda..."
        searchableKeys={[
          "codigoEmenda",
          "autorExibicao",
          "finalidadeExibicao",
          "tipoRotulo",
        ]}
        renderMobileRow={(row) => ({
          resumo: (
            <div>
              <strong className="numeric">{row.codigoEmenda}</strong>
              <span className="caption block">
                {row.tipoRotulo} · {row.ano}
              </span>
              <span className="caption block">
                Autor da emenda: {row.autorExibicao ?? "não informado"}
              </span>
              <span className="caption block">
                Finalidade: {row.finalidadeExibicao ?? "não informada"}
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
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <dt className="eyebrow">Finalidade registrada pela União</dt>
                <dd>{row.finalidadeExibicao ?? FINALIDADE_NAO_INFORMADA}</dd>
              </div>
              {row.programaExibicao && (
                <div>
                  <dt className="eyebrow">Programa</dt>
                  <dd>{row.programaExibicao}</dd>
                </div>
              )}
              {row.subfuncaoExibicao && (
                <div>
                  <dt className="eyebrow">Área detalhada</dt>
                  <dd>{row.subfuncaoExibicao}</dd>
                </div>
              )}
              <div>
                <dt className="eyebrow">Autor da emenda</dt>
                <dd>{row.autorExibicao ?? AUTOR_NAO_INFORMADO}</dd>
              </div>
              <div>
                <dt className="eyebrow">Ano da emenda</dt>
                <dd>{row.ano}</dd>
              </div>
              <div>
                <dt className="eyebrow">{rotuloPago}</dt>
                <dd>
                  {row.pagoEmenda === null
                    ? SEM_VALOR
                    : fmtCurrency(row.pagoEmenda)}
                </dd>
              </div>
            </dl>
            {row.objetoPlano && (
              <div>
                <p className="eyebrow">Objeto, segundo o plano de trabalho</p>
                <p>{row.objetoPlano}</p>
              </div>
            )}
            {!row.valorInformadoPorMunicipio && (
              <p className="caption">{rotuloNaoInformado}</p>
            )}
            <Instrumentos instrumentos={row.instrumentos} />
            <QuemRecebeu fornecedores={row.fornecedores} />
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
      <p className="caption">
        Finalidade é o uso previsto para o dinheiro, segundo o registro da
        União. Este site não confere se foi gasto nisso.
      </p>
    </>
  );
}

const periodoDoPagamento = (fornecedor: FornecedorEmendaLinha): string =>
  fornecedor.primeiroMesPagamento === fornecedor.ultimoMesPagamento
    ? mesEAno(fornecedor.primeiroMesPagamento)
    : `${mesEAno(fornecedor.primeiroMesPagamento)} a ${mesEAno(fornecedor.ultimoMesPagamento)}`;

/** Empresas e entidades da cidade que receberam desta emenda (só pessoa jurídica), com o total; ou a ausência. */
function QuemRecebeu({
  fornecedores,
}: {
  fornecedores: FornecedorEmendaLinha[];
}) {
  if (fornecedores.length === 0) {
    return (
      <p className="caption">
        Nenhuma empresa ou entidade da cidade aparece como favorecida desta
        emenda.
      </p>
    );
  }
  const total = fornecedores.reduce(
    (soma, fornecedor) => soma + fornecedor.recebidoFavorecido,
    0,
  );
  return (
    <div className="space-y-2">
      <p className="eyebrow">Quem recebeu desta emenda</p>
      <DenseTable
        data={fornecedores}
        rowKey="documentoFavorecido"
        enableExportCsv={false}
        columns={[
          {
            header: "Empresa ou entidade",
            accessorKey: "nomeExibicao",
            footer: "Total",
            renderCell: (fornecedor) => (
              <span>
                {fornecedor.nomeExibicao}
                <span className="caption block">
                  {fornecedor.categoriaRotulo} ·{" "}
                  {fmtCpfCnpj(fornecedor.documentoFavorecido)}
                </span>
              </span>
            ),
          },
          {
            header: "Pago em",
            accessorKey: "primeiroMesPagamento",
            renderCell: periodoDoPagamento,
          },
          {
            header: "Recebido",
            accessorKey: "recebidoFavorecido",
            align: "right",
            format: "currency",
            footer: fmtCurrency(total),
          },
        ]}
      />
    </div>
  );
}

const periodoDoInstrumento = (instrumento: InstrumentoEmendaLinha): string => {
  if (!instrumento.dataInicio) return SEM_VALOR;
  if (!instrumento.dataFim) {
    const data = fmtDate(instrumento.dataInicio);
    return instrumento.tipo === "convenio" ? `Publicado em ${data}` : data;
  }
  return `${fmtDate(instrumento.dataInicio)} a ${fmtDate(instrumento.dataFim)}`;
};

/** Convênios e parcerias da emenda: para que o repasse foi pedido, segundo a fonte. O valor pactuado não é o recebido. */
function Instrumentos({
  instrumentos,
}: {
  instrumentos: InstrumentoEmendaLinha[];
}) {
  if (instrumentos.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="eyebrow">Para que o repasse foi pedido?</p>
      <DenseTable
        data={instrumentos}
        rowKey="codigo"
        enableExportCsv={false}
        columns={[
          { header: "Tipo", accessorKey: "tipoRotulo" },
          {
            header: "Quem recebe",
            accessorKey: "beneficiario",
            renderCell: (instrumento) => (
              <span>
                {instrumento.beneficiario ?? SEM_VALOR}
                {instrumento.cnpjBeneficiario && (
                  <span className="caption block">
                    {fmtCpfCnpj(instrumento.cnpjBeneficiario)}
                  </span>
                )}
              </span>
            ),
          },
          {
            header: "Objeto",
            accessorKey: "objetoExibicao",
            className: "max-w-[320px]",
            renderCell: (instrumento) => (
              <p className="line-clamp-2">
                {instrumento.objetoExibicao ?? SEM_VALOR}
              </p>
            ),
          },
          {
            header: "Período",
            accessorKey: "dataInicio",
            className: "whitespace-nowrap",
            renderCell: periodoDoInstrumento,
          },
          {
            header: "Valor combinado",
            accessorKey: "valorInstrumento",
            align: "right",
            renderCell: (instrumento) =>
              instrumento.valorInstrumento === null
                ? SEM_VALOR
                : fmtCurrency(instrumento.valorInstrumento),
          },
        ]}
      />
      <p className="caption">
        Objeto e valor vêm do convênio ou da parceria registrado no Portal da
        Transparência da União. O valor combinado não é o que a cidade recebeu e
        não se soma a ele.
      </p>
    </div>
  );
}
