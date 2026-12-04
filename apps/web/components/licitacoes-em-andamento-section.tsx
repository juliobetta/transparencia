"use client";

import { BProgress } from "@bprogress/core";
import type {
  LicitacaoEmAndamentoDTO,
  LicitacaoItemDTO,
  LicitacaoSituacaoCodigo,
} from "@transparencia/db";
import {
  Badge,
  type Column,
  cn,
  DenseTable,
  fmtCurrency,
  fmtDate,
  fmtLicitacaoModalidade,
  fmtLicitacaoSituacao,
  fmtLicitacaoSituacaoCodigo,
  fmtPercent,
} from "@transparencia/ui";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Package,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pncpSearchUrlByProcess } from "@/components/compra-pncp-modal";
import { EmpenhosDoProcessoTable } from "@/components/empenhos-do-processo-table";
import { LicitacaoDetalheModal } from "@/components/licitacao-detalhe-modal";
import { somarTotaisDosEmpenhos } from "@/components/totais-dos-empenhos-panel";
import { FONTES_OFICIAIS } from "@/lib/constants/fontes-oficiais";
import { urlLegislacao } from "@/lib/constants/legislacao";

export { fmtLicitacaoSituacao };

export interface LicitacoesEmAndamentoSectionProps {
  licitacoes: LicitacaoEmAndamentoDTO[];
  itensByLicitacao?: Record<string, LicitacaoItemDTO[]>;
  portalSlug?: string;
  ano?: number;
  /** Município do portal ativo (da camada de dados); sem ele o link do PNCP busca só pelo número. */
  municipio?: { nome: string; uf: string; codIbge?: number };
  /** Id do elemento raiz; mude quando houver duas seções na mesma página. */
  sectionId?: string;
  /** Abre o modal a partir de `?numero=` e dos eventos de busca; só uma seção da página deve fazer isso. */
  observarUrl?: boolean;
  /** Oculta o cabeçalho próprio quando a página já apresenta a seção. */
  hideHeader?: boolean;
  /** Oculta a busca da tabela; a página de licitações já filtra por fora. */
  hideSearch?: boolean;
  className?: string;
}

export interface LicitacaoTableRow extends LicitacaoEmAndamentoDTO {
  modalidadeFormatada: string;
  situacaoFormatada: string;
  valorFinal: number | null;
  buscaNormalizada: string;
}

const SITUACAO_BADGE_VARIANT: Record<
  LicitacaoSituacaoCodigo,
  "default" | "warning" | "success"
> = {
  homologada: "success",
  em_andamento: "warning",
  classificada: "default",
  encerrada: "default",
  nao_informada: "default",
  deserta: "default",
  fracassada: "default",
  cancelada: "default",
};

const AVISO_LICITACAO_DERIVADA =
  "Este processo não está na lista de licitações publicada pela Prefeitura. Montamos a ficha a partir dos empenhos (valores reservados para pagar a compra) que citam o processo. O valor é a soma desses empenhos, já descontados os cancelamentos. Não é o valor da licitação nem o homologado.";

const SEM_VALOR_HOMOLOGADO_TEXTO: Record<LicitacaoSituacaoCodigo, string> = {
  em_andamento: "ainda não homologada",
  classificada: "ainda não homologada",
  nao_informada: "ainda não homologada",
  homologada: "valor não informado",
  encerrada: "—",
  deserta: "—",
  fracassada: "—",
  cancelada: "—",
};

/** A compra derivada dos empenhos não tem abertura: a data dela é a do primeiro empenho. */
function rotuloDataAbertura(item: { fonteObjeto?: string | null }) {
  return item.fonteObjeto === "empenhos_do_portal"
    ? "Primeiro empenho"
    : "Abertura";
}

function situacaoBadgeVariant(codigo?: LicitacaoSituacaoCodigo | null) {
  return SITUACAO_BADGE_VARIANT[codigo ?? "nao_informada"];
}

function textoSemValorHomologado(codigo?: LicitacaoSituacaoCodigo | null) {
  return SEM_VALOR_HOMOLOGADO_TEXTO[codigo ?? "nao_informada"];
}

function ValorHomologadoCelula({
  valorHomologado,
  economia,
  situacaoCodigo,
}: {
  valorHomologado?: number | null;
  economia: number | null;
  situacaoCodigo?: LicitacaoSituacaoCodigo | null;
}) {
  if (!valorHomologado || valorHomologado <= 0) {
    return (
      <span className="text-mute2 text-xs">
        {textoSemValorHomologado(situacaoCodigo)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <span className="numeric text-ok-text text-left font-bold tabular-nums">
        {fmtCurrency(valorHomologado)}
      </span>
      {economia !== null && (
        <span className="bg-ok-fill/10 text-ok-text inline-block rounded-sm px-1 py-0.5 text-[10px] font-semibold">
          -{Math.round(economia)}%
        </span>
      )}
    </span>
  );
}

function calcularEconomia(
  valorEstimado?: number | null,
  valorHomologado?: number | null,
): number | null {
  if (valorEstimado && valorHomologado && valorHomologado < valorEstimado) {
    return ((valorEstimado - valorHomologado) / valorEstimado) * 100;
  }
  return null;
}

function getFonteObjetoBadge(fonteObjeto?: string | null): string | undefined {
  if (fonteObjeto === "pncp") return "PNCP";
  if (fonteObjeto === "contrato_local") return "Contrato Local";
  if (fonteObjeto === "empenhos_do_portal") return "Derivada dos empenhos";
  return undefined;
}

interface FromContratoState {
  contratoNumero?: string;
  ano?: number;
  portalSlug?: string;
}

export function LicitacoesEmAndamentoSection({
  licitacoes = [],
  itensByLicitacao,
  portalSlug,
  ano,
  municipio,
  sectionId = "licitacoes-em-andamento",
  observarUrl = true,
  hideHeader = false,
  hideSearch = true,
  className,
}: LicitacoesEmAndamentoSectionProps) {
  const [selectedLicitacaoForItens, setSelectedLicitacaoForItens] =
    useState<LicitacaoTableRow | null>(null);
  const [empenhosDaSelecionada, setEmpenhosDaSelecionada] = useState<{
    licitacaoId: string;
    totalEmpenhos: number;
  } | null>(null);
  const selecionadaId = selectedLicitacaoForItens?.licitacaoId;
  const registrarTotalEmpenhos = useCallback(
    (totalEmpenhos: number) => {
      if (selecionadaId)
        setEmpenhosDaSelecionada({ licitacaoId: selecionadaId, totalEmpenhos });
    },
    [selecionadaId],
  );
  const [openedFromSearch, setOpenedFromSearch] = useState(false);
  const [fromContrato, setFromContrato] = useState<FromContratoState | null>(
    null,
  );
  const [highlightedNumero, setHighlightedNumero] = useState<string | null>(
    null,
  );

  const handleCloseModal = useCallback(() => {
    setSelectedLicitacaoForItens(null);
    setOpenedFromSearch(false);
    setFromContrato(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("numero")) {
        url.searchParams.delete("numero");
      }
      if (ano) {
        url.searchParams.set("ano", String(ano));
      } else {
        url.searchParams.delete("ano");
      }
      window.history.replaceState(
        {},
        "",
        url.pathname + (url.search ? url.search : "") + (url.hash || ""),
      );
    }
  }, [ano]);

  const handleBack = useCallback(() => {
    if (fromContrato) {
      const contratoInfo = { ...fromContrato };
      setSelectedLicitacaoForItens(null);
      setOpenedFromSearch(false);
      setFromContrato(null);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.delete("numero");
        if (contratoInfo.contratoNumero) {
          url.searchParams.set("contratoNumero", contratoInfo.contratoNumero);
        }
        url.hash = "contratos-servicos-vigentes";
        window.history.replaceState(
          {},
          "",
          url.pathname + url.search + url.hash,
        );
      }
      window.dispatchEvent(
        new CustomEvent("contrato:selected", {
          detail: {
            numero: contratoInfo.contratoNumero,
            contratoNumero: contratoInfo.contratoNumero,
            ano: contratoInfo.ano,
            portalSlug: contratoInfo.portalSlug || portalSlug,
          },
        }),
      );
    } else if (openedFromSearch) {
      handleCloseModal();
    }
  }, [fromContrato, openedFromSearch, handleCloseModal, portalSlug]);

  const handleOpenRowDetails = useCallback((row: LicitacaoTableRow) => {
    setOpenedFromSearch(false);
    setFromContrato(null);
    setSelectedLicitacaoForItens(row);
    if (typeof window !== "undefined" && row.licitacaoNumero) {
      const url = new URL(window.location.href);
      url.searchParams.set("numero", row.licitacaoNumero);
      url.hash = "licitacoes-em-andamento";
      window.history.pushState({}, "", url.pathname + url.search + url.hash);
    }
  }, []);
  const [dynamicItensByLicitacao, setDynamicItensByLicitacao] = useState<
    Record<string, LicitacaoItemDTO[]>
  >({});
  const [loadingDetails, setLoadingDetails] = useState(false);
  const hasCheckedDeepLinkRef = useRef(false);
  const tableScrollRef = useRef<HTMLDivElement>(null);

  // Ordena primeiro por valor decrescente (destaque para compras mais caras)
  const sortedByRelevance = useMemo(() => {
    return [...licitacoes].sort((a, b) => {
      const valA = a.valorEstimado ?? a.valor ?? 0;
      const valB = b.valorEstimado ?? b.valor ?? 0;
      if (valB !== valA) return valB - valA;
      const dataA = a.dataAbertura ?? "";
      const dataB = b.dataAbertura ?? "";
      return dataB.localeCompare(dataA);
    });
  }, [licitacoes]);

  // Mapeamento enriquecido para a tabela
  const tableData: LicitacaoTableRow[] = useMemo(() => {
    return sortedByRelevance.map((item) => {
      const valorNum = item.valorEstimado ?? item.valor ?? null;
      const modalidadeFmt = fmtLicitacaoModalidade(item.modalidade);
      const situacaoFmt = fmtLicitacaoSituacaoCodigo(
        item.situacaoCodigo,
        item.situacao,
      );

      const situacaoNorm = (item.situacao || "em andamento")
        .toLowerCase()
        .trim();
      const termosSituacao = (() => {
        if (
          situacaoNorm === "em_andamento" ||
          situacaoNorm === "em andamento" ||
          situacaoNorm === "andamento"
        ) {
          return ["em andamento", "andamento"];
        }
        if (situacaoNorm === "aberta" || situacaoNorm === "em aberto") {
          return ["aberta", "em aberto"];
        }
        return [situacaoNorm, situacaoNorm.replace(/_/g, " ")];
      })();

      // Normaliza termos de busca para suportar consultas sem acentuação e formatos alternativos
      const buscaNorm = [
        item.objeto,
        item.discriminacao,
        item.licitacaoNumero,
        item.entidadeNome,
        item.modalidade,
        item.modalidade ? item.modalidade.replace(/_/g, " ") : "",
        modalidadeFmt,
        situacaoFmt,
        item.fonteObjeto,
        ...termosSituacao,
        item.ano ? String(item.ano) : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

      return {
        ...item,
        modalidadeFormatada: modalidadeFmt,
        situacaoFormatada: situacaoFmt,
        valorFinal:
          typeof valorNum === "number" && valorNum > 0 ? valorNum : null,
        buscaNormalizada: buscaNorm,
      };
    });
  }, [sortedByRelevance]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!observarUrl) return;
    if (tableData.length === 0) return;

    const checkAndOpenLicitacao = async (
      targetNumero?: string | null,
      searchDetail?: {
        id?: string;
        numero?: string;
        objeto?: string;
        modalidade?: string | null;
        status?: string | null;
        statusCodigo?: LicitacaoSituacaoCodigo | null;
        valor?: number;
        linkSistemaOrigem?: string | null;
        ano?: number;
        portalSlug?: string;
      },
    ) => {
      const urlParams =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      const numero = targetNumero ?? urlParams?.get("numero");
      if (!numero && !searchDetail) {
        setSelectedLicitacaoForItens(null);
        setOpenedFromSearch(false);
        setFromContrato(null);
        setHighlightedNumero(null);
        return;
      }
      if (!numero) return;

      setHighlightedNumero(numero);
      const cleanNum = numero.trim();
      const match = tableData.find((t) => {
        if (!t) return false;
        if (
          searchDetail?.ano &&
          (t.ano ?? ano) &&
          (t.ano ?? ano) !== searchDetail.ano
        ) {
          return false;
        }
        if (t.licitacaoNumero === cleanNum || t.licitacaoId === cleanNum)
          return true;
        if (t.licitacaoNumero && cleanNum) {
          return (
            t.licitacaoNumero.replace(/^0+/, "") === cleanNum.replace(/^0+/, "")
          );
        }
        return false;
      });

      if (match) {
        setSelectedLicitacaoForItens(match);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("licitacao:loaded", { detail: { id: cleanNum } }),
          );
          BProgress.done();
        }
        return;
      }

      // Se não estiver na tabela pré-carregada (ex: processo já homologado), busca via API ou constrói a partir dos dados do evento
      const urlAno = urlParams?.get("ano")
        ? Number(urlParams.get("ano"))
        : undefined;
      const targetSlug = searchDetail?.portalSlug || portalSlug;
      const targetAno = searchDetail?.ano || urlAno || ano;

      if (targetSlug) {
        setLoadingDetails(true);
        if (typeof window !== "undefined") {
          BProgress.start();
        }
        try {
          const res = await fetch(
            `/api/${encodeURIComponent(targetSlug)}/licitacoes/details?numero=${encodeURIComponent(cleanNum)}${targetAno ? `&ano=${targetAno}` : ""}`,
          );
          if (res.ok) {
            const data = await res.json();
            if (data.licitacao) {
              const item = data.licitacao;
              const modalidadeFmt = fmtLicitacaoModalidade(item.modalidade);
              const situacaoFmt = fmtLicitacaoSituacaoCodigo(
                item.situacaoCodigo,
                item.situacao,
              );
              const tableRow: LicitacaoTableRow = {
                ...item,
                modalidadeFormatada: modalidadeFmt,
                situacaoFormatada: situacaoFmt,
                valorFinal: item.valorEstimado ?? item.valor ?? null,
                buscaNormalizada: "",
              };
              if (Array.isArray(data.itens) && data.itens.length > 0) {
                setDynamicItensByLicitacao((prev) => ({
                  ...prev,
                  [item.licitacaoNumero]: data.itens,
                }));
              }
              setSelectedLicitacaoForItens(tableRow);
              if (typeof window !== "undefined") {
                window.dispatchEvent(
                  new CustomEvent("licitacao:loaded", {
                    detail: { id: cleanNum },
                  }),
                );
              }
              return;
            }
          }
        } catch (_err) {
          // Fallback silencioso para dados de busca se a requisição falhar
        } finally {
          setLoadingDetails(false);
          if (typeof window !== "undefined") {
            BProgress.done();
          }
        }
      }

      // Fallback gracioso com dados da busca caso a API falhe ou não tenha portalSlug
      if (searchDetail && (searchDetail.numero || searchDetail.objeto)) {
        const modalidadeFmt = fmtLicitacaoModalidade(searchDetail.modalidade);
        const situacaoCodigoBusca =
          searchDetail.statusCodigo ?? "nao_informada";
        const situacaoFmt = fmtLicitacaoSituacaoCodigo(
          situacaoCodigoBusca,
          searchDetail.status,
        );
        const fallbackRow: LicitacaoTableRow = {
          licitacaoId: searchDetail.id || cleanNum,
          portalSlug: targetSlug || "",
          ano: targetAno || new Date().getFullYear(),
          empresaId: "",
          entidadeNome: null,
          licitacaoNumero: searchDetail.numero || cleanNum,
          modalidade: searchDetail.modalidade || "",
          objeto: searchDetail.objeto || "",
          discriminacao: null,
          valor: searchDetail.valor ?? null,
          valorEstimado: searchDetail.valor ?? null,
          valorHomologado:
            situacaoCodigoBusca === "homologada"
              ? (searchDetail.valor ?? null)
              : null,
          situacao: searchDetail.status || "",
          situacaoCodigo: situacaoCodigoBusca,
          dataAbertura: null,
          carona: null,
          fonteObjeto: "municipal",
          linkSistemaOrigem: searchDetail.linkSistemaOrigem || null,
          modalidadeFormatada: modalidadeFmt,
          situacaoFormatada: situacaoFmt,
          valorFinal: searchDetail.valor ?? null,
          buscaNormalizada: "",
        };
        setSelectedLicitacaoForItens(fallbackRow);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("licitacao:loaded", { detail: { id: cleanNum } }),
          );
          BProgress.done();
        }
      }
    };

    if (!hasCheckedDeepLinkRef.current) {
      hasCheckedDeepLinkRef.current = true;
      checkAndOpenLicitacao();
    }

    const handleCustomSelect = (e: Event) => {
      const customEvent = e as CustomEvent<{
        numero?: string;
        id?: string;
        fromSearch?: boolean;
        fromContrato?: FromContratoState;
        objeto?: string;
        modalidade?: string | null;
        status?: string | null;
        statusCodigo?: LicitacaoSituacaoCodigo | null;
        valor?: number;
        linkSistemaOrigem?: string | null;
        ano?: number;
        portalSlug?: string;
      }>;
      const num = customEvent.detail?.numero || customEvent.detail?.id;
      if (num) {
        if (customEvent.detail?.fromContrato) {
          setFromContrato(customEvent.detail.fromContrato);
          setOpenedFromSearch(false);
        } else if (customEvent.detail?.fromSearch) {
          setOpenedFromSearch(true);
          setFromContrato(null);
        } else {
          setOpenedFromSearch(false);
          setFromContrato(null);
        }
        checkAndOpenLicitacao(num, customEvent.detail);
      }
    };

    const handlePopState = () => {
      const urlParams =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      const numero = urlParams?.get("numero");
      if (!numero) {
        setSelectedLicitacaoForItens(null);
        setOpenedFromSearch(false);
        setFromContrato(null);
        setHighlightedNumero(null);
        return;
      }
      checkAndOpenLicitacao();
    };

    window.addEventListener("licitacao:selected", handleCustomSelect);
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("licitacao:selected", handleCustomSelect);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [tableData, portalSlug, ano, observarUrl]);

  // Lista só de compras derivadas dos empenhos: não há abertura nem valor estimado, só o que foi empenhado.
  const apenasDerivadasDosEmpenhos =
    tableData.length > 0 &&
    tableData.every((item) => item.fonteObjeto === "empenhos_do_portal");

  // Totais da lista inteira (não da página), só quando todas as compras vêm dos empenhos.
  const totaisDosEmpenhos = apenasDerivadasDosEmpenhos
    ? somarTotaisDosEmpenhos(tableData)
    : null;

  const columns: Column<LicitacaoTableRow>[] = [
    {
      header: "Processo",
      accessorKey: "licitacaoNumero",
      sortable: true,
      className:
        "w-px whitespace-nowrap font-bold numeric text-left text-ink tabular-nums",
      renderCell: (row) => (
        <button
          type="button"
          onClick={() => handleOpenRowDetails(row)}
          className="numeric text-ink hover:text-brand cursor-pointer text-left font-bold hover:underline"
          title="Ver detalhes da licitação"
        >
          {row.licitacaoNumero || "S/N"}
        </button>
      ),
    },
    {
      header: "Objeto",
      accessorKey: "objeto",
      sortable: true,
      className: "min-w-[160px] max-w-[240px] text-ink",
      renderCell: (row) => (
        <p
          className="text-ink line-clamp-2 text-xs leading-relaxed"
          title={row.objeto}
        >
          {row.objeto || "—"}
        </p>
      ),
    },
    {
      header: "Modalidade",
      accessorKey: "modalidadeFormatada",
      sortable: true,
      className: "min-w-[7rem] max-w-[9rem] text-mute2",
    },
    {
      header: apenasDerivadasDosEmpenhos ? "Primeiro empenho" : "Abertura",
      accessorKey: "dataAbertura",
      sortable: true,
      className: "whitespace-nowrap numeric text-left text-mute2 tabular-nums",
      renderCell: (row) => {
        if (!row.dataAbertura) return "Não informada";
        return (
          <>
            {fmtDate(row.dataAbertura)}
            {row.fonteObjeto === "empenhos_do_portal" &&
              !apenasDerivadasDosEmpenhos && (
                <span className="caption ml-1 font-normal">
                  primeiro empenho
                </span>
              )}
          </>
        );
      },
    },
    {
      header: apenasDerivadasDosEmpenhos ? "Empenhado" : "Valor Est.",
      accessorKey: "valorFinal",
      sortable: true,
      align: "right",
      className: "whitespace-nowrap",
      footer: totaisDosEmpenhos ? (
        <span className="numeric text-ink font-bold">
          {fmtCurrency(totaisDosEmpenhos.empenhado)}
        </span>
      ) : undefined,
      renderCell: (row) => {
        if (typeof row.valorFinal === "number" && row.valorFinal > 0) {
          return (
            <span className="numeric text-ink text-left font-bold tabular-nums">
              {fmtCurrency(row.valorFinal)}
              {row.fonteObjeto === "empenhos_do_portal" &&
                !apenasDerivadasDosEmpenhos && (
                  <span className="caption ml-1 font-normal">empenhado</span>
                )}
            </span>
          );
        }
        return <span className="text-mute3 text-xs italic">Não divulgado</span>;
      },
      exportValue: (row) => (row.valorFinal !== null ? row.valorFinal : ""),
    },
    ...(totaisDosEmpenhos
      ? [
          {
            header: "Entregue e conferido",
            accessorKey: "valorLiquidado" as const,
            sortable: true,
            align: "right" as const,
            className: "whitespace-nowrap",
            footer: (
              <span className="numeric text-ink font-bold">
                {fmtCurrency(totaisDosEmpenhos.liquidado)}
              </span>
            ),
            renderCell: (row: LicitacaoTableRow) => (
              <span className="numeric text-ink text-left tabular-nums">
                {fmtCurrency(row.valorLiquidado ?? 0)}
              </span>
            ),
            exportValue: (row: LicitacaoTableRow) => row.valorLiquidado ?? "",
          },
        ]
      : []),
    ...(totaisDosEmpenhos
      ? [
          {
            header: "Pago",
            accessorKey: "valorPago" as const,
            sortable: true,
            align: "right" as const,
            className: "whitespace-nowrap",
            footer: (
              <span className="numeric text-ink font-bold">
                {fmtCurrency(totaisDosEmpenhos.pago)}
              </span>
            ),
            renderCell: (row: LicitacaoTableRow) => (
              <span className="numeric text-ink text-left tabular-nums">
                {fmtCurrency(row.valorPago ?? 0)}
              </span>
            ),
            exportValue: (row: LicitacaoTableRow) => row.valorPago ?? "",
          },
        ]
      : []),
    {
      header: "Órgão",
      accessorKey: "entidadeNome",
      exportOnly: true,
      exportValue: (row) => row.entidadeNome ?? "",
    },
    {
      header: "Homologado",
      accessorKey: "valorHomologado",
      exportOnly: true,
      exportValue: (row) => (row.valorHomologado ? row.valorHomologado : ""),
    },
    {
      header: "Situação",
      accessorKey: "situacaoFormatada",
      exportOnly: true,
    },
  ];

  const renderDerivadaExpandedRow = (row: LicitacaoTableRow) => {
    const empenhado = row.valorEmpenhadoLiquido ?? row.valorFinal ?? 0;
    const pago = row.valorPago ?? 0;
    const percentualPago =
      empenhado > 0 ? Math.min(100, (pago / empenhado) * 100) : 0;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">
            {getFonteObjetoBadge("empenhos_do_portal")}
          </Badge>
        </div>
        <p className="text-ink">{row.objeto || "—"}</p>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="eyebrow">Processo</dt>
            <dd className="numeric text-ink mt-1 text-left tabular-nums">
              {row.licitacaoNumero || "S/N"}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Entregue e conferido</dt>
            <dd className="text-ink mt-1 font-bold tabular-nums">
              {fmtCurrency(row.valorLiquidado ?? 0)}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Pago</dt>
            <dd className="text-ink mt-1 font-bold tabular-nums">
              {fmtCurrency(pago)}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Falta pagar</dt>
            <dd className="text-warn-text mt-1 font-bold tabular-nums">
              {fmtCurrency(Math.max(empenhado - pago, 0))}
            </dd>
          </div>
        </dl>
        <div className="space-y-1.5">
          <div
            className="bg-line h-1 w-full overflow-hidden rounded-full"
            role="progressbar"
            aria-label="Percentual do empenhado já pago"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentualPago}
          >
            <div
              className="bg-brand-fill h-full"
              style={{
                width: `${percentualPago > 0 ? Math.max(percentualPago, 1) : 0}%`,
              }}
            />
          </div>
          <p className="caption tabular-nums">
            {fmtPercent(percentualPago)} do empenhado foi pago
          </p>
        </div>
        {row.entidadeNome && (
          <p className="caption uppercase">{row.entidadeNome}</p>
        )}
        <div>
          <button
            type="button"
            onClick={() => handleOpenRowDetails(row)}
            className="text-brand-text inline-flex min-h-11 cursor-pointer items-center underline underline-offset-2"
            title="Visualizar detalhes da licitação"
          >
            Ver detalhes
          </button>
        </div>
      </div>
    );
  };

  const renderLicitacaoExpandedRow = (row: LicitacaoTableRow) => {
    const valorEst = row.valorEstimado ?? row.valorFinal;
    const fonteBadge = getFonteObjetoBadge(row.fonteObjeto);
    if (row.fonteObjeto === "empenhos_do_portal") {
      return renderDerivadaExpandedRow(row);
    }
    return (
      <div className="space-y-4">
        <p className="text-ink">{row.objeto || "—"}</p>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="eyebrow">Modalidade</dt>
            <dd className="text-ink mt-1">{row.modalidadeFormatada}</dd>
          </div>
          <div>
            <dt className="eyebrow">{rotuloDataAbertura(row)}</dt>
            <dd className="numeric text-ink mt-1 text-left tabular-nums">
              {row.dataAbertura ? fmtDate(row.dataAbertura) : "Não informada"}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Situação</dt>
            <dd className="mt-1">
              <Badge variant={situacaoBadgeVariant(row.situacaoCodigo)}>
                {row.situacaoFormatada}
              </Badge>
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Homologação</dt>
            <dd className="mt-1">
              <ValorHomologadoCelula
                valorHomologado={row.valorHomologado}
                situacaoCodigo={row.situacaoCodigo}
                economia={calcularEconomia(valorEst, row.valorHomologado)}
              />
            </dd>
          </div>
        </dl>
        {(row.entidadeNome || fonteBadge) && (
          <p className="caption uppercase">
            {[row.entidadeNome, fonteBadge].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenRowDetails(row)}
            className="text-brand-text inline-flex min-h-11 cursor-pointer items-center underline underline-offset-2"
            title="Visualizar detalhes da licitação"
          >
            Ver detalhes
          </button>
          {row.linkSistemaOrigem && (
            <a
              href={row.linkSistemaOrigem}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-text inline-flex min-h-11 items-center gap-1 underline underline-offset-2"
            >
              Sala de Disputa
              <ExternalLink
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
            </a>
          )}
        </div>
      </div>
    );
  };

  const renderLicitacaoMobileRow = (row: LicitacaoTableRow) => {
    const isHighlighted =
      highlightedNumero &&
      (row.licitacaoNumero === highlightedNumero ||
        row.licitacaoId === highlightedNumero);
    const valorEst = row.valorEstimado ?? row.valorFinal;

    return {
      resumo: (
        <div
          id={`licitacao-card-${row.licitacaoNumero || row.licitacaoId}`}
          className={cn(
            "space-y-1",
            isHighlighted && "ring-brand animate-pulse ring-2 ring-offset-2",
          )}
        >
          <div className="flex items-baseline justify-between gap-3">
            <button
              type="button"
              onClick={() => handleOpenRowDetails(row)}
              className="numeric text-ink hover:text-brand cursor-pointer text-left text-sm font-bold hover:underline"
              title="Ver detalhes da licitação"
            >
              {row.licitacaoNumero || "S/N"}
            </button>
            <span className="numeric text-ink shrink-0 text-left text-sm font-bold tabular-nums">
              {valorEst ? fmtCurrency(valorEst) : "Não divulgado"}
              {row.fonteObjeto === "empenhos_do_portal" && valorEst && (
                <span className="caption ml-1 font-normal">empenhado</span>
              )}
            </span>
          </div>
          <p className="text-ink line-clamp-2 text-xs leading-snug">
            {row.objeto}
          </p>
          <div className="text-mute2 flex items-center justify-between gap-3 text-[11px]">
            <span className="flex flex-wrap items-center gap-1.5">
              <Badge variant={situacaoBadgeVariant(row.situacaoCodigo)}>
                {row.situacaoFormatada}
              </Badge>
              <span>{row.modalidadeFormatada}</span>
            </span>
            <span className="numeric text-left tabular-nums">
              {row.dataAbertura ? fmtDate(row.dataAbertura) : "Não informada"}
              {row.dataAbertura && row.fonteObjeto === "empenhos_do_portal" && (
                <span className="caption ml-1 font-normal">
                  primeiro empenho
                </span>
              )}
            </span>
          </div>
        </div>
      ),
      detalhes: null,
    };
  };

  const revealRowId =
    highlightedNumero === null
      ? null
      : (tableData.find(
          (item) =>
            item.licitacaoNumero === highlightedNumero ||
            item.licitacaoId === highlightedNumero ||
            item.licitacaoNumero?.replace(/^0+/, "") ===
              highlightedNumero.replace(/^0+/, ""),
        )?.licitacaoId ?? null);

  const totalProcessos = licitacoes.length;

  return (
    <section
      id={sectionId}
      aria-labelledby="licitacoes-em-andamento-heading"
      className={cn("scroll-mt-6 space-y-6", className)}
    >
      {hideHeader ? null : (
        <div className="border-ink flex flex-col justify-between gap-2 border-t-2 pt-8 sm:flex-row sm:items-baseline">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="licitacoes-em-andamento-heading">
                Licitações Abertas e em Andamento
              </h2>
            </div>
            <p className="text-mute2 mt-1 max-w-3xl text-xs leading-relaxed sm:text-sm">
              Audite preventivamente as compras públicas em andamento antes da
              adjudicação e homologação de contratos pelo município. Descrições
              e itens são enriquecidos e integrados diretamente com o{" "}
              <a
                href={FONTES_OFICIAIS.pncp.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-text inline-flex items-center gap-0.5 font-medium hover:underline"
              >
                PNCP (Portal Nacional de Contratações Públicas)
                <ExternalLink className="inline h-3 w-3" />
              </a>
              , com fundamento no{" "}
              <a
                href={urlLegislacao("lei14133", "art174")}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-text inline-flex items-center gap-0.5 font-medium hover:underline"
              >
                Art. 174 da Lei 14.133/2021
                <ExternalLink className="inline h-3 w-3" />
              </a>
              , e cruzados com os contratos locais para eliminação de
              truncamentos.
            </p>
          </div>
          <span
            className="text-mute2 shrink-0 text-xs font-medium"
            aria-live="polite"
          >
            {totalProcessos}{" "}
            {totalProcessos === 1
              ? "processo em aberto"
              : "processos em aberto"}
          </span>
        </div>
      )}

      {totalProcessos === 0 ? (
        <div className="border-line bg-page rounded-md border p-8 text-center">
          <p className="text-ink text-sm font-medium">
            Nenhuma licitação em andamento ou aberta encontrada para este
            exercício.
          </p>
          <p className="text-mute3 mt-1 text-xs">
            Novos editais e processos de contratação publicados pelos órgãos
            municipais aparecerão aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Tabela Completa via DenseTable */}
          <div className="space-y-3">
            {hideHeader ? null : (
              <div className="flex items-center justify-between">
                <h3 className="eyebrow">
                  Relação Completa de Licitações em Aberto
                </h3>
              </div>
            )}
            <DenseTable
              data={tableData}
              columns={columns}
              renderMobileRow={renderLicitacaoMobileRow}
              renderExpandedRow={renderLicitacaoExpandedRow}
              hideCsvOnMobile
              revealRowId={revealRowId}
              hideSearch={hideSearch}
              searchPlaceholder="Buscar por objeto, edital, órgão, modalidade ou situação..."
              searchableKeys={[
                "objeto",
                "discriminacao",
                "licitacaoNumero",
                "entidadeNome",
                "modalidadeFormatada",
                "situacaoFormatada",
                "situacao",
                "buscaNormalizada",
              ]}
              pageSize={10}
              sortable={true}
              defaultSortKey="valorFinal"
              defaultSortDir="desc"
              enableExportCsv={true}
              exportFilename="licitacoes_em_andamento.csv"
              recordLabel="licitações"
              rowKey="licitacaoId"
              footerLabel={
                totaisDosEmpenhos
                  ? `Total dos ${tableData.length} processos (soma dos empenhos)`
                  : undefined
              }
              footerSummary={
                totaisDosEmpenhos && (
                  <dl
                    aria-label="Soma exata dos empenhos de todos os processos da lista"
                    className="text-mute2 flex flex-wrap gap-x-6 gap-y-1 sm:hidden"
                  >
                    <div className="flex gap-1.5">
                      <dt>Empenhado:</dt>
                      <dd className="numeric text-ink text-left font-semibold">
                        {fmtCurrency(totaisDosEmpenhos.empenhado)}
                      </dd>
                    </div>
                    <div className="flex gap-1.5">
                      <dt>Entregue e conferido:</dt>
                      <dd className="numeric text-ink text-left font-semibold">
                        {fmtCurrency(totaisDosEmpenhos.liquidado)}
                      </dd>
                    </div>
                    <div className="flex gap-1.5">
                      <dt>Pago:</dt>
                      <dd className="numeric text-ink text-left font-semibold">
                        {fmtCurrency(totaisDosEmpenhos.pago)}
                      </dd>
                    </div>
                  </dl>
                )
              }
            />
          </div>
        </div>
      )}

      {selectedLicitacaoForItens &&
        (() => {
          const itens =
            dynamicItensByLicitacao[
              selectedLicitacaoForItens.licitacaoNumero
            ] ??
            itensByLicitacao?.[selectedLicitacaoForItens.licitacaoNumero] ??
            [];

          const temEmpenhos =
            empenhosDaSelecionada?.licitacaoId ===
              selectedLicitacaoForItens.licitacaoId &&
            empenhosDaSelecionada.totalEmpenhos > 0;
          const ehDerivadaDosEmpenhos =
            selectedLicitacaoForItens.fonteObjeto === "empenhos_do_portal";

          return (
            <LicitacaoDetalheModal
              isOpen
              onClose={handleCloseModal}
              onBack={fromContrato || openedFromSearch ? handleBack : undefined}
              backLabel={
                fromContrato
                  ? `Voltar ao Contrato${fromContrato.contratoNumero ? ` nº ${fromContrato.contratoNumero}` : ""}`
                  : "Voltar aos resultados da busca"
              }
              zIndex={openedFromSearch || fromContrato ? "z-[60]" : undefined}
              title={`Processo ${selectedLicitacaoForItens.licitacaoNumero || "S/N"}`}
              subtitle={
                selectedLicitacaoForItens.entidadeNome || "Licitação Pública"
              }
              badge={(() => {
                if (!selectedLicitacaoForItens) return undefined;
                const { situacaoCodigo, situacaoFormatada } =
                  selectedLicitacaoForItens;
                if (ehDerivadaDosEmpenhos) {
                  return (
                    <Badge variant="default">
                      {getFonteObjetoBadge("empenhos_do_portal")}
                    </Badge>
                  );
                }
                return (
                  <Badge variant={situacaoBadgeVariant(situacaoCodigo)}>
                    {situacaoFormatada}
                  </Badge>
                );
              })()}
              footer={
                selectedLicitacaoForItens ? (
                  <div className="flex w-full items-center justify-between text-xs">
                    <span className="text-mute2">
                      {!ehDerivadaDosEmpenhos &&
                        `${itens.length} itens listados`}
                    </span>
                    {ehDerivadaDosEmpenhos && (
                      <a
                        href={pncpSearchUrlByProcess(
                          selectedLicitacaoForItens.licitacaoNumero,
                          selectedLicitacaoForItens.ano,
                          municipio,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Busca pelo número do processo${municipio ? ` em ${municipio.nome}` : ""}; ele pode não estar no PNCP`}
                        className="text-brand hover:text-ink inline-flex items-center gap-1 font-medium hover:underline"
                      >
                        <span>Consultar no PNCP</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    {selectedLicitacaoForItens.linkSistemaOrigem && (
                      <a
                        href={selectedLicitacaoForItens.linkSistemaOrigem}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand hover:text-ink inline-flex items-center gap-1 font-medium hover:underline"
                      >
                        <span>Abrir Sala de Disputa no PNCP</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                ) : undefined
              }
              notice={
                <>
                  {selectedLicitacaoForItens.fonteObjeto ===
                    "empenhos_do_portal" && (
                    <p
                      className="border-line bg-line2 text-ink rounded-md border px-4 py-3 text-xs"
                      data-testid="aviso-licitacao-derivada"
                    >
                      {AVISO_LICITACAO_DERIVADA}
                    </p>
                  )}
                  {selectedLicitacaoForItens.ano &&
                    ano &&
                    selectedLicitacaoForItens.ano !== ano && (
                      <div className="border-warn-text/30 bg-warn-fill/10 text-warn-text flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="text-warn-text h-4 w-4 shrink-0" />
                          <span>
                            Este processo pertence ao exercício de{" "}
                            <strong className="font-semibold">
                              {selectedLicitacaoForItens.ano}
                            </strong>{" "}
                            (você está navegando no painel de{" "}
                            <strong className="font-semibold">{ano}</strong>).
                          </span>
                        </div>
                        <Link
                          href={`/${portalSlug || "portal"}/licitacoes?ano=${selectedLicitacaoForItens.ano}&numero=${encodeURIComponent(selectedLicitacaoForItens.licitacaoNumero || "")}#licitacoes-em-andamento`}
                          className="text-warn-text decoration-warn-text/40 hover:text-ink inline-flex items-center gap-1 font-semibold underline underline-offset-2 transition-colors"
                        >
                          <span>
                            Mudar painel para {selectedLicitacaoForItens.ano}
                          </span>
                        </Link>
                      </div>
                    )}
                </>
              }
              metadados={[
                {
                  rotulo: "Órgão Licitante",
                  valor:
                    selectedLicitacaoForItens.entidadeNome || "Não informado",
                  destaque: true,
                },
                {
                  rotulo: "Modalidade",
                  valor:
                    selectedLicitacaoForItens.modalidadeFormatada ||
                    fmtLicitacaoModalidade(
                      selectedLicitacaoForItens.modalidade,
                    ),
                },
                {
                  rotulo:
                    selectedLicitacaoForItens.fonteObjeto ===
                    "empenhos_do_portal"
                      ? "Primeiro empenho"
                      : "Data de Abertura",
                  valor: selectedLicitacaoForItens.dataAbertura
                    ? fmtDate(selectedLicitacaoForItens.dataAbertura)
                    : "Não informada",
                },
                {
                  rotulo: "Exercício",
                  valor: selectedLicitacaoForItens.ano || "—",
                },
              ]}
              beforeObject={
                selectedLicitacaoForItens.fontesRecursos && (
                  <div className="border-brand/30 bg-brand/10 rounded-md border p-3.5 sm:p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-brand text-xs font-semibold tracking-wider uppercase">
                        Fonte de Recursos / Destinação Orçamentária
                      </span>
                      <a
                        href={urlLegislacao("lei14133Ato20212024", "art18")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand inline-flex items-center gap-1 text-xs font-medium hover:underline"
                        title="Art. 18, VIII da Lei 14.133/2021"
                      >
                        <span>Art. 18 da Lei 14.133/21</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedLicitacaoForItens.fontesRecursos
                        .split(";")
                        .map((fonte) => fonte.trim())
                        .filter((cleanFonte) => cleanFonte.length > 0)
                        .map((cleanFonte) => (
                          <span
                            key={cleanFonte}
                            className="border-brand/30 bg-page text-brand inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium"
                          >
                            {cleanFonte}
                          </span>
                        ))}
                    </div>
                  </div>
                )
              }
              objeto={selectedLicitacaoForItens.objeto}
              complemento={selectedLicitacaoForItens.discriminacao}
              valoresEmpenhados={(() => {
                if (
                  selectedLicitacaoForItens.fonteObjeto !== "empenhos_do_portal"
                )
                  return undefined;
                return {
                  valorEmpenhado:
                    selectedLicitacaoForItens.valorEmpenhadoLiquido ?? null,
                  valorLiquidado:
                    selectedLicitacaoForItens.valorLiquidado ?? null,
                  valorPago: selectedLicitacaoForItens.valorPago ?? null,
                };
              })()}
              cartoes={{
                valorEstimado: (() => {
                  const estimado =
                    selectedLicitacaoForItens.valorFinal ||
                    selectedLicitacaoForItens.valorEstimado ||
                    selectedLicitacaoForItens.valor;
                  return estimado ? fmtCurrency(estimado) : "Não divulgado";
                })(),
                valorHomologado: selectedLicitacaoForItens.valorHomologado
                  ? fmtCurrency(selectedLicitacaoForItens.valorHomologado)
                  : textoSemValorHomologado(
                      selectedLicitacaoForItens.situacaoCodigo,
                    ),
                economia: (() => {
                  const estimado =
                    selectedLicitacaoForItens.valorFinal ??
                    selectedLicitacaoForItens.valorEstimado ??
                    selectedLicitacaoForItens.valor;
                  const homologado = selectedLicitacaoForItens.valorHomologado;
                  if (!estimado || !homologado || estimado <= homologado)
                    return null;
                  const valor = estimado - homologado;
                  return { valor, percentual: (valor / estimado) * 100 };
                })(),
              }}
            >
              {portalSlug &&
                selectedLicitacaoForItens.licitacaoNumero &&
                selectedLicitacaoForItens.empresaId && (
                  <EmpenhosDoProcessoTable
                    key={selectedLicitacaoForItens.licitacaoId}
                    portalSlug={portalSlug}
                    licitacaoNumero={selectedLicitacaoForItens.licitacaoNumero}
                    ano={selectedLicitacaoForItens.ano}
                    empresaId={selectedLicitacaoForItens.empresaId}
                    modalidade={selectedLicitacaoForItens.modalidade}
                    origem={ehDerivadaDosEmpenhos ? "derivada" : "licitacao"}
                    onTotalCarregado={registrarTotalEmpenhos}
                  />
                )}
              {!ehDerivadaDosEmpenhos && (
                <div className="space-y-2.5">
                  {!(itens.length === 0 && temEmpenhos && !loadingDetails) && (
                    <h3>Itens Licitados</h3>
                  )}
                  {(() => {
                    if (itens.length === 0 && temEmpenhos && !loadingDetails) {
                      // os empenhos acima já mostram o que foi comprado; sobra só o caminho para o edital
                      return selectedLicitacaoForItens.linkSistemaOrigem ? (
                        <a
                          href={selectedLicitacaoForItens.linkSistemaOrigem}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand-text inline-flex min-h-11 items-center gap-1 underline underline-offset-2"
                        >
                          Ver o edital na sala de disputa pública
                          <ExternalLink
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      ) : null;
                    }
                    if (itens.length === 0) {
                      return (
                        <div className="border-line bg-page rounded-md border py-10 text-center">
                          <Package
                            className="text-mute3 mx-auto h-9 w-9"
                            aria-hidden="true"
                          />
                          <p className="text-ink mt-2.5 text-sm font-medium">
                            {loadingDetails
                              ? "Carregando detalhes e itens da contratação..."
                              : "Nenhum item individual cadastrado para este processo."}
                          </p>
                          <p className="text-mute3 mt-1 text-xs">
                            Os detalhes da contratação podem ser consultados no
                            edital completo ou na sala de disputa pública.
                          </p>
                          {selectedLicitacaoForItens.linkSistemaOrigem && (
                            <div className="mt-4">
                              <a
                                href={
                                  selectedLicitacaoForItens.linkSistemaOrigem
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="bg-ink text-onink inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-90"
                              >
                                <span>Acessar Sala de Disputa no PNCP</span>
                                <ExternalLink
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-2.5">
                        <div className="text-mute2 flex items-center justify-between text-xs">
                          <span className="text-mute2 font-medium">
                            {itens.length}{" "}
                            {itens.length === 1
                              ? "item listado"
                              : "itens listados"}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-mute3 hidden text-[11px] font-medium sm:inline">
                              Navegar colunas:
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const el = tableScrollRef.current;
                                if (!el) return;
                                if (typeof el.scrollBy === "function") {
                                  el.scrollBy({
                                    left: -240,
                                    behavior: "smooth",
                                  });
                                } else {
                                  el.scrollLeft -= 240;
                                }
                              }}
                              aria-label="Rolar tabela para a esquerda"
                              className="border-line bg-page text-mute2 hover:bg-line2 hover:text-ink active:bg-line2 inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const el = tableScrollRef.current;
                                if (!el) return;
                                if (typeof el.scrollBy === "function") {
                                  el.scrollBy({
                                    left: 240,
                                    behavior: "smooth",
                                  });
                                } else {
                                  el.scrollLeft += 240;
                                }
                              }}
                              aria-label="Rolar tabela para a direita"
                              className="border-line bg-page text-mute2 hover:bg-line2 hover:text-ink active:bg-line2 inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div
                          ref={tableScrollRef}
                          className="border-line bg-page overflow-x-auto rounded-md border"
                        >
                          <table className="text-mute2 w-full min-w-[780px] text-left text-xs">
                            <thead className="border-line bg-line2 text-ink border-b font-semibold tracking-wider uppercase">
                              <tr>
                                <th className="px-3 py-2 text-center">Item</th>
                                <th className="px-3 py-2">Descrição</th>
                                <th className="px-3 py-2 text-center">
                                  Qtd / Un
                                </th>
                                <th className="px-3 py-2 text-right">
                                  Valor Estimado
                                </th>
                                <th className="px-3 py-2 text-right">
                                  Homologado
                                </th>
                                <th className="px-3 py-2 text-center">
                                  Desconto
                                </th>
                                <th className="px-3 py-2">
                                  Fornecedor Vencedor
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-line divide-y">
                              {itens.map((it) => (
                                <tr key={it.itemId} className="hover:bg-line2">
                                  <td className="text-ink px-3 py-2.5 text-center font-bold">
                                    {it.numeroItem}
                                  </td>
                                  <td className="text-ink min-w-[200px] px-3 py-2.5 font-medium">
                                    {it.descricao || "—"}
                                  </td>
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    {it.quantidade != null
                                      ? it.quantidade
                                      : "—"}{" "}
                                    {it.unidadeMedida || ""}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-serif whitespace-nowrap">
                                    {(() => {
                                      const valorExibicao =
                                        it.valorTotalEstimado ??
                                        (it.valorUnitarioEstimado != null &&
                                        it.quantidade != null
                                          ? it.valorUnitarioEstimado *
                                            it.quantidade
                                          : it.valorUnitarioEstimado);
                                      if (valorExibicao != null) {
                                        return (
                                          <>
                                            <span>
                                              {fmtCurrency(valorExibicao)}
                                            </span>
                                            {it.quantidade != null &&
                                              it.quantidade > 1 &&
                                              it.valorUnitarioEstimado !=
                                                null && (
                                                <span className="text-mute3 block font-sans text-[10px]">
                                                  {fmtCurrency(
                                                    it.valorUnitarioEstimado,
                                                  )}{" "}
                                                  / un
                                                </span>
                                              )}
                                          </>
                                        );
                                      }
                                      return "—";
                                    })()}
                                  </td>
                                  <td className="text-ink px-3 py-2.5 text-right font-serif font-bold whitespace-nowrap">
                                    {(() => {
                                      const valorExibicao =
                                        it.valorTotalHomologado ??
                                        (it.valorUnitarioHomologado != null &&
                                        it.quantidade != null
                                          ? it.valorUnitarioHomologado *
                                            it.quantidade
                                          : it.valorUnitarioHomologado);
                                      if (valorExibicao != null) {
                                        return (
                                          <>
                                            <span>
                                              {fmtCurrency(valorExibicao)}
                                            </span>
                                            {it.quantidade != null &&
                                              it.quantidade > 1 &&
                                              it.valorUnitarioHomologado !=
                                                null && (
                                                <span className="text-mute3 block font-sans text-[10px] font-normal">
                                                  {fmtCurrency(
                                                    it.valorUnitarioHomologado,
                                                  )}{" "}
                                                  / un
                                                </span>
                                              )}
                                          </>
                                        );
                                      }
                                      return "—";
                                    })()}
                                  </td>
                                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                    {it.percentualDesconto != null ? (
                                      <span className="text-ok-text font-semibold">
                                        {it.percentualDesconto}%
                                      </span>
                                    ) : (
                                      "—"
                                    )}
                                  </td>
                                  <td className="min-w-[150px] px-3 py-2.5">
                                    {it.fornecedorNome ? (
                                      <div>
                                        <span className="text-ink font-medium">
                                          {it.fornecedorNome}
                                        </span>
                                        {it.fornecedorCpfCnpj && (
                                          <span className="text-mute3 block text-[10px]">
                                            {it.fornecedorCpfCnpj}
                                          </span>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-mute3 italic">
                                        Pendente / Não homologado
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </LicitacaoDetalheModal>
          );
        })()}
    </section>
  );
}
