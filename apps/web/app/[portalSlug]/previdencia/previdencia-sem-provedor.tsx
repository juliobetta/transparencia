import {
  getAnosComCaixaSiconfi,
  getPrevidenciaPatrimonioHistoricoMetrics,
  getSiconfiPosicaoFinanceira,
} from "@transparencia/db";
import { redirect } from "next/navigation";
import { PrevidenciaPatrimonioHistoricoSection } from "@/components/previdencia-patrimonio-historico-section";
import { PrevidenciaSaldoCaixaCard } from "@/components/previdencia-saldo-caixa-card";
import {
  SecaoIndisponivel,
  SecaoSemDadoNoAno,
} from "@/components/secao-indisponivel";
import {
  resolverAnoDaSecao,
  TEXTOS_SEM_DADO_NO_ANO,
  urlDaSecaoNoAno,
} from "@/lib/ano-padrao-secao";
import { buildPatrimonioHistoricoBase } from "./view-model";

export interface PrevidenciaSemProvedorProps {
  portalSlug: string;
  searchParams: { ano?: string; empresa?: string };
}

/** Cidade sem portal municipal: o RPPS aparece pelo caixa que a Prefeitura enviou ao Tesouro (SICONFI). */
export async function PrevidenciaSemProvedor({
  portalSlug,
  searchParams,
}: PrevidenciaSemProvedorProps) {
  const anos = await getAnosComCaixaSiconfi(portalSlug);
  const anoCorrente = new Date().getFullYear();
  const escolha = resolverAnoDaSecao({
    anoPedido: searchParams.ano,
    anos,
    anoCorrente,
  });
  if (escolha.tipo === "sem_dado") {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Previdência" />;
  }
  if (escolha.tipo === "redirecionar") {
    redirect(
      urlDaSecaoNoAno({
        portalSlug,
        caminho: "previdencia",
        ano: escolha.ano,
        searchParams,
      }),
    );
  }
  if (escolha.tipo === "sem_dado_no_ano") {
    return (
      <SecaoSemDadoNoAno
        portalSlug={portalSlug}
        titulo="Previdência"
        mensagem={TEXTOS_SEM_DADO_NO_ANO.caixaPrevidencia(escolha.ano)}
        ultimoAno={escolha.ultimoAno}
        caminho="previdencia"
      />
    );
  }
  const selectedYear = escolha.ano;
  const isCurrentYear = selectedYear === anoCorrente;
  const [posicaoFinanceira, patrimonioHistorico] = await Promise.all([
    getSiconfiPosicaoFinanceira(portalSlug, selectedYear).catch(() => null),
    getPrevidenciaPatrimonioHistoricoMetrics(portalSlug).catch(() => []),
  ]);

  if (!posicaoFinanceira || posicaoFinanceira.previdencia.length === 0) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Previdência" />;
  }

  return (
    <div className="space-y-8 pb-12">
      <div className="space-y-2">
        <h1>
          Quanto dinheiro o instituto de aposentadoria dos servidores tem em
          caixa?
        </h1>
      </div>
      <PrevidenciaSaldoCaixaCard
        posicaoFinanceira={posicaoFinanceira}
        ano={selectedYear}
        isCurrentYear={isCurrentYear}
        portalSlug={portalSlug}
      />
      {patrimonioHistorico.length > 0 ? (
        <PrevidenciaPatrimonioHistoricoSection
          resumo={buildPatrimonioHistoricoBase(
            patrimonioHistorico.map((ponto) => ({
              ano: ponto.ano,
              patrimonioFinanceiroTotal: ponto.patrimonioTotal,
              inconsistenciaDeclaracaoFlag: ponto.inconsistenciaDeclaracaoFlag,
              variacaoPatrimonioAbs: ponto.variacaoAbs,
              variacaoPatrimonioPct: ponto.variacaoPct,
            })),
            selectedYear,
          )}
          selectedYear={selectedYear}
        />
      ) : null}
      <p className="caption">
        Os dados atuariais do instituto vêm do portal da cidade e ainda não
        estão aqui.
      </p>
    </div>
  );
}
