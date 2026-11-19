import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../../client";
import {
  getCoberturaPorSecao,
  montarCoberturaSecoes,
} from "../cobertura-secao";

const PORTAL_TESTE = "portal_cobertura_teste";
const OUTRO_PORTAL = "portal_cobertura_outro_teste";

function linha(dados: {
  portalSlug: string;
  secao: string;
  nivel: string;
  fontes?: string[];
  motivo?: string | null;
  semMonitoramento?: string[];
  naoConfiguradas?: string[];
  fontesTotal?: number;
  fontesEntregues?: number;
  ultimaColetaEm?: string | null;
  periodoFim?: string | null;
  granularidade?: string | null;
}) {
  return {
    id_registro: `${dados.portalSlug}-${dados.secao}`,
    portal_slug: dados.portalSlug,
    secao: dados.secao,
    descricao_secao: `descricao ${dados.secao}`,
    fontes: dados.fontes ?? [dados.secao],
    motivo_cobertura: dados.motivo ?? null,
    fontes_nao_configuradas: dados.naoConfiguradas ?? [],
    fontes_sem_monitoramento: dados.semMonitoramento ?? [],
    niveis_fontes: JSON.stringify(
      (dados.fontes ?? [dados.secao]).map((fonte) => ({
        fonte,
        nivel: dados.nivel,
      })),
    ),
    fontes_total: dados.fontesTotal ?? 1,
    fontes_entregues:
      dados.fontesEntregues ?? (dados.nivel === "completa" ? 1 : 0),
    nivel_cobertura: dados.nivel,
    ultima_coleta_em: dados.ultimaColetaEm ?? null,
    periodo_mais_recente_fim: dados.periodoFim ?? null,
    granularidade_periodo: dados.granularidade ?? null,
  };
}

async function limpar() {
  await db
    .deleteFrom("fct_cobertura_secao")
    .where("portal_slug", "in", [PORTAL_TESTE, OUTRO_PORTAL])
    .execute();
}

describe("getCoberturaPorSecao", () => {
  beforeAll(async () => {
    await limpar();
    await db
      .insertInto("fct_cobertura_secao")
      .values([
        linha({
          portalSlug: PORTAL_TESTE,
          secao: "a_completa",
          nivel: "completa",
          fontes: ["fonte_a", "fonte_b"],
          semMonitoramento: ["fonte_b"],
          naoConfiguradas: ["fonte_c"],
          fontesTotal: 2,
          fontesEntregues: 2,
          ultimaColetaEm: "2031-06-09T08:00:00+00:00",
          periodoFim: "2031-04-30",
          granularidade: "mes",
        }),
        linha({
          portalSlug: PORTAL_TESTE,
          secao: "b_sem_envio",
          nivel: "sem_envio_base_federal",
        }),
        linha({
          portalSlug: PORTAL_TESTE,
          secao: "c_fonte_indisponivel",
          nivel: "fonte_indisponivel",
        }),
        linha({
          portalSlug: PORTAL_TESTE,
          secao: "d_nao_configurada",
          nivel: "fonte_nao_configurada",
          motivo: "coleta_nunca_registrada",
          naoConfiguradas: ["fonte_d"],
          semMonitoramento: ["fonte_e"],
        }),
        linha({
          portalSlug: OUTRO_PORTAL,
          secao: "a_completa",
          nivel: "defasada",
        }),
      ])
      .execute();
  });

  afterAll(limpar);

  it("devolve todas as seções do portal em ordem de seção, sem lançar erro", async () => {
    const secoes = await getCoberturaPorSecao(PORTAL_TESTE);

    expect(secoes.map((secao) => [secao.secao, secao.nivel])).toEqual([
      ["a_completa", "completa"],
      ["b_sem_envio", "sem_envio_base_federal"],
      ["c_fonte_indisponivel", "fonte_indisponivel"],
      ["d_nao_configurada", "fonte_nao_configurada"],
    ]);
  });

  it("traz fontes, descrição e último período entregue", async () => {
    const [completa, semEnvio] = await getCoberturaPorSecao(PORTAL_TESTE);

    expect(completa).toEqual({
      secao: "a_completa",
      nivel: "completa",
      descricao: "descricao a_completa",
      fontes: ["fonte_a", "fonte_b"],
      niveisFontes: [
        { fonte: "fonte_a", nivel: "completa" },
        { fonte: "fonte_b", nivel: "completa" },
      ],
      fontesTotal: 2,
      fontesEntregues: 2,
      motivo: null,
      fontesNaoConfiguradas: ["fonte_c"],
      fontesSemMonitoramento: ["fonte_b"],
      ultimaColetaEm: "2031-06-09T08:00:00.000Z",
      periodoMaisRecente: "2031-04-30",
      granularidadePeriodo: "mes",
    });
    expect(semEnvio.periodoMaisRecente).toBeNull();
    expect(semEnvio.fontesSemMonitoramento).toEqual([]);
    expect(semEnvio.ultimaColetaEm).toBeNull();
  });

  it("expõe as fontes não configuradas e as sem monitoramento da seção", async () => {
    const secoes = await getCoberturaPorSecao(PORTAL_TESTE);
    const naoConfigurada = secoes.find(
      (secao) => secao.secao === "d_nao_configurada",
    );

    expect(naoConfigurada?.fontesNaoConfiguradas).toEqual(["fonte_d"]);
    expect(naoConfigurada?.fontesSemMonitoramento).toEqual(["fonte_e"]);
  });

  it("expõe o motivo só quando a fonte não está configurada", async () => {
    const secoes = await getCoberturaPorSecao(PORTAL_TESTE);

    expect(secoes.map((secao) => secao.motivo)).toEqual([
      null,
      null,
      null,
      "coleta_nunca_registrada",
    ]);
  });

  it("não mistura as seções de um portal com as de outro", async () => {
    const secoes = await getCoberturaPorSecao(OUTRO_PORTAL);

    expect(secoes).toHaveLength(1);
    expect(secoes[0].nivel).toBe("defasada");
  });

  it("devolve lista vazia para slug vazio ou portal sem linhas", async () => {
    expect(await getCoberturaPorSecao("  ")).toEqual([]);
    expect(await getCoberturaPorSecao("portal_inexistente_teste")).toEqual([]);
  });
});

describe("montarCoberturaSecoes", () => {
  it("normaliza período vazio para nulo", () => {
    const [secao] = montarCoberturaSecoes([
      {
        secao: "x",
        nivel_cobertura: "completa",
        descricao_secao: "d",
        fontes: [],
        niveis_fontes: [],
        fontes_total: 0,
        fontes_entregues: 0,
        motivo_cobertura: null,
        fontes_nao_configuradas: [],
        fontes_sem_monitoramento: [],
        ultima_coleta_em: null,
        periodo_mais_recente_fim: "",
        granularidade_periodo: null,
      },
    ]);

    expect(secao.periodoMaisRecente).toBeNull();
  });
});
