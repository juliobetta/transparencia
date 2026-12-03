"use client";

import type {
  EmpenhoDoProcessoDTO,
  EmpenhosDoProcessoDTO,
} from "@transparencia/db";
import { Button, DenseTable, fmtCurrency, fmtDate } from "@transparencia/ui";
import { useCallback, useEffect, useState } from "react";

export const TEXTO_EMPENHOS_DO_PROCESSO_DERIVADO =
  "Este valor é a soma dos empenhos abaixo: valores que a Prefeitura reservou para este processo. Não é o valor de um contrato nem de uma licitação homologada.";

export interface EmpenhosDoProcessoTableProps {
  portalSlug: string;
  licitacaoNumero: string;
  ano: number;
  empresaId: string;
}

type EstadoCarga = "carregando" | "pronto" | "erro";

export function EmpenhosDoProcessoTable({
  portalSlug,
  licitacaoNumero,
  ano,
  empresaId,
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

  const restantes = totais ? totais.totalEmpenhos - empenhos.length : 0;

  return (
    <section className="space-y-2.5" aria-labelledby="empenhos-do-processo">
      <h3 id="empenhos-do-processo">Empenhos do processo</h3>
      <p className="caption">{TEXTO_EMPENHOS_DO_PROCESSO_DERIVADO}</p>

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
                footer: `Total do processo (${totais.totalEmpenhos} ${totais.totalEmpenhos === 1 ? "empenho" : "empenhos"})`,
              },
              { header: "Fornecedor", accessorKey: "fornecedorNome" },
              {
                header: "Reservado",
                accessorKey: "empenhadoLiquido",
                align: "right",
                format: "currency",
                footer: fmtCurrency(totais.totalEmpenhado),
              },
            ]}
            renderMobileRow={(empenho) => ({
              resumo: (
                <div>
                  <strong>{empenho.fornecedorNome ?? "—"}</strong>
                  <span className="caption block">
                    {empenho.dataEmpenho ? fmtDate(empenho.dataEmpenho) : "—"}
                  </span>
                  <span className="numeric block">
                    {fmtCurrency(empenho.empenhadoLiquido)} reservado
                  </span>
                </div>
              ),
              detalhes: null,
            })}
            renderExpandedRow={(empenho) => (
              <div className="space-y-4">
                <p>{empenho.descricao ?? "Sem descrição informada."}</p>
                <dl className="grid grid-cols-2 gap-4">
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
            )}
          />
          <p className="caption">
            No processo todo: {fmtCurrency(totais.totalLiquidado)} entregue e
            conferido e {fmtCurrency(totais.totalPago)} pago.
          </p>
        </>
      )}

      {estado === "carregando" && (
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

      {estado === "pronto" && totais?.totalEmpenhos === 0 && (
        <p>Nenhum empenho encontrado para este processo.</p>
      )}
    </section>
  );
}
