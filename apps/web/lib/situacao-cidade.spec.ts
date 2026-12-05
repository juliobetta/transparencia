import type { ResumoObrasDTO, SituacaoHomeDTO } from "@transparencia/db";
import { describe, expect, it } from "vitest";
import type { EducacaoResumoCardData } from "@/components/educacao-resumo-card";
import { FONTES_OFICIAIS } from "@/lib/constants/fontes-oficiais";
import type { LrfDividaEntrada } from "./divida-lrf";
import {
  type BuildSituacaoCidadeParams,
  buildSituacaoCidadeCards,
  juntarSegmentos,
  type LrfPessoalEntrada,
} from "./situacao-cidade";

const SEM_ATENCAO = { emAtencao: false, motivo: null } as const;

const situacao = (parcial: Partial<SituacaoHomeDTO> = {}): SituacaoHomeDTO => ({
  saude: { estado: "normal", ...SEM_ATENCAO },
  obras: { estado: "normal", ...SEM_ATENCAO },
  educacao: { estado: "normal", ...SEM_ATENCAO },
  ...parcial,
});

const minimo = (percentualAplicado: number | null, limite = 15) => ({
  limite,
  percentualAplicado,
  baseLegal: "CF/88 Art. 198",
  urlBaseLegal: "https://www.planalto.gov.br/exemplo",
});

const obras = (parcial: Partial<ResumoObrasDTO> = {}): ResumoObrasDTO => ({
  totalObras: 5,
  emExecucao: 2,
  paralisadas: 1,
  concluidas: 2,
  cadastradas: 0,
  canceladas: 0,
  valorTotalInvestimento: 0,
  valorEmExecucao: 0,
  valorParalisadas: 0,
  valorConcluidas: 0,
  valorCadastradas: 0,
  percentualMedioExecucaoFisica: null,
  obrasSemMedicaoCount: 0,
  ...parcial,
});

const educacao = (
  parcial: Partial<EducacaoResumoCardData> = {},
): EducacaoResumoCardData =>
  ({
    notaIdebTexto: "5,9",
    notaAnteriorValorTexto: "5,4",
    evolucaoTom: "destaque",
    metaTexto: null,
    ...parcial,
  }) as EducacaoResumoCardData;

const base = (
  parcial: Partial<BuildSituacaoCidadeParams> = {},
): BuildSituacaoCidadeParams => ({
  situacao: situacao(),
  ano: 2024,
  farmaciaStatus: "conforme",
  farmaciaDataPosicao: null,
  isCurrentYear: true,
  minimoSaude: minimo(18.2),
  resumoObras: obras(),
  educacaoResumo: educacao(),
  minimoEducacao: minimo(27, 25),
  saudeDetailUrl: "/saude",
  obrasDetailUrl: "/obras",
  educacaoDetailUrl: "/educacao",
  ...parcial,
});

const card = (
  parametros: BuildSituacaoCidadeParams,
  area: "saude" | "obras" | "educacao" | "lrf" | "divida" | "emendas",
) => buildSituacaoCidadeCards(parametros).find((c) => c.area === area);

describe("buildSituacaoCidadeCards", () => {
  it("mantém a ordem fixa Saúde, Obras, Educação", () => {
    expect(buildSituacaoCidadeCards(base()).map((c) => c.area)).toEqual([
      "saude",
      "obras",
      "educacao",
    ]);
  });

  it("estado normal: apoio com 'Sim' e sem etiqueta", () => {
    const saude = card(base(), "saude");
    expect(saude?.apoio?.texto).toMatch(/^Sim:/);
    expect(saude?.motivoAtencao).toBeNull();
    expect(saude?.tom).toBe("neutro");
  });

  it("a barra do mínimo usa escala de 0 a 100%, não relativa ao limite", () => {
    const saude = card(base({ minimoSaude: minimo(30.8, 15) }), "saude");
    expect(saude?.apoio?.barraPercentual).toBe(30.8);
    expect(saude?.apoio?.tracoMinimoPercentual).toBe(15);

    const estourado = card(base({ minimoSaude: minimo(120, 15) }), "saude");
    expect(estourado?.apoio?.barraPercentual).toBe(100);
  });

  it("dados incompletos: texto sem número, sem barra e sem etiqueta, mesmo com o mínimo informado", () => {
    const saude = card(
      base({
        ano: 2026,
        situacao: situacao({
          saude: { estado: "dados_incompletos", ...SEM_ATENCAO },
        }),
        minimoSaude: minimo(0),
      }),
      "saude",
    );

    expect(saude?.apoio?.estado).toBe("incompleto");
    expect(saude?.apoio?.texto).toBe(
      "Em andamento: ainda não há dados completos de saúde de 2026; o percentual aparece quando forem publicados.",
    );
    expect(saude?.apoio?.texto).not.toMatch(/\d+,\d+%/);
    expect(saude?.apoio?.aplicadoTexto).toBe("");
    expect(saude?.motivoAtencao).toBeNull();
    expect(saude?.tom).toBe("neutro");
  });

  it("dados incompletos sem farmácia: o texto vira a manchete do card, sem número", () => {
    const saude = card(
      base({
        ano: 2026,
        farmaciaStatus: "indisponivel",
        situacao: situacao({
          saude: { estado: "dados_incompletos", ...SEM_ATENCAO },
        }),
        minimoSaude: null,
      }),
      "saude",
    );

    expect(saude?.manchete).toMatch(
      /^Em andamento: ainda não há dados completos/,
    );
  });

  it("parcial: 'Em andamento' sem veredito", () => {
    const saude = card(
      base({
        situacao: situacao({
          saude: { estado: "parcial", ...SEM_ATENCAO },
        }),
      }),
      "saude",
    );
    expect(saude?.apoio?.texto).toMatch(/^Em andamento:/);
    expect(saude?.apoio?.texto).not.toMatch(/Sim|Ainda não/);
    expect(saude?.motivoAtencao).toBeNull();
  });

  it("abaixo em ano fechado: 'Ainda não', tom de atenção e motivo escrito", () => {
    const educacaoCard = card(
      base({
        situacao: situacao({
          educacao: {
            estado: "abaixo",
            emAtencao: true,
            motivo: "abaixo_minimo",
          },
        }),
      }),
      "educacao",
    );
    expect(educacaoCard?.apoio?.texto).toMatch(/^Ainda não:/);
    expect(educacaoCard?.tom).toBe("atencao");
    expect(educacaoCard?.motivoAtencao).toBe(
      "Aplicou menos que o mínimo exigido no ano.",
    );
  });

  it("sem_dado: a linha da régua não aparece", () => {
    const saude = card(
      base({
        situacao: situacao({
          saude: { estado: "sem_dado", ...SEM_ATENCAO },
        }),
      }),
      "saude",
    );
    expect(saude?.apoio).toBeNull();
  });

  it("obra paralisada: etiqueta com motivo no singular e no plural", () => {
    const parametros = (paralisadas: number) =>
      base({
        resumoObras: obras({ paralisadas }),
        situacao: situacao({
          obras: {
            estado: "normal",
            emAtencao: true,
            motivo: "obra_paralisada",
          },
        }),
      });
    expect(card(parametros(1), "obras")?.motivoAtencao).toBe(
      "1 obra está parada.",
    );
    expect(card(parametros(2), "obras")?.motivoAtencao).toBe(
      "2 obras estão paradas.",
    );
    // O motivo já diz quantas estão paradas; o complemento não repete.
    expect(card(parametros(1), "obras")?.complemento).toBeNull();
  });

  it("sem obra andando nem parada, a manchete mostra as não iniciadas", () => {
    const obrasCard = card(
      base({
        resumoObras: obras({
          emExecucao: 0,
          paralisadas: 0,
          cadastradas: 15,
          concluidas: 2,
        }),
      }),
      "obras",
    );
    expect(obrasCard?.manchete).toBe("15 não iniciadas");
    expect(obrasCard?.complemento).toBe("2 concluídas");
  });

  it("obras em andamento sem nenhuma parada dizem isso por extenso", () => {
    const obrasCard = card(
      base({ resumoObras: obras({ emExecucao: 3, paralisadas: 0 }) }),
      "obras",
    );
    expect(obrasCard?.manchete).toBe("3 em andamento");
    expect(obrasCard?.complemento).toBe("nenhuma parada");
  });

  it("farmácia em apagão: sem etiqueta e com borda neutra", () => {
    const saude = card(base({ farmaciaStatus: "apagao" }), "saude");
    expect(saude?.manchete).toBe("Sem informação de estoque");
    expect(saude?.motivoAtencao).toBeNull();
    expect(saude?.tom).toBe("neutro");
  });

  it("farmácia indisponível: o mínimo vira a manchete; sem mínimo o card some", () => {
    const comMinimo = card(base({ farmaciaStatus: "indisponivel" }), "saude");
    expect(comMinimo?.manchete).toMatch(/^Sim:/);
    // A barra do mínimo (Aplicado / Exigido por lei) fica, e a fonte é só o SIOPS.
    expect(comMinimo?.apoio?.barraPercentual).toBeGreaterThan(0);
    expect(comMinimo?.apoio?.aplicadoTexto).toBeTruthy();
    expect(comMinimo?.apoio?.limiteTexto).toBeTruthy();
    expect(comMinimo?.fontes.map((fonte) => fonte.nome)).toEqual([
      FONTES_OFICIAIS.siops.nome,
    ]);
    const semMinimo = card(
      base({
        farmaciaStatus: "indisponivel",
        minimoSaude: null,
        situacao: situacao({
          saude: { estado: "indisponivel", ...SEM_ATENCAO },
        }),
      }),
      "saude",
    );
    expect(semMinimo).toBeUndefined();
  });

  it("cidade sem obras ou sem Ideb não gera card", () => {
    expect(
      card(base({ resumoObras: obras({ totalObras: 0 }) }), "obras"),
    ).toBeUndefined();
    expect(card(base({ resumoObras: null }), "obras")).toBeUndefined();
    expect(
      card(
        base({ educacaoResumo: educacao({ notaIdebTexto: "—" }) }),
        "educacao",
      ),
    ).toBeUndefined();
  });

  it("Ideb em queda mostra a seta para baixo com era X e nunca gera etiqueta", () => {
    const educacaoCard = card(
      base({ educacaoResumo: educacao({ evolucaoTom: "atencao" }) }),
      "educacao",
    );
    expect(educacaoCard?.complemento).toBe("era 5,4");
    expect(educacaoCard?.sentidoComplemento).toBe("caiu");
    expect(educacaoCard?.motivoAtencao).toBeNull();
  });

  it("as fontes do card apontam para os links oficiais", () => {
    const obrasCard = card(base(), "obras");
    expect(obrasCard?.fontes[0]?.url).toMatch(/^https:\/\//);
  });

  it("o card compartilha a URL da página de detalhe", () => {
    const obrasCard = card(base(), "obras");
    expect(obrasCard?.detailUrl).toBeTruthy();
    expect(obrasCard).not.toHaveProperty("textoCompartilhar");
  });
  it("farmácia em dia mostra a data da última posição de estoque", () => {
    const saude = card(base({ farmaciaDataPosicao: "2026-11-10" }), "saude");
    expect(saude?.manchete).toBe("Estoque atualizado em 10/11/2026");
    expect(saude?.notaPeriodo).toBeNull();
  });

  it("sem data de posição, a manchete da farmácia não inventa data", () => {
    expect(card(base(), "saude")?.manchete).toBe("Estoque divulgado em dia");
  });

  it("ano encerrado: o card da farmácia avisa que o estoque é o atual", () => {
    const saude = card(
      base({
        ano: 2025,
        isCurrentYear: false,
        farmaciaDataPosicao: "2026-11-10",
      }),
      "saude",
    );
    expect(saude?.notaPeriodo).toBe("Situação atual, não de 2025.");
  });

  it("ano encerrado sem farmácia: o mínimo é do ano e não leva aviso", () => {
    const saude = card(
      base({ farmaciaStatus: "indisponivel", isCurrentYear: false }),
      "saude",
    );
    expect(saude?.notaPeriodo).toBeNull();
  });
});

describe("buildSituacaoCidadeCards - limite de gasto com pessoal (LRF)", () => {
  const lrfPessoal = {
    ano: 2031,
    periodo: 3,
    periodicidade: "quadrimestral" as const,
    percentualDespesaPessoal: 48.5,
    despesaPessoal12Meses: 123_000_000,
    receitaCorrenteLiquidaAjustada: 250_000_000,
    statusLrf: "normal" as
      | "normal"
      | "alerta"
      | "prudencial"
      | "excedido"
      | null,
    limites: { maximo: 54, prudencial: 51.3, alerta: 48.6 } as {
      maximo: number;
      prudencial: number;
      alerta: number;
    } | null,
  };
  const comLrf = (parcial: Partial<LrfPessoalEntrada> = {}) =>
    base({
      lrfPessoal: { ...lrfPessoal, ...parcial },
      lrfDetailUrl: "/p/pessoal",
      emendasResumo: {
        ano: 2031,
        recebidoFavorecido: 1,
        pagoEmenda: 1,
        quantidadeEmendas: 1,
        quantidadeChegou: 1,
      },
      emendasDetailUrl: "/p/emendas",
    });

  it("sem RGF ou sem link de detalhe, o card não existe", () => {
    expect(card(base(), "lrf")).toBeUndefined();
    expect(card(base({ lrfPessoal }), "lrf")).toBeUndefined();
  });

  it("fica depois de Educação e antes de Emendas, com o número oficial do RGF e a fonte", () => {
    const areas = buildSituacaoCidadeCards(comLrf()).map((c) => c.area);
    expect(areas.indexOf("lrf")).toBe(areas.indexOf("emendas") - 1);
    const lrf = card(comLrf(), "lrf");
    expect(lrf?.pergunta).toBe(
      "A Prefeitura respeita o limite de gasto com pessoal?",
    );
    // Manchete e barra usam a mesma precisão (2 casas).
    expect(lrf?.manchete).toBe("48,50%");
    expect(lrf?.notaOrigem).toMatch(
      /3º quadrimestre de 2031.*não é calculado por nós/,
    );
    expect(lrf?.fontes).toEqual([FONTES_OFICIAIS.siconfi]);
    expect(lrf?.detailUrl).toBe("/p/pessoal");
    expect(lrf?.linhaComplementar).toMatch(/Dentro do limite legal de 54/);
  });

  it("a barra traz o par aplicado / limite legal, a base legal e os valores em reais do RGF", () => {
    const medidor = card(comLrf(), "lrf")?.medidorLimite;
    expect(medidor?.aplicadoTexto).toBe("48,50%");
    expect(medidor?.limiteTexto).toMatch(/54,00/);
    expect(medidor?.barraPercentual).toBe(48.5);
    expect(medidor?.tracoLimitePercentual).toBe(54);
    expect(medidor?.emAlerta).toBe(false);
    expect(medidor?.urlBaseLegal).toMatch(/lcp101\.htm#art20$/);
    expect(
      medidor?.valoresSegmentos
        ?.filter((segmento) => segmento.destaque)
        .map((segmento) => segmento.texto),
    ).toHaveLength(2);
    expect(juntarSegmentos(medidor?.valoresSegmentos ?? [])).toMatch(
      /123.* em gasto com pessoal, para uma receita corrente líquida de R\$ 250.*oficiais do RGF/,
    );
  });

  it("a régua abre com a pergunta e a linha de status, sem repetir o par aplicado / limite", () => {
    const medidor = card(comLrf(), "lrf")?.medidorLimite;
    expect(medidor?.eyebrow).toBe("O gasto com pessoal passou do limite?");
    expect(medidor?.linhaStatus).toBe(
      "48,50% da receita nos 12 meses até o fim do 3º quadrimestre de 2031 (limite de 54,00%).",
    );
    expect(medidor?.exibirPar).toBe(false);
    expect(medidor?.texto).toBe(medidor?.linhaStatus);
  });

  it.each([
    ["quadrimestral", 1, true],
    ["quadrimestral", 2, true],
    ["quadrimestral", 3, false],
    ["semestral", 1, true],
    ["semestral", 2, false],
  ] as const)(
    "período %s %i: 'Em andamento' = %s",
    (periodicidade, periodo, andamento) => {
      const status = card(comLrf({ periodicidade, periodo }), "lrf")
        ?.medidorLimite?.linhaStatus;
      expect(status?.startsWith("Em andamento: ")).toBe(andamento);
      expect(status).toMatch(
        /da receita nos 12 meses até o fim do .* \(limite de 54,00%\)\.$/,
      );
    },
  );

  it("acima do limite a barra sinaliza, e sem limite do ano não há barra", () => {
    expect(
      card(comLrf({ percentualDespesaPessoal: 55 }), "lrf")?.medidorLimite
        ?.emAlerta,
    ).toBe(true);
    expect(
      card(comLrf({ limites: null, statusLrf: null }), "lrf")?.medidorLimite,
    ).toBeNull();
  });

  it("acima do limite diz qual faixa, sem acusar; sem limite do ano não afirma nada", () => {
    expect(
      card(comLrf({ statusLrf: "prudencial" }), "lrf")?.linhaComplementar,
    ).toMatch(/Acima do limite prudencial/);
    expect(
      card(comLrf({ statusLrf: null, limites: null }), "lrf")
        ?.linhaComplementar,
    ).toBeNull();
    // Limites preenchidos com status nulo não podem virar "Dentro do limite".
    expect(
      card(comLrf({ statusLrf: null }), "lrf")?.linhaComplementar,
    ).toBeNull();
  });
});

describe("buildSituacaoCidadeCards - emendas federais", () => {
  const resumo = {
    ano: 2031,
    recebidoFavorecido: 39_878_676,
    pagoEmenda: 5_000_000,
    quantidadeEmendas: 32,
    quantidadeChegou: 30,
    dataArquivo: "2031-04-01",
  };
  const comEmendas = (parcial: Partial<typeof resumo> = {}) =>
    base({
      emendasResumo: { ...resumo, ...parcial },
      emendasDetailUrl: "/p/emendas?ano=2031",
    });

  it("sem resumo ou sem link de detalhe, o card não existe", () => {
    expect(card(base(), "emendas")).toBeUndefined();
    expect(card(base({ emendasResumo: resumo }), "emendas")).toBeUndefined();
  });

  it("vem depois dos demais, com o recebido em destaque, o pago da União sem somar, a fonte e a âncora", () => {
    const cards = buildSituacaoCidadeCards(comEmendas());
    expect(cards.at(-1)?.area).toBe("emendas");
    const emendas = card(comEmendas(), "emendas");
    expect(emendas?.pergunta).toBe(
      "Quanto dinheiro de emendas federais chegou à cidade?",
    );
    expect(emendas?.manchete).toMatch(/39,9/);
    expect(emendas?.complemento).toBe("em 30 emendas");
    expect(emendas?.linhaComplementar).toMatch(/não se somam/);
    expect(emendas?.fontes).toEqual([FONTES_OFICIAIS.cguEmendas]);
    // A data da fonte aparece legível (dd/mm/aaaa), nunca em formato ISO.
    expect(emendas?.notaOrigem).toBe("Dados de 01/04/2031.");
    expect(emendas?.ancora).toBe("emendas-federais");
    expect(emendas?.detailUrl).toBe("/p/emendas?ano=2031");
    expect(emendas?.tom).toBe("neutro");
  });

  it.each([
    [
      "recebido e pago",
      { recebidoFavorecido: 39_900_000, pagoEmenda: 12_000_000 },
      /^Recebido pela Prefeitura e pelos fundos municipais\. A União registra .+ como pago, por outro critério: os dois não se somam\.$/,
    ],
    [
      "só recebido (pago zero)",
      { recebidoFavorecido: 39_900_000, pagoEmenda: 0 },
      /^Recebido pela Prefeitura e pelos fundos municipais\.$/,
    ],
    [
      "só pago (recebido zero)",
      { recebidoFavorecido: 0, pagoEmenda: 12_000_000, quantidadeChegou: 0 },
      /^A União registra .+ como pago, mas nenhum valor aparece como recebido pela Prefeitura ou pelos fundos municipais\.$/,
    ],
    [
      "nem recebido nem pago",
      { recebidoFavorecido: 0, pagoEmenda: 0, quantidadeChegou: 0 },
      /^A União ainda não registrou pagamento nestas emendas\.$/,
    ],
  ])(
    "linha complementar do card de emendas: %s",
    (_caso, parcial, esperado) => {
      expect(card(comEmendas(parcial), "emendas")?.linhaComplementar).toMatch(
        esperado,
      );
    },
  );

  it("pago zero nunca fala em 'não se somam' nem mostra R$ 0 na linha complementar", () => {
    const linha = card(
      comEmendas({ pagoEmenda: 0 }),
      "emendas",
    )?.linhaComplementar;
    expect(linha).not.toMatch(/não se somam|R\$ 0/);
  });

  it("ano sem pagamento diz isso; emendas sem valor recebido nunca mostram R$ 0", () => {
    const semPagamento = card(
      comEmendas({ quantidadeEmendas: 0, quantidadeChegou: 0 }),
      "emendas",
    );
    expect(semPagamento?.manchete).toBe("Nenhuma emenda paga em 2031");
    expect(semPagamento?.linhaComplementar).toBeNull();
    const semRecebido = card(
      comEmendas({ quantidadeChegou: 0, recebidoFavorecido: 0 }),
      "emendas",
    );
    expect(semRecebido?.manchete).toBe("Nenhum valor recebido ainda");
  });
});

describe("buildSituacaoCidadeCards - dívida da Prefeitura", () => {
  const lrfPessoal = {
    ano: 2031,
    periodo: 3,
    periodicidade: "quadrimestral" as const,
    percentualDespesaPessoal: 48.5,
    despesaPessoal12Meses: 123_000_000,
    receitaCorrenteLiquidaAjustada: 250_000_000,
    statusLrf: "normal" as const,
    limites: { maximo: 54, prudencial: 51.3, alerta: 48.6 },
  };
  const divida = (
    parcial: Partial<LrfDividaEntrada> = {},
  ): LrfDividaEntrada => ({
    ano: 2031,
    periodo: 3,
    periodicidade: "quadrimestral",
    origemAnexo: "divida_consolidada",
    dividaConsolidada: 150_000_000,
    deducoesDividaConsolidada: 90_000_000,
    dividaConsolidadaLiquida: 60_000_000,
    limiteDividaReais: 120_000_000,
    limitePercentualReceita: 120,
    alertaPercentualDoLimite: 90,
    percentualDoLimite: 50,
    statusDivida: "abaixo_do_alerta",
    baseLegalLimite: {
      baseLegal: "Res. SF 40/2001 art. 3º II",
      urlBaseLegal: "https://exemplo.gov.br/resolucao-40",
    },
    ...parcial,
  });
  const comDivida = (parcial: Partial<LrfDividaEntrada> | null = {}) =>
    base({
      lrfPessoal,
      lrfDivida: parcial === null ? null : divida(parcial),
      lrfDetailUrl: "/p/pessoal",
      orcamentoDividaUrl: "/p/orcamento?ano=2031#divida",
    });

  it("o card de pessoal fica com um indicador só, mesmo com dívida em alerta", () => {
    const lrf = card(
      comDivida({ statusDivida: "acima_do_limite", percentualDoLimite: 110 }),
      "lrf",
    );
    expect(lrf?.manchete).toBe("48,50%");
    expect(lrf?.pergunta).toBe(
      "A Prefeitura respeita o limite de gasto com pessoal?",
    );
    expect(lrf?.medidorLimite?.rotuloAplicado).toBeNull();
    expect(lrf).not.toHaveProperty("dividaCard");
  });

  it("a home só ganha o card da dívida perto ou acima do limite, com link para /orcamento#divida", () => {
    const perto = card(
      comDivida({ statusDivida: "perto_do_limite", percentualDoLimite: 95 }),
      "divida",
    );
    const acima = card(
      comDivida({ statusDivida: "acima_do_limite", percentualDoLimite: 110 }),
      "divida",
    );
    expect(perto?.pergunta).toBe("A Prefeitura deve mais do que tem?");
    expect(perto?.manchete).toMatch(
      /^Perto do limite: 95,00% do que a lei permite/,
    );
    expect(perto?.medidorLimite).toMatchObject({
      rotuloAplicado: "Dívida",
      emAlerta: true,
    });
    expect(perto?.detailUrl).toBe("/p/orcamento?ano=2031#divida");
    expect(acima?.manchete).toMatch(/^Acima do limite legal/);
    expect(acima?.medidorLimite?.barraPercentual).toBe(100);
  });

  it.each([
    ["abaixo do alerta", { statusDivida: "abaixo_do_alerta" as const }],
    [
      "credor líquido",
      {
        statusDivida: "divida_liquida_negativa" as const,
        dividaConsolidadaLiquida: -10_000_000,
        percentualDoLimite: null,
      },
    ],
    [
      "dado a conferir",
      { statusDivida: "dado_a_conferir" as const, percentualDoLimite: null },
    ],
    [
      "sem limite cadastrado",
      { statusDivida: "sem_limite_cadastrado" as const },
    ],
  ])("em situação normal (%s) a home não mostra a dívida", (_nome, parcial) => {
    expect(card(comDivida(parcial), "divida")).toBeUndefined();
  });

  it("sem dívida publicada ou sem destino do link, não há card", () => {
    expect(card(comDivida(null), "divida")).toBeUndefined();
    expect(
      card(
        base({
          lrfPessoal,
          lrfDivida: divida({ statusDivida: "acima_do_limite" }),
          lrfDetailUrl: "/p/pessoal",
        }),
        "divida",
      ),
    ).toBeUndefined();
  });

  it("a dívida não depende do card de pessoal: existe mesmo sem RGF de pessoal", () => {
    const cards = buildSituacaoCidadeCards(
      base({
        lrfPessoal: null,
        lrfDivida: divida({
          statusDivida: "perto_do_limite",
          percentualDoLimite: 95,
        }),
        orcamentoDividaUrl: "/p/orcamento#divida",
      }),
    );
    expect(cards.some((c) => c.area === "lrf")).toBe(false);
    expect(cards.some((c) => c.area === "divida")).toBe(true);
  });

  it("gasto com pessoal a conferir: a manchete não é o percentual; mostra os valores enviados, sem barra nem veredito", () => {
    const lrf = card(
      base({
        lrfPessoal: {
          ...lrfPessoal,
          percentualDespesaPessoal: 150.89,
          statusLrf: null,
          dadoAConferir: true,
        },
        lrfDetailUrl: "/p/pessoal",
      }),
      "lrf",
    );
    expect(lrf?.manchete).toBe("Dado a conferir");
    expect(lrf?.complemento).toBeNull();
    expect(lrf?.medidorLimite).toBeNull();
    expect(lrf?.linhaComplementar).toMatch(
      /^Gasto com pessoal de .+ nos 12 meses até o fim do .+, para uma receita corrente líquida informada de .+\.$/,
    );
    // A nota fica separada da linha dos valores.
    expect(lrf?.notaPeriodo).toBe(
      "Os valores enviados ao Tesouro Nacional para este período e para os períodos próximos são inconsistentes entre si. Por isso não mostramos o percentual do limite. O que aparece é o que foi enviado; o gasto em reais pode estar correto.",
    );
    expect(lrf?.linhaComplementar).not.toMatch(/inconsistentes/);
    expect(JSON.stringify(lrf)).not.toMatch(/150,89|Acima do limite/);
  });

  it("gasto com pessoal de ano anterior oculto: manchete e nota do período oculto, sem valores nem percentual", () => {
    const lrf = card(
      base({
        lrfPessoal: {
          ...lrfPessoal,
          percentualDespesaPessoal: 150.89,
          despesaPessoal12Meses: 34_000_000,
          receitaCorrenteLiquidaAjustada: 33_000_000,
          statusLrf: null,
          dadoAConferir: true,
          ocultoPorAnoAnterior: true,
        },
        lrfDetailUrl: "/p/pessoal",
      }),
      "lrf",
    );
    expect(lrf?.manchete).toBe("Período não mostrado");
    expect(lrf?.complemento).toBeNull();
    expect(lrf?.medidorLimite).toBeNull();
    expect(lrf?.linhaComplementar).toBeNull();
    expect(lrf?.notaOrigem).toBeNull();
    expect(lrf?.notaPeriodo).toMatch(/^Não mostramos este período/);
    expect(JSON.stringify(lrf)).not.toMatch(
      /150,89|34,0 mi|33,0 mi|Gasto com pessoal de/,
    );
  });

  it("gasto com pessoal consistente continua com o percentual como manchete", () => {
    const lrf = card(base({ lrfPessoal, lrfDetailUrl: "/p/pessoal" }), "lrf");
    expect(lrf?.manchete).toMatch(/%$/);
  });
});
