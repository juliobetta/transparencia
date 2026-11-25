# Migração de slug de portal (`nome_prefeitura` para `nome-uf`)

Guia da Story 28.11: Porciúncula e Natividade passam de `porciuncula_prefeitura` e `natividade_prefeitura` para `porciuncula-rj` e `natividade-rj`. A ferramenta é genérica (`elt/scripts/migrar_slug_portal.py`) e guiada pelo cadastro; nenhum slug de cidade fica no código.

**Parte A (código, dbt, testes, banco local 5544) está feita. A Parte B (produção) é só este roteiro: o Julio é o responsável e nada dela roda em nome de agente (Regra 15).**

## 1. Como a ferramenta funciona

- Mapa `de -> para`: `--from-portais` (cada apelido de `slugs_legados` dos yml que ainda tem linhas no banco vira `de`; o `slug` do yml vira `para`), `--map arquivo.csv|json` ou `--from-snapshot foto.json` (usa o mapa gravado na foto).
- Descobre por `information_schema` toda tabela base com a coluna `portal_slug`; tira a foto por tabela (linhas e soma exata de cada coluna numérica); atualiza **uma transação por schema** e, dentro dela, confere que o slug antigo zerou e que o novo tem a mesma foto. Qualquer diferença desfaz o schema.
- Aborta antes de escrever se o slug novo já tem linhas. Reexecutar depois de migrado é no-op.
- Ficam fora: schemas `raw_<slug>` legados (arquivados e removidos à parte) e o schema local `paridade`. `--exclude-schema` tira outros.
- `--dry-run` não escreve e lista colunas de texto que citam o slug antigo (chaves e ids escritos à mão). **Só relata, nunca corrige.**
- `--allow-remote` é a trava para banco que não é localhost; use só na janela de produção.

```
export DATABASE_URL=postgresql://postgres:postgres@localhost:5544/postgres PYTHONPATH=.
M="uv run --project elt python elt/scripts/migrar_slug_portal.py"
$M --from-portais --dry-run                          # contagem por schema + menções em texto
$M --from-portais --snapshot-out foto.json           # migra e grava mapa + foto
$M --from-snapshot foto.json --verify                # estado atual igual à foto? (migrado ou original)
$M --from-snapshot foto.json --reverse               # volta ao slug antigo (mesma paridade)
```

## 2. Resultado no banco local (2026-11-25)

Backup antes: `make db/backup` (raw) e `pg_dump -n public -n analytics`. Ida e volta feita: migrou, `--verify` migrado, `--reverse`, `--verify` original (igual à foto), migrou de novo, `--verify` migrado, reexecução no-op.

| Schema | Natividade (tabelas / linhas) | Porciúncula (tabelas / linhas) |
|---|---|---|
| analytics | 89 / 131.499 | 90 / 202.875 |
| public | 0 | 3 / 6 |
| raw_fiorilli | 20 / 196.179 | 20 / 312.874 |
| raw_siconfi | 2 / 26.371 | 2 / 18.265 |
| raw_farmacia_sus | 3 / 14.638 | 3 / 12.310 |
| raw_obrasgov | 4 / 275 | 5 / 340 |
| raw_saude_rede | 5 / 72 | 5 / 55 |
| raw_coletas, raw_inep_censo, raw_siope, raw_siops | 24, 5, 36, 48 | 27, 5, 36, 48 |
| **Tabelas com paridade** | **127** | **132** |

Os totais acima valem como ordem de grandeza: em produção os números são outros e saem do `--dry-run`.

**Registrado, não corrigido:**

- `raw_siconfi.siconfi_msc_patrimonial`: 12.311 linhas com `cod_ibge` 3303401 e slug de Natividade (decisão do Julio: só registrar). Migraram junto, mesma contagem.
- `public.feedback_reports.rota_pagina` guarda o caminho com o slug antigo (`/porciuncula_prefeitura/...`): é histórico do que o cidadão viu; o 308 cobre quem abrir esse caminho. Não migrado.
- Tabelas de seed antigas no `analytics` (`seed_*_prefeitura_orgaos` e `seed_*_prefeitura_siconfi_orgaos`) ficam órfãs depois do `dbt seed` (os seeds novos se chamam `seed_porciuncula_rj_*` e `seed_natividade_rj_*`): remover na limpeza da Parte C.
- Cookie `preferred_portal` com o slug antigo cai na landing uma vez; `push_prompt_dismissed_at_<slug>` reaparece uma vez (aceito).
- R2 (`raw_runs/<slug>`): manter o prefixo antigo como arquivo morto; pastas locais `data/raw*/<slug>` renomear só no local. Copiar e remover no R2 só com autorização posterior.

## 3. Parte B: produção (roteiro, não executar sem autorização)

**Ordem (banco primeiro, site em seguida, mesma janela):** o site novo redireciona o slug antigo para `porciuncula-rj`; com o banco antigo isso daria 404. Por isso:

1. [ ] Autorização escrita do Julio para a janela e, separadamente, para a remoção dos schemas legados.
2. [ ] Aviso de manutenção; pausar cargas, cron e workflows de ingestão.
3. [ ] **Backup:** `make db/backup` (apenas `raw*`) **mais** `pg_dump` de `public` e `analytics`:
   `pg_dump -Fc -n public -n analytics "$DATABASE_URL" > public-analytics-$(date +%Y%m%d-%H%M%S).dump`. Conferir o tamanho e restaurar uma amostra num banco descartável.
4. [ ] **Contagens antes (somente leitura)**, anotar: por `portal_slug` em `public.newsletter_subscribers`, `push_subscriptions`, `feedback_reports`; linhas por slug em `raw_fiorilli`, `raw_siconfi` (inclusive as 12.311 de IBGE 3303401), `raw_coletas` e demais raw; totais de contador (despesa, receita, RCL, previdência) de 2021 em diante; `fct_pncp_compras`.
5. [ ] `--dry-run` contra produção (somente leitura): `$M --from-portais --dry-run --allow-remote --exclude-schema analytics`. Achado novo na varredura de texto vira pergunta, não segue.
6. [ ] **Migração por UPDATE nas tabelas raw e em `public`** (o `analytics` é reconstruído pelo dbt, sem UPDATE manual):
   `$M --from-portais --allow-remote --exclude-schema analytics --snapshot-out foto-prod.json`. Guardar `foto-prod.json` (mapa e foto) fora do repositório.
7. [ ] `dbt seed` e `dbt run` (o `analytics` nasce com os slugs novos) e `dbt test`.
8. [ ] **Contagens depois = antes** (novo slug = antigo antes), em todas as tabelas e nas três de `public`, por município: `$M --from-snapshot foto-prod.json --verify --allow-remote --exclude-schema analytics` deve imprimir `migrado`.
9. [ ] Deploy do site (merge) e `revalidate` do cache (`make cache/revalidate PORTAL=<novo>` ou o workflow; o layout tem cache de 24 h).
10. [ ] **Fumaça:** `/porciuncula_prefeitura/receitas?modal=x&ano=2025` responde 308 para `/porciuncula-rj/receitas?modal=x&ano=2025` e depois 200; `/api/natividade_prefeitura/export?...` e a imagem OG antiga idem; `llms.txt`; newsletter (inscrição e cancelamento); push (inscrição e cancelamento); seletor de cidade. Monitorar 404 do slug antigo por 48 h.
11. [ ] Só depois e com confirmação: arquivar (`pg_dump -n raw_porciuncula_prefeitura -n raw_natividade_prefeitura`) e remover os dois schemas legados e as tabelas de seed antigas do `analytics`.

Entre os passos 6 e 9 o slug antigo responde 404 por poucos minutos (aviso de manutenção). Alternativa de zero indisponibilidade (`dim_portais` com os dois slugs durante a janela) custa código novo e não foi feita.

**Rollback:**

- *Só o banco migrado (site antigo ainda no ar):* `$M --from-snapshot foto-prod.json --reverse --allow-remote --exclude-schema analytics`, `dbt seed` e `dbt run` com o yml antigo (ou restaurar o `analytics` do dump), e `--verify` deve imprimir `original`.
- *Depois do deploy:* o rollback do banco acima **e** `git revert` do merge com redeploy e `revalidate`. O 308 já em cache de navegador aponta ao slug novo: é o pior caso. Não abra a janela sem a volta testada (feita no local).
- *Contagem diferente:* não seguir; restaurar do dump (`raw*`, `public`, `analytics`) e reabrir.
- `public.*` é o único dado que não se recarrega: o `--reverse` ou o dump extra são o seguro.

## 4. Parte C: depois da migração

Fim do período de monitoramento; remoção dos schemas legados e das seeds órfãs (se não feita no passo 11); decisão do R2 (copiar e remover só com autorização); recarga completa do PNCP por cidade para preencher o cabeçalho das compras antigas (`docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md`, §9.1).
