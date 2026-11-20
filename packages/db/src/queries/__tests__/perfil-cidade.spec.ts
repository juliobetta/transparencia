import { describe, expect, it } from "vitest";
import type { CoberturaSecaoDTO, NivelCobertura } from "../cobertura-secao";
import {
  farmaciaForaDaBaseNacional,
  LIMIAR_PAGINA_ESPARSA,
  montarPerfilCidade,
} from "../perfil-cidade";
import type { SituacaoHomeDTO } from "../situacao-home";

function secao(
  nome: string,
  nivel: NivelCobertura,
  portalMunicipal?: NivelCobertura | "nao_monitorada",
): CoberturaSecaoDTO {
  return {
    secao: nome,
    nivel,
    descricao: `descricao ${nome}`,
    fontes: [nome],
    niveisFontes: portalMunicipal
      ? [
          { fonte: "portal_municipal", nivel: portalMunicipal },
          { fonte: "siconfi_msc", nivel: "completa" },
        ]
      : [{ fonte: nome, nivel }],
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

const SITUACAO_COMPLETA: SituacaoHomeDTO = {
  saude: AREA_NORMAL,
  obras: AREA_NORMAL,
  educacao: AREA_NORMAL,
};

const COBERTURA_SO_FEDERAL_ESTADUAL = [
  secao("receitas", "parcial", "fonte_nao_configurada"),
  secao("despesas", "parcial", "fonte_nao_configurada"),
  secao("saude", "parcial"),
  secao("educacao", "completa"),
  secao("obras", "completa"),
  secao("farmacia", "sem_dado_na_fonte"),
];

describe("montarPerfilCidade", () => {
  it("cidade só federal e estadual: portal municipal sem provedor", () => {
    const perfil = montarPerfilCidade({
      cobertura: COBERTURA_SO_FEDERAL_ESTADUAL,
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(perfil.modo).toBe("somente_federal_estadual");
  });

  it("cidade com portal municipal entregando: modo completo e sem lacunas de receitas/despesas", () => {
    const perfil = montarPerfilCidade({
      cobertura: [
        secao("receitas", "completa", "completa"),
        secao("despesas", "completa", "completa"),
      ],
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(perfil.modo).toBe("completo");
    expect(perfil.lacunas).toEqual([]);
  });

  it("portal municipal defasado ou com fonte fora do ar continua modo completo", () => {
    for (const nivel of [
      "defasada",
      "fonte_indisponivel",
      "parcial",
    ] as const) {
      const perfil = montarPerfilCidade({
        cobertura: [secao("receitas", "parcial", nivel)],
        situacaoHome: SITUACAO_COMPLETA,
      });
      expect(perfil.modo).toBe("completo");
    }
  });

  it("sem cobertura (falha ou slug inválido): modo completo, home como hoje", () => {
    const perfil = montarPerfilCidade({
      cobertura: [],
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(perfil.modo).toBe("completo");
    expect(perfil.lacunas).toEqual([]);
  });

  it("lacunas: toda seção fora de `completa`, com descrição e nível, em ordem estável", () => {
    const perfil = montarPerfilCidade({
      cobertura: COBERTURA_SO_FEDERAL_ESTADUAL,
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(perfil.lacunas.map((lacuna) => lacuna.secao)).toEqual([
      "despesas",
      "farmacia",
      "receitas",
      "saude",
    ]);
    expect(perfil.lacunas[0]).toEqual({
      secao: "despesas",
      nivel: "parcial",
      descricao: "descricao despesas",
    });
  });

  it("seção da dobra sem card entra como lacuna mesmo com cobertura completa", () => {
    const perfil = montarPerfilCidade({
      cobertura: [secao("obras", "completa")],
      situacaoHome: { ...SITUACAO_COMPLETA, obras: AREA_SEM_DADO },
    });
    expect(perfil.secoesDaDobraVazias).toEqual(["obras"]);
    expect(perfil.lacunas.map((lacuna) => lacuna.secao)).toEqual(["obras"]);
  });

  it("estado `indisponivel` também esvazia a seção da dobra", () => {
    const perfil = montarPerfilCidade({
      cobertura: [],
      situacaoHome: {
        ...SITUACAO_COMPLETA,
        saude: { estado: "indisponivel", emAtencao: false, motivo: null },
      },
    });
    expect(perfil.secoesDaDobraVazias).toEqual(["saude"]);
  });

  it("página esparsa só com mais da metade das seções da dobra vazias", () => {
    expect(LIMIAR_PAGINA_ESPARSA).toBe(0.5);
    const esparsa = (vazias: number) =>
      montarPerfilCidade({
        cobertura: [],
        situacaoHome: {
          saude: vazias > 0 ? AREA_SEM_DADO : AREA_NORMAL,
          obras: vazias > 1 ? AREA_SEM_DADO : AREA_NORMAL,
          educacao: vazias > 2 ? AREA_SEM_DADO : AREA_NORMAL,
        },
      }).paginaEsparsa;
    expect(esparsa(0)).toBe(false);
    expect(esparsa(1)).toBe(false);
    expect(esparsa(2)).toBe(true);
    expect(esparsa(3)).toBe(true);
  });

  it("farmácia sem envio à base federal: linha própria, sem obrigatoriedade nem lei", () => {
    const perfil = montarPerfilCidade({
      cobertura: [secao("farmacia", "sem_envio_base_federal")],
      situacaoHome: SITUACAO_COMPLETA,
    });
    const farmacia = perfil.lacunas.find((l) => l.secao === "farmacia");
    expect(farmacia).toEqual({
      secao: "farmacia",
      nivel: "sem_envio_base_federal",
      descricao:
        "O estoque de medicamentos desta cidade não aparece na base nacional.",
    });
    expect(farmacia?.descricao).not.toMatch(
      /obrig|lei|descumpr|atenção|Prefeitura/i,
    );
  });

  it("farmácia sem dado na fonte usa a descrição do seed", () => {
    const perfil = montarPerfilCidade({
      cobertura: [secao("farmacia", "sem_dado_na_fonte")],
      situacaoHome: SITUACAO_COMPLETA,
    });
    expect(perfil.lacunas[0]?.descricao).toBe("descricao farmacia");
  });

  it("não inventa literal de cidade, estado ou ano nas lacunas", () => {
    const perfil = montarPerfilCidade({
      cobertura: COBERTURA_SO_FEDERAL_ESTADUAL,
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
