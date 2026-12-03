"use client";

import type {
  EmpenhoDoProcessoDTO,
  EmpenhosDoProcessoDTO,
} from "@transparencia/db";
import { Button, DenseTable, fmtCurrency, fmtDate } from "@transparencia/ui";
import { useCallback, useEffect, useRef, useState } from "react";

export const TEXTO_EMPENHOS_DO_PROCESSO_DERIVADO =
  "Este valor é a soma dos empenhos abaixo: valores que a Prefeitura reservou para este processo. Não é o valor de um contrato nem de uma licitação homologada.";

export const TEXTO_EMPENHOS_DO_PROCESSO_LICITACAO =
  "Estes são os empenhos que a Prefeitura fez com o número deste processo, ou seja, o dinheiro que reservou para pagar a compra. O valor pago pode ser menor que o reservado.";

export interface EmpenhosDoProcessoTableProps {
  portalSlug: string;
  licitacaoNumero: string;
  ano: number;
  empresaId: string;
  /** Modalidade da licitação: o mesmo número em outra modalidade é outro processo e não traz os empenhos daqui. */
  modalidade?: string | null;
  /** `derivada`: o valor da compra é a soma dos empenhos. `licitacao`: licitação da lista, o bloco só aparece se houver empenhos. */
  origem?: "derivada" | "licitacao";
  /** Avisa quantos empenhos o processo tem, para a tela decidir o que mais exibir. */
  onTotalCarregado?: (totalEmpenhos: number) => void;
}

type EstadoCarga = "carregando" | "pronto" | "erro";

const STATUS_LIMITE_DE_REQUISICOES = 429;

class ErroDaRota extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

export function EmpenhosDoProcessoTable({
  portalSlug,
  licitacaoNumero,
  ano,
  empresaId,
  modalidade,
  origem = "derivada",
  onTotalCarregado,
}: EmpenhosDoProcessoTableProps) {
  const [empenhos, setEmpenhos] = useState<EmpenhoDoProcessoDTO[]>([]);
  const [totais, setTotais] = useState<Omit<
    EmpenhosDoProcessoDTO,
    "empenhos"
  > | null>(null);
  const [pagina, setPagina] = useState(1);
  const [estado, setEstado] = useState<EstadoCarga>("carregando");

  const [erro, setErro] = useState<{ status: number; pagina: number } | null>(
    null,
  );
  const controleRef = useRef<AbortController | null>(null);

  // Uma carga por vez: pedir outra página (ou trocar de processo) cancela a que ainda está no ar.
  const carregarPagina = useCallback(
    async (alvo: number) => {
      controleRef.current?.abort();
      const controle = new AbortController();
      controleRef.current = controle;
      setEstado("carregando");
      setErro(null);
      try {
        const parametros = new URLSearchParams({
          numero: licitacaoNumero,
          ano: String(ano),
          empresaId,
          pagina: String(alvo),
        });
        if (modalidade) parametros.set("modalidade", modalidade);
        const resposta = await fetch(
          `/api/${encodeURIComponent(portalSlug)}/licitacoes/empenhos?${parametros}`,
          { signal: controle.signal },
        );
        if (!resposta.ok) throw new ErroDaRota(resposta.status);
        const { empenhos: novos, ...novosTotais }: EmpenhosDoProcessoDTO =
          await resposta.json();
        if (controle.signal.aborted) return;
        setEmpenhos((atuais) => (alvo === 1 ? novos : [...atuais, ...novos]));
        setTotais(novosTotais);
        setPagina(alvo);
        setEstado("pronto");
      } catch (falha) {
        if (controle.signal.aborted) return;
        setErro({
          status: falha instanceof ErroDaRota ? falha.status : 0,
          pagina: alvo,
        });
        setEstado("erro");
      }
    },
    [portalSlug, licitacaoNumero, ano, empresaId, modalidade],
  );

  useEffect(() => {
    setEmpenhos([]);
    setTotais(null);
    setPagina(1);
    carregarPagina(1);
    return () => controleRef.current?.abort();
  }, [carregarPagina]);

  useEffect(() => {
    if (totais) onTotalCarregado?.(totais.totalEmpenhos);
  }, [totais, onTotalCarregado]);

  const restantes = totais ? totais.totalEmpenhos - empenhos.length : 0;

  const ehDerivada = origem === "derivada";
  // licitação da lista sem empenho (ou ainda carregando a primeira página): não ocupa espaço no modal
  if (!ehDerivada && estado !== "erro" && !(totais && totais.totalEmpenhos > 0))
    return null;

  return (
    <section className="space-y-2.5" aria-labelledby="empenhos-do-processo">
      <h3 id="empenhos-do-processo">Empenhos do processo</h3>
      <p className="caption">
        {ehDerivada
          ? TEXTO_EMPENHOS_DO_PROCESSO_DERIVADO
          : TEXTO_EMPENHOS_DO_PROCESSO_LICITACAO}
      </p>

      {estado === "erro" && erro && (
        <>
          <p role="alert">
            {erro.status === STATUS_LIMITE_DE_REQUISICOES
              ? "Muitas consultas seguidas. Aguarde um instante e tente de novo."
              : "Não foi possível carregar os empenhos. Tente de novo em instantes."}
          </p>
          <Button
            variant="secondary"
            onClick={() => carregarPagina(erro.pagina)}
          >
            Tentar de novo
          </Button>
        </>
      )}

      {totais && empenhos.length > 0 && (
        <>
          <DenseTable
            data={empenhos}
            rowKey="empenhoId"
            enableExportCsv={false}
            hideSearch
            recordLabel="empenhos"
            columns={[
              {
                header: "Data",
                accessorKey: "dataEmpenho",
                format: "date",
                footer: "Total",
              },
              { header: "Fornecedor", accessorKey: "fornecedorNome" },
              {
                header: "Reservado",
                accessorKey: "empenhadoLiquido",
                align: "right",
                format: "currency",
                footer: fmtCurrency(totais.totalEmpenhado),
              },
              {
                header: "Entregue e conferido",
                accessorKey: "liquidado",
                align: "right",
                format: "currency",
                footer: fmtCurrency(totais.totalLiquidado),
              },
              {
                header: "Pago",
                accessorKey: "pago",
                align: "right",
                format: "currency",
                footer: fmtCurrency(totais.totalPago),
              },
            ]}
            renderMobileRow={(empenho) => ({
              resumo: (
                <div className="min-w-0">
                  <strong className="break-words">
                    {empenho.fornecedorNome ?? "—"}
                  </strong>
                  <span className="caption block">
                    {empenho.dataEmpenho ? fmtDate(empenho.dataEmpenho) : "—"}
                  </span>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="eyebrow">Reservado</span>
                    <span className="numeric text-right">
                      {fmtCurrency(empenho.empenhadoLiquido)}
                    </span>
                  </div>
                </div>
              ),
              detalhes: null,
            })}
            renderExpandedRow={(empenho) => (
              <div className="space-y-2">
                <dl className="space-y-1 pr-3 sm:hidden">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="eyebrow">Entregue e conferido</dt>
                    <dd className="numeric text-right">
                      {fmtCurrency(empenho.liquidado)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="eyebrow">Pago</dt>
                    <dd className="numeric text-right">
                      {fmtCurrency(empenho.pago)}
                    </dd>
                  </div>
                </dl>
                <p>{empenho.descricao ?? "Sem descrição informada."}</p>
              </div>
            )}
          />
          <p className="caption">
            Total do processo inteiro: {totais.totalEmpenhos}{" "}
            {totais.totalEmpenhos === 1 ? "empenho" : "empenhos"}.
          </p>
        </>
      )}

      {estado === "carregando" && ehDerivada && (
        <p className="caption">Carregando empenhos…</p>
      )}

      {estado === "pronto" && restantes > 0 && (
        <Button
          variant="secondary"
          onClick={() => carregarPagina(pagina + 1)}
          aria-label={`Mostrar mais empenhos (faltam ${restantes})`}
        >
          Mostrar mais
        </Button>
      )}

      {ehDerivada && estado === "pronto" && totais?.totalEmpenhos === 0 && (
        <p>Nenhum empenho encontrado para este processo.</p>
      )}
    </section>
  );
}
