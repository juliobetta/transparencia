# Plano de produção da carga de todas as cidades do RJ (28.12)

**Este documento não executa nada.** Nenhuma etapa abaixo foi rodada fora do banco local (portas 5544 e 5545). Cada passo em produção precisa de autorização explícita do Julio (Regra 15).

## 1. Medições locais (28/11/2026, 13 cidades cadastradas)

| Medida | Valor | Observação |
|---|---|---|
| Banco local completo | 2.223 MB | raw 2.033 MB; analytics 166 MB |
| Média por cidade | cerca de 171 MB | inclui o peso das cidades antigas com portal municipal; não é linear |
| `dbt run` completo | 30,5 s de relógio (25,5 s de modelos), 140 modelos, 0 erros | 82 tabelas, 53 views, 1 incremental |
| Sitemap | 5 URLs fixas + 11 por cidade: 148 hoje, **1.017 com 92 cidades** | calculado pelo código de `apps/web/app/sitemap.ts` |
| Imagens OpenGraph | 10 rotas (1 raiz, 1 por cidade e 8 por seção) | geradas sob demanda; `/[portalSlug]/sobre` é a única com `generateStaticParams` |
| Tempo do `next build` com 92 cidades | **não medido** | o swap da máquina estava em 9,2 a 9,3 GB de 10 GB; o build ficou para o Julio medir depois das ondas |

Extrapolação para 92 cidades (pelo número de cidades, sem garantia de linearidade): raw e analytics chegariam a cerca de 7 a 15 GB, dependendo de quanto as cidades grandes pesam (a MSC e as despesas dominam). **Medir o tamanho e o `dbt run` ao fim de cada onda**, antes de decidir índice ou partição (só com número).

## 2. Antes de tocar em produção

1. Julio aprova o plano e a janela (fora do horário de uso; o `dbt run` reconstrói os marts).
2. Backup do banco de produção e teste de restauração em cópia (procedimento próprio do provedor; não usar `make db/backup`, que é local).
3. Conferir espaço em disco: o tamanho final esperado acima mais folga de 30%.
4. Resultado de cada onda já validado **localmente** e com relatório de qualidade aprovado (régua "fica no ar").
5. Cadastro das cidades (seed, yml e brasões) mesclado na `dev` pela PR; o deploy da Vercel faz o build do portal.

Também antes da primeira onda: **conferir em produção o mesmo resíduo da MSC** (linhas de `siconfi_msc_patrimonial` com `cod_ibge = 3303401` sob `natividade-rj`; no banco local eram 12.311, origem em um cadastro antigo da Natividade com o código de Nova Friburgo). Só leitura primeiro; qualquer limpeza exige autorização explícita do Julio, na janela, com backup e contagem esperada.

## 3. Ordem em produção

Mesma ordem local: Centro (3303), Baixadas (3304), Norte (3302), Sul (3305), Metropolitana (3306) sem as grandes, depois as 14 grandes (acima de 200 mil) à parte. Uma onda por vez, com leitura do painel antes da seguinte.

Por onda (o dry-run do cadastro, a rodada retomável e o relatório seguem o runbook `docs/rodada-cidades-sem-provedor.md`, seção 5; em produção cada passo precisa de autorização explícita):
1. Cadastro e deploy do portal (cidade nasce sem provedor municipal, só com dados federais e estaduais).
2. Carga das fontes nacionais **do banco local para a produção** não existe como passo automático: a rodada de extração roda contra o banco alvo, por isso exige `DATABASE_URL` de produção e **autorização explícita**. Alternativa a decidir com o Julio: carga local e restauração só das tabelas raw das cidades novas.
3. `dbt seed`, `dbt run` e `dbt test`. Preferir `run` normal (os marts de cidades antigas são reconstruídos de qualquer forma). `--full-refresh` só se a estrutura mudar.
4. Relatório de qualidade e decisão cidade a cidade: `publica`, `publica_por_excecao` ou `carregada_nao_publicada` (carregada, fora do ar).

## 4. PNCP

- **Não recarregar anos anteriores em produção** (decisão do Julio). O PNCP segue a janela de 12 meses mais o incremental da 28.15.
- As cidades novas entram com a janela de 12 meses; cidade sem `cnpj_prefeitura` fica `no_data` com o motivo.
- Respeitar o limite de taxa: rodada serial e pausa em HTTP 429.

## 5. Fontes pesadas

- **MSC:** serial; cerca de 95 s por cidade na carga anual (estimativa; limite do Tesouro não verificado), depois só `--months`.
- **SIOPS:** por UF, um TABNET por ano para o lote; cidade com lacuna fica `failed` sozinha.
- **ObrasGov:** por cidade (cerca de 100 s); varredura por UF só se a onda 1 mostrar gargalo.
- **CNES, produção e população:** uma execução por UF.

## 6. Reversão

- Cidade que não passar na régua não é apagada: fica carregada e fora do ar (some da lista pública pelo veredito do relatório; a decisão de ocultar é do Julio).
- Se a onda degradar o banco (disco, tempo do `dbt run`), parar antes da próxima e restaurar o backup da etapa 2.
- Slugs: não alterar `itaperuna-rj`, `porciuncula_prefeitura`, `natividade_prefeitura` nem as 10 cidades da 28.7.

## 7. Riscos e lacunas

- O build do portal com 92 cidades não foi medido (seção 1).
- O prazo legal de transmissão ao SIOPS não foi verificado (jurista-fiscal); a régua usa aproximação revisada pelo contador-publico, que não substitui contador (CRC).
- Cidades grandes têm portal próprio com dado mais rico: página só federal passa impressão de pouco dado; publicar só com a cobertura explicada.
- Sitemap e OpenGraph: só medidos aqui; a correção é da 28.18.
