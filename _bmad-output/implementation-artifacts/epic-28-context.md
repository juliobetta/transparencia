# Epic 28 Context: Cidade com Dados Federais e Estaduais: Piloto de Itaperuna

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Abrir o portal para uma cidade nova sem esperar o código do portal municipal: o piloto nasce só com fontes federais e estaduais (SIOPS, SIOPE, CNES, Siconfi, obras, emendas, farmácia, TCE-RJ) e a tela diz com honestidade o que cobre e o que não cobre. Se o piloto provar o caminho, amplia-se por região e depois por estado.

## Stories

- Story 28.1: Identidade do município (tenant `nome-uf` e brasão pelo Wikidata)
- Story 28.2: Nível de cobertura por seção (camada de dados)
- Story 28.3: Fontes federais para o piloto
- Story 28.4: Contratos e licitações do TCE-RJ
- Story 28.5: Emendas federais para o piloto
- Story 28.6 (a, b, c): Tela de cidade só com dados federais e estaduais; contratos e licitações do TCE; emendas federais
- Story 28.7 (opcional): Carga do portal Cidade360
- Story 28.8: Ajustes da revisão da epic (padrão visual das cidades com dados, emendas na home, saúde/educação sem portal municipal)

## Requirements & Constraints

- Piloto: município de código IBGE 3302205; "Itaperuna" não entra no código (nenhum literal de município, UF ou ano).
- Tenant novo com slug `nome-uf`, derivado do nome e UF do cadastro de municípios; sem tenant sintético por código IBGE. Portal sem provedor municipal é válido.
- Slugs antigos (`porciuncula_prefeitura`, `natividade_prefeitura`) não mudam no piloto; migração com redirect 301 é story futura.
- Cargas e dbt só no banco local do Docker; nunca produção.
- Cobertura é calculada em `@transparencia/db`; a UI só renderiza. Textos partem da pergunta do cidadão; dado derivado diz que é derivado.
- Não citar obrigatoriedade nem "descumpre" sobre a farmácia.

## Technical Decisions

- Fontes novas nascem em `raw_<fonte>` com `portal_slug` (ou código IBGE em fontes nacionais) na chave (Epic 26).
- Brasão: Wikidata via SPARQL público (P1585 código IBGE, P94 imagem), baixado e guardado no armazenamento próprio, com página do arquivo no Commons registrada; selo neutro por UF se não houver. Usar User-Agent de navegador.
- Códigos em lowercase snake_case, nomes de métricas explícitos, camelCase em TypeScript.
- API de farmácia usa código IBGE de 6 dígitos.

## Cross-Story Dependencies

- 28.3 depende de 28.1; 28.3 a 28.5 alimentam a 28.2, que a 28.6 consome.
