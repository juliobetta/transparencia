import {
  getAnosComRgfPessoal,
  getAvisoRgfAusente,
  getRgfPessoalPorAno,
} from "@transparencia/db";
import {
  AlertBox,
  fmtCompact,
  fmtPercent,
  ThresholdMeter,
} from "@transparencia/ui";
import { ExternalLink } from "lucide-react";
import { redirect } from "next/navigation";
import { PageEyebrow } from "@/components/page-eyebrow";
import {
  SecaoIndisponivel,
  SecaoSemDadoNoAno,
} from "@/components/secao-indisponivel";
import {
  resolverAnoDaSecao,
  TEXTOS_SEM_DADO_NO_ANO,
  urlDaSecaoNoAno,
} from "@/lib/ano-padrao-secao";
import { FONTES_OFICIAIS } from "@/lib/constants/fontes-oficiais";
import { urlLegislacao } from "@/lib/constants/legislacao";
import {
  TEXTOS_DADO_A_CONFERIR,
  TEXTOS_PERIODO_OCULTO,
} from "@/lib/dado-a-conferir";
import { utcReferenceDate } from "@/lib/frescor-fontes";

export interface PessoalSemProvedorProps {
  portalSlug: string;
  searchParams: { ano?: string; entidades?: string };
}

/** Cidade sem portal municipal: só o limite de gasto com pessoal do RGF enviado ao Tesouro. */
export async function PessoalSemProvedor({
  portalSlug,
  searchParams,
}: PessoalSemProvedorProps) {
  const anos = await getAnosComRgfPessoal(portalSlug);
  const escolha = resolverAnoDaSecao({
    anoPedido: searchParams.ano,
    anos,
    anoCorrente: new Date().getFullYear(),
  });
  if (escolha.tipo === "sem_dado") {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Pessoal" />;
  }
  if (escolha.tipo === "redirecionar") {
    redirect(
      urlDaSecaoNoAno({
        portalSlug,
        caminho: "pessoal",
        ano: escolha.ano,
        searchParams,
      }),
    );
  }
  if (escolha.tipo === "sem_dado_no_ano") {
    return (
      <SecaoSemDadoNoAno
        portalSlug={portalSlug}
        titulo="Pessoal"
        mensagem={TEXTOS_SEM_DADO_NO_ANO.pessoal(escolha.ano)}
        ultimoAno={escolha.ultimoAno}
        caminho="pessoal"
      />
    );
  }
  const selectedYear = escolha.ano;
  const [rgfPorAno, avisoRgfAusente] = await Promise.all([
    getRgfPessoalPorAno({ years: [selectedYear], portalSlug }).catch(
      () => null,
    ),
    getAvisoRgfAusente(portalSlug, utcReferenceDate()).catch(() => null),
  ]);
  const dadosAno = rgfPorAno?.get(selectedYear);
  const rgf = dadosAno?.rgf ?? null;
  const limites = dadosAno?.limitesLrf ?? null;

  if (!rgf) {
    return <SecaoIndisponivel portalSlug={portalSlug} titulo="Pessoal" />;
  }

  const periodo = `${rgf.periodo}º ${rgf.periodicidade === "semestral" ? "semestre" : "quadrimestre"} de ${selectedYear}`;

  return (
    <div className="space-y-8 pb-10">
      <div className="space-y-2">
        <PageEyebrow>Administrativo · Exercício {selectedYear}</PageEyebrow>
        <h1>A Prefeitura respeita o limite de gasto com pessoal?</h1>
        <p>
          A{" "}
          <a
            href={urlLegislacao("lrf", "art20")}
            target="_blank"
            rel="noopener noreferrer"
          >
            Lei de Responsabilidade Fiscal
          </a>
          <ExternalLink aria-hidden="true" className="inline h-3 w-3" /> limita
          quanto da receita a Prefeitura pode gastar com pessoal.
        </p>
      </div>

      {avisoRgfAusente ? (
        <AlertBox type="info" title="RGF mais recente ainda não publicado">
          {avisoRgfAusente}
        </AlertBox>
      ) : null}

      <section className="space-y-3" data-testid="pessoal-lrf-destaque">
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="eyebrow">Gasto com pessoal sobre a receita</p>
            <p
              className={`stat-value-lg ${rgf.dadoAConferir ? "" : "text-brand-text"}`}
            >
              {(() => {
                if (rgf.ocultoPorAnoAnterior)
                  return TEXTOS_PERIODO_OCULTO.manchete;
                if (rgf.dadoAConferir) return TEXTOS_DADO_A_CONFERIR.manchete;
                return fmtPercent(rgf.percentualDespesaPessoal);
              })()}
            </p>
            {limites && !rgf.dadoAConferir ? (
              <p className="caption">
                Limite legal: {fmtPercent(limites.maximo)}. Alerta a partir de{" "}
                {fmtPercent(limites.alerta)}; prudencial a partir de{" "}
                {fmtPercent(limites.prudencial)}.
              </p>
            ) : null}
          </div>
          {rgf.ocultoPorAnoAnterior ? null : (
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
          )}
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
        {rgf.ocultoPorAnoAnterior ? (
          <p className="caption">{TEXTOS_PERIODO_OCULTO.motivo}</p>
        ) : null}
        {rgf.dadoAConferir && !rgf.ocultoPorAnoAnterior ? (
          <>
            <p>
              {TEXTOS_DADO_A_CONFERIR.valoresEnviados(
                fmtCompact(rgf.despesaPessoal12Meses),
                fmtCompact(rgf.receitaCorrenteLiquidaAjustada),
                periodo,
              )}
            </p>
            <p className="caption">{TEXTOS_DADO_A_CONFERIR.nota}</p>
          </>
        ) : null}
        <p className="caption">
          {rgf.ocultoPorAnoAnterior
            ? null
            : `Este é o número oficial do RGF (${periodo}) enviado pela Prefeitura ao Tesouro; não é calculado por nós. `}
          Fonte:{" "}
          <a
            href={FONTES_OFICIAIS.siconfi.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {FONTES_OFICIAIS.siconfi.nome} (Tesouro Nacional)
          </a>
          , Relatório de Gestão Fiscal. A folha de pagamento por servidor vem do
          portal da cidade e ainda não está aqui.
        </p>
      </section>
    </div>
  );
}
