import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupFixtures,
  createFixturePortalSlug,
  seedDimOrgao,
} from "../../../tests/fixtures/seed";
import { PORTAL_SLUG } from "../../test-helpers";
import {
  getAllPortais,
  getEntidades,
  getPortalConfig,
  getPortalSlugs,
  parseRowToPortalConfig,
  requirePortalConfig,
  resolvePortalSlug,
} from "../metadata";
import { PortalNotFoundError } from "../portal-slug";

const FIXTURE_PORTAL = createFixturePortalSlug();

afterEach(async () => {
  await cleanupFixtures(FIXTURE_PORTAL);
});

describe("metadata", () => {
  it("getEntidades lê dim_orgao pelo slug mesmo sem linha em dim_portais e devolve [] para slug sem entidades", async () => {
    await seedDimOrgao({
      portalSlug: FIXTURE_PORTAL,
      empresaId: "1",
      orgaoNome: "Prefeitura Sintética",
    });

    expect(await getEntidades(FIXTURE_PORTAL)).toEqual([
      { id: "1", nome: "Prefeitura Sintética" },
    ]);
    expect(await getEntidades("slug-que-nao-existe")).toEqual([]);
    expect(await getEntidades("")).toEqual([]);
  });

  it("deve buscar portal config com metadados de previdencia e highlights", async () => {
    const config = await getPortalConfig(PORTAL_SLUG);
    expect(config).not.toBeNull();
    if (config) {
      expect(typeof config.portalSlug).toBe("string");
      expect(typeof config.displayName).toBe("string");
      expect(typeof config.uf).toBe("string");
      expect(typeof config.anoInicial).toBe("number");
      expect(typeof config.empresaPadrao).toBe("string");
      expect(typeof config.brasaoAsset).toBe("string");
      expect(typeof config.brasaoFonteUrl).toBe("string");
      expect(typeof config.dataExtracao).toBe("string");
      expect(
        config.dataExtracaoDate === null ||
          config.dataExtracaoDate instanceof Date,
      ).toBe(true);

      // Previdência
      expect(config.previdencia).toBeDefined();
      expect(typeof config.previdencia.habilitado).toBe("boolean");
      expect(config.previdencia.habilitado).toBe(true);
      expect(config.previdencia.sigla).toBe("CAPREM");
      expect(config.previdencia.nome).toContain("Porciúncula");
      expect(config.previdencia.cnpj).toBe("01180031000134");

      // Plano de Saúde
      expect(config.planoSaude).toBeDefined();
      expect(typeof config.planoSaude?.habilitado).toBe("boolean");
      expect(config.planoSaude?.habilitado).toBe(true);
      expect(config.planoSaude?.sigla).toBe("CASP");
      expect(config.planoSaude?.nome).toContain("Caixa de Assistência");
      expect(config.planoSaude?.cnpj).toBe("07573075000100");

      // Highlights
      expect(Array.isArray(config.highlights)).toBe(true);
      expect(config.highlights.length).toBeGreaterThan(0);
      const saudeHighlight = config.highlights.find((h) => h.slug === "saude");
      expect(saudeHighlight).toBeDefined();
      expect(saudeHighlight?.titulo).toBe("Saúde");
      expect(saudeHighlight?.icone).toBe("HeartPulse");

      const previdenciaHighlight = config.highlights.find(
        (h) => h.slug === "previdencia",
      );
      expect(previdenciaHighlight).toBeDefined();
      expect(previdenciaHighlight?.titulo).toBe("CAPREM");
      expect(previdenciaHighlight?.icone).toBe("Landmark");
    }
  });

  it("deve retornar null para portal inexistente", async () => {
    const config = await getPortalConfig("portal_inexistente_xyz_123");
    expect(config).toBeNull();
  });

  it("deve buscar lista de entidades", async () => {
    const entidades = await getEntidades(PORTAL_SLUG);
    expect(Array.isArray(entidades)).toBe(true);
  });

  it("deve buscar lista de portais via getAllPortais ordenados por nome", async () => {
    const portais = await getAllPortais();
    expect(Array.isArray(portais)).toBe(true);
    expect(portais.length).toBeGreaterThan(0);

    const slugs = portais.map((p) => p.portalSlug);
    expect(slugs).toContain("porciuncula-rj");
    expect(slugs).toContain("natividade-rj");

    // Verificar ordenação estritamente alfabética por display_name
    for (let i = 0; i < portais.length - 1; i++) {
      expect(
        portais[i].displayName.localeCompare(portais[i + 1].displayName),
      ).toBeLessThanOrEqual(0);
    }
  });

  it("deve buscar lista de entidades de Natividade e suportar aliases", async () => {
    const entidades = await getEntidades("natividade-rj");
    expect(Array.isArray(entidades)).toBe(true);
    expect(
      entidades.some((e) => e.nome.toUpperCase().includes("NATIVIDADE")),
    ).toBe(true);

    const entidadesAlias = await getEntidades("natividade");
    expect(entidadesAlias.length).toBe(entidades.length);
  });

  it("deve resolver aliases amigaveis em getPortalConfig e lidar com entradas nulas/indefinidas", async () => {
    const config = await getPortalConfig("porciuncula");
    expect(config).not.toBeNull();
    expect(config?.portalSlug).toBe("porciuncula-rj");

    const configNat = await getPortalConfig("natividade");
    expect(configNat?.portalSlug).toBe("natividade-rj");
    expect(configNat?.previdencia.sigla).toBe("NATPREVI");

    expect(await resolvePortalSlug(null)).toBeNull();
    expect(await resolvePortalSlug(undefined)).toBeNull();
    expect(await resolvePortalSlug("natividade-prefeitura")).toBe(
      "natividade-rj",
    );
    expect(await resolvePortalSlug("slug-que-nao-existe")).toBeNull();
    expect(await getPortalConfig("slug-que-nao-existe")).toBeNull();
  });

  it("requirePortalConfig lança erro tipado para slug fora do cadastro e resolve apelido legado", async () => {
    await expect(
      requirePortalConfig("slug-que-nao-existe"),
    ).rejects.toBeInstanceOf(PortalNotFoundError);
    const config = await requirePortalConfig("natividade");
    expect(config.portalSlug).toBe("natividade-rj");
  });

  it("deve retornar lista de slugs de portais", async () => {
    const slugs = await getPortalSlugs();
    expect(Array.isArray(slugs)).toBe(true);
    expect(slugs).toContain(PORTAL_SLUG);
    expect(slugs).toContain("natividade-rj");
  });
});

describe("parseRowToPortalConfig: previdencia.habilitado", () => {
  const cadastro = (campos: Record<string, unknown>) =>
    parseRowToPortalConfig({
      portal_slug: "cidade_teste",
      display_name: "Prefeitura de Cidade Teste",
      ...campos,
    });

  it("sem provedor municipal a flag fica verdadeira: quem diz se há RPPS é o SICONFI", () => {
    const config = cadastro({ base_host: "", previdencia_habilitado: false });
    expect(config.previdencia.habilitado).toBe(true);
  });

  it("com provedor e RPPS habilitado no cadastro, segue verdadeira", () => {
    const config = cadastro({
      base_host: "https://portal.exemplo.gov.br",
      previdencia_habilitado: true,
    });
    expect(config.previdencia.habilitado).toBe(true);
  });

  it("com provedor e sem RPPS no cadastro, segue falsa", () => {
    const config = cadastro({
      base_host: "https://portal.exemplo.gov.br",
      previdencia_habilitado: false,
    });
    expect(config.previdencia.habilitado).toBe(false);
  });
});

describe("parseRowToPortalConfig: população", () => {
  const cadastro = (campos: Record<string, unknown>) =>
    parseRowToPortalConfig({
      portal_slug: "cidade_teste",
      display_name: "Prefeitura de Cidade Teste",
      ...campos,
    });

  it("leva a população e o ano de referência", () => {
    const config = cadastro({
      populacao_residente: 179142,
      ano_populacao_referencia: 2025,
    });
    expect(config.populacaoResidente).toBe(179142);
    expect(config.anoPopulacaoReferencia).toBe(2025);
  });

  it.each([
    [null, null],
    [0, 2025],
    [undefined, undefined],
  ])("população ausente (%s, %s) fica indefinida", (populacao, ano) => {
    const config = cadastro({
      populacao_residente: populacao,
      ano_populacao_referencia: ano,
    });
    expect(config.populacaoResidente).toBeUndefined();
  });
});
