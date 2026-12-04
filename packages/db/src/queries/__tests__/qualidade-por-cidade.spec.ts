import { describe, expect, it } from "vitest";
import {
  montarQualidadePorCidade,
  type QualidadePorCidadeLinha,
} from "../qualidade-por-cidade";

const linhaBase: QualidadePorCidadeLinha = {
  portal_slug: "cidade-a",
  nome_cidade: "Cidade A",
  periodos_pessoal_total: 14,
  periodos_pessoal_a_conferir: 7,
  series_pessoal_curtas: 1,
  periodos_divida_total: 14,
  periodos_divida_a_conferir: 13,
  fontes_total: 17,
  fontes_ausentes: ["pncp"],
};

describe("montarQualidadePorCidade", () => {
  it("converte as colunas para camelCase e mantém as fontes ausentes", () => {
    expect(montarQualidadePorCidade([linhaBase])).toEqual([
      {
        portalSlug: "cidade-a",
        nomeCidade: "Cidade A",
        periodosPessoalTotal: 14,
        periodosPessoalAConferir: 7,
        seriesPessoalCurtas: 1,
        periodosDividaTotal: 14,
        periodosDividaAConferir: 13,
        fontesTotal: 17,
        fontesAusentes: ["pncp"],
      },
    ]);
  });

  it("aceita contagens vindas como texto e fontes ausentes nulas", () => {
    const [cidade] = montarQualidadePorCidade([
      {
        ...linhaBase,
        periodos_pessoal_a_conferir: "3" as unknown as number,
        fontes_ausentes: null,
      },
    ]);

    expect(cidade.periodosPessoalAConferir).toBe(3);
    expect(cidade.fontesAusentes).toEqual([]);
  });
});
