import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRateLimits } from "../../../../lib/rate-limit";

// Mock @transparencia/db
vi.mock("@transparencia/db", () => ({
  getPortalConfig: vi.fn(async (slug: string) => {
    if (slug === "porciuncula-rj") {
      return {
        portalSlug: "porciuncula-rj",
        displayName: "Prefeitura de Porciúncula",
        uf: "RJ",
        portalUrl: "https://transparencia.porciuncula.rj.gov.br",
        baseHost: "porciuncula.rj.gov.br",
        cidadeClean: "Porciúncula",
        anoInicial: 2021,
        empresaPadrao: "1",
        brasaoAsset: "porciuncula.png",
        dataExtracao: "2025-01-01",
      };
    }
    return null;
  }),
  getRawDespesasExportRecords: vi.fn(async () => [
    {
      numeroEmpenho: "123/2025",
      dataEmpenho: "2025-03-15",
      orgaoNome: "Secretaria de Saúde",
      credorNome: "Posto Central Ltda",
      credorCpfCnpj: "12.345.678/0001-90",
      objetoDescricao: 'Aquisição de combustível; frota municipal "emergência"',
      naturezaCodigo: "3.3.90.30.01",
      valorEmpenhado: 5000.5,
      valorLiquidado: 5000.5,
      valorPago: 5000.5,
      categoriaSensivel: "combustivel_frota",
      categoriaSugerida: "combustivel_frota",
      naturezaCodigoSugerido: "3.3.90.30.01",
    },
  ]),
  getRawSaldoCaixaSiconfiExportRecords: vi.fn(async () => [
    {
      ano: 2024,
      mesReferencia: 12,
      dataReferencia: "2024-12-31",
      poderOrgao: "10131",
      entidadeNome: "PREFEITURA MUNICIPAL DE PORCIÚNCULA",
      cnpj: "28920999000106",
      grupoDestinacao: "livre",
      saldoCaixaBancos: 10266561.77,
      saldoRecursosLivres: 10266561.77,
      saldoRecursosVinculados: 0,
    },
  ]),
  getRawPessoalRegimeExportRecords: vi.fn(async () => [
    {
      ano: 2025,
      empresaId: "1",
      matricula: "001",
      cargo: "PROFESSOR",
      proventos: 5000.5,
      categoriaRegime: "efetivo_concurso",
      regimePrevidenciario: "rpps",
      formaProvimento: "CONCURSO",
      vinculo: "Efetivo",
      categoriaFuncional: "Efetivo",
    },
  ]),
  getRawRestosAPagarExportRecords: vi.fn(async () => [
    {
      ano: 2022,
      orgaoNome: "Prefeitura Municipal",
      numeroEmpenho: "123",
      credorNome: "Fornecedor X",
      credorCpfCnpj: "00.000.000/0001-00",
      objetoDescricao: "Obra; com ponto e vírgula",
      valorEmpenhado: 1000,
      valorLiquidado: 600,
      valorPago: 400.5,
      valorPendente: 599.5,
    },
  ]),
  getFarmaciaEstoqueExportRecords: vi.fn(async () => [
    {
      portalSlug: "porciuncula-rj",
      codigoCnes: "1001",
      nomeUnidade: "UBS Centro",
      nomeMedicamento: "Dipirona 500mg",
      numeroLote: "L1",
      quantidadeEstoque: 12.5,
      dataPosicaoEstoque: "2026-10-18",
      dataValidade: null,
    },
  ]),
  CATEGORIAS_GASTOS_SENSIVEIS: [
    "combustivel_frota",
    "locacao_maquinas_veiculos",
    "locacao_imoveis",
    "eventos_festas",
    "diarias_viagens",
    "obras_infraestrutura",
  ],
}));

describe("API Route: /api/[portalSlug]/export", () => {
  beforeEach(() => {
    clearRateLimits();
    vi.clearAllMocks();
  });

  it("deve retornar 400 se o parâmetro 'tipo' for inválido ou ausente", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("tipo");
  });

  it("deve retornar 400 se o parâmetro 'ano' for inválido", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=abc",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("ano");
  });

  it("deve retornar 400 se tipo for gasto_sensivel e categoria estiver ausente ou inválida", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=gasto_sensivel&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("categoria");
  });

  it("deve retornar 400 se tipo for funcao e funcaoCodigo estiver ausente", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=funcao&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("funcaoCodigo");
  });

  it("deve retornar 400 se funcaoCodigo não tiver exatamente 2 dígitos", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=funcao&ano=2025&funcaoCodigo=abc",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("2 dígitos numéricos");
  });

  it("deve retornar 400 se delimitador for inválido", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=2025&delimitador=tab",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("delimitador");
  });

  it("deve retornar 404 se portalSlug for desconhecido", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/portal_inexistente/export?tipo=opacidade_99&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "portal_inexistente" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toContain("não encontrado");
  });

  it("deve retornar status 200, cabeçalhos CSV, BOM UTF-8 e dados para gasto_sensivel", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=gasto_sensivel&ano=2025&categoria=combustivel_frota&entidades=1,2",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="despesas_porciuncula-rj_combustivel_frota_2025.csv"',
    );

    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    // BOM UTF-8 bytes: 0xEF, 0xBB, 0xBF
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);

    const text = new TextDecoder("utf-8").decode(buffer);
    // Cabeçalhos de coluna separados por ';'
    expect(text).toContain(
      "numero_empenho;data_empenho;orgao_nome;credor_nome;credor_cpf_cnpj;objeto_descricao;natureza_codigo;valor_empenhado;valor_liquidado;valor_pago;categoria_sensivel;categoria_sugerida;natureza_codigo_sugerido",
    );

    // Escape de aspas e ponto e vírgula na descrição
    expect(text).toContain(
      '"Aquisição de combustível; frota municipal ""emergência"""',
    );
    // Formatação monetária com vírgula decimal
    expect(text).toContain("5000,50");
  });

  it("deve suportar delimitador vírgula ',' e formatar decimais com ponto", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=2025&delimitador=,",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="despesas_opacidade_residual_99_porciuncula-rj_2025.csv"',
    );

    const text = await res.text();
    expect(text).toContain(
      "numero_empenho,data_empenho,orgao_nome,credor_nome,credor_cpf_cnpj,objeto_descricao,natureza_codigo,valor_empenhado,valor_liquidado,valor_pago,categoria_sensivel,categoria_sugerida,natureza_codigo_sugerido",
    );
    expect(text).toContain("5000.50");
  });

  it("deve retornar nome de arquivo correto para tipo funcao", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=funcao&ano=2025&funcaoCodigo=10",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="despesas_funcao_10_porciuncula-rj_2025.csv"',
    );
  });

  it("deve aplicar rate limit e retornar HTTP 429 após 30 requisições", async () => {
    const { GET } = await import("./route");
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    for (let i = 0; i < 30; i++) {
      const req = new Request(
        "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=2025",
        { headers: { "x-forwarded-for": "192.168.1.50" } },
      );
      const res = await GET(req, context);
      expect(res.status).toBe(200);
    }

    // 31ª requisição deve ser bloqueada
    const blockedReq = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=2025",
      { headers: { "x-forwarded-for": "192.168.1.50" } },
    );
    const blockedRes = await GET(blockedReq, context);
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("retry-after")).toBeDefined();
    const body = await blockedRes.json();
    expect(body.error).toContain("Muitos downloads");
  });

  it("deve retornar 500 se ocorrer erro na consulta ao banco de dados", async () => {
    const { getRawDespesasExportRecords } = await import("@transparencia/db");
    vi.mocked(getRawDespesasExportRecords).mockRejectedValueOnce(
      new Error("Database connection lost"),
    );

    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain("Erro interno");
  });

  it("deve prefixar células com apóstrofo para prevenir CSV formula injection", async () => {
    const { getRawDespesasExportRecords } = await import("@transparencia/db");
    vi.mocked(getRawDespesasExportRecords).mockResolvedValueOnce([
      {
        numeroEmpenho: "=1+1",
        dataEmpenho: "2025-01-01",
        orgaoNome: "@Secretaria",
        credorNome: "+Fornecedor",
        credorCpfCnpj: null,
        objetoDescricao: "-Termo aditivo",
        naturezaCodigo: null,
        valorEmpenhado: 100,
        valorLiquidado: 100,
        valorPago: 100,
        categoriaSensivel: null,
        categoriaSugerida: null,
        naturezaCodigoSugerido: null,
      },
    ]);

    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("'=1+1");
    expect(text).toContain("'@Secretaria");
    expect(text).toContain("'+Fornecedor");
    expect(text).toContain("'-Termo aditivo");
  });

  it("deve exportar CSV de saldo de caixa SICONFI com cabeçalhos e valores corretos", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=saldo_caixa_siconfi&ano=2024&entidades=executivo",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain(
      "saldo_caixa_siconfi_porciuncula-rj_2024_executivo.csv",
    );

    const text = await res.text();
    expect(text).toContain("ano;mes_referencia;data_referencia;poder_orgao");
    expect(text).toContain("PREFEITURA MUNICIPAL DE PORCIÚNCULA");
    expect(text).toContain("10266561,77");
  });

  it("deve retornar 500 se ocorrer erro na consulta de saldo_caixa_siconfi", async () => {
    const { getRawSaldoCaixaSiconfiExportRecords } = await import(
      "@transparencia/db"
    );
    vi.mocked(getRawSaldoCaixaSiconfiExportRecords).mockRejectedValueOnce(
      new Error("Database connection failed"),
    );

    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=saldo_caixa_siconfi&ano=2024",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain("Erro interno");
  });

  it("deve exportar CSV com sucesso para tipo 'pessoal_regime'", async () => {
    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=pessoal_regime&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain(
      "pessoal_regime_porciuncula-rj_2025.csv",
    );

    const text = await res.text();
    expect(text).toContain(
      "ano;matricula;cargo;proventos;categoria_regime;categoria_regime_rotulo;regime_previdenciario;forma_provimento;vinculo;categoria_funcional",
    );
    expect(text).toContain("PROFESSOR");
    expect(text).toContain("5000,50");
    expect(text).toContain("Concursados (Efetivos)");
  });

  it("deve retornar 500 se ocorrer erro na consulta de pessoal_regime", async () => {
    const { getRawPessoalRegimeExportRecords } = await import(
      "@transparencia/db"
    );
    vi.mocked(getRawPessoalRegimeExportRecords).mockRejectedValueOnce(
      new Error("Database error"),
    );

    const { GET } = await import("./route");
    const req = new Request(
      "https://example.com/api/porciuncula-rj/export?tipo=pessoal_regime&ano=2025",
    );
    const context = {
      params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
    };

    const res = await GET(req, context);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain("Erro interno");
  });

  const contextoPortal = {
    params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
  };
  const urlEstoque =
    "https://example.com/api/porciuncula-rj/export?tipo=estoque_farmacia";

  it("exporta estoque_farmacia sem ano, com cabecalho e nome de arquivo", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request(urlEstoque), contextoPortal);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(
      'filename="estoque_farmacia_porciuncula-rj.csv"',
    );
    const text = await res.text();
    expect(text).toContain(
      "portal_slug;codigo_cnes;nome_unidade;nome_medicamento;numero_lote;quantidade_estoque;data_posicao_estoque;data_validade",
    );
    expect(text).toContain(
      "porciuncula-rj;1001;UBS Centro;Dipirona 500mg;L1;12,5;2026-10-18;\r\n",
    );
  });

  it("estoque_farmacia aceita delimitador virgula e rejeita outros", async () => {
    const { GET } = await import("./route");
    const ok = await GET(
      new Request(`${urlEstoque}&delimitador=,`),
      contextoPortal,
    );
    expect(await ok.text()).toContain("portal_slug,codigo_cnes,nome_unidade");
    const ruim = await GET(
      new Request(`${urlEstoque}&delimitador=|`),
      contextoPortal,
    );
    expect(ruim.status).toBe(400);
  });

  it("estoque_farmacia protege texto de formula, mantem numero e deixa quantidade ausente vazia", async () => {
    const { getFarmaciaEstoqueExportRecords } = await import(
      "@transparencia/db"
    );
    const base = {
      portalSlug: "porciuncula-rj",
      codigoCnes: "1001",
      nomeUnidade: "UBS Centro",
      numeroLote: null,
      dataPosicaoEstoque: "2026-10-18",
      dataValidade: null,
    };
    vi.mocked(getFarmaciaEstoqueExportRecords).mockResolvedValue([
      { ...base, nomeMedicamento: "=HYPERLINK(1)", quantidadeEstoque: 12.5 },
      { ...base, nomeMedicamento: "Sem quantidade", quantidadeEstoque: null },
      { ...base, nomeMedicamento: "Negativo", quantidadeEstoque: -5 },
    ]);
    const { GET } = await import("./route");
    const virgula = await GET(
      new Request(`${urlEstoque}&delimitador=,`),
      contextoPortal,
    );
    const linhasVirgula = (await virgula.text()).split("\r\n");
    expect(linhasVirgula[1]).toContain("'=HYPERLINK(1),,12.5,");
    expect(linhasVirgula[2]).toContain("Sem quantidade,,,");
    expect(linhasVirgula[3]).toContain("Negativo,,-5,");
    const ponto = await GET(new Request(urlEstoque), contextoPortal);
    expect((await ponto.text()).split("\r\n")[1]).toContain(";12,5;");
  });

  it("estoque_farmacia sem registros devolve 200 so com cabecalho", async () => {
    const { getFarmaciaEstoqueExportRecords } = await import(
      "@transparencia/db"
    );
    vi.mocked(getFarmaciaEstoqueExportRecords).mockResolvedValueOnce([]);
    const { GET } = await import("./route");
    const res = await GET(new Request(urlEstoque), contextoPortal);
    expect(res.status).toBe(200);
    const linhas = (await res.text()).split("\r\n").filter(Boolean);
    expect(linhas).toHaveLength(1);
  });

  it("estoque_farmacia devolve 404 para portal inexistente e 500 em erro", async () => {
    const { GET } = await import("./route");
    const naoExiste = await GET(
      new Request("https://example.com/api/outro/export?tipo=estoque_farmacia"),
      { params: Promise.resolve({ portalSlug: "outro" }) },
    );
    expect(naoExiste.status).toBe(404);
    const { getFarmaciaEstoqueExportRecords } = await import(
      "@transparencia/db"
    );
    vi.mocked(getFarmaciaEstoqueExportRecords).mockRejectedValueOnce(
      new Error("x"),
    );
    const erro = await GET(new Request(urlEstoque), contextoPortal);
    expect(erro.status).toBe(500);
  });

  it("estoque_farmacia respeita o rate limit e os demais tipos seguem exigindo ano", async () => {
    const { GET } = await import("./route");
    const semAno = await GET(
      new Request(
        "https://example.com/api/porciuncula-rj/export?tipo=opacidade_99",
      ),
      contextoPortal,
    );
    expect(semAno.status).toBe(400);
    const respostas = await Promise.all(
      Array.from({ length: 31 }, () =>
        GET(new Request(urlEstoque), contextoPortal),
      ),
    );
    expect(respostas.some((r) => r.status === 429)).toBe(true);
  });
});

describe("GET /api/[portalSlug]/export tipo=restos_a_pagar", () => {
  const contextoPortal = {
    params: Promise.resolve({ portalSlug: "porciuncula-rj" }),
  };
  const urlRestos =
    "https://example.com/api/porciuncula-rj/export?tipo=restos_a_pagar&ano=2022";

  beforeEach(() => {
    clearRateLimits();
  });

  it("exporta os restos a pagar do ano, com cabeçalho, valores e nome de arquivo", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request(urlRestos), contextoPortal);

    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(
      'filename="restos_a_pagar_porciuncula-rj_2022.csv"',
    );
    const text = await res.text();
    expect(text).toContain(
      "ano;orgao_nome;numero_empenho;credor_nome;credor_cpf_cnpj;objeto_descricao;valor_empenhado;valor_liquidado;valor_pago;valor_pendente",
    );
    expect(text).toContain(
      '2022;Prefeitura Municipal;123;Fornecedor X;00.000.000/0001-00;"Obra; com ponto e vírgula";1000,00;600,00;400,50;599,50\r\n',
    );
  });

  it("repassa as entidades selecionadas para a consulta", async () => {
    const { GET } = await import("./route");
    const { getRawRestosAPagarExportRecords } = await import(
      "@transparencia/db"
    );
    const res = await GET(
      new Request(`${urlRestos}&entidades=2,3`),
      contextoPortal,
    );
    expect(res.headers.get("content-disposition")).toContain(
      'filename="restos_a_pagar_porciuncula-rj_2022_23.csv"',
    );

    expect(getRawRestosAPagarExportRecords).toHaveBeenLastCalledWith({
      portalSlug: "porciuncula-rj",
      ano: 2022,
      empresaIds: ["2", "3"],
    });
  });

  it("exige o ano", async () => {
    const { GET } = await import("./route");
    const res = await GET(
      new Request(
        "https://example.com/api/porciuncula-rj/export?tipo=restos_a_pagar",
      ),
      contextoPortal,
    );

    expect(res.status).toBe(400);
  });

  it("devolve 500 quando a consulta falha", async () => {
    const { GET } = await import("./route");
    const { getRawRestosAPagarExportRecords } = await import(
      "@transparencia/db"
    );
    vi.mocked(getRawRestosAPagarExportRecords).mockRejectedValueOnce(
      new Error("falha"),
    );
    const res = await GET(new Request(urlRestos), contextoPortal);

    expect(res.status).toBe(500);
  });
});
