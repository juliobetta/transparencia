import type { PortalConfig } from "@transparencia/db";
import { describe, expect, it } from "vitest";
import { toPortalOption } from "./portal-option";

const cadastro = (campos: Partial<PortalConfig>) =>
  ({
    portalSlug: "cidade-teste",
    displayName: "Prefeitura de Cidade Teste",
    uf: "UF-A",
    baseHost: "",
    portalUrl: "",
    regiao: "Região 1",
    ...campos,
  }) as PortalConfig;

describe("toPortalOption", () => {
  it("leva a população da cidade até o seletor", () => {
    expect(
      toPortalOption(cadastro({ populacaoResidente: 179142 }))
        .populacaoResidente,
    ).toBe(179142);
  });

  it("cidade sem população segue sem o campo", () => {
    expect(toPortalOption(cadastro({})).populacaoResidente).toBeUndefined();
  });

  it("leva UF e região usadas no agrupamento", () => {
    const opcao = toPortalOption(cadastro({}));
    expect([opcao.uf, opcao.regiao]).toEqual(["UF-A", "Região 1"]);
  });
});
