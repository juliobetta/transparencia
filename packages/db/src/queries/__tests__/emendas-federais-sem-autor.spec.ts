import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Decisão do Julio: o nome do parlamentar (autor da emenda) nunca chega ao portal. O arquivo da CGU traz o autor,
// mas nenhum campo, coluna ou consulta de emendas federais pode carregá-lo.
const ARQUIVOS = [
  "../emendas-federais.ts",
  "../emendas-federais-favorecidos.ts",
].map((arquivo) => path.resolve(__dirname, arquivo));

const IDENTIFICADOR_DE_AUTOR =
  /\b(nome_?autor|codigo_?autor|autor\w*|deputad[oa]s?|senador(a|es)?)\b/i;

describe("emendas federais: sem nome de parlamentar", () => {
  it("nenhuma consulta ou DTO de emendas federais cita autor, deputado ou senador", () => {
    const achados = ARQUIVOS.flatMap((arquivo) =>
      readFileSync(arquivo, "utf-8")
        .split("\n")
        .filter((linha) => IDENTIFICADOR_DE_AUTOR.test(linha)),
    );
    expect(achados).toEqual([]);
  });
});
