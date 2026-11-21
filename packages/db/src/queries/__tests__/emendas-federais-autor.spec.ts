import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Decisão do Julio (2026-11-21): o nome do autor da emenda (parlamentar, bancada ou comissão) é exibido. Só o nome,
// só por emenda: nunca código de autor, relator ou dado de quem recebeu.
const lerConsulta = (arquivo: string) =>
  readFileSync(path.resolve(__dirname, arquivo), "utf-8");

const EMENDAS = lerConsulta("../emendas-federais.ts");
const FAVORECIDOS = lerConsulta("../emendas-federais-favorecidos.ts");

describe("emendas federais: autor da emenda", () => {
  it("a consulta de emendas expõe o nome do autor por emenda", () => {
    expect(EMENDAS).toContain('"nome_autor_emenda"');
    expect(EMENDAS).toContain("nomeAutorEmenda");
  });

  it("nenhuma consulta traz código de autor, relator ou deputado/senador como campo", () => {
    const proibido =
      /\b(codigo_?autor|autor_?codigo|relator_?(nome|codigo)|deputad[oa]s?|senador(a|es)?)\b/i;
    expect(
      [EMENDAS, FAVORECIDOS].flatMap((fonte) =>
        fonte.split("\n").filter((linha) => proibido.test(linha)),
      ),
    ).toEqual([]);
  });

  it("o autor é por emenda: a consulta de favorecidos não lê nem expõe autor", () => {
    expect(FAVORECIDOS).not.toMatch(/autor/i);
  });
});
