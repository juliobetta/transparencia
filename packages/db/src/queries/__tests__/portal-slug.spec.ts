import { describe, expect, it } from "vitest";
import {
  findCanonicalPortalSlug,
  PortalNotFoundError,
  parseSlugsLegados,
} from "../portal-slug";

const portais = [
  { portalSlug: "cidade-a-zz", slugsLegados: ["cidade-a", "a_prefeitura"] },
  { portalSlug: "cidade-b-zz", slugsLegados: [] },
  { portalSlug: "cidade-c-zz" },
];

describe("findCanonicalPortalSlug", () => {
  it("devolve o slug atual e resolve apelidos legados do cadastro", () => {
    expect(findCanonicalPortalSlug("cidade-b-zz", portais)).toBe("cidade-b-zz");
    expect(findCanonicalPortalSlug("  Cidade-A ", portais)).toBe("cidade-a-zz");
    expect(findCanonicalPortalSlug("a_prefeitura", portais)).toBe(
      "cidade-a-zz",
    );
  });

  it("não cai em outra cidade quando o slug é vazio ou desconhecido", () => {
    expect(findCanonicalPortalSlug(null, portais)).toBeNull();
    expect(findCanonicalPortalSlug(undefined, portais)).toBeNull();
    expect(findCanonicalPortalSlug("", portais)).toBeNull();
    expect(findCanonicalPortalSlug("desconhecido", portais)).toBeNull();
    expect(findCanonicalPortalSlug("cidade-a", [])).toBeNull();
  });
});

describe("parseSlugsLegados", () => {
  it("separa por ponto e vírgula, normaliza e ignora vazios", () => {
    expect(parseSlugsLegados("a; B ;;c")).toEqual(["a", "b", "c"]);
    expect(parseSlugsLegados("")).toEqual([]);
    expect(parseSlugsLegados(null)).toEqual([]);
  });
});

describe("PortalNotFoundError", () => {
  it("carrega o slug pedido", () => {
    const error = new PortalNotFoundError("x");
    expect(error.portalSlug).toBe("x");
    expect(error.name).toBe("PortalNotFoundError");
  });
});
