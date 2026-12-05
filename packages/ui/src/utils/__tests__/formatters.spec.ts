import { describe, expect, it } from "vitest";
import {
  fmtCompact,
  fmtCpfCnpj,
  fmtLicitacaoModalidade,
  fmtLicitacaoSituacaoCodigo,
  fmtPercent,
  fmtPopulationLabel,
  getPartialYearPeriod,
  maskCpfCnpj,
} from "../formatters";

describe("getPartialYearPeriod", () => {
  it("deve retornar apenas 'Jan' quando a referência for janeiro", () => {
    expect(getPartialYearPeriod("2026-01-15")).toBe("Jan");
    expect(getPartialYearPeriod(new Date(2026, 0, 10))).toBe("Jan");
  });

  it("deve retornar intervalo 'Jan–<Mês>' para meses subsequentes com string YYYY-MM-DD", () => {
    expect(getPartialYearPeriod("2026-02-05")).toBe("Jan–Fev");
    expect(getPartialYearPeriod("2026-03-12")).toBe("Jan–Mar");
    expect(getPartialYearPeriod("2026-04-20")).toBe("Jan–Abr");
    expect(getPartialYearPeriod("2026-05-01")).toBe("Jan–Mai");
    expect(getPartialYearPeriod("2026-06-15")).toBe("Jan–Jun");
    expect(getPartialYearPeriod("2026-07-31")).toBe("Jan–Jul");
    expect(getPartialYearPeriod("2026-08-15")).toBe("Jan–Ago");
    expect(getPartialYearPeriod("2026-09-10")).toBe("Jan–Set");
    expect(getPartialYearPeriod("2026-10-05")).toBe("Jan–Out");
    expect(getPartialYearPeriod("2026-11-28")).toBe("Jan–Nov");
    expect(getPartialYearPeriod("2026-12-31")).toBe("Jan–Dez");
  });

  it("deve suportar instâncias de Date", () => {
    expect(getPartialYearPeriod(new Date(2026, 7, 15))).toBe("Jan–Ago");
    expect(getPartialYearPeriod(new Date(2026, 11, 20))).toBe("Jan–Dez");
  });

  it("deve suportar strings ISO completas", () => {
    expect(getPartialYearPeriod("2026-08-15T12:00:00Z")).toBe("Jan–Ago");
  });

  it("deve usar data atual quando o argumento for omitido ou undefined", () => {
    const result = getPartialYearPeriod();
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
    expect(result.startsWith("Jan")).toBe(true);

    const resultUndefined = getPartialYearPeriod(undefined);
    expect(resultUndefined).toBe(result);
  });

  it("deve lidar com viradas de ano e transições de exercício", () => {
    // Fim do exercício anterior
    expect(getPartialYearPeriod("2025-12-31")).toBe("Jan–Dez");
    expect(getPartialYearPeriod(new Date(2025, 11, 31))).toBe("Jan–Dez");

    // Início do novo exercício (virada de ano)
    expect(getPartialYearPeriod("2026-01-01")).toBe("Jan");
    expect(getPartialYearPeriod("2026-01-01T00:00:00.000Z")).toBe("Jan");
    expect(getPartialYearPeriod(new Date(2026, 0, 1))).toBe("Jan");

    // Próximo exercício
    expect(getPartialYearPeriod("2027-02-15")).toBe("Jan–Fev");
  });

  it("deve ser imune a deslocamento de fuso em datas UTC no 1º dia do mês", () => {
    // 1º de agosto à meia-noite UTC não deve retroceder para julho em fusos negativos (ex: Brasil UTC-3)
    expect(getPartialYearPeriod("2026-08-01T00:00:00.000Z")).toBe("Jan–Ago");
    expect(getPartialYearPeriod(new Date("2026-08-01T00:00:00.000Z"))).toBe(
      "Jan–Ago",
    );
  });

  it("deve retornar string vazia para null ou entradas inválidas", () => {
    expect(getPartialYearPeriod(null)).toBe("");
    expect(getPartialYearPeriod("data-invalida")).toBe("");
    expect(getPartialYearPeriod(new Date("invalid"))).toBe("");
  });
});

describe("fmtCpfCnpj", () => {
  it("deve formatar CNPJ com 14 dígitos numéricos", () => {
    expect(fmtCpfCnpj("12345678000190")).toBe("12.345.678/0001-90");
    expect(fmtCpfCnpj("11111111000111")).toBe("11.111.111/0001-11");
  });

  it("deve formatar CPF com 11 dígitos numéricos", () => {
    expect(fmtCpfCnpj("12345678901")).toBe("123.456.789-01");
  });

  it("deve manter CNPJ ou CPF já formatado", () => {
    expect(fmtCpfCnpj("12.345.678/0001-90")).toBe("12.345.678/0001-90");
    expect(fmtCpfCnpj("123.456.789-01")).toBe("123.456.789-01");
  });

  it("deve retornar string vazia para nulo, indefinido ou vazio", () => {
    expect(fmtCpfCnpj(null)).toBe("");
    expect(fmtCpfCnpj(undefined)).toBe("");
    expect(fmtCpfCnpj("")).toBe("");
    expect(fmtCpfCnpj("   ")).toBe("");
  });

  it("deve retornar a string original se não tiver 11 ou 14 dígitos", () => {
    expect(fmtCpfCnpj("12345")).toBe("12345");
    expect(fmtCpfCnpj("ESTRANGEIRO-99")).toBe("ESTRANGEIRO-99");
  });
});

describe("fmtLicitacaoModalidade", () => {
  it("deve formatar modalidades mapeadas com acentuação e títulos corretos", () => {
    expect(fmtLicitacaoModalidade("pregao_eletronico")).toBe(
      "Pregão Eletrônico",
    );
    expect(fmtLicitacaoModalidade("pregao_presencial")).toBe(
      "Pregão Presencial",
    );
    expect(fmtLicitacaoModalidade("concorrencia")).toBe("Concorrência");
    expect(fmtLicitacaoModalidade("concorrencia_eletronica")).toBe(
      "Concorrência Eletrônica",
    );
    expect(fmtLicitacaoModalidade("dispensa")).toBe("Dispensa de Licitação");
    expect(fmtLicitacaoModalidade("dispensa_eletronica")).toBe(
      "Dispensa Eletrônica",
    );
    expect(fmtLicitacaoModalidade("inexigibilidade")).toBe(
      "Inexigibilidade de Licitação",
    );
    expect(fmtLicitacaoModalidade("leilao_eletronico")).toBe(
      "Leilão Eletrônico",
    );
    expect(fmtLicitacaoModalidade("dialogo_competitivo")).toBe(
      "Diálogo Competitivo",
    );
    expect(fmtLicitacaoModalidade("adesao_ata_externa")).toBe(
      "Adesão a Ata (Externa)",
    );
  });

  it("deve retornar 'Outros' para valores nulos, vazios ou indefinidos", () => {
    expect(fmtLicitacaoModalidade(null)).toBe("Outros");
    expect(fmtLicitacaoModalidade(undefined)).toBe("Outros");
    expect(fmtLicitacaoModalidade("")).toBe("Outros");
    expect(fmtLicitacaoModalidade("   ")).toBe("Outros");
  });

  it("deve capitalizar palavras para modalidades não catalogadas com underscore", () => {
    expect(fmtLicitacaoModalidade("outra_modalidade_customizada")).toBe(
      "Outra Modalidade Customizada",
    );
  });
});

describe("maskCpfCnpj", () => {
  it("deve mascarar CPF preservando os 3 primeiros e os 2 últimos dígitos", () => {
    expect(maskCpfCnpj("12345678900")).toBe("123.***.***-00");
    expect(maskCpfCnpj("123.456.789-00")).toBe("123.***.***-00");
    expect(maskCpfCnpj("98765432199")).toBe("987.***.***-99");
    expect(maskCpfCnpj("1234567890")).toBe("012.***.***-90");
  });

  it("deve mascarar CNPJ preservando raiz inicial, filial e dígito verificador", () => {
    expect(maskCpfCnpj("12345678000190")).toBe("12.***.***/0001-90");
    expect(maskCpfCnpj("12.345.678/0001-90")).toBe("12.***.***/0001-90");
    expect(maskCpfCnpj("00112233000244")).toBe("00.***.***/0002-44");
  });

  it("deve retornar string vazia para valores nulos, vazios ou indefinidos", () => {
    expect(maskCpfCnpj(null)).toBe("");
    expect(maskCpfCnpj(undefined)).toBe("");
    expect(maskCpfCnpj("")).toBe("");
    expect(maskCpfCnpj("   ")).toBe("");
  });

  it("deve retornar a string original se o total de dígitos for diferente de 11 e 14", () => {
    expect(maskCpfCnpj("12345")).toBe("12345");
    expect(maskCpfCnpj("ESTRANGEIRO-99")).toBe("ESTRANGEIRO-99");
  });
});

describe("fmtCompact", () => {
  it("formata milhões, milhares e bilhões em pt-BR", () => {
    expect(fmtCompact(33_300_000)).toBe("R$ 33,3 mi");
    expect(fmtCompact(500_000)).toBe("R$ 500,0 mil");
    expect(fmtCompact(1_500_000_000)).toBe("R$ 1,5 bi");
  });

  it("preserva o sinal de valores negativos", () => {
    expect(fmtCompact(-2_000_000)).toBe("R$ -2,0 mi");
  });

  it("usa moeda completa abaixo de mil", () => {
    expect(fmtCompact(999).replace(/\s/g, " ")).toBe("R$ 999");
  });
});

describe("fmtLicitacaoSituacaoCodigo", () => {
  it.each([
    ["homologada", "Homologada"],
    ["em_andamento", "Em andamento"],
    ["encerrada", "Encerrada"],
    ["deserta", "Deserta"],
    ["fracassada", "Fracassada"],
    ["cancelada", "Cancelada"],
    ["classificada", "Classificada"],
    ["nao_informada", "Não informada"],
  ])("rotula o código %s como %s", (codigo, rotulo) => {
    expect(fmtLicitacaoSituacaoCodigo(codigo, "texto ignorado")).toBe(rotulo);
  });

  it("recorre ao texto da situação quando o código é ausente ou desconhecido", () => {
    expect(fmtLicitacaoSituacaoCodigo(null, "Aberta")).toBe("Aberta");
    expect(fmtLicitacaoSituacaoCodigo("outro", "suspensa")).toBe("Suspensa");
    expect(fmtLicitacaoSituacaoCodigo(undefined, null)).toBe("Em andamento");
  });
});

describe("fmtPercent", () => {
  it("usa duas casas decimais por padrão, com vírgula", () => {
    expect(fmtPercent(54.2234)).toBe("54,22%");
    expect(fmtPercent(null)).toBe("0,00%");
  });

  it("aceita a quantidade de casas decimais", () => {
    expect(fmtPercent(54.2234, 0)).toBe("54%");
    expect(fmtPercent(54.5, 1)).toBe("54,5%");
    expect(fmtPercent(undefined, 0)).toBe("0%");
  });
});

describe("fmtPopulationLabel", () => {
  it("formata com milhar pt-BR", () => {
    expect(fmtPopulationLabel(179142)).toBe("179.142 habitantes");
    expect(fmtPopulationLabel(5602)).toBe("5.602 habitantes");
  });

  it("no modo compacto abrevia só a partir de 1 milhão", () => {
    expect(fmtPopulationLabel(2_400_000, true)).toBe("2,4 mi habitantes");
    expect(fmtPopulationLabel(850_123, true)).toBe("850.123 habitantes");
  });

  it.each([[null], [undefined], [0], [-5]])(
    "devolve null sem população (%s)",
    (populacao) => {
      expect(fmtPopulationLabel(populacao)).toBeNull();
    },
  );
});
