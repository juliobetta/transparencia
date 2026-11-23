---
title: 'Mais cidades do RJ só com dados federais e estaduais (noroeste fluminense)'
type: 'feature'
created: '2026-11-22'
status: 'planning'
route: 'dispatch'
context:
  - '{project-root}/_bmad-output/planning-artifacts/epics.md'
  - '{project-root}/_bmad-output/implementation-artifacts/epic-28-context.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-1-identidade-do-municipio-tenant-nome-uf-e-brasao-pelo-wikidata.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-9-paginas-das-cidades-sem-provedor-municipal.md'
  - '{project-root}/_bmad-output/implementation-artifacts/spec-28-10-divida-e-demais-limites-da-lrf-rgf.md'
  - '{project-root}/DESIGN.md'
  - '{project-root}/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** o caminho "cidade sem portal municipal" foi provado em uma cidade (piloto) e em duas cidades com portal municipal. Não sabemos se a extração federal/estadual (Siconfi RREO/RGF/MSC, SIOPS, SIOPE, CNES, ObrasGov, emendas CGU/Transferegov, TCE-RJ, farmácia) e as páginas `semProvedorMunicipal` aguentam cidades de perfis diferentes, nem quanto custa cadastrar cada uma. A regra de sanidade da RCL (30% de variação, calibrada com 3 cidades) nunca foi testada fora da amostra.

**Approach:** cadastrar os demais municípios do noroeste fluminense (lista oficial do IBGE, a confirmar pelo Julio) pelo fluxo da 28.1, sem código por cidade; rodar localmente todas as fontes que a Epic 28 já extrai por `cod_ibge`; produzir um **relatório de viabilidade** (o que carrega, o que não, defasagem, tempo de rodada, volume); validar a UI com cidades de perfis diferentes escolhidos **pelo dado**, não pelo nome; reconferir a regra de sanidade da RCL. Toda correção é genérica. Nenhuma carga em produção.

## Boundaries & Constraints

**Always:** Regras 9, 10, 12, 19, 23 (sem literal de município, UF ou ano; a lista de cidades é argumento de execução ou dado de cadastro, nunca constante de código), 25, 27. Todo `join` e `group by` com `portal_slug`. Textos de tela passam por editor-cidadao; layout pela Sally; leitura contábil por contador-publico; norma por jurista-fiscal. Nomes e códigos pelas Regras 9 e 10. Identificadores novos em inglês.

**Never:** alterar `itaperuna-rj`, `porciuncula_prefeitura` e `natividade_prefeitura` (slug, yml, seed, brasão); `if`/mapa por município; ajustar o seed de qualidade para "fazer passar" a cidade nova; rodar extração, carga ou dbt fora do banco local (Regra 15; a rodada é do Julio); push; commit (o orquestrador commita); bloquear a entrega por passo manual que não for automatizável.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Cidade nova, fonte completa | cod_ibge da lista confirmada | tenant `nome-uf`, brasão, todas as seções com dado | N/A |
| Cidade já cadastrada com slug antigo | cod_ibge de Porciúncula ou Natividade | `register_municipio` recusa (conflito de slug) e a lista pula, sem erro fatal | log "já cadastrado como `<slug>`" |
| Cidade já cadastrada em `nome-uf` | Itaperuna | nada regravado | idempotente (28.1) |
| Fonte vazia para a cidade | ex.: farmácia sem estoque na base | seção mostra a lacuna (28.2/28.9); entra no relatório como "sem dado", nunca como erro | N/A |
| Cidade com RGF semestral | município que publica por semestre | série S convive com Q; sem "atraso" na tela (texto da 28.10 `f`) | N/A |
| Cidade sem RGF no período | API vazia | pessoal e dívida somem sem "dentro do limite" | N/A |
| RCL volátil em cidade pequena | variação > 30% dos dois vizinhos | `dado_a_conferir` pela regra existente; **vira achado no relatório**, não ajuste do seed | classificar: erro da fonte ou falso positivo |
| Nome do ente diferente no TCE-RJ | nome com hífen/acento | extrator usa `cidade_clean` derivado do cadastro (hífen preservado) | relatório lista a cidade sem contratos e a causa |
| Fonte lenta ou com limite de taxa | rodada longa | extratores já têm intervalo mínimo e retry; rodada por cidade e por fonte, retomável | falha de uma cidade não derruba as outras |

</frozen-after-approval>

## Lista de cidades (fonte: API de localidades do IBGE, consultada em 2026-11-22)

Mesorregião **Noroeste Fluminense** (id `3301`), 13 municípios em 2 microrregiões. População: Censo 2022 (SIDRA tabela 4714, variável 93). A conferência é só leitura; nada foi gravado.

| cod_ibge | Município | Microrregião | População 2022 | Slug esperado (regra da 28.1) | Estado hoje |
|---|---|---|---|---|---|
| 3300159 | Aperibé | Santo Antônio de Pádua | 11.034 | `aperibe-rj` | novo |
| 3300605 | Bom Jesus do Itabapoana | Itaperuna | 35.173 | `bom-jesus-do-itabapoana-rj` | novo |
| 3300902 | Cambuci | Santo Antônio de Pádua | 14.616 | `cambuci-rj` | novo |
| 3302056 | Italva | Itaperuna | 14.073 | `italva-rj` | novo |
| 3302106 | Itaocara | Santo Antônio de Pádua | 22.919 | `itaocara-rj` | novo |
| 3302205 | Itaperuna | Itaperuna | 101.041 | `itaperuna-rj` | **já existe, não reescrever** |
| 3302304 | Laje do Muriaé | Itaperuna | 7.336 | `laje-do-muriae-rj` | novo |
| 3303005 | Miracema | Santo Antônio de Pádua | 26.881 | `miracema-rj` | novo |
| 3303104 | Natividade | Itaperuna | 15.074 | (`natividade_prefeitura` até a 28.11) | **já existe, não reescrever** |
| 3304102 | Porciúncula | Itaperuna | 17.288 | (`porciuncula_prefeitura` até a 28.11) | **já existe, não reescrever** |
| 3304706 | Santo Antônio de Pádua | Santo Antônio de Pádua | 41.325 | `santo-antonio-de-padua-rj` | novo |
| 3305133 | São José de Ubá | Santo Antônio de Pádua | 7.070 | `sao-jose-de-uba-rj` | novo |
| 3306156 | Varre-Sai | Itaperuna | 10.207 | `varre-sai-rj` | novo |

**Escopo: 10 cidades novas.** Observações:
- 12 de 13 têm menos de 50 mil habitantes (só Itaperuna passa). Pelo art. 63 da LRF (parecer da 28.10) podem optar por RGF semestral; o extrator já consulta Q e S e usa o que a API devolve.
- Os slugs acima são previsão a partir da função `build_slug`; a confirmação é a saída do `--dry-run`.
- A lista **não** entra no código: o fluxo recebe `--mesorregiao <id>` (resolvido na API do IBGE em tempo de execução) ou uma lista de `--cod-ibge` por argumento. Ver OQ 1 e 2.
- Verificado (só leitura): os 10 nomes derivados do cadastro (`cidade_clean`, ex.: `VARRE-SAI`, `LAJE DO MURIAE`, `SAO JOSE DE UBA`) respondem no `contratos_municipio` do TCE-RJ. Sem hífen (`VARRE SAI`) volta vazio, então o hífen preservado pela 28.1 é necessário.

## Estado verificado no banco local (2026-11-22, só leitura)

| Fonte | Hoje | Leitura para dimensionar |
|---|---|---|
| `raw_siconfi.siconfi_rgf` | 3 cidades: 2.483 a 4.312 linhas por cidade | 10 cidades: ~25 a 45 mil linhas |
| `raw_siconfi.siconfi_msc_patrimonial` | 4 códigos IBGE: 11.577 a 14.128 linhas por cidade | maior tabela federal; 10 cidades: ~120 a 140 mil linhas |
| `raw_tcerj.contratos` | só Itaperuna: 1.950 linhas | cidades pequenas tendem a menos |
| `raw_farmacia_sus.estoque_medicamentos` | Porciúncula e Natividade (12 a 15 mil); Itaperuna sem estoque | o mesmo padrão deve repetir: algumas cidades sem estoque |
| ObrasGov, emendas, SIOPS | centenas de linhas | desprezível |

Volume total novo: da ordem de 250 mil linhas de raw (estimativa por extrapolação de 3 cidades, **não medida**). Não preocupa o tamanho do banco; o gargalo é o tempo de chamada às APIs (OQ 6).
- Achado a verificar: `siconfi_msc_patrimonial` tem um código IBGE (`3303401`) fora da lista das 3 cidades cadastradas. Provável resíduo de teste; conferir na rodada se existe carga órfã (não apagar sem avisar).

## Passos manuais por cidade (inventário e proposta mínima)

| Passo | Hoje | Proposta (mínimo viável) | Bloqueia a entrega? |
|---|---|---|---|
| Cadastro (yml + linha de `seed_portais` + brasão) | `registrar_municipio.py --cod-ibge N`, uma cidade por vez; sem brasão vira selo neutro (RJ: 92 de 92 têm brasão no Wikidata) | aceitar `--mesorregiao <id>` e/ou vários `--cod-ibge`, pulando conflitos de slug; relatório de resumo | não |
| Entidade no TCE-RJ | automática: `cidade_clean` vem do cadastro (conferido nas 10) | nada; teste de contrato que o nome derivado traz dados | não |
| Unidade gestora → área (`seed_unidade_gestora_area`) | seed **global** com 2 padrões (`FUNDO MUN SAUDE%`, `FUNDO MUN EDUCACAO%`), usado só em `fct_tcerj_licitacoes`; contrato sem padrão fica de fora (decisão b da Mary) | **não** criar linha por cidade (Regra 23). Medir, por cidade, quantos contratos/licitações caem em área e quantos ficam de fora; se um padrão novo for genérico (ex.: "SECRETARIA MUNICIPAL DE SAUDE"), entra no seed global | não; achado vira OQ 5 |
| Cobertura por seção | seed global `seed_cobertura_secoes` já vale para todos (`aplica_a`) | nada por cidade; conferir que a tela da cidade nova mostra "cobre / não cobre" correto | não |
| `highlights_json`, previdência, plano de saúde | linha de seed nasce com `[]` e `false` (como Itaperuna) | nada; sem portal municipal não há RPPS no portal | não |
| Rodada de extração | um alvo `make` por fonte; sem alvo que faça todas as fontes de um tenant sem provedor | script/alvo único que percorre os tenants **sem `provider`** (ou os informados) e roda extract + load das fontes nacionais, retomável por cidade e fonte | não; sem isso o Julio roda à mão |
| dbt | roda para todos os tenants | `dbt run`/`test` completos no banco local; volume baixo | não |
| Páginas (sitemap, home, OpenGraph, `/api`) | listam pelos portais cadastrados (`getAllPortais`) | conferir que as 10 aparecem sem lista fixa (Regra 23) | não |
| `llms.txt` / `llms-full.txt` (Regra 12) | a confirmar se refletem cidades novas | conferir na implementação | não |

## Code Map (a confirmar na implementação; leitura cirúrgica já feita)

- `elt/scripts/registrar_municipio.py` -- cadastro idempotente; recusa `cod_ibge` já cadastrado com outro slug (é o que protege as duas cidades antigas).
- `elt/extract/run.py` -- portal sem `provider` roda só fontes nacionais; TCE-RJ só para portal sem provedor e UF servida; emendas por `cod_ibge`.
- `elt/extract/siconfi_rgf.py` -- consulta Q (3 períodos) e S (2 períodos) e usa o que a API devolve.
- `Makefile` -- `elt/farmacia-sus` já percorre `elt/portals/*.yml`; as demais fontes são por `PORTAL`.
- `elt/transform/seeds/seed_cobertura_secoes.csv`, `seed_unidade_gestora_area.csv`, `seed_constantes_fiscais.csv` (`qualidade_dado.variacao_maxima_receita_vizinhos_percentual` = 30) -- seeds globais.
- `elt/transform/models/marts/metrics/fct_divida_rgf_metricas.sql` e `fct_pessoal_rgf_metricas.sql` -- macro `receita_destoa_dos_vizinhos` e `qualidade_dado`.
- `apps/web/app/[portalSlug]/loader.ts`, `view-model.tsx`, `radar/`, `packages/db/src/queries/metadata.ts` -- ramo `semProvedorMunicipal`.

## Plano de implementação (depois das decisões)

1. **Cadastro em lote:** `registrar_municipio.py` aceita `--mesorregiao` ou lista de `--cod-ibge`; `--dry-run` imprime tabela (slug, nome, população, brasão sim/não, pulado por conflito). Testes: lote com conflito, repetição, API do IBGE mockada. Julio confirma a tabela antes de gravar.
2. **Runbook e alvo de rodada:** alvo `make` (ou script) que, para cada tenant sem provedor, roda as fontes nacionais da 28.3 a 28.6 e a LRF e registra início, fim, linhas e falhas por cidade e fonte (insumo do relatório). Banco local apenas.
3. **Rodada local pelo Julio** (Regra 15): extract + load das 10 cidades, `dbt seed`, `dbt run`, `dbt test`.
4. **Relatório de viabilidade** em `_bmad-output/implementation-artifacts/viabilidade-28-7-noroeste-fluminense.md`: por cidade × fonte (SIOPS, SIOPE, CNES, Siconfi RREO/RGF/MSC, obras, emendas CGU/Transferegov, farmácia, TCE-RJ): linhas, anos cobertos, defasagem, "sem dado" vs "erro"; tempo por fonte; volume do raw; periodicidade do RGF; contagem de contratos sem área (unidade gestora).
5. **Validação da UI** com cidades escolhidas **pelo relatório** (critérios abaixo): home, `/saude`, `/educacao`, `/pessoal`, `/licitacoes`, `/emendas`, radar e sidebar. Defeito de layout ou texto que presuma dado presente vira correção genérica com teste (fixtures sintéticas, sem nome de cidade).
6. **Reconferência da RCL** (seção abaixo) e anexo ao relatório.
7. `CHANGELOG.md`, `llms.txt` se aplicável; `make test`, `make check`, `make test/ts`, `pnpm typecheck`.

### Critérios de perfil para a validação da UI (escolhidos pelo dado, depois da rodada)

Cobrir pelo menos uma cidade em cada eixo: com e sem estoque de farmácia na base federal; com muitas e com poucas (ou zero) emendas e obras; RGF trimestral (Q) e semestral (S); com e sem Anexo 02 (dívida) no período; população abaixo de 10 mil; contratos do TCE com e sem unidade gestora reconhecida; série curta de RCL (poucos períodos). Se nenhuma cidade da lista cobrir um eixo, registrar a lacuna na validação em vez de inventar fixture com nome.

## Reconferência da regra de sanidade da RCL

Regra atual (28.10): `dado_a_conferir` quando a RCL ajustada foge de **mais de 30%** dos **dois** vizinhos da mesma série (`portal_slug` + periodicidade), parâmetro em `seed_constantes_fiscais` (`qualidade_dado`); calibrada com 3 cidades (3 períodos errados e nenhum falso positivo). Procedimento:

1. Depois da rodada, listar por cidade e periodicidade a série de RCL e os períodos marcados pela macro, **sem alterar o seed**.
2. Classificar cada marcado: (a) erro de lançamento na fonte (comparar com o relatório oficial no Siconfi), (b) variação real (ex.: receita extraordinária, emancipação de fonte), (c) indeterminado.
3. Registrar também o que a regra **não** marca mas parece suspeito (limitações aceitas na 28.10: dois períodos seguidos com o mesmo erro, série de um período só, ponta de série).
4. Pontos novos a olhar: (i) cidade que troca de Q para S ao longo dos anos parte a série em duas (poucos vizinhos); (ii) cidades pequenas com RCL baixa e volátil tendem a falso positivo; (iii) pontas de série têm um só vizinho.
5. **Falso positivo vira achado** (tabela no relatório e Open Question), nunca ajuste automático do 30%. Se o Julio e o contador-publico decidirem mudar o valor, é uma linha do seed com nova calibração documentada; a decisão não é desta story.

## Ordem com as Stories 28.10 e 28.11

- **28.10 já está concluída** (merge em `feature/epic28`): a rodada da 28.7 já exercita dívida, pessoal e a regra de sanidade com as 10 cidades.
- **28.11 (migração de slug de Porciúncula e Natividade): recomendação é fazer DEPOIS da 28.7** (OQ 3). Motivos: a 28.7 só adiciona tenants novos e não toca nos dois antigos (conjuntos disjuntos, sem conflito); a 28.11 é a mudança mais arriscada (todas as tabelas raw, marts, seeds, fixtures e redirect 301) e fica melhor com o relatório da 28.7 em mãos, que pode revelar tabelas ou fontes que também precisam de migração; fazer a 28.11 primeiro só serviria para que as 13 cidades já nascessem no padrão final, o que a 28.7 já garante para as 10 novas.

## Checklist multi-tenant (Regra 23)

Se o portal for de outro estado (MG, SP) e o histórico começar em 2017 ou terminar em 2027: o cadastro vem do IBGE por código; TCE-RJ só roda onde `serves_uf` permite e a lacuna aparece como "sem fonte estadual" nas demais UFs; nenhum rótulo, ano ou cidade fixo em componentes, seeds globais ou testes (fixtures sintéticas). A lista do noroeste fluminense vive só neste spec e na linha de comando do Julio.

## Open Questions (decisões para a Mary e o Julio)

1. **Lista de cidades.** Confirmar as **10 novas** da tabela (mesorregião Noroeste Fluminense do IBGE, 13 municípios menos Itaperuna, Porciúncula e Natividade). Alguma fica de fora (ex.: Itaperuna pelo porte aparece só como referência) ou entra alguma vizinha fora da mesorregião?
2. **Como a lista chega ao fluxo sem virar literal:** `--mesorregiao 3301` resolvido na API do IBGE (recomendado, é argumento de execução) ou lista de `--cod-ibge` no runbook? Em qualquer caso, o código não carrega a lista.
3. **Ordem:** 28.7 antes da 28.11 (recomendado) ou a 28.11 primeiro, para as 13 cidades já ficarem no padrão final?
4. **Relatório de viabilidade:** aceito como entregável (arquivo em `implementation-artifacts/`) mais anexo da RCL, ou o Julio quer o resultado também numa seção do portal (ex.: "Municípios Integrados")? Recomendação: só arquivo.
5. **Contratos do TCE sem unidade gestora reconhecida:** manter a decisão b (ficam fora de "quem recebe o dinheiro") e apenas **medir** por cidade, ou ampliar o seed global de áreas com padrões genéricos de secretaria se a medição mostrar perda grande? A decisão depende dos números da rodada; fixar um corte (ex.: mais de X% dos contratos fora) com a Mary.
6. **Rodada e tempo:** aceitar uma rodada única do Julio com as 10 cidades (estimativa de **dezenas de minutos por fonte**, extrapolada do intervalo mínimo de 0,5 a 1 s por chamada dos extratores; **não medida**) ou prefere por lotes (ex.: 3 cidades de perfis diferentes primeiro, depois as demais)? Lotes reduzem o custo de achar um defeito genérico cedo.
7. **Falsos positivos da RCL:** se a regra marcar períodos legítimos em cidades pequenas, o critério para reabrir o 30% é "mais de N falsos positivos por cidade" ou decisão caso a caso do Julio com o contador-publico? A story só registra.
8. **Farmácia:** para cidade sem estoque na base federal a página já explica (28.9). Aceito que na 28.7 isso seja só validado, sem pesquisar sistema próprio de cada prefeitura (isso é da epic futura do Cidade360/outros portais)?
9. **Passos manuais:** aceita o alvo/script único de rodada por tenant sem provedor como o "mínimo automatizável", mantendo só a confirmação do `--dry-run` e a rodada como passos humanos?
10. **Brasão:** cidade sem brasão no Wikidata usa o selo neutro e segue (como na 28.1), sem passo manual de busca. Confirmar que não precisa de curadoria.

## Depende de revisão de especialistas

| Revisor | O que revisar | Quando |
|---|---|---|
| **jurista-fiscal** | Se a população usada para a opção semestral (art. 63 LRF) é a estimativa anual do IBGE ou o Censo; texto "publica a cada seis meses" para cidade <50 mil sem afirmar obrigatoriedade; validade do tratamento de cidades que voltam ao prazo quadrimestral (art. 63 §2º) | antes da validação da UI |
| **contador-publico** | Classificação dos períodos marcados pela regra de RCL (erro da fonte × variação real); leitura das colunas Q e S; resíduos de carga (código IBGE órfão no MSC); se zero em RGF de cidade pequena é "sem movimento" ou ausência | depois da rodada |
| **editor-cidadao** | Textos que a validação da UI revelar como "presumem dado presente" (por cidade sem emendas, sem obras, sem farmácia, RGF semestral); qualquer texto novo do relatório que o cidadão leia | durante a validação |
| **Sally (bmad-agent-ux-designer)** | Buracos de layout nas páginas da 28.9 e da home com perfis extremos (sem emendas, sem obras, série curta, nome longo como "Bom Jesus do Itabapoana", 10 cidades na lista da home/sidebar); estado "Municípios Integrados" com 13 itens | durante a validação |
| **Mary** | Decisões das Open Questions 1, 3 a 6 e 8 | antes de implementar |

## Riscos e limitações conhecidas

- **Natividade é semestral (RGF)** e outras cidades pequenas podem ser; a série Q/S misturada reduz vizinhos para a regra de sanidade.
- **População < 50 mil pode implicar relatório semestral** (art. 63); a tela não pode tratar semestre como atraso.
- Tempo de rodada e limites de taxa das APIs **não medidos**; estimativas são por extrapolação.
- Tamanho do raw: ~250 mil linhas estimadas; aceitável, sem partição.
- Sem validação jurídica/contábil humana: risco aceito conforme a orientação do projeto (usar os skills e registrar).
- Rodada fora do banco local é proibida (Regra 15); produção só com autorização explícita do Julio, em story/decisão posterior.

## Decisões do Julio (2026-11-22, seguindo as recomendações da Mary)

1. Lista: as 10 cidades novas da mesorregião Noroeste Fluminense (IBGE 3301), conforme a tabela; nenhuma vizinha fora da mesorregião.
2. A lista chega ao fluxo por `--mesorregiao 3301` (API do IBGE), com `--dry-run` e a tabela que o Julio confirma antes de gravar; o código não carrega a lista.
3. Ordem: 28.7 antes da 28.11.
4. Relatório de viabilidade só em arquivo (`implementation-artifacts/`), mais o anexo da RCL; nada novo no portal.
5. Contratos do TCE sem unidade gestora: só medir por cidade; corte de 30% de contratos fora de área por cidade. Acima do corte vira Open Question; só padrões genéricos entram no seed global, nunca linha por cidade.
6. Rodada em lotes: 3 cidades de perfis diferentes primeiro (com e sem farmácia, RGF Q e S), depois as outras 7; o tempo por fonte é medido no primeiro lote.
7. Falso positivo da RCL: análise caso a caso com o contador-publico; reabrir o 30% só se duas ou mais cidades tiverem período legítimo marcado como a conferir.
8. Farmácia: só validar a lacuna, sem pesquisar sistema de cada prefeitura.
9. Alvo/script único de rodada por tenant sem provedor aceito como o mínimo automatizável; humanos: `--dry-run` e a rodada.
10. Cidade sem brasão no Wikidata usa o selo neutro, sem curadoria.

### Achado do cod_ibge 3303401 (verificado em 2026-11-22, só leitura)
`raw_siconfi.siconfi_msc_patrimonial` tem 12.311 linhas do código 3303401 com o slug `natividade_prefeitura` (extraídas em 2026-10-10), além das 11.577 do código certo (3303104). O 3303401 provavelmente não é de Natividade (NÃO VERIFICADO: conferir o município na API do IBGE). **Não contamina os marts**: `fct_saldo_caixa_siconfi` e `fct_previdencia_patrimonio_historico_metricas` ligam o raw ao cadastro por `cod_ibge` (`p.cod_ibge = s.cod_ibge`), e o mart de caixa de Natividade só traz 3303104. Resíduo de carga antiga; a limpeza no banco local fica a critério do Julio e só depois da rodada. Na implementação: um teste/verificação que acuse `cod_ibge` do raw fora do cadastro do slug, e conferir se a produção tem o mesmo resíduo apenas com autorização do Julio (Regra 15).

## Segunda regra de sanidade e itens abertos (2026-11-23)

**Regra nova, independente dos vizinhos.** A regra de sanidade da RCL (>30% dos dois vizinhos) não pega erro que dura vários períodos seguidos (conferência do contador-publico em 13 cidades). Foi acrescentada uma segunda regra: despesa com pessoal acima do teto de plausibilidade da receita (`percentual_pessoal_maximo_plausivel` no seed `qualidade_dado`, valor 100, parâmetro metodológico do portal, sem base legal) vira `dado_a_conferir` com o motivo `despesa_pessoal_acima_do_plausivel`, no pessoal e na dívida (cada demonstrativo pela própria receita, cruzando por `portal_slug`, ano, periodicidade e período). Detalhes, períodos marcados e a limitação anterior agora coberta em parte: relatório de viabilidade, seção 8.5.

**Risco aceito:** o gasto de 88,5% de `miracema-rj` em 2024p2 continua não marcado, porque um teto de 100% não o pega. Baixar o teto marcaria períodos legítimos.

**Para a Story 28.12:**
- SIOPS 3.1 de `santo-antonio-de-padua-rj`: as duas vias divergem 23 e 27 pontos (2024 e 2025); guardar as duas vias no mart para comparar. Causa não verificada.
- Fallbacks de tenant da Regra 23 que a 28.7 encontrou e não corrigiu: `porciuncula_prefeitura` em `sidebar-wrapper.tsx`, `newsletter-modal.tsx`, `extraction-notification-banner.tsx`, `bin/publish-social.ts`, `bin/dispatch-digest.ts`, `bin/dispatch-push.ts`, `[portalSlug]/previdencia/loader.ts` e `lib/x-bot.ts`.
