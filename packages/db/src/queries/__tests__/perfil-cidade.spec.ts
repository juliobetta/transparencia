import { describe, expect, it } from "vitest";
import type {
  CoberturaSecaoDTO,
  NivelCobertura,
  NivelFonteDTO,
} from "../cobertura-secao";
import {
  farmaciaForaDaBaseNacional,
  montarPerfilCidade,
  portalSemProvedorMunicipal,
  TEXTO_FARMACIA_FORA_DA_BASE,
} from "../perfil-cidade";
import type { SituacaoHomeDTO } from "../situacao-home";

function secao(
  nome: string,
  nivel: NivelCobertura,
  niveisFontes?: NivelFonteDTO[],
): CoberturaSecaoDTO {
  return {
    secao: nome,
    nivel,
    descricao: `descricao ${nome}`,
    fontes: [nome],
    niveisFontes: niveisFontes ?? [{ fonte: nome, nivel }],
    fontesTotal: 1,
    fontesEntregues: nivel === "completa" ? 1 : 0,
    motivo: null,
    fontesNaoConfiguradas: [],
    fontesSemMonitoramento: [],
    ultimaColetaEm: null,
    periodoMaisRecente: null,
    granularidadePeriodo: null,
  };
}

const comPortalMunicipal = (nivel: NivelCobertura): NivelFonteDTO[] => [
  { fonte: "portal_municipal", nivel },
  { fonte: "siconfi_msc", nivel: "completa" },
];

const AREA_NORMAL = {
  estado: "normal",
  emAtencao: false,
  motivo: null,
} as const;
const AREA_SEM_DADO = {
  estado: "sem_dado",
  emAtencao: false,
  motivo: null,
} as const;
const AREA_INDISPONIVEL = {
  estado: "indisponivel",
  emAtencao: false,
  motivo: null,
} as const;

const SITUACAO_COMPLETA: SituacaoHomeDTO = {
  saude: AREA_NORMAL,
  obras: AREA_NORMAL,
  educacao: AREA_NORMAL,
};

/** Níveis reais do piloto sem provedor municipal (fct_cobertura_secao, banco local). */
const COBERTURA_PILOTO: CoberturaSecaoDTO[] = [
  secao("contratos_licitacoes", "parcial", [
    { fonte: "pncp", nivel: "completa" },
    { fonte: "tce_estadual", nivel: "completa" },
  ]),
  secao("despesas", "parcial", comPortalMunicipal("fonte_nao_configurada")),
  secao("educacao", "completa", [
    { fonte: "inep_censo", nivel: "nao_monitorada" },
    { fonte: "siope", nivel: "completa" },
  ]),
  secao("emendas", "completa", [
    { fonte: "emendas_estaduais", nivel: "nao_monitorada" },
    { fonte: "emendas_federais", nivel: "completa" },
  ]),
  secao("farmacia", "sem_dado_na_fonte", [
    { fonte: "farmacia_sus", nivel: "sem_dado_na_fonte" },
  ]),
  secao("obras", "completa", [{ fonte: "obrasgov", nivel: "completa" }]),
  secao("receitas", "parcial", comPortalMunicipal("fonte_nao_configurada")),
  secao("saude", "parcial", [
    { fonte: "saude_producao", nivel: "sem_dado_na_fonte" },
    { fonte: "saude_rede", nivel: "completa" },
    { fonte: "siops", nivel: "completa" },
  ]),
];

describe("portalSemProvedorMunicipal", () => {
  it("piloto com os níveis reais: todo portal_municipal sem cadastro", () => {
    expect(portalSemProvedorMunicipal(COBERTURA_PILOTO)).toBe(true);
  });

  it("portal municipal entregando: falso", () => {
    expect(
      portalSemProvedorMunicipal([
        secao("receitas", "completa", comPortalMunicipal("completa")),
        secao("despesas", "completa", comPortalMunicipal("completa")),
      ]),
    ).toBe(false);
  });

  it("portal municipal cadastrado mas parcial, defasado ou fora do ar: falso", () => {
    for (const nivel of [
      "defasada",
      "fonte_indisponivel",
      "parcial",
      "sem_dado_na_fonte",
    ] as const) {
      expect(
        portalSemProvedorMunicipal([
          secao("receitas", "parcial", comPortalMunicipal(nivel)),
        ]),
      ).toBe(false);
    }
  });

  it("um portal_municipal sem cadastro e outro entregando: falso", () => {
    expect(
      portalSemProvedorMunicipal([
        secao(
          "receitas",
          "parcial",
          comPortalMunicipal("fonte_nao_configurada"),
        ),
        secao("despesas", "completa", comPortalMunicipal("completa")),
      ]),
    ).toBe(false);
  });

  it("sem cobertura ou sem fonte portal_municipal: falso", () => {
    expect(portalSemProvedorMunicipal([])).toBe(false);
    expect(portalSemProvedorMunicipal([secao("obras", "completa")])).toBe(
      false,
    );
  });
});

describe("montarPerfilCidade", () => {
  it("piloto: lacunas em ordem de nome, com o texto da farmácia fora da base", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: COBERTURA_PILOTO,
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(lacunas.map((lacuna) => lacuna.secao)).toEqual([
      "contratos_licitacoes",
      "despesas",
      "farmacia",
      "receitas",
      "saude",
    ]);
    expect(lacunas.find((l) => l.secao === "farmacia")).toEqual({
      secao: "farmacia",
      nivel: "sem_dado_na_fonte",
      descricao: TEXTO_FARMACIA_FORA_DA_BASE,
      semPortalMunicipal: false,
    });
  });

  it("receitas e despesas sem portal municipal trazem o motivo", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: COBERTURA_PILOTO,
      situacaoHome: SITUACAO_COMPLETA,
    });
    const comMotivo = lacunas
      .filter((lacuna) => lacuna.semPortalMunicipal)
      .map((lacuna) => lacuna.secao);
    expect(comMotivo).toEqual(["despesas", "receitas"]);
  });

  it("cidade com portal municipal entregando: sem lacunas de receitas/despesas", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: [
        secao("receitas", "completa", comPortalMunicipal("completa")),
        secao("despesas", "completa", comPortalMunicipal("completa")),
      ],
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(lacunas).toEqual([]);
  });

  it("sem cobertura: sem lacunas", () => {
    expect(
      montarPerfilCidade({ cobertura: [], situacaoHome: SITUACAO_COMPLETA })
        .lacunas,
    ).toEqual([]);
  });

  it("seção da dobra sem card entra como lacuna mesmo com cobertura completa", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: [secao("obras", "completa")],
      situacaoHome: { ...SITUACAO_COMPLETA, obras: AREA_SEM_DADO },
    });
    expect(lacunas).toEqual([
      {
        secao: "obras",
        nivel: "sem_dado_na_fonte",
        descricao: "descricao obras",
        semPortalMunicipal: false,
      },
    ]);
  });

  it("estado indisponível da dobra vira fonte indisponível, não 'a fonte não traz dados'", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: [secao("saude", "completa")],
      situacaoHome: { ...SITUACAO_COMPLETA, saude: AREA_INDISPONIVEL },
    });
    expect(lacunas[0]?.nivel).toBe("fonte_indisponivel");
  });

  it("não emite lacuna sem descrição para seção da dobra sem cobertura", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: [],
      situacaoHome: { ...SITUACAO_COMPLETA, saude: AREA_INDISPONIVEL },
    });
    expect(lacunas).toEqual([]);
  });

  it("farmácia sem envio à base federal e sem dado na fonte: mesmo texto, sem obrigação nem lei", () => {
    for (const nivel of [
      "sem_envio_base_federal",
      "sem_dado_na_fonte",
    ] as const) {
      const { lacunas } = montarPerfilCidade({
        cobertura: [secao("farmacia", nivel)],
        situacaoHome: SITUACAO_COMPLETA,
      });
      expect(lacunas[0]?.descricao).toBe(TEXTO_FARMACIA_FORA_DA_BASE);
    }
    expect(TEXTO_FARMACIA_FORA_DA_BASE).not.toMatch(
      /obrig|lei|descumpr|atenção|Prefeitura/i,
    );
  });

  it("farmácia com outro nível mantém a descrição do seed", () => {
    const { lacunas } = montarPerfilCidade({
      cobertura: [secao("farmacia", "fonte_indisponivel")],
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(lacunas[0]?.descricao).toBe("descricao farmacia");
  });

  it("não inventa literal de ano nas lacunas", () => {
    const perfil = montarPerfilCidade({
      cobertura: COBERTURA_PILOTO,
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(JSON.stringify(perfil)).not.toMatch(/\b(19|20)\d{2}\b/);
  });
});

describe("farmaciaForaDaBaseNacional", () => {
  it("verdadeiro quando a base nacional não traz o estoque da cidade", () => {
    for (const nivel of [
      "sem_envio_base_federal",
      "sem_dado_na_fonte",
    ] as const) {
      expect(farmaciaForaDaBaseNacional([secao("farmacia", nivel)])).toBe(true);
    }
    expect(farmaciaForaDaBaseNacional(COBERTURA_PILOTO)).toBe(true);
  });

  it("falso com estoque, fonte fora do ar ou sem a seção", () => {
    expect(farmaciaForaDaBaseNacional([secao("farmacia", "completa")])).toBe(
      false,
    );
    expect(
      farmaciaForaDaBaseNacional([secao("farmacia", "fonte_indisponivel")]),
    ).toBe(false);
    expect(farmaciaForaDaBaseNacional([])).toBe(false);
  });
});
