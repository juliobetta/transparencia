import {
  type CoberturaSecaoDTO,
  getCoberturaPorSecao,
  type NivelCobertura,
} from "./cobertura-secao";
import type { EstadoSituacaoArea, SituacaoHomeDTO } from "./situacao-home";

/** Mais da metade das seções da dobra vazias deixa a página esparsa. */
export const LIMIAR_PAGINA_ESPARSA = 0.5;

const FONTE_PORTAL_MUNICIPAL = "portal_municipal";

/** Portal sem provedor municipal: a fonte nem foi cadastrada (portal fora do ar não entra). */
const NIVEL_PORTAL_SEM_PROVEDOR: NivelCobertura = "fonte_nao_configurada";

const SECOES_DA_DOBRA = ["saude", "obras", "educacao"] as const;

const ESTADOS_SECAO_VAZIA: readonly EstadoSituacaoArea[] = [
  "sem_dado",
  "indisponivel",
];

const DESCRICAO_FARMACIA_SEM_ENVIO =
  "O estoque de medicamentos desta cidade não aparece na base nacional.";

export type ModoCidade = "completo" | "somente_federal_estadual";

export type SecaoDaDobra = (typeof SECOES_DA_DOBRA)[number];

export interface LacunaCoberturaDTO {
  secao: string;
  nivel: NivelCobertura;
  /** O que a seção cobre, em linguagem cidadã; a farmácia sem envio traz o texto próprio. */
  descricao: string;
}

export interface PerfilCidadeDTO {
  modo: ModoCidade;
  secoesDaDobraVazias: SecaoDaDobra[];
  /** Mais da metade (`LIMIAR_PAGINA_ESPARSA`) das seções da dobra sem dado. */
  paginaEsparsa: boolean;
  /** Seções fora do nível `completa` e seções da dobra sem dado, por ordem de nome. */
  lacunas: LacunaCoberturaDTO[];
}

export interface MontarPerfilCidadeParams {
  cobertura: CoberturaSecaoDTO[];
  situacaoHome: SituacaoHomeDTO;
}

const portalMunicipalSemProvedor = (
  cobertura: CoberturaSecaoDTO[],
): boolean => {
  const niveis = cobertura
    .flatMap((secao) => secao.niveisFontes)
    .filter((fonte) => fonte.fonte === FONTE_PORTAL_MUNICIPAL)
    .map((fonte) => fonte.nivel);
  return (
    niveis.length > 0 &&
    niveis.every((nivel) => nivel === NIVEL_PORTAL_SEM_PROVEDOR)
  );
};

const descricaoDaLacuna = (secao: CoberturaSecaoDTO): string =>
  secao.secao === "farmacia" && secao.nivel === "sem_envio_base_federal"
    ? DESCRICAO_FARMACIA_SEM_ENVIO
    : secao.descricao;

/** Níveis da farmácia em que a base nacional não traz o estoque da cidade (não é falha passageira). */
const NIVEIS_FARMACIA_FORA_DA_BASE: readonly NivelCobertura[] = [
  "sem_envio_base_federal",
  "sem_dado_na_fonte",
];

/** A cidade não aparece na base nacional de estoque de medicamentos. */
export const farmaciaForaDaBaseNacional = (
  cobertura: CoberturaSecaoDTO[],
): boolean =>
  cobertura.some(
    (secao) =>
      secao.secao === "farmacia" &&
      NIVEIS_FARMACIA_FORA_DA_BASE.includes(secao.nivel),
  );

/** Perfil da home a partir da cobertura e do resultado de `calcularSituacaoHome`. */
export function montarPerfilCidade({
  cobertura,
  situacaoHome,
}: MontarPerfilCidadeParams): PerfilCidadeDTO {
  const secoesDaDobraVazias = SECOES_DA_DOBRA.filter((area) =>
    ESTADOS_SECAO_VAZIA.includes(situacaoHome[area].estado),
  );

  const lacunasDaCobertura: LacunaCoberturaDTO[] = cobertura
    .filter((secao) => secao.nivel !== "completa")
    .map((secao) => ({
      secao: secao.secao,
      nivel: secao.nivel,
      descricao: descricaoDaLacuna(secao),
    }));

  const lacunasDaDobra: LacunaCoberturaDTO[] = secoesDaDobraVazias
    .filter(
      (area) => !lacunasDaCobertura.some((lacuna) => lacuna.secao === area),
    )
    .map((area) => ({
      secao: area,
      nivel: "sem_dado_na_fonte",
      descricao:
        cobertura.find((secao) => secao.secao === area)?.descricao ?? "",
    }));

  return {
    modo: portalMunicipalSemProvedor(cobertura)
      ? "somente_federal_estadual"
      : "completo",
    secoesDaDobraVazias,
    paginaEsparsa:
      secoesDaDobraVazias.length / SECOES_DA_DOBRA.length >
      LIMIAR_PAGINA_ESPARSA,
    lacunas: [...lacunasDaCobertura, ...lacunasDaDobra].sort((a, b) =>
      a.secao.localeCompare(b.secao),
    ),
  };
}

/** Perfil da cidade; cobertura que falha vira `null` e a home segue sem faixa nem bloco. */
export async function getPerfilCidade(
  portalSlug: string,
  situacaoHome: SituacaoHomeDTO,
): Promise<PerfilCidadeDTO | null> {
  const cobertura = await getCoberturaPorSecao(portalSlug).catch(() => null);
  return cobertura ? montarPerfilCidade({ cobertura, situacaoHome }) : null;
}
