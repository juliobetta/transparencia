import type { CoberturaSecaoDTO, NivelCobertura } from "./cobertura-secao";
import type { EstadoSituacaoArea, SituacaoHomeDTO } from "./situacao-home";

const FONTE_PORTAL_MUNICIPAL = "portal_municipal";

/** Portal sem provedor municipal: a fonte nem foi cadastrada (portal fora do ar não entra). */
const NIVEL_PORTAL_SEM_PROVEDOR: NivelCobertura = "fonte_nao_configurada";

const SECOES_DA_DOBRA = ["saude", "obras", "educacao"] as const;

const ESTADOS_SECAO_VAZIA: readonly EstadoSituacaoArea[] = [
  "sem_dado",
  "indisponivel",
];

/** Níveis da farmácia em que a base nacional não traz o estoque da cidade (não é falha passageira). */
const NIVEIS_FORA_DA_BASE_NACIONAL: readonly NivelCobertura[] = [
  "sem_envio_base_federal",
  "sem_dado_na_fonte",
];

/** Texto único do bloco de cobertura da home e da `/farmacia`. */
export const TEXTO_FARMACIA_FORA_DA_BASE =
  "O estoque de medicamentos desta cidade não aparece na base nacional.";

export type SecaoDaDobra = (typeof SECOES_DA_DOBRA)[number];

export interface LacunaCoberturaDTO {
  secao: string;
  nivel: NivelCobertura;
  /** O que a seção cobre, em linguagem cidadã; a farmácia fora da base nacional traz o texto próprio. */
  descricao: string;
  /** O portal da Prefeitura ainda não está incluído nesta seção: o que aparece vem de outras fontes. */
  semPortalMunicipal: boolean;
}

export interface PerfilCidadeDTO {
  /** Seções fora do nível `completa` e seções da dobra sem dado, por ordem de nome. */
  lacunas: LacunaCoberturaDTO[];
}

export interface MontarPerfilCidadeParams {
  cobertura: CoberturaSecaoDTO[];
  situacaoHome: SituacaoHomeDTO;
}

/** Todo `portal_municipal` da cobertura está sem cadastro: a cidade só tem dados federais e estaduais. */
export const portalSemProvedorMunicipal = (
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

/** Predicado único: a base nacional não traz o estoque da farmácia desta cidade. */
export const nivelForaDaBaseNacional = (nivel: NivelCobertura): boolean =>
  NIVEIS_FORA_DA_BASE_NACIONAL.includes(nivel);

export const farmaciaForaDaBaseNacional = (
  cobertura: CoberturaSecaoDTO[],
): boolean =>
  cobertura.some(
    (secao) =>
      secao.secao === "farmacia" && nivelForaDaBaseNacional(secao.nivel),
  );

const descricaoDaLacuna = (secao: CoberturaSecaoDTO): string =>
  secao.secao === "farmacia" && nivelForaDaBaseNacional(secao.nivel)
    ? TEXTO_FARMACIA_FORA_DA_BASE
    : secao.descricao;

const semPortalMunicipal = (secao: CoberturaSecaoDTO): boolean =>
  secao.niveisFontes.some(
    (fonte) =>
      fonte.fonte === FONTE_PORTAL_MUNICIPAL &&
      fonte.nivel === NIVEL_PORTAL_SEM_PROVEDOR,
  );

/** Perfil da home a partir da cobertura e do resultado de `calcularSituacaoHome`. */
export function montarPerfilCidade({
  cobertura,
  situacaoHome,
}: MontarPerfilCidadeParams): PerfilCidadeDTO {
  const lacunasDaCobertura: LacunaCoberturaDTO[] = cobertura
    .filter((secao) => secao.nivel !== "completa")
    .map((secao) => ({
      secao: secao.secao,
      nivel: secao.nivel,
      descricao: descricaoDaLacuna(secao),
      semPortalMunicipal: semPortalMunicipal(secao),
    }));

  const lacunasDaDobra = SECOES_DA_DOBRA.filter((area) =>
    ESTADOS_SECAO_VAZIA.includes(situacaoHome[area].estado),
  )
    .filter(
      (area) => !lacunasDaCobertura.some((lacuna) => lacuna.secao === area),
    )
    .flatMap((area): LacunaCoberturaDTO[] => {
      const secao = cobertura.find((item) => item.secao === area);
      if (!secao?.descricao) return [];
      const nivel: NivelCobertura =
        situacaoHome[area].estado === "indisponivel"
          ? "fonte_indisponivel"
          : "sem_dado_na_fonte";
      return [
        {
          secao: area,
          nivel,
          descricao: secao.descricao,
          semPortalMunicipal: false,
        },
      ];
    });

  return {
    lacunas: [...lacunasDaCobertura, ...lacunasDaDobra].sort((a, b) =>
      a.secao.localeCompare(b.secao),
    ),
  };
}
