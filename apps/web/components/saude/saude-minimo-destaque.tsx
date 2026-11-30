"use client";

import type { SaudeMinimoConstitucionalDTO } from "@transparencia/db";
import {
  AlertBox,
  fmtCurrency,
  fmtDate,
  fmtPercent,
  ModalDialog,
  ThresholdMeter,
} from "@transparencia/ui";
import { useState } from "react";
import { VerDetalhesLink } from "@/components/educacao/ver-detalhes-link";
import { LeiLink, LinhaLeiEFonte } from "@/components/lei-e-fonte";
import { FONTES_OFICIAIS } from "@/lib/constants/fontes-oficiais";
import { TEXTOS_PERIODO_OCULTO } from "@/lib/dado-a-conferir";

export interface SaudeMinimoDestaqueProps {
  minimoSaude: SaudeMinimoConstitucionalDTO;
  isCurrentYear?: boolean;
}

const formatarLimite = (limite: number) =>
  `${limite.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

const valorOuTraco = (valor: number | null, formatar: (n: number) => string) =>
  valor === null ? "—" : formatar(valor);

/** Mensagem abaixo da barra: só descreve o que o SIOPS registra e a régua legal. */
function descreverResultado(minimoSaude: SaudeMinimoConstitucionalDTO): string {
  const { atual, minimo, ano } = minimoSaude;
  const aplicado = valorOuTraco(minimo.percentualAplicado, fmtPercent);
  switch (minimo.resultado) {
    case "dados_incompletos":
      return `O SIOPS, sistema do governo federal em que a Prefeitura informa quanto aplica em saúde, ainda não tem os dados completos de ${ano}, por isso não mostramos os percentuais deste ano. Isso não quer dizer que a Prefeitura deixou de gastar com saúde; eles aparecem quando o SIOPS tiver os dados completos.`;
    case "parcial":
      return `Valor parcial de ${ano}${atual && minimo.mesesCobertos ? `, até o ${atual.periodo}º bimestre (${minimo.mesesCobertos} primeiros meses)` : ""}. O mínimo vale para o ano inteiro; só dá para conferir quando o ano fecha.`;
    case "abaixo":
      return `O SIOPS registra ${aplicado} em ${ano}. É um indício a ser esclarecido pela Prefeitura.`;
    case "indeterminado":
      return `O SIOPS registra ${aplicado} em ${ano}, mas o portal ainda não confirmou esse valor e por isso não o compara com o mínimo.`;
    case "sem_dado":
      return `O SIOPS não tem dado de saúde publicado para ${ano}.`;
    default:
      return "";
  }
}

/** `warning` só para o que a Prefeitura precisa esclarecer; parcial e em conferência são `info`. */
const ALERTAS: Partial<
  Record<
    SaudeMinimoConstitucionalDTO["minimo"]["resultado"],
    { tipo: "warning" | "info"; titulo: string }
  >
> = {
  parcial: { tipo: "info", titulo: "Ano em andamento" },
  dados_incompletos: { tipo: "info", titulo: "Dados do ano ainda incompletos" },
  abaixo: { tipo: "warning", titulo: "Abaixo do exigido" },
  indeterminado: { tipo: "info", titulo: "Valor em conferência" },
};

function tituloDoAlerta({
  resultado,
  ano,
  limite,
  tituloPadrao,
}: {
  resultado: SaudeMinimoConstitucionalDTO["minimo"]["resultado"];
  ano: number;
  limite: number | null;
  tituloPadrao: string;
}): string {
  if (resultado === "dados_incompletos")
    return `Dados de ${ano} ainda incompletos`;
  if (resultado === "abaixo" && limite !== null) {
    return `Abaixo dos ${formatarLimite(limite)} exigidos`;
  }
  return tituloPadrao;
}

/** Topo de /saude: o percentual do SIOPS frente ao mínimo, com lei, fonte e data em que o portal consultou o SIOPS. */
export function SaudeMinimoDestaque({
  minimoSaude,
  isCurrentYear = true,
}: SaudeMinimoDestaqueProps) {
  const [detalhesAbertos, setDetalhesAbertos] = useState(false);
  const { ano, atual, minimo, serie, anoInicial, anoFinal } = minimoSaude;
  const {
    limite,
    percentualAplicado,
    resultado,
    comparavel,
    baseLegal,
    urlBaseLegal,
  } = minimo;
  const temValor = percentualAplicado !== null && resultado !== "sem_dado";
  const abaixo = resultado === "abaixo";
  const leis =
    baseLegal && urlBaseLegal ? [{ label: baseLegal, url: urlBaseLegal }] : [];
  const mensagem = descreverResultado(minimoSaude);
  const alerta = ALERTAS[resultado];

  const comBarra =
    percentualAplicado !== null &&
    limite !== null &&
    (comparavel || resultado === "parcial");
  const periodoTexto =
    resultado === "parcial" && atual && minimo.mesesCobertos
      ? `até o ${atual.periodo}º bimestre de ${ano}`
      : `em ${ano}`;

  return (
    <section
      aria-label="Mínimo constitucional da saúde"
      data-testid="saude-minimo-destaque"
      className="space-y-3"
    >
      <h3 className="">
        A Prefeitura {isCurrentYear ? "aplica" : "aplicou"} o mínimo em saúde em{" "}
        {ano}?
      </h3>
      <p className="flex flex-wrap items-baseline gap-x-4">
        <span
          className={`stat-value-lg ${abaixo ? "text-warn-text" : "text-brand-text"}`}
        >
          {temValor ? fmtPercent(percentualAplicado) : "—"}
        </span>
      </p>
      {comBarra && (
        <div className="space-y-2">
          <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm font-semibold tabular-nums">
            <span>Aplicado: {fmtPercent(percentualAplicado)}</span>
            <span>Exigido por lei: {formatarLimite(limite)}</span>
          </p>
          <ThresholdMeter
            value={percentualAplicado}
            threshold={limite}
            tone={abaixo ? "warn" : "brand"}
            label="Aplicado em saúde"
            valueText={`${fmtPercent(percentualAplicado)} aplicado; mínimo de ${formatarLimite(limite)}`}
          />
        </div>
      )}
      {temValor && (
        <p className="caption">
          Receita de impostos aplicada em saúde {periodoTexto}.
          {limite !== null
            ? ` A lei exige no mínimo ${formatarLimite(limite)}.`
            : ""}
        </p>
      )}
      {mensagem && alerta && resultado !== "parcial" && (
        <AlertBox
          type={alerta.tipo}
          title={tituloDoAlerta({
            resultado,
            ano,
            limite,
            tituloPadrao: alerta.titulo,
          })}
        >
          {mensagem}
        </AlertBox>
      )}
      {mensagem && !alerta && <p className="caption">{mensagem}</p>}
      {atual && (
        <VerDetalhesLink
          onClick={() => setDetalhesAbertos(true)}
          context="mínimo da saúde"
          testId="saude-minimo-ver-detalhes"
        />
      )}
      {atual && (
        <ModalDialog
          isOpen={detalhesAbertos}
          onClose={() => setDetalhesAbertos(false)}
          title="Detalhes do mínimo da saúde"
          subtitle={`Exercício ${ano}`}
          maxWidth="2xl"
          showShareButton={false}
          footer={
            <LinhaLeiEFonte
              laws={leis}
              source={
                <LeiLink
                  label={FONTES_OFICIAIS.siops.nome}
                  url={FONTES_OFICIAIS.siops.url}
                />
              }
            />
          }
        >
          <div className="space-y-6">
            <dl className="space-y-3">
              <LinhaDetalhe
                rotulo="Receita de impostos e transferências (base do cálculo)"
                valor={valorOuTraco(
                  atual.receitaImpostosTransferenciasConstitucionais,
                  fmtCurrency,
                )}
              />
              <LinhaDetalhe
                rotulo="Despesa com recursos próprios em saúde"
                valor={valorOuTraco(atual.despesaRecursosProprios, fmtCurrency)}
              />
              <LinhaDetalhe
                rotulo="Despesa total com saúde"
                valor={valorOuTraco(atual.despesaTotalSaude, fmtCurrency)}
              />
              <LinhaDetalhe
                rotulo="Parte da despesa com saúde paga com transferências de outros governos"
                valor={
                  atual.ocultoPorAnoAnterior
                    ? TEXTOS_PERIODO_OCULTO.celula
                    : valorOuTraco(
                        atual.percentualTransferenciasSaude,
                        fmtPercent,
                      )
                }
              />
              <LinhaDetalhe
                rotulo="Despesa com saúde por habitante"
                valor={valorOuTraco(
                  atual.despesaSaudePorHabitante,
                  fmtCurrency,
                )}
              />
            </dl>
            {atual.ocultoPorAnoAnterior && (
              <p className="caption" data-testid="nota-indicador-oculto">
                {TEXTOS_PERIODO_OCULTO.indicadorSaude}
              </p>
            )}
            {atual.transferenciasSaudeAcimaDaDespesaTotal &&
              !atual.ocultoPorAnoAnterior && (
                <p className="caption" data-testid="nota-transferencias-acima">
                  Este percentual passa de 100% porque a Prefeitura recebeu do
                  SUS mais do que gastou em saúde no período.
                  {atual.situacao === "parcial" &&
                    " O ano ainda está em andamento."}
                </p>
              )}
            {atual.divergenciaTransferenciasAcimaDoLimiar &&
              !atual.ocultoPorAnoAnterior &&
              atual.percentualTransferenciasSaude !== null &&
              atual.percentualTransferenciasSaudeTabnet !== null && (
                <p className="caption" data-testid="nota-divergencia-siops">
                  Duas consultas ao governo federal deram números diferentes
                  para este ano:{" "}
                  {fmtPercent(atual.percentualTransferenciasSaudeTabnet)} e{" "}
                  {fmtPercent(atual.percentualTransferenciasSaude)}. Mostramos o
                  da consulta por ano. Ainda não sabemos o motivo da diferença.
                </p>
              )}
            {atual.coletadoEm && (
              <p className="caption">
                Dados consultados no SIOPS em {fmtDate(atual.coletadoEm)}.
              </p>
            )}
            <p className="caption">
              Como o SIOPS conta a despesa: soma o que foi reservado (empenhado)
              e desconta os restos a pagar sem dinheiro em caixa para cobri-los.
              A lei manda contar o que foi entregue e pago no ano, mais os
              restos a pagar até o dinheiro disponível em caixa (
              {urlBaseLegal ? (
                <LeiLink
                  label="art. 24 da Lei Complementar 141/2012"
                  url={`${urlBaseLegal}#art24`}
                />
              ) : (
                "art. 24 da Lei Complementar 141/2012"
              )}
              ).
            </p>
            {serie.length > 0 && anoInicial !== null && anoFinal !== null && (
              <div className="space-y-2">
                <p className="eyebrow">
                  Anos fechados, {anoInicial}–{anoFinal}
                </p>
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th scope="col">Ano</th>
                      <th scope="col" className="numeric">
                        Aplicado em saúde
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {serie.map((item) => (
                      <tr key={item.ano}>
                        <td>{item.ano}</td>
                        <td className="numeric">
                          {valorOuTraco(
                            item.percentualAplicadoSaude,
                            fmtPercent,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </ModalDialog>
      )}
    </section>
  );
}

function LinhaDetalhe({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
      <dt>{rotulo}</dt>
      <dd className="text-sm font-semibold tabular-nums">{valor}</dd>
    </div>
  );
}
