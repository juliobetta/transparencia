---
title: 'Story 28.16: Qualidade e leitura dos indicadores nas cidades novas'
type: 'feature'
created: '2026-11-25'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
  - '{project-root}/docs/glossario-cidadao.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O cidadão vê números que parecem absurdos sem explicação (Fundeb para profissionais acima de 100% em período parcial, economia de licitação que some, "—" no lugar de dado ausente), e a equipe não tem painel nem testes confiáveis para saber quando um número de cidade nova não merece confiança.

**Approach:** Três PRs independentes, nesta ordem: **B** qualidade e testes; **A** leitura dos indicadores; **C** PNCP/licitações. Regra nova vive em `@transparencia/db`/dbt; a tela só renderiza (Regra 2); sem literal de tenant, UF ou ano (Regra 23); só SELECT em produção e banco local 5544 (Regra 15); commits sem story/task.

## Decisões do Julio

1. **Fundeb >100% em período parcial:** manter o número, com rótulo de ano em andamento, nota de leitura e sem veredito. Nunca cortar em 100%.
2. **Mínimo de 70%:** seed existente é mantido (ver parecer abaixo).
3. **Varredura de razões:** só marts de SIOPE, SIOPS e pessoal.
4. **SIOPS 3.1:** via oficial da consulta por ano, com nota de divergência quando as duas vias diferirem mais que o limiar (parâmetro do portal no seed, `qualidade_dado`); sem esconder o indicador.
5. **LGPD do `objeto`:** regra definitiva sobre a lista atual de `objeto-dado-pessoal.ts`, mais parecer registrado (ver abaixo).
6. **Natividade empresa 6:** investigar na fonte; o Julio confirma qual empresa é a Prefeitura. Nada é excluído antes disso.
7. **Sanidade de pessoal (mudou):** o período cujos DOIS vizinhos já foram marcados `dado_a_conferir` pelas regras existentes também é marcado, com motivo próprio.
8. **Painel de qualidade:** interno; mart `fct_qualidade_por_cidade` e página sem link no menu.
9. **Homologado = estimado:** novo valor `sem_economia`; cartão "Economia obtida: R$ 0 (0%)" só se homologada, fora de registro de preços e com os dois valores iguais.
10. **Limiares do desconto:** mover 10, 50 e 20000 para `seed_constantes_fiscais`, marcados como parâmetro do portal (ver parecer).
11. **Anomalia de desconto:** continua só para cidade com provedor; a tela diz "não avaliada: sem itens".
12. **Divisão:** três PRs, ordem B, A, C.

## Boundaries & Constraints

**Always:** texto de tela pelo `editor-cidadao` (textos abaixo); valor derivado ou estimado diz que é (Regra 27); códigos em snake_case (Regra 10); nomes de métrica completos (Regra 9); lei citada na tela com link oficial.

**Never:** veredito em período parcial; afirmar a causa dos >100% ou da divergência do SIOPS como fato; exibir `R$ 0,00` ou "—" como dado medido; chamar de "limite legal" um parâmetro do portal; escrever em produção.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Fundeb >100% parcial | Itaocara 2026p3, 102,2% | Número, rótulo "ano em andamento", nota, sem veredito | Sem percentual: `sem_dado` |
| Fundeb ano fechado | Italva 2024, 99,7% | Veredito contra o mínimo vigente | Fechado acima de 100%: `dado_a_conferir` |
| Vias do SIOPS | Pádua 2025: 75,15 e 102,49 | Via da consulta e nota de divergência | Uma via só: sem nota |
| Vizinhos marcados | Miracema 2024p2 (88,51) entre 366,11 e 122,32 | `dado_a_conferir`, motivo `vizinhos_a_conferir` | Ponta ou série curta: regra não se aplica |
| Homologado = estimado | Compra homologada, valores iguais | "Economia obtida: R$ 0 (0%)" | Registro de preços: sem cartão |
| Estimado zerado | Compra anulada ou sem valor | Campo omitido | Nunca `R$ 0,00` |
| Órgão ausente | Sem unidade e sem razão social | Campo e "· PNCP" omitidos | N/A |

</frozen-after-approval>

## Pareceres dos skills (2026-11-25)

### jurista-fiscal (revisão, não substitui advogado)

- **Fundeb 70% (OQ2):** VERIFICADO no texto do Planalto (https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2020/lei/l14113.htm). Art. 26: "proporção não inferior a 70% dos recursos anuais totais dos Fundos [...] será destinada ao pagamento, em cada rede de ensino, da remuneração dos profissionais da educação básica em efetivo exercício" (excluídos os recursos do art. 5º, III). Base = **receita anual total do Fundeb**, não despesa; a apuração é anual e por rede de ensino. Vigência: o seed já tem 60% (Lei 11.494/2007 art. 22) para 2007-2020 e 70% (Lei 14.113 art. 26 e CF art. 212-A XI) a partir de 2021; manter. NÃO VERIFICADO: o texto atual da CF art. 212-A XI e o regime de cumprimento até o fim do exercício (prazo de ajuste) — não consultados. Consequência: comparar um percentual de período parcial com o mínimo anual não é válido; confirma a decisão 1 (sem veredito). Aplica-se direto (mínimo legal); a nota é do portal.
- **LGPD do `objeto` (OQ5):** art. 5º (dado pessoal = pessoa natural identificada ou identificável; dado de saúde é sensível) e art. 7º verificados via `brazil-law-mcp` (https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm). Art. 31 da LAI verificado no Planalto (https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm): informação pessoal sobre intimidade, vida privada, honra e imagem tem acesso restrito, salvo previsão legal ou consentimento. Conclusão: ocultar o `objeto` quando puder identificar beneficiário (programa social, paciente, processo judicial, CPF) é a conduta prudente e o texto oculta, não apaga a contratação. Lista atual mantida como definitiva (decisão 5), com risco aceito de falso negativo; endereço de beneficiário segue sem regra. NÃO VERIFICADO: art. 23 da LGPD (poder público) — o MCP não devolveu o dispositivo — e qualquer orientação da ANPD sobre transparência ativa; precisa de advogado antes de chamar a regra de "parecer".
- **Art. 59 e limiares (OQ10):** VERIFICADO (https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm). O art. 59 trata de **desclassificação** (inc. III: preço inexequível ou acima do orçado) e **não fixa 10% nem 50%**. Só há número no §4º (obras e serviços de engenharia: inexequível abaixo de 75% do orçado, ou seja, desconto acima de 25%) e §5º (garantia adicional abaixo de 85%). Logo, `fct_anomalias_fiscais_metricas.sql` (~l.336-366): 10 (pregão com pouco desconto, `desconto_nulo_pregao`), 50 (`desagio_extremo_inexequibilidade`, rotulado `limite_inexequibilidade_art59`) e 20000 (valor mínimo) são **parâmetros metodológicos do portal, não limite legal**. Ajustes: mover os três para `seed_constantes_fiscais` (`qualidade_dado` ou domínio próprio) com texto "Parâmetro do portal (não é regra legal)"; renomear `limite_inexequibilidade_art59` para nome que não cite o artigo (ou citar o art. 59 só como contexto); a tela diz "merece atenção", nunca "inexequível". Também há literais 10 e 20000 na linha ~123, ~297 e ~348 a revisar. NÃO VERIFICADO: se há jurisprudência do TCU/TCE-RJ para sustentar 50%.

### contador-publico (revisão, não substitui CRC)

- **OQ1 Fundeb parcial: AJUSTAR (texto), hipótese NÃO VERIFICADA.** O mínimo é sobre receita **anual**; no ano em andamento o numerador (despesa paga com profissionais acumulada) e o denominador (receita do Fundeb recebida até o bimestre) crescem em ritmos diferentes (13º, férias e repasses mensais), então >100% pode ocorrer sem erro. Não confirmei o cálculo do indicador no SIOPE nem a competência dos dois valores; a nota deve dizer "pode", nunca "é". Casos no 5544: Itaocara 2026p3 102,2; Pádua 2026p4 100,46; Aperibé 2026p4 97,77; Miracema 2026p3 95,04; Porciúncula 2026p4 97,69. Anos fechados chegam a 99,86 (Italva 2021). Fechado acima de 100% fica `dado_a_conferir`.
- **OQ4 SIOPS 3.1: divergência não é só de Pádua.** 65 pares (via consulta x TABNET, 3.1): 51 iguais (até 0,5 ponto), 6 entre 0,5 e 5, 8 acima de 5. Todos os acima de 0,5 são de 2024 e 2025, as vias coincidem nos anos antigos (hipótese NÃO VERIFICADA: defasagem de versão do dado). Maiores: Miracema 53,40 x 92,61 (2024) e 60,65 x 102,93 (2025); Pádua 50,78 x 73,92 e 75,15 x 102,49; Laje do Muriaé 34,90 x 47,30 e 40,10 x 51,19. Via que vale: manter a consulta por ano (via oficial do município, como já faz o mart no ano fechado). Limiar da nota: **10 pontos percentuais** (parâmetro do portal, não regra legal), que pega Miracema, Pádua e Laje e deixa passar as diferenças de 1 a 6 pontos; valor a confirmar pelo Julio. Todos os casos acima de 100% no TABNET (Pádua 102,49; Miracema 102,93) reforçam a via da consulta.
- **OQ6 Natividade empresa 6: evidência, decisão pendente do Julio.** Em `dim_orgao`, empresa 6 = **NATPREVI** (CNPJ 01709035000167, regime próprio de previdência), a Prefeitura é a empresa 1 (`dim_portais.empresa_padrao = 1`). A receita arrecadada da empresa 6 em `fct_fontes_receita_metricas` é de R$ 16,0 mi (2022) a R$ 26,6 mi (2024); em 2024 só a Prefeitura (R$ 82,2 mi) a supera; o Fundo de Saúde tem R$ 23,7 mi e o de Educação R$ 11,4 mi. `seed_fiorilli_pessoal_empresa.csv` tem a linha `natividade-rj,0,6` (folha da empresa 0 vira empresa 6), mas `fct_pessoal` só tem empresa 1: conferir se o seed está em uso e o que a empresa 0 contém. Opções: (a) separar a NATPREVI da conciliação do Executivo (recomendada, se o Julio confirmar que é o RPPS); (b) manter e explicar; (c) excluir (perde dado). Antes: ver na fonte Fiorilli o que compõe os R$ 26 mi (aportes e rendimentos de RPPS não são receita da Prefeitura). NÃO VERIFICADO: a conciliação citada (folhas de ~R$ 26 mi contra topo de ~R$ 6,7 mi); não reproduzi esse cálculo.
- **OQ7 regra de sanidade por vizinhos: OK com ressalvas.** O mart `fct_pessoal_rgf_metricas` já marca por `receita_destoa_dos_vizinhos` (variação máxima 30%) e `despesa_pessoal_acima_do_plausivel` (acima de 100%), com parâmetros no seed. Série de Miracema: 2024p1 366,11 (marcado), **2024p2 88,51 (consistente)**, 2024p3 122,32 (marcado); a série de 2021-22 ficou entre 44% e 52%, então 88,51 é implausível. Regra: marcar `dado_a_conferir` o período que tem os dois vizinhos marcados pelas regras primárias, com `motivo_dado_a_conferir = 'vizinhos_a_conferir'`, em **uma passada** (usa só as marcas das regras primárias, sem cascata). Bordas: primeiro e último período da série só têm um vizinho (regra não se aplica); série com menos de 3 períodos (não se aplica); vizinhos no mesmo `periodicidade` e sem lacuna de período. Risco de falso positivo: baixo (só dispara com os dois lados marcados), mas um ano real atípico entre dois erros seria marcado a mais; o texto fala "a conferir", nunca "errado". Na série atual 2023p2 (53,7) já está marcada pela receita; 2025p2 é ponta.

### editor-cidadao

Textos propostos (a tela traduz os códigos; o glossário já tem "Dado a conferir", "Homologada", "Registro de preços", "Economia obtida"):

| Onde | Texto |
|------|-------|
| Fundeb parcial, rótulo | "Dados de AAAA (parcial, até o BIMESTRE-ÉSIMO bimestre)" |
| Fundeb parcial, nota | "Este ano ainda não terminou. O percentual compara o que já foi pago aos profissionais com o que o Fundeb já repassou até agora, e pode passar de 100% sem que haja erro. O mínimo de 70% vale para o ano inteiro, por isso ainda não dizemos se foi cumprido." (link do art. 26 da Lei 14.113) |
| SIOPS 3.1, divergência | "Duas consultas ao governo federal deram números diferentes para este ano: X% e Y%. Mostramos o da consulta por ano. Ainda não sabemos o motivo da diferença." |
| Dado a conferir (vizinhos) | "Este número merece conferência: os períodos antes e depois dele também parecem fora do esperado. Mostramos o valor como a Prefeitura o enviou, sem tirar conclusões." |
| Economia obtida zero | "Economia obtida: R$ 0 (0%). O valor final ficou igual ao estimado." |
| Estimado zerado | Campo omitido; se a compra for anulada: "Compra anulada" |
| Órgão ausente | Omitir o campo e o "· PNCP" |

Glossário: acrescentar "Ano em andamento (parcial)" (o rótulo "Dados de AAAA (parcial, jan–nov)" já existe, linha 38) e "Divergência entre consultas (SIOPS)". Sem "irregular", "inexequível" ou "descumpriu".

## Varredura de razões acima de 100% (Parte A, 2026-11-26, banco local)

Marts de SIOPE, SIOPS e pessoal; consulta só de leitura.

- `fct_pessoal_rgf_metricas.percentual_despesa_pessoal`: 20 períodos acima de 100% (Aperibé, Bom Jesus, Itaperuna, Laje do Muriaé, Miracema), todos já marcados `dado_a_conferir` (`receita_destoa_dos_vizinhos` ou `despesa_pessoal_acima_do_plausivel`). Nenhum sem marca.
- `fct_educacao_siope_metricas`: Fundeb acima de 100% só em Itaocara 2026 (102,2) e Pádua 2026 (100,46), ambos parciais, cobertos pela nota do ano em andamento. MDE: nenhum.
- `fct_pessoal_regime_metricas` (folha e profissionais) e SIOPS 3.2: nenhum.
- SIOPS 3.1 (parte da despesa em saúde paga com transferências): Bom Jesus do Itabapoana 2021 (125,20, ano fechado) e Italva 2026 (134,79, parcial). Não marcado: o indicador compara transferências recebidas com a despesa e pode passar de 100% sem erro; a nota de divergência entre consultas já cobre o caso de números diferentes. NÃO VERIFICADO: o contador-publico não confirmou essa leitura; revisar se o Julio quiser tratá-lo como a conferir.

## Pendências explícitas (NÃO VERIFICADO)

- Hipótese de causa do Fundeb >100% (contador): nota usa "pode".
- Causa da divergência SIOPS 2024-2025 (diversas cidades): nota diz que o motivo é desconhecido.
- Texto atual da CF art. 212-A XI e art. 23 da LGPD (jurista).
- Jurisprudência para o limiar de 50% de deságio (jurista).
- Composição da empresa 6 de Natividade e o uso do seed `natividade-rj,0,6` (investigar na fonte; Julio confirma a Prefeitura).
- Limiar de 10 pontos da divergência do SIOPS (Julio).
- Causa do timeout do spec de educação (medir na implementação).

## Code Map

- Fundeb/SIOPE: `packages/db/src/queries/educacao-siope-metrics.ts` (`classificarMinimo`: `parcial` já existe), mart `fct_educacao_siope_metricas`; tela em `apps/web/app/[portalSlug]/educacao/` (Grep na implementação). Seed do mínimo: `seed_constantes_fiscais.csv` linhas 37-38.
- SIOPS: `elt/transform/models/marts/metrics/fct_saude_minimo_constitucional.sql` (linhas 35-40 já guardam as duas vias de 3.1); staging `stg_siops__indicadores` (coluna `via`). Limiar novo em `seed_constantes_fiscais` (`qualidade_dado`).
- Sanidade de pessoal: `elt/transform/models/marts/metrics/fct_pessoal_rgf_metricas.sql` (CTE `com_conferencia`, `motivo_dado_a_conferir`, linhas ~49-78); macro `receita_destoa_dos_vizinhos`; parâmetros em `seed_constantes_fiscais` (linhas 42-44).
- LGPD: `packages/db/src/queries/objeto-dado-pessoal.ts` e `__tests__/objeto-dado-pessoal.spec.ts` (trocar o comentário "REGRA PROVISÓRIA").
- Natividade: `elt/transform/seeds/seed_fiorilli_pessoal_empresa.csv`, `dim_orgao` e `dim_portais.empresa_padrao`; `elt/extract/run.py:220`.
- pytest: `elt/tests/test_fct_coletas_por_fonte.py` e `test_fct_cobertura_secao.py` (fixture `portais` pega os 2 primeiros slugs por ordem alfabética: `aperibe-rj` e `bom-jesus-do-itabapoana-rj`, sem provedor municipal). 8 falhas, 22 passam. Correção: escolher portais por atributo.
- Timeout: `apps/web/app/[portalSlug]/educacao/page.spec.tsx`.
- PNCP: `packages/db/src/queries/compras-pncp.ts` (`situacaoDoValorHomologado`, `economiaDaCompra`, `anomaliaDaCompra`); `apps/web/components/compras-pncp-table.tsx` (`SEM_VALOR` linha 23, órgão linha 41, "· PNCP" linha 235); `apps/web/components/licitacao-detalhe-modal.tsx`.
- Anomalias de desconto: `elt/transform/models/marts/metrics/fct_anomalias_fiscais_metricas.sql` (~l.300-366, literais 10, 50, 20000).

## Tasks & Acceptance

**PR B (qualidade e testes):**
- [ ] Fixture dos dois arquivos de pytest escolhe portais por atributo. Given `make test`, Then os 8 testes passam.
- [ ] Estabilizar `educacao/page.spec.tsx`. Given `pnpm test` em paralelo, When roda 5 vezes, Then sem timeout (preferir mock mais barato a subir o limite).
- [ ] Regra de vizinhos marcados em `fct_pessoal_rgf_metricas`. Given Miracema 2024p2, Then `dado_a_conferir` com `vizinhos_a_conferir`; ponta e série curta não mudam; teste dbt cobre os três casos.
- [ ] Investigar a empresa 6 de Natividade na fonte e registrar a evidência para o Julio.
- [ ] `fct_qualidade_por_cidade` (períodos marcados, séries curtas, fontes ausentes) e página interna sem link no menu.

**PR A (leitura dos indicadores):**
- [ ] Rótulo e nota do Fundeb parcial pelos textos acima. Given período parcial acima de 100%, Then mostra o número, a nota e nenhum veredito.
- [ ] Limiar de divergência do SIOPS 3.1 no seed e nota na tela. Given Pádua 2025, Then via da consulta e nota de divergência.
- [ ] Varredura de SIOPE, SIOPS e pessoal por razões acima de 100% e registro do resultado.
- [ ] LGPD: comentário definitivo, sem mudar a lista.

**PR C (PNCP/licitações):**
- [ ] `sem_economia` no DTO e no cartão; omitir `R$ 0,00`, órgão e "· PNCP" ausentes (`compras-pncp-table.tsx`, `licitacao-detalhe-modal.tsx`).
- [ ] Limiares 10, 50 e 20000 para `seed_constantes_fiscais` como parâmetro do portal; renomear `limite_inexequibilidade_art59`.
- [ ] Tela de compra de cidade sem itens diz "não avaliada: sem itens".

**Verificação (cada PR):** `make test` e `make check` (Python); `pnpm test` e `pnpm typecheck` (TypeScript). Regra 23: outro estado e histórico de 2017 a 2027 continuam corretos. Atualizar `llms.txt` e `llms-full.txt` se a tela mudar.

## Confirmações do Julio (2026-11-25)

- **Limiar do SIOPS 3.1:** nota de divergência entre as duas vias quando a diferença passar de **10 pontos**, como parâmetro do portal no `seed_constantes_fiscais` (não é lei).
- **Natividade:** confirmado que a empresa 6 é a NATPREVI (RPPS) e que a Prefeitura é a empresa 1; a NATPREVI sai da conciliação de pessoal.
- **Risco aceito:** a regra do `objeto` (LGPD) segue sem advogado humano (decisão do Julio de não depender de advogado); falso negativo possível, registrado. Art. 23 da LGPD, CF art. 212-A XI e a jurisprudência do limiar de 50% continuam NÃO VERIFICADOS.
- **Ordem de entrega:** Parte B, depois A, depois C, em PRs separados.
