import { getRgfDividaPorAno, getRgfPessoalPorAno } from "@transparencia/db";
import { fmtCompact, fmtPercent, ThresholdMeter } from "@transparencia/ui";
import { ExternalLink } from "lucide-react";
import { PageEyebrow } from "@/components/page-eyebrow";
import { SecaoDividaLrf } from "@/components/secao-divida-lrf";
import { SecaoIndisponivel } from "@/components/secao-indisponivel";
import { FONTES_OFICIAIS } from "@/lib/constants/fontes-oficiais";
import { urlLegislacao } from "@/lib/constants/legislacao";
import {
  lrfDividaEntrada,
  NOTA_DADO_A_CONFERIR,
  PERGUNTA_DIVIDA,
} from "@/lib/situacao-cidade";
import { parsePessoalContext } from "./loader";

export interface PessoalSemProvedorProps {
  portalSlug: string;
  searchParams: { ano?: string; entidades?: string };
}

/** Cidade sem portal municipal: só o limite de gasto com pessoal do RGF enviado ao Tesouro. */
export async function PessoalSemProvedor({
  portalSlug,
  searchParams,
}: PessoalSemProvedorProps) {
  const { selectedYear } = parsePessoalContext(searchParams);
  const [rgfPorAno, dividaPorAno] = await Promise.all([
    getRgfPessoalPorAno({ years: [selectedYear], portalSlug }).catch(
      () => null,
    ),
    getRgfDividaPorAno({ years: [selectedYear], portalSlug }).catch(() => null),
  ]);
  const dadosAno = rgfPorAno?.get(selectedYear);
  const divida = lrfDividaEntrada(dividaPorAno?.get(selectedYear));
  const rgf = dadosAno?.rgf ?? null;
  const limites = dadosAno?.limitesLrf ?? null;

  if (!rgf && !divida) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Pessoal" />;
  }

  const periodo = rgf
    ? `${rgf.periodo}º ${rgf.periodicidade === "semestral" ? "semestre" : "quadrimestre"} de ${selectedYear}`
    : null;

  return (
    <div className="space-y-8 pb-10">
      <div className="space-y-2">
        <PageEyebrow>Administrativo · Exercício {selectedYear}</PageEyebrow>
        <h1>
          {rgf
            ? "A Prefeitura respeita o limite de gasto com pessoal?"
            : PERGUNTA_DIVIDA}
        </h1>
        {rgf ? (
          <p>
            A{" "}
            <a
              href={urlLegislacao("lrf", "art20")}
              target="_blank"
              rel="noopener noreferrer"
            >
              Lei de Responsabilidade Fiscal
            </a>
            <ExternalLink aria-hidden="true" className="inline h-3 w-3" />{" "}
            limita quanto da receita a Prefeitura pode gastar com pessoal.
          </p>
        ) : null}
      </div>

      {rgf ? (
        <section className="space-y-3" data-testid="pessoal-lrf-destaque">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="eyebrow">Gasto com pessoal sobre a receita</p>
              <p className="stat-value-lg text-brand-text">
                {fmtPercent(rgf.percentualDespesaPessoal)}
              </p>
              {limites ? (
                <p className="caption">
                  Limite legal: {fmtPercent(limites.maximo)}. Alerta a partir de{" "}
                  {fmtPercent(limites.alerta)}; prudencial a partir de{" "}
                  {fmtPercent(limites.prudencial)}.
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <p className="eyebrow">Gasto com pessoal em 12 meses</p>
              <p className="stat-value-lg">
                {fmtCompact(rgf.despesaPessoal12Meses)}
              </p>
              <p className="caption">
                Receita-base do limite (receita corrente líquida ajustada):{" "}
                {fmtCompact(rgf.receitaCorrenteLiquidaAjustada)}.
              </p>
            </div>
          </div>
          {limites && !rgf.dadoAConferir ? (
            <ThresholdMeter
              value={rgf.percentualDespesaPessoal}
              max={Math.ceil(limites.maximo / 10) * 10}
              bands={[
                { from: 0, tone: "ok" },
                { from: limites.alerta, tone: "warn" },
                { from: limites.prudencial, tone: "danger" },
              ]}
              label="Gasto com pessoal sobre a receita"
              valueText={`${fmtPercent(rgf.percentualDespesaPessoal)} da receita; teto de ${fmtPercent(limites.maximo)}`}
            />
          ) : null}
          {rgf.dadoAConferir ? (
            <p className="caption">{NOTA_DADO_A_CONFERIR}</p>
          ) : null}
          <p className="caption">
            Este é o número oficial do RGF ({periodo}) enviado pela Prefeitura
            ao Tesouro; não é calculado por nós. Fonte:{" "}
            <a
              href={FONTES_OFICIAIS.siconfi.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {FONTES_OFICIAIS.siconfi.nome} (Tesouro Nacional)
            </a>
            , Relatório de Gestão Fiscal. A folha de pagamento por servidor vem
            do portal da cidade e ainda não está aqui.
          </p>
        </section>
      ) : null}

      <SecaoDividaLrf divida={divida} />
    </div>
  );
}
