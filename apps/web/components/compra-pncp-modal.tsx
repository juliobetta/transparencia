"use client";

import { Badge, fmtCurrency, fmtDate, fmtPercent } from "@transparencia/ui";
import { ExternalLink } from "lucide-react";
import type { CompraPncpLinha } from "@/app/[portalSlug]/licitacoes/view-model-tce";
import { LicitacaoDetalheModal } from "./licitacao-detalhe-modal";

/** Busca de compras do PNCP, sem município: o link de cada compra vem do número de controle (`linkPncp`). */
export const LINK_GERAL_PNCP = "https://pncp.gov.br/app/editais";

export const SEM_VALOR = "—";

/** Valor ausente ou zerado não é dado medido: o cartão some, nunca "R$ 0,00". */
const moedaOuNulo = (valor: number | null): string | null =>
  valor === null || valor <= 0 ? null : fmtCurrency(valor);

export const moeda = (valor: number | null): string =>
  moedaOuNulo(valor) ?? SEM_VALOR;

export const dataDaCompra = (compra: CompraPncpLinha): string =>
  compra.dataExibicao ? fmtDate(compra.dataExibicao) : SEM_VALOR;

const nomeDoOrgao = (compra: CompraPncpLinha): string | null =>
  compra.orgao.unidade ?? compra.orgao.razaoSocial;

/** Número e processo são declarados pela Prefeitura e variam de uma compra para outra: mostrados como vieram, sem supor o significado. */
const camposDeclarados = (compra: CompraPncpLinha) => [
  ...(compra.numeroCompra
    ? [{ rotulo: "Número da compra", valor: compra.numeroCompra }]
    : []),
  ...(compra.processo
    ? [{ rotulo: "Processo (como declarado)", valor: compra.processo }]
    : []),
];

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
  ...camposDeclarados(compra),
];

export function LinkExterno({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-brand hover:text-ink inline-flex items-center gap-1 font-medium hover:underline"
    >
      <span>{children}</span>
      <ExternalLink className="h-3 w-3" aria-hidden="true" />
    </a>
  );
}

/** Registro de preços desconhecido (`null`) nunca vira "é registro de preços": o texto diz que não dá para saber. */
const motivoDescontoNaoAvaliado = (
  registroDePrecos: boolean | null,
): string => {
  if (registroDePrecos === true) {
    return "Desconto nos itens não avaliado: em registro de preços, o valor homologado não é o que foi gasto.";
  }
  if (registroDePrecos === null) {
    return "Desconto nos itens não avaliado: a Prefeitura não informou se a compra é registro de preços.";
  }
  return "Desconto nos itens não avaliado: a compra não é homologada ou não tem itens registrados.";
};

const fraseAnomalia = (compra: CompraPncpLinha): string => {
  const { anomaliaDesconto } = compra;
  if (anomaliaDesconto.situacao === "nao_avaliada") {
    return motivoDescontoNaoAvaliado(compra.registroDePrecos);
  }
  const desconto = anomaliaDesconto.percentualDesconto;
  return desconto === null
    ? "Calculado pela soma dos itens registrados; sem base para o desconto."
    : `Desconto de ${fmtPercent(desconto, 1)} sobre o estimado. Calculado pela soma dos itens registrados.`;
};

const NOTA_MODALIDADE_NAO_INFORMADA =
  "A Prefeitura não informou a modalidade desta compra ao PNCP.";

export interface CompraPncpModalProps {
  compra: CompraPncpLinha;
  onClose: () => void;
}

/** "Detalhes da Licitação" de uma compra do PNCP, no mesmo modal das cidades com portal municipal; os itens ficam no PNCP. */
export function CompraPncpModal({ compra, onClose }: CompraPncpModalProps) {
  return (
    <LicitacaoDetalheModal
      isOpen
      onClose={onClose}
      title="Detalhes da Licitação"
      subtitle={`Compra ${compra.numeroExibicao}${compra.orgao.razaoSocial ? ` · ${compra.orgao.razaoSocial}` : ""}`}
      badge={
        <>
          <Badge variant="default">{compra.situacaoRotulo}</Badge>
          {compra.registroDePrecos === true && (
            <Badge variant="default">Registro de preços</Badge>
          )}
        </>
      }
      footer={
        <div className="flex w-full flex-wrap justify-end gap-x-4 gap-y-1 text-xs">
          {compra.linkSistemaOrigem && (
            <LinkExterno href={compra.linkSistemaOrigem}>
              Sala de Disputa
            </LinkExterno>
          )}
          <LinkExterno href={compra.linkPncp ?? LINK_GERAL_PNCP}>
            Ver no PNCP
          </LinkExterno>
        </div>
      }
      metadados={metadadosDaCompra(compra)}
      objeto={compra.objeto}
      cartoes={{
        valorEstimado: moedaOuNulo(compra.valorEstimado),
        valorHomologado: moedaOuNulo(compra.valorHomologado),
        economia: compra.economia,
        economiaSituacao: compra.valorHomologadoSituacao,
      }}
    >
      {compra.valorHomologadoSituacao === "acima_do_estimado" && (
        <p className="caption">
          O preço homologado ficou acima do estimado. Isso pode ter explicação
          (preço de mercado, quantidade); vale consultar o processo.
        </p>
      )}
      {compra.modalidade === "nao_informada" && (
        <p className="caption">{NOTA_MODALIDADE_NAO_INFORMADA}</p>
      )}
      <p className="caption">{fraseAnomalia(compra)}</p>
      <p className="caption">
        A lista de itens desta compra está no PNCP. Os dados são declarados pela
        Prefeitura; este site não os confere.
      </p>
    </LicitacaoDetalheModal>
  );
}
