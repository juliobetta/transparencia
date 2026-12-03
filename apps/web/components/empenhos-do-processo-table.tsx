"use client";

import type {
  EmpenhoDoProcessoDTO,
  EmpenhosDoProcessoDTO,
} from "@transparencia/db";
import { Button, DenseTable, fmtCurrency, fmtDate } from "@transparencia/ui";
import { useCallback, useEffect, useState } from "react";

export const TEXTO_EMPENHOS_DO_PROCESSO_DERIVADO =
  "Este valor é a soma dos empenhos abaixo: valores que a Prefeitura reservou para este processo. Não é o valor de um contrato nem de uma licitação homologada.";

export const TEXTO_EMPENHOS_DO_PROCESSO_LICITACAO =
  "Estes são os empenhos que a Prefeitura fez com o número deste processo, ou seja, o dinheiro que reservou para pagar a compra. O valor pago pode ser menor que o reservado.";

export interface EmpenhosDoProcessoTableProps {
  portalSlug: string;
  licitacaoNumero: string;
  ano: number;
  empresaId: string;
  /** `derivada`: o valor da compra é a soma dos empenhos. `licitacao`: licitação da lista, o bloco só aparece se houver empenhos. */
  origem?: "derivada" | "licitacao";
  /** Avisa quantos empenhos o processo tem, para a tela decidir o que mais exibir. */
  onTotalCarregado?: (totalEmpenhos: number) => void;
}

type EstadoCarga = "carregando" | "pronto" | "erro";

export function EmpenhosDoProcessoTable({
  portalSlug,
  licitacaoNumero,
  ano,
  empresaId,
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

  const carregarPagina = useCallback(
    async (alvo: number, sinal?: AbortSignal) => {
      setEstado("carregando");
      try {
        const parametros = new URLSearchParams({
          numero: licitacaoNumero,
          ano: String(ano),
          empresaId,
          pagina: String(alvo),
        });
        const resposta = await fetch(
          `/api/${encodeURIComponent(portalSlug)}/licitacoes/empenhos?${parametros}`,
          { signal: sinal },
        );
        if (!resposta.ok) throw new Error(String(resposta.status));
        const { empenhos: novos, ...novosTotais }: EmpenhosDoProcessoDTO =
          await resposta.json();
        setEmpenhos((atuais) => (alvo === 1 ? novos : [...atuais, ...novos]));
        setTotais(novosTotais);
        setPagina(alvo);
        setEstado("pronto");
      } catch {
        if (sinal?.aborted) return;
        setEstado("erro");
      }
    },
    [portalSlug, licitacaoNumero, ano, empresaId],
  );

  useEffect(() => {
    const controle = new AbortController();
    setEmpenhos([]);
    setTotais(null);
    carregarPagina(1, controle.signal);
    return () => controle.abort();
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

      {estado === "erro" && (
        <p role="alert">
          Não foi possível carregar os empenhos. Tente de novo em instantes.
        </p>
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
                <div>
                  <strong>{empenho.fornecedorNome ?? "—"}</strong>
                  <span className="caption block">
                    {empenho.dataEmpenho ? fmtDate(empenho.dataEmpenho) : "—"}
                  </span>
                  <dl className="grid grid-cols-3 gap-2">
                    <div>
                      <dt className="eyebrow">Reservado</dt>
                      <dd className="numeric">
                        {fmtCurrency(empenho.empenhadoLiquido)}
                      </dd>
                    </div>
                    <div>
                      <dt className="eyebrow">Entregue e conferido</dt>
                      <dd className="numeric">
                        {fmtCurrency(empenho.liquidado)}
                      </dd>
                    </div>
                    <div>
                      <dt className="eyebrow">Pago</dt>
                      <dd className="numeric">{fmtCurrency(empenho.pago)}</dd>
                    </div>
                  </dl>
                </div>
              ),
              detalhes: null,
            })}
            renderExpandedRow={(empenho) => (
              <p>{empenho.descricao ?? "Sem descrição informada."}</p>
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

      {estado !== "carregando" && restantes > 0 && (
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
