import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type LlmsPortalEntry,
  portaisFromSeedCsv,
  renderLlmsFiles,
} from "../llms-files";

const webRoot = resolve(import.meta.dirname, "../..");
const read = (relative: string) =>
  readFileSync(resolve(webRoot, relative), "utf-8");
const seedCsv = readFileSync(
  resolve(webRoot, "../../elt/transform/seeds/seed_portais.csv"),
  "utf-8",
);

const sintetico: LlmsPortalEntry[] = [
  {
    portalSlug: "cidade-a-mg",
    displayName: "Prefeitura de Cidade A",
    uf: "MG",
    codIbge: 3100001,
    slugsLegados: ["cidade-a"],
    previdenciaSigla: "RPPSA",
    previdenciaNome: "Instituto A",
    semProvedorMunicipal: false,
  },
  {
    portalSlug: "cidade-b-sp",
    displayName: "Prefeitura de Cidade B",
    uf: "SP",
    slugsLegados: [],
    semProvedorMunicipal: true,
  },
];

describe("renderLlmsFiles", () => {
  const templates = {
    llmsTemplate: "A\n{{MUNICIPIOS_LISTA}}\nZ",
    llmsFullTemplate: "A\n{{MUNICIPIOS_TABELA}}\nZ",
  };

  it("escreve cada município do cadastro, com UF, IBGE e apelidos, sem texto fixo de cidade", () => {
    const { llms, llmsFull } = renderLlmsFiles({
      ...templates,
      portais: sintetico,
    });

    expect(llms).toContain("**Prefeitura de Cidade A (MG)**");
    expect(llms).toContain("`3100001`");
    expect(llms).toContain("`/cidade-a`");
    expect(llms).toContain("sem portal municipal integrado");
    expect(llmsFull).toContain(
      "| **Prefeitura de Cidade B** | SP | não informado |",
    );
    expect(llmsFull).not.toMatch(/\bRJ\b/);
  });
});

describe("llms.txt e llms-full.txt publicados", () => {
  const portais = portaisFromSeedCsv(seedCsv);
  const esperado = renderLlmsFiles({
    llmsTemplate: read("llms/llms.template.txt"),
    llmsFullTemplate: read("llms/llms-full.template.txt"),
    portais,
  });

  it("estão em dia com o cadastro: rode `pnpm --filter web llms:generate` quando o seed mudar", () => {
    expect(read("public/llms.txt")).toBe(esperado.llms);
    expect(read("public/llms-full.txt")).toBe(esperado.llmsFull);
  });

  it("trazem todo município cadastrado com o IBGE do cadastro", () => {
    const publicado = read("public/llms-full.txt");

    expect(portais.length).toBeGreaterThan(0);
    for (const portal of portais) {
      expect(publicado).toContain(`\`${portal.portalSlug}\``);
      expect(publicado).toContain(`\`${portal.codIbge}\``);
    }
  });

  it("não fixam município nos templates", () => {
    const templates =
      read("llms/llms.template.txt") + read("llms/llms-full.template.txt");

    for (const portal of portais) {
      expect(templates).not.toContain(portal.portalSlug);
    }
  });
});
