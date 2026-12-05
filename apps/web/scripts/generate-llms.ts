import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  closeDb,
  getAllPortais,
  portalSemProvedorMunicipal,
} from "@transparencia/db";
import {
  type LlmsPortalEntry,
  portaisFromSeedCsv,
  renderLlmsFiles,
} from "../lib/llms-files";

const webRoot = resolve(import.meta.dirname, "..");
const seedPath = resolve(webRoot, "../../elt/transform/seeds/seed_portais.csv");

async function loadPortais(source: string): Promise<LlmsPortalEntry[]> {
  if (source === "seed")
    return portaisFromSeedCsv(readFileSync(seedPath, "utf-8"));
  const portais = await getAllPortais();
  return portais.map((portal) => ({
    portalSlug: portal.portalSlug,
    displayName: portal.displayName,
    uf: portal.uf,
    codIbge: portal.codIbge,
    slugsLegados: portal.slugsLegados,
    previdenciaSigla: portal.previdencia.habilitado
      ? portal.previdencia.sigla
      : undefined,
    previdenciaNome: portal.previdencia.habilitado
      ? portal.previdencia.nome
      : undefined,
    semProvedorMunicipal: portalSemProvedorMunicipal(portal),
  }));
}

async function main() {
  const source = process.argv.includes("--source=seed") ? "seed" : "db";
  const portais = await loadPortais(source);
  if (portais.length === 0) {
    throw new Error("Cadastro de portais vazio: llms.txt não foi gerado");
  }
  const { llms, llmsFull } = renderLlmsFiles({
    llmsTemplate: readFileSync(
      resolve(webRoot, "llms/llms.template.txt"),
      "utf-8",
    ),
    llmsFullTemplate: readFileSync(
      resolve(webRoot, "llms/llms-full.template.txt"),
      "utf-8",
    ),
    portais,
  });
  writeFileSync(resolve(webRoot, "public/llms.txt"), llms);
  writeFileSync(resolve(webRoot, "public/llms-full.txt"), llmsFull);
  if (source === "db") await closeDb();
}

main().catch((_error: unknown) => {
  process.exit(1);
});
