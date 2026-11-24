import { describe, expect, it } from "vitest";
import { objetoCasaPadraoPessoal } from "../objeto-dado-pessoal";

describe("objetoCasaPadraoPessoal: número de CPF no texto", () => {
  it.each([
    "Beneficiario JOAO DA SILVA 123.456.789-01",
    "Beneficiario 12345678901",
    "CPF 123.456.789-01 do beneficiario",
    "Repasse a fulano, inscrito sob 123456789-01.",
    "Dados: 123.45678901",
  ])("casa: %s", (objeto) => {
    expect(objetoCasaPadraoPessoal(objeto)).toBe(true);
  });

  it.each([
    "Processo 2024/001234",
    "Processo 2024.001234/2024-11",
    "Empenho 2024NE000123 no valor de R$ 12.345,67",
    "Contrato 12345678901234 de 01/02/2024",
    "Fornecedor CNPJ 12.345.678/0001-90",
    "Fornecedor CNPJ 12345678000190",
    "Processo 123456789012",
    "Programa social de distribuicao de leite",
  ])("não casa: %s", (objeto) => {
    expect(objetoCasaPadraoPessoal(objeto)).toBe(false);
  });
});
