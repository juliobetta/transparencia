# Migração de slug de portal (`nome_prefeitura` para `nome-uf`)

Guia da Story 28.11: Porciúncula e Natividade passam de `porciuncula_prefeitura` e `natividade_prefeitura` para `porciuncula-rj` e `natividade-rj`. A ferramenta é genérica (`elt/scripts/migrar_slug_portal.py`) e guiada pelo cadastro; nenhum slug de cidade fica no código.

**Parte A (código, dbt, testes, banco local 5544) está feita. A Parte B (produção) é só este roteiro: o Julio é o responsável e nada dela roda em nome de agente (Regra 15).**

## 1. Como a ferramenta funciona

- Mapa `de -> para`: `--from-portais` (cada apelido de `slugs_legados` dos yml que ainda tem linhas no banco vira `de`; o `slug` do yml vira `para`), `--map arquivo.csv|json` ou `--from-snapshot foto.json` (usa o mapa gravado na foto).
- Descobre por `information_schema` toda tabela base com a coluna `portal_slug`; tira a foto por tabela (linhas e soma exata de cada coluna numérica) e **grava a foto em arquivo antes do primeiro UPDATE** (`--snapshot-out`, obrigatório; recusa sobrescrever uma foto que já existe). Atualiza **uma transação por schema** e, dentro dela, confere que o slug de origem zerou e que o de destino tem a mesma foto. Qualquer diferença desfaz aquele schema.
- Aborta antes de escrever (e antes de gravar a foto) se o slug novo já tem linhas.
- **Pré-voo:** antes do primeiro UPDATE, todos os schemas de todos os pares são classificados (`original`, `migrado` ou `divergente`) contra a foto; divergência em qualquer um aborta sem escrever nada. A foto é gravada de forma atômica (arquivo temporário e renome).
- **`--exclude-schema` fica gravado na foto** e vale nos comandos seguintes: repita igual ou omita; um valor diferente dá erro.
- **Trava e conexão direta:** operações de escrita pegam um `pg_advisory_lock` de sessão; uma segunda execução de escrita no mesmo banco falha. Esse lock só vale em conexão **direta** ao Postgres: pooler em modo transação (por exemplo, porta 6543 ou host com `pooler`) não o mantém. O script recusa escrita quando a `DATABASE_URL` parece pooler (`--allow-pooler` existe, por conta de quem roda, sem a trava). Leitura (`--dry-run`, `--verify`) funciona em qualquer conexão.
- **`--allow-growth-public` (rollback depois do deploy):** em `public` (planejado e verificado mesmo que a cidade não tivesse nenhuma linha nele na hora da foto), aceita `linhas >= foto` (inscritos e feedback chegam já com o slug novo) e reescreve só `portal_slug` em todas as tabelas do schema (inclusive as que estavam vazias na foto); outras colunas não são tocadas. Sem a flag, o crescimento é divergência e o script recusa (e diz qual flag usar).
- **Retomável e reversível por schema:** com `--from-snapshot`, cada schema é comparado com a foto; o que já está no estado alvo é pulado, o que está igual à foto do outro lado é movido, e o que não bate com a foto em nenhum dos lados aborta sem escrever. Reexecutar depois de concluído é no-op.
- `--reverse` exige `--from-snapshot` ou `--map`; com `--from-portais` ele erra (o cadastro não sabe qual apelido foi migrado). Erros saem como `ERRO:` e com código diferente de zero.
- Ficam fora: schemas `raw_<slug>` legados (arquivados e removidos à parte) e o schema local `paridade`. `--exclude-schema` tira outros.
- `--dry-run` não escreve e lista colunas de texto que citam o slug antigo (chaves e ids escritos à mão). **Só relata, nunca corrige.**
- `--allow-remote` é a trava para banco que não é localhost; use só na janela de produção.

```
export DATABASE_URL=postgresql://postgres:postgres@localhost:5544/postgres PYTHONPATH=.
M="uv run --project elt python elt/scripts/migrar_slug_portal.py"
$M --from-portais --dry-run                          # contagem por schema + menções em texto
$M --from-portais --snapshot-out foto.json           # grava mapa + foto, depois migra
$M --from-snapshot foto.json --verify                # estado atual igual à foto? (migrado ou original; misto dá erro)
$M --from-snapshot foto.json                         # retoma: só os schemas que faltam
$M --from-snapshot foto.json --reverse               # volta ao slug antigo, também a partir de estado misto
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
2. [ ] Aviso de manutenção; pausar cargas, cron e workflows de ingestão. **Usar conexão DIRETA ao Postgres em todos os comandos do script (host e porta do banco, não o pooler em modo transação, ex.: porta 6543):** o lock de sessão que impede duas execuções de escrita simultâneas não vale no pooler.
3. [ ] **Backup:** `make db/backup` (apenas `raw*`) **mais** `pg_dump` de `public` e `analytics`:
   `pg_dump -Fc -n public -n analytics "$DATABASE_URL" > public-analytics-$(date +%Y%m%d-%H%M%S).dump`. Conferir o tamanho e restaurar uma amostra num banco descartável.
4. [ ] **Contagens antes (somente leitura)**, anotar: por `portal_slug` em `public.newsletter_subscribers`, `push_subscriptions`, `feedback_reports`; linhas por slug em `raw_fiorilli`, `raw_siconfi` (inclusive as 12.311 de IBGE 3303401), `raw_coletas` e demais raw; totais de contador (despesa, receita, RCL, previdência) de 2021 em diante; `fct_pncp_compras`.
5. [ ] `--dry-run` contra produção (somente leitura): `$M --from-portais --dry-run --allow-remote --exclude-schema analytics`. Achado novo na varredura de texto vira pergunta, não segue.
6. [ ] **Migração por UPDATE nas tabelas raw e em `public`** (o `analytics` é reconstruído pelo dbt, sem UPDATE manual):
   `$M --from-portais --allow-remote --exclude-schema analytics --snapshot-out foto-prod.json`. A foto é gravada antes do primeiro UPDATE. **Copie `foto-prod.json` para dois lugares fora do repositório (por exemplo, a máquina do Julio e um armazenamento separado) e confira que os dois existem e têm o mesmo tamanho antes de seguir para o dbt:** é ela que permite retomar ou reverter. Se o comando falhar no meio, vá para a seção "Falha no meio da migração" abaixo.
7. [ ] `dbt seed`, `dbt run` e, **depois do UPDATE do raw**, `dbt run --full-refresh --select fct_farmacia_estoque_historico` (único modelo incremental do `analytics`; `delete+insert` por `id_registro`, que carrega o slug). Sem o full-refresh ele ficaria com as linhas antigas sob o slug antigo e sem histórico sob o novo. Depois `dbt test`. Confira que não restou órfão do slug antigo: `$M --from-snapshot foto-prod.json --dry-run --allow-remote` deve mostrar `linhas_antigo = 0` em todos os schemas (o `analytics` aparece aqui porque o dry-run não exclui schema); qualquer linha do slug antigo no `analytics` é órfã e se resolve com full-refresh do modelo ou `DELETE` do slug antigo naquela tabela, com o backup em mãos.
8. [ ] **Contagens depois = antes** (novo slug = antigo antes), em todas as tabelas e nas três de `public`, por município: `$M --from-snapshot foto-prod.json --verify --allow-remote --exclude-schema analytics` deve imprimir `migrado`.
9. [ ] Deploy do site (merge) e `revalidate` do cache (`make cache/revalidate PORTAL=<novo>` ou o workflow; o layout tem cache de 24 h).
9b. [ ] **Pastas locais de coleta, na máquina que roda a carga** (decisão Q5: só local; o R2 mantém o prefixo antigo): `mv data/raw/natividade_prefeitura data/raw/natividade-rj`, `mv data/raw_runs/natividade_prefeitura data/raw_runs/natividade-rj` e `mv data/raw_runs/porciuncula_prefeitura data/raw_runs/porciuncula-rj`. Sem isso o carregador (`elt/load/run.py`) falha com "Directory not found" ao procurar `data/raw_runs/<slug novo>`.
10. [ ] **Fumaça:** `/porciuncula_prefeitura/receitas?modal=x&ano=2025` responde 308 para `/porciuncula-rj/receitas?modal=x&ano=2025` e depois 200; `/api/natividade_prefeitura/export?...` e a imagem OG antiga idem; `llms.txt`; newsletter (inscrição e cancelamento); push (inscrição e cancelamento); seletor de cidade. Monitorar 404 do slug antigo por 48 h.
11. [ ] Só depois e com confirmação: arquivar (`pg_dump -n raw_porciuncula_prefeitura -n raw_natividade_prefeitura`) e remover os dois schemas legados e as tabelas de seed antigas do `analytics`.

Entre os passos 6 e 9 o slug antigo responde 404 por poucos minutos (aviso de manutenção). Alternativa de zero indisponibilidade (`dim_portais` com os dois slugs durante a janela) custa código novo e não foi feita.

**Falha no meio da migração (estado misto):** o script faz uma transação por schema; se um schema falha (conexão, trava, diferença de soma), os anteriores já estão commitados com o slug novo e o banco fica **misto** (parte `porciuncula-rj`, parte slug antigo). O script imprime `INTERROMPIDO ... estado possivelmente misto` e sai com código 1. A foto já existe porque foi gravada antes do primeiro UPDATE. Faça, nesta ordem:

1. Não rode `dbt` nem faça o deploy do site.
2. `$M --from-snapshot foto-prod.json --verify --allow-remote --exclude-schema analytics` diz o que está em cada lado (erro `estado misto` lista os schemas já migrados).
3. Corrija a causa (por exemplo, a trava ou a conexão) e **retome**: `$M --from-snapshot foto-prod.json --allow-remote --exclude-schema analytics` move só os schemas que faltam; ao terminar, `--verify` deve imprimir `migrado`. Ou **reverta**: `$M --from-snapshot foto-prod.json --reverse --allow-remote --exclude-schema analytics` volta os schemas já migrados; `--verify` deve imprimir `original`.
4. Schema que o script recusa por divergir da foto em ambos os lados (alguém escreveu no meio): não force; restaure do dump (`raw*` e `public`) e reabra.
5. Só com `--verify` limpo (migrado ou original) o roteiro continua ou a janela é cancelada.

A ferramenta cobre o caso testado (falha no 3º schema, reversão a partir do estado misto e retomada até concluir); a restauração do `pg_dump` continua sendo o último recurso.

**Rollback:**

- *Só o banco migrado (site antigo ainda no ar):* `$M --from-snapshot foto-prod.json --reverse --allow-remote --exclude-schema analytics`, `dbt seed` e `dbt run` com o yml antigo (ou restaurar o `analytics` do dump), e `--verify` deve imprimir `original`.
- *Depois do deploy:* **o `public` já tem inscritos e feedback novos com o slug novo; restaurar o dump os perderia.** Ordem: (1) **pausar primeiro**, como na ida: aviso de manutenção, cargas, cron e ingestão pausados, conexão direta ao Postgres; (2) banco: `$M --from-snapshot foto-prod.json --reverse --allow-growth-public --allow-remote` (o pré-voo confere tudo antes de escrever; em `public` as linhas novas apenas trocam o `portal_slug` de volta, as demais colunas ficam intactas) e `$M --from-snapshot foto-prod.json --verify --allow-growth-public --allow-remote` deve imprimir `original`; (3) só então `git revert` do merge, redeploy do site e `revalidate` do cache; (4) por último, `dbt seed`, `dbt run` e `dbt run --full-refresh --select fct_farmacia_estoque_historico` com o yml antigo. O 308 já em cache de navegador aponta ao slug novo: é o pior caso. Não abra a janela sem a volta testada (feita no local, com linha nova em `public`, inclusive para a cidade que não tinha linhas em `public` na foto).
- *`public` com os dois slugs* (por exemplo, o site antigo voltou a gravar antes do reverse): o script recusa e não escreve; não force. Conserto manual, por tabela (`newsletter_subscribers`, `push_subscriptions`, `feedback_reports`), com o site em manutenção e contagem antes e depois:
  1. antes: `select portal_slug, count(*) from public.<tabela> where portal_slug in ('<slug novo>', '<slug antigo>') group by 1;` (anote as duas contagens);
  2. `begin; update public.<tabela> set portal_slug = '<slug antigo>' where portal_slug = '<slug novo>';` (se houver violação de unicidade, por exemplo o mesmo e-mail sob os dois slugs, resolva as duplicatas à mão mantendo a linha mais antiga e refaça);
  3. depois, ainda na transação: o slug antigo deve ter a soma das duas contagens e o novo, zero; só então `commit;`;
  4. rode o `--verify --allow-growth-public` e siga o item (3) acima.
- *Contagem diferente:* não seguir; restaurar do dump (`raw*`, `public`, `analytics`) e reabrir.
- `public.*` é o único dado que não se recarrega: o `--reverse` (com `--allow-growth-public` depois do deploy) é o caminho normal; o dump extra só vale para antes do deploy, porque depois dele perde os inscritos novos.

## 3b. Riscos residuais conhecidos

- **Tabelas vazias na foto:** a foto só lista tabelas com linhas do slug. Fora de `public`, uma tabela que estava vazia na foto e recebe linhas com o slug antigo durante a janela não é relabelada nem acusada. Mitigação: cargas e cron pausados na janela (passo 2). Em `public` o `--allow-growth-public` já relabela todas as tabelas do schema.
- **Dois slugs em `public`:** se o site antigo e o novo gravarem na mesma janela, o `--reverse` recusa; resolver à mão.

## 4. Efeito colateral conhecido: `licitacao_id` muda

`fct_licitacoes.licitacao_id` é uma chave substituta que inclui `portal_slug` no hash (`dbt_utils.generate_surrogate_key(['portal_slug', 'ano', 'empresa_id', 'licitacao_numero'])`). Depois do `dbt run`, ela muda para todas as licitações das duas cidades. Conferido por busca no código: nenhuma URL, mapa do site, `llms` ou imagem OG usa `licitacao_id`; os links compartilhados usam o número do processo (`?numero=`), que não muda. O `licitacaoId` só aparece na tela como fallback de âncora e destaque (`apps/web/components/licitacoes-em-andamento-section.tsx`), recalculado a cada carga. Impacto externo: nenhum.

## 5. Parte C: depois da migração

Fim do período de monitoramento; remoção dos schemas legados e das seeds órfãs (se não feita no passo 11); decisão do R2 (copiar e remover só com autorização); recarga completa do PNCP por cidade para preencher o cabeçalho das compras antigas (`docs/runbook-fallbacks-de-tenant-pncp-e-deploy.md`, §9.1).
