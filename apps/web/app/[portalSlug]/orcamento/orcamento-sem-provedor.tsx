import {
  getAnosComCaixaSiconfi,
  getAvisoRgfAusente,
  getRgfDividaPorAno,
  getSiconfiEvolucaoMensal,
  getSiconfiPosicaoFinanceira,
} from "@transparencia/db";
import { AlertBox } from "@transparencia/ui";
import { redirect } from "next/navigation";
import { PageEyebrow } from "@/components/page-eyebrow";
import { SaldoCaixaEntidadesSection } from "@/components/saldo-caixa-entidades-section";
import { SecaoDivida } from "@/components/secao-divida";
import {
  SecaoIndisponivel,
  SecaoSemDadoNoAno,
} from "@/components/secao-indisponivel";
import {
  resolverAnoDaSecao,
  TEXTOS_SEM_DADO_NO_ANO,
  urlDaSecaoNoAno,
} from "@/lib/ano-padrao-secao";
import { lrfDividaEntrada } from "@/lib/divida-lrf";
import { utcReferenceDate } from "@/lib/frescor-fontes";

export interface OrcamentoSemProvedorProps {
  portalSlug: string;
  searchParams: { ano?: string; entidades?: string };
}

/** Cidade sem portal municipal: só o caixa que a Prefeitura enviou ao Tesouro (SICONFI). */
export async function OrcamentoSemProvedor({
  portalSlug,
  searchParams,
}: OrcamentoSemProvedorProps) {
  const anos = await getAnosComCaixaSiconfi(portalSlug);
  const escolha = resolverAnoDaSecao({
    anoPedido: searchParams.ano,
    anos,
    anoCorrente: new Date().getFullYear(),
  });
  if (escolha.tipo === "sem_dado") {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Orçamento" />;
  }
  if (escolha.tipo === "redirecionar") {
    redirect(
      urlDaSecaoNoAno({
        portalSlug,
        caminho: "orcamento",
        ano: escolha.ano,
        searchParams,
      }),
    );
  }
  if (escolha.tipo === "sem_dado_no_ano") {
    return (
      <SecaoSemDadoNoAno
        portalSlug={portalSlug}
        titulo="Orçamento"
        mensagem={TEXTOS_SEM_DADO_NO_ANO.caixa(escolha.ano)}
        ultimoAno={escolha.ultimoAno}
        caminho="orcamento"
      />
    );
  }
  const selectedYear = escolha.ano;
  const [posicaoFinanceira, evolucaoMensal, dividaPorAno, avisoRgfAusente] =
    await Promise.all([
      getSiconfiPosicaoFinanceira(portalSlug, selectedYear).catch(() => null),
      getSiconfiEvolucaoMensal(portalSlug, selectedYear).catch(() => null),
      getRgfDividaPorAno({ years: [selectedYear], portalSlug }).catch(
        () => null,
      ),
      getAvisoRgfAusente(portalSlug, utcReferenceDate()).catch(() => null),
    ]);
  const divida = lrfDividaEntrada(dividaPorAno?.get(selectedYear));

  if (!posicaoFinanceira || posicaoFinanceira.entidades.length === 0) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Orçamento" />;
  }

  return (
    <div className="space-y-8 pb-10">
      <div className="space-y-2">
        <PageEyebrow>Administrativo · Exercício {selectedYear}</PageEyebrow>
        <h1>Quanto dinheiro a Prefeitura tem em caixa e nos bancos?</h1>
      </div>
      <div id="disponibilidade-caixa">
        <SaldoCaixaEntidadesSection
          posicaoFinanceira={posicaoFinanceira}
          evolucaoMensal={evolucaoMensal}
          ano={selectedYear}
        />
      </div>
      {divida && (
        <div id="divida" className="space-y-4">
          {avisoRgfAusente ? (
            <AlertBox type="info" title="RGF mais recente ainda não publicado">
              {avisoRgfAusente}
            </AlertBox>
          ) : null}
          <SecaoDivida divida={divida} />
        </div>
      )}
      <p className="caption">
        Fonte: Siconfi (Tesouro Nacional), contas enviadas pela Prefeitura. A
        execução do orçamento (empenhado, liquidado, pago) vem do portal da
        cidade e ainda não está aqui.
      </p>
    </div>
  );
}
