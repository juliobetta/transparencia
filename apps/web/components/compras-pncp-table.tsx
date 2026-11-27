"use client";

import {
  Badge,
  type Column,
  DenseTable,
  fmtCurrency,
  fmtDate,
  fmtPercent,
} from "@transparencia/ui";
import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { CompraPncpLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { AcaoVerDetalhes } from "./acao-ver-detalhes";
import { CelulaAbreDetalhes } from "./celula-abre-detalhes";
import { LicitacaoMetadados } from "./licitacao-detalhe-blocos";
import { LicitacaoDetalheModal } from "./licitacao-detalhe-modal";

export interface ComprasPncpTableProps {
  compras: CompraPncpLinha[];
}

const SEM_VALOR = "—";
const PARAMETRO_COMPRA = "compra";
const ANCORA_SECAO = "compras-pncp";
/** Único link fixo do PNCP: o de busca por município e o de cada compra não foram verificados em navegador. */
export const LINK_GERAL_PNCP = "https://pncp.gov.br/app/editais";

/** Valor ausente ou zerado não é dado medido: o cartão some, nunca "R$ 0,00". */
const moedaOuNulo = (valor: number | null): string | null =>
  valor === null || valor <= 0 ? null : fmtCurrency(valor);

const moeda = (valor: number | null): string => moedaOuNulo(valor) ?? SEM_VALOR;

const nomeDoOrgao = (compra: CompraPncpLinha): string | null =>
  compra.orgao.unidade ?? compra.orgao.razaoSocial;

const dataDaCompra = (compra: CompraPncpLinha): string =>
  compra.dataExibicao ? fmtDate(compra.dataExibicao) : SEM_VALOR;

const metadadosDaCompra = (compra: CompraPncpLinha) => [
  ...(nomeDoOrgao(compra) === null
    ? []
    : [
        {
          rotulo: "Órgão",
          destaque: true,
          valor: (
            <>
              {nomeDoOrgao(compra)}
              {compra.orgao.unidade && compra.orgao.razaoSocial && (
                <span className="caption block font-normal">
                  {compra.orgao.razaoSocial}
                </span>
              )}
            </>
          ),
        },
      ]),
  { rotulo: "Modalidade", valor: compra.modalidadeRotulo },
  {
    rotulo: compra.dataRotulo || "Publicado em",
    valor: dataDaCompra(compra),
  },
  { rotulo: "Exercício", valor: compra.ano },
];

const criarColunas = (
  aoAbrirDetalhes: (row: CompraPncpLinha) => void,
): Column<CompraPncpLinha>[] => [
  {
    header: "Processo",
    accessorKey: "numeroExibicao",
    sortable: true,
    renderCell: (row) => (
      <CelulaAbreDetalhes onClick={() => aoAbrirDetalhes(row)}>
        {row.numeroExibicao}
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
    header: "Abertura / Publicação",
    accessorKey: "dataExibicao",
    sortable: true,
    className: "whitespace-nowrap",
    renderCell: (row) => (
      <>
        <span className="caption block">{row.dataRotulo}</span>
        {dataDaCompra(row)}
      </>
    ),
    exportValue: (row) => `${row.dataRotulo} ${row.dataExibicao}`.trim(),
  },
  {
    header: "Valor estimado",
    accessorKey: "valorEstimado",
    align: "right",
    sortable: true,
    renderCell: (row) => moeda(row.valorEstimado),
    exportValue: (row) => row.valorEstimado ?? "",
  },
];

const mudarParametroCompra = (
  controle: string | null,
  modo: "pushState" | "replaceState",
) => {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (controle) {
    url.searchParams.set(PARAMETRO_COMPRA, controle);
    url.hash = ANCORA_SECAO;
  } else {
    url.searchParams.delete(PARAMETRO_COMPRA);
  }
  window.history[modo]({}, "", url.pathname + url.search + url.hash);
};

function SalaDeDisputa({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-brand hover:text-ink inline-flex items-center gap-1 font-medium hover:underline"
    >
      <span>Sala de Disputa</span>
      <ExternalLink className="h-3 w-3" aria-hidden="true" />
    </a>
  );
}

function BlocoItens({ compra }: { compra: CompraPncpLinha }) {
  return (
    <div className="border-line bg-page rounded-md border p-3.5 sm:p-4">
      <p>
        A lista de itens desta compra está no{" "}
        <a
          href={compra.linkPncp ?? LINK_GERAL_PNCP}
          target="_blank"
          rel="noopener noreferrer"
        >
          PNCP
        </a>
        .
      </p>
    </div>
  );
}

const fraseAnomalia = (compra: CompraPncpLinha): string => {
  const { anomaliaDesconto } = compra;
  if (anomaliaDesconto.situacao === "nao_avaliada") {
    return "Desconto nos itens não avaliado: a compra não é homologada, é registro de preços ou não tem itens registrados.";
  }
  const desconto = anomaliaDesconto.percentualDesconto;
  return desconto === null
    ? "Calculado pela soma dos itens registrados; sem base para o desconto."
    : `Desconto de ${fmtPercent(desconto, 1)} sobre o estimado. Calculado pela soma dos itens registrados.`;
};

/** Compras do PNCP: mesma tabela e mesmo modal das licitações das cidades com portal municipal, sem o bloco de itens. */
export function ComprasPncpTable({ compras }: ComprasPncpTableProps) {
  const [selecionada, setSelecionada] = useState<CompraPncpLinha | null>(null);

  const abrir = useCallback((compra: CompraPncpLinha) => {
    setSelecionada(compra);
    mudarParametroCompra(compra.numeroControlePncp, "pushState");
  }, []);

  const fechar = useCallback(() => {
    setSelecionada(null);
    mudarParametroCompra(null, "replaceState");
  }, []);

  useEffect(() => {
    const controle = new URLSearchParams(window.location.search).get(
      PARAMETRO_COMPRA,
    );
    const encontrada = controle
      ? compras.find((compra) => compra.numeroControlePncp === controle)
      : undefined;
    if (encontrada) setSelecionada(encontrada);
  }, [compras]);

  useEffect(() => {
    const aoVoltar = () => {
      const controle = new URLSearchParams(window.location.search).get(
        PARAMETRO_COMPRA,
      );
      setSelecionada(
        controle
          ? (compras.find((compra) => compra.numeroControlePncp === controle) ??
              null)
          : null,
      );
    };
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, [compras]);

  const colunas = criarColunas(abrir);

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
            <div>
              <strong>{row.numeroExibicao}</strong>
              <span className="numeric"> {moeda(row.valorEstimado)}</span>
              <p className="line-clamp-2">{row.objeto ?? SEM_VALOR}</p>
              <span className="caption">
                {row.modalidadeRotulo} · {row.dataRotulo} {dataDaCompra(row)}
              </span>
            </div>
          ),
          detalhes: null,
        })}
        renderExpandedRow={(row) => (
          <div className="space-y-3">
            <p>{row.objeto ?? SEM_VALOR}</p>
            <LicitacaoMetadados itens={metadadosDaCompra(row)} />
            {(row.orgao.razaoSocial ?? row.orgao.unidade) && (
              <p className="eyebrow">
                {row.orgao.razaoSocial ?? row.orgao.unidade} · PNCP
              </p>
            )}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <AcaoVerDetalhes onClick={() => abrir(row)} />
              {row.linkSistemaOrigem && (
                <SalaDeDisputa href={row.linkSistemaOrigem} />
              )}
            </p>
          </div>
        )}
        defaultSortKey="valorEstimado"
        defaultSortDir="desc"
        pageSize={10}
        sortable
        enableExportCsv
        hideCsvOnMobile
        exportFilename="compras_pncp.csv"
        recordLabel="compras"
        emptyMessage="Nenhuma compra encontrada."
      />
      {selecionada && (
        <LicitacaoDetalheModal
          isOpen
          onClose={fechar}
          title={`Processo ${selecionada.numeroExibicao}`}
          subtitle={selecionada.orgao.razaoSocial ?? undefined}
          badge={
            <>
              <Badge variant="default">{selecionada.situacaoRotulo}</Badge>
              {selecionada.registroDePrecos === true && (
                <Badge variant="default">Registro de preços</Badge>
              )}
            </>
          }
          footer={
            selecionada.linkSistemaOrigem ? (
              <div className="flex w-full justify-end text-xs">
                <SalaDeDisputa href={selecionada.linkSistemaOrigem} />
              </div>
            ) : undefined
          }
          metadados={metadadosDaCompra(selecionada)}
          objeto={selecionada.objeto}
          cartoes={{
            valorEstimado: moedaOuNulo(selecionada.valorEstimado),
            valorHomologado: moedaOuNulo(selecionada.valorHomologado),
            economia: selecionada.economia,
            economiaSituacao: selecionada.valorHomologadoSituacao,
          }}
        >
          <p className="caption">{fraseAnomalia(selecionada)}</p>
          <BlocoItens compra={selecionada} />
        </LicitacaoDetalheModal>
      )}
    </>
  );
}
