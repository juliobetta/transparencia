import { fmtPercent, ThresholdMeter } from "@transparencia/ui";
import { CheckCircle, ExternalLink } from "lucide-react";
import type {
  AprendizadoEtapa,
  MinimosLegaisView,
} from "@/app/[portalSlug]/educacao/view-model";
import {
  descreverVariacaoPontos,
  formatarLimite,
  formatarNota,
  motivoSemPercentual,
  VariacaoAoLado,
  Veredito,
} from "./educacao-textos";

type MinimoKind = "mde" | "fundebProfissionais";

interface MinimoTexts {
  testId: string;
  pergunta: (ano: number, parcial: boolean) => string;
  rotuloAplicado: string;
  rotuloLimite: string;
  nomeAcessivel: string;
  descricao: (periodoTexto: string, limite: string | null) => string;
}

const MINIMO_TEXTS: Record<MinimoKind, MinimoTexts> = {
  mde: {
    testId: "destaque-minimo",
    pergunta: (ano, parcial) =>
      `A Prefeitura ${parcial ? "aplica" : "aplicou"} o mínimo em educação em ${ano}?`,
    rotuloAplicado: "Aplicado",
    rotuloLimite: "Exigido por lei",
    nomeAcessivel: "Aplicado em ensino (MDE)",
    descricao: (periodoTexto, limite) =>
      `Receita de impostos aplicada em ensino ${periodoTexto}.${
        limite === null ? "" : ` A Constituição exige no mínimo ${limite}.`
      }`,
  },
  fundebProfissionais: {
    testId: "indicador-fundeb",
    pergunta: (ano, parcial) =>
      `Quanto do Fundeb ${parcial ? "vai" : "foi"} para o salário dos profissionais da educação em ${ano}?`,
    rotuloAplicado: "Destinado",
    rotuloLimite: "Mínimo legal",
    nomeAcessivel: "Parte do Fundeb paga aos profissionais da educação",
    descricao: (periodoTexto, limite) =>
      `Parte do Fundeb que vai para salários dos profissionais da educação ${periodoTexto}.${
        limite === null ? "" : ` A lei exige no mínimo ${limite}.`
      }`,
  },
};

// Lado a lado (md+), os blocos dividem as linhas do grid pai: título, número,
// barra e legenda ficam na mesma altura mesmo quando uma pergunta quebra.
const CLASSE_LINHAS_ALINHADAS =
  "grid content-start gap-3 md:row-span-4 md:grid-rows-subgrid";

/** Rótulos acima da barra: o valor medido à esquerda e a régua à direita. */
function BarLabels({
  esquerda,
  direita,
}: {
  esquerda: string;
  direita?: string;
}) {
  return (
    <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm font-semibold tabular-nums">
      <span>{esquerda}</span>
      {direita && <span>{direita}</span>}
    </p>
  );
}

/** Mínimo constitucional: título, percentual, selo de cumprido, barra com o marcador e uma frase. */
export function DestaqueMinimo({
  view,
  kind = "mde",
}: {
  view: MinimosLegaisView;
  kind?: MinimoKind;
}) {
  const minimo = view[kind];
  const { ano, parcial, anoEmAndamento, periodo } = view;
  const textos = MINIMO_TEXTS[kind];
  const { percentualAplicado, limite, resultado } = minimo;
  const periodoTexto =
    parcial && periodo !== null
      ? `até o ${periodo}º bimestre de ${ano}`
      : `em ${ano}`;
  const abaixo = resultado === "abaixo";

  return (
    <div className={CLASSE_LINHAS_ALINHADAS} data-testid={textos.testId}>
      <h3>{textos.pergunta(ano, parcial || anoEmAndamento)}</h3>
      <p className="flex flex-wrap items-baseline gap-x-4">
        <span
          className={`stat-value-lg ${abaixo ? "text-warn-text" : "text-brand-text"}`}
        >
          {percentualAplicado === null ? "—" : fmtPercent(percentualAplicado)}
        </span>
        {resultado === "cumpriu" && (
          <span className="text-ok-text inline-flex items-center gap-1 font-semibold">
            <CheckCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Cumprido
          </span>
        )}
      </p>
      {percentualAplicado === null ? (
        <p className="caption">{motivoSemPercentual(view)}</p>
      ) : (
        <>
          {limite !== null && (
            <div className="space-y-2">
              <BarLabels
                esquerda={`${textos.rotuloAplicado}: ${fmtPercent(percentualAplicado)}`}
                direita={`${textos.rotuloLimite}: ${formatarLimite(limite)}`}
              />
              <ThresholdMeter
                value={percentualAplicado}
                threshold={limite}
                tone={abaixo ? "warn" : "brand"}
                label={textos.nomeAcessivel}
                valueText={`${fmtPercent(percentualAplicado)} ${textos.rotuloAplicado.toLowerCase()}; mínimo de ${formatarLimite(limite)}${resultado === "cumpriu" ? "; cumpriu o mínimo" : ""}`}
              />
            </div>
          )}
          <p className="caption space-y-0.5">
            <span className="block">
              {textos.descricao(
                periodoTexto,
                limite === null ? null : formatarLimite(limite),
              )}
            </span>
            <Veredito minimo={minimo} ocultarCumpriu />
            {kind === "fundebProfissionais" && parcial && (
              <span className="block" data-testid="nota-fundeb-parcial">
                Este ano ainda não terminou. O percentual compara o que já foi
                pago aos profissionais com o que o Fundeb já repassou até agora,
                e pode passar de 100% durante o ano.{" "}
                {limite === null
                  ? "O mínimo vale para o ano inteiro, por isso ainda não dizemos se foi cumprido."
                  : `O mínimo de ${formatarLimite(limite)} vale para o ano inteiro, por isso ainda não dizemos se foi cumprido.`}
                {minimo.urlBaseLegal !== null && minimo.baseLegal !== null && (
                  <>
                    {" "}
                    <a
                      href={minimo.urlBaseLegal}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline"
                    >
                      {minimo.baseLegal}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </>
                )}
              </span>
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** IDEB de uma etapa: nota grande, variação e barra com a média estadual e a média nacional. */
export function DestaqueIdeb({ etapa }: { etapa: AprendizadoEtapa }) {
  const {
    notaIdeb,
    anoApuracao,
    mediaEstadual,
    mediaNacional,
    notaAnterior,
    anoAnterior,
  } = etapa;
  const temNota = notaIdeb !== null && anoApuracao !== null;

  const cicloAnterior = (() => {
    if (notaAnterior === null || anoAnterior === null) {
      return "Sem nota anterior";
    }
    const pontos = etapa.variacaoPontos;
    if (pontos === null || pontos === 0) {
      return `Igual a ${anoAnterior}`;
    }
    const notaMudou = `A nota ${descreverVariacaoPontos(pontos)} desde ${anoAnterior}`;
    const mediaMudou = etapa.variacaoMediaEstadual;
    if (mediaMudou === null) return `${notaMudou}.`;
    return `${notaMudou}; a média estadual ${descreverVariacaoPontos(mediaMudou)}.`;
  })();

  return (
    <div
      className={CLASSE_LINHAS_ALINHADAS}
      data-testid={`destaque-ideb-${etapa.etapaEnsino}`}
    >
      <h3>{etapa.pergunta}</h3>
      <p className="stat-value-lg text-brand-text">
        {temNota ? (
          <>
            {formatarNota(notaIdeb)}
            <VariacaoAoLado
              variacao={etapa.variacaoPontos}
              texto={formatarNota(Math.abs(etapa.variacaoPontos ?? 0))}
            />
          </>
        ) : (
          "—"
        )}
      </p>
      {temNota ? (
        <>
          <ThresholdMeter
            value={notaIdeb}
            max={10}
            threshold={mediaEstadual ?? undefined}
            secondaryThreshold={mediaNacional ?? undefined}
            label={`Nota do IDEB, ${etapa.titulo}`}
            valueText={`${formatarNota(notaIdeb)} de 10${mediaEstadual === null ? "" : `; ${etapa.mediaEstadualLabel} ${formatarNota(mediaEstadual)}`}${mediaNacional === null ? "" : `; ${etapa.mediaNacionalLabel} ${formatarNota(mediaNacional)}`}`}
          />
          <p className="caption space-y-0.5">
            <span className="block">
              Nota do IDEB {anoApuracao}, de 0 a 10.
            </span>
            {mediaEstadual !== null && (
              <span className="flex items-center gap-x-2">
                <span
                  aria-hidden="true"
                  className="bg-ink inline-block h-3 w-0.5"
                />
                {etapa.mediaEstadualLabel}: {formatarNota(mediaEstadual)}
              </span>
            )}
            {mediaNacional !== null && (
              <span className="flex items-center gap-x-2">
                <span
                  aria-hidden="true"
                  className="bg-warn-fill inline-block h-3 w-0.5"
                />
                {etapa.mediaNacionalLabel}: {formatarNota(mediaNacional)}
              </span>
            )}
            <span className="block">{cicloAnterior}</span>
          </p>
        </>
      ) : (
        <p className="caption">Sem nota apurada</p>
      )}
    </div>
  );
}
