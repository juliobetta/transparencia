# Atualização das fontes nacionais e cópia do raw para produção (Story 28.20)

**Regra 15:** nenhum agente roda a cópia contra produção. A execução em produção é do Julio, pelo `plano-producao-epic-28.md`.

## 1. Atualizar as fontes nacionais (banco local)

```
make elt/atualizar-fontes DRY_RUN=1                       # plano por fase e cidade, sem rede nem banco
make elt/atualizar-fontes [PORTAIS="a-rj b-rj"] [FONTES="siope msc"] [WORKERS=3] [LOG=arquivo.jsonl]
```

- Cidades: as sem provedor municipal (Porciúncula e Natividade ficam fora). Janela: ano anterior e corrente; MSC dos 3 últimos meses fechados para quem já tem raw (`--meses-msc`).
- Fases: baratas por cidade, por UF (siops, saude_datasus, emendas estaduais), ComprasGov (incremental pelo controle de arquivos), MSC serial. O PNCP (API) fica desligado por padrão e só roda com `FONTES=pncp`; as compras vêm do ComprasGov em todas as cidades. `inep_censo` só com `FONTES=inep_censo`.
- **Alertas de preço em licitações (deságio e desconto nulo) serão removidos na story 28.22** junto com a API do PNCP (até lá ficam vazios): só compras dessa origem geram alerta, porque o ComprasGov é um subconjunto e não sustenta suspeita de preço. Decisão aceita em 2026-12-02; religar exige `usar_api_pncp: true` ou uma nova regra para o ComprasGov.
- Log por dia, `data/rodadas/atualizacao-AAAAMMDD.jsonl`: mesmo comando no mesmo dia retoma; no dia seguinte atualiza de novo. Relatório ao lado (`.md`): linhas antes e depois por fonte e cidade; `ok` sem diferença vira `sem_novidade`.
- ComprasGov e emendas estaduais são chamados direto (extratores sem `--portal`); o ComprasGov cobre o cadastro inteiro por `cod_ibge`.

## 2. Copiar o raw local para outro banco

Origem: `DATABASE_URL` (localhost). Destino: só `DESTINATION_DATABASE_URL` (conexão **direta**, não pooler). Sem `EXECUTAR=1` só lê.

```
export DESTINATION_DATABASE_URL=postgresql://...            # na sessão de quem executa; nunca como argumento
make elt/copiar-raw PORTAIS="slug-uf" PRINT_DDL=1           # DDL que falta no destino (só imprime; a ferramenta não executa DDL)
make elt/copiar-raw PORTAIS="slug-uf"                       # dry-run: origem x destino x ação por tabela
make elt/copiar-raw PORTAIS="slug-uf" SCHEMAS="raw_siconfi" LIMIT=10 EXECUTAR=1 [ALLOW_REMOTE=1]
make elt/copiar-raw TODAS=1 SCHEMAS="raw_comprasgov" EXECUTAR=1   # cadastro inteiro só com TODAS=1 explícito
make elt/copiar-raw VERIFY=1 COPY_LOG=<log>                # contagem e soma origem x destino das unidades do log (--log é obrigatório)
make elt/copiar-raw REVERT_LOG=<log> [ALLOW_REMOTE=1]
```

- Destino remoto exige `ALLOW_REMOTE=1`; escrita em pooler em modo transação é recusada. Lock de sessão impede duas escritas simultâneas.
- Unidade atômica: cidade × schema. Tabela cuja cidade já tem linhas no destino não é tocada (`skip_existing`; contagem diferente aparece como `divergente_nao_alterada`). Linhas sob slug legado no destino recusam a cidade: rode a migração de slug antes.
- Tabelas de controle (`raw_comprasgov.arquivos`, `arquivos_fonte`, `municipios_por_sistema`, emendas estaduais): `ON CONFLICT DO NOTHING`, nunca atualiza. `raw_comprasgov.arquivos` só entra se o `filtro` do arquivo conferir com o conjunto de cidades copiadas.
- **Controle do ComprasGov exige `--todas`:** cada linha de `raw_comprasgov.arquivos` traz a assinatura do conjunto de cidades da carga; só entra se as cidades da execução formarem esse conjunto. Em lote (`PORTAIS`/`LIMIT`) o controle não vai e a ferramenta avisa; sem ele a produção pode rebaixar ~3 GB. Rode `SCHEMAS=raw_comprasgov` sem `PORTAIS` numa execução só; os demais schemas podem seguir em lotes.
- Fora da allow-list: `raw_fiorilli` e os `raw_<slug antigo>`. Schema `raw_*` novo sem classificação aborta o pré-voo.
- Pré-voo: colunas e tipos origem x destino por tabela; qualquer diferença aborta sem escrever.
- O log grava a impressão do destino (`host:porta/banco`, sem senha) e a foto (contagem e soma das colunas numéricas) de cada tabela copiada. A reversão só apaga a unidade `copied` se o destino atual for o mesmo do log e a foto ainda conferir; senão recusa. Controle com linhas anteriores não é revertido.
- Permissões no destino: a ferramenta não cria DDL nem tabela temporária; precisa de `INSERT`/`DELETE`/`SELECT` nas tabelas raw. Tabelas de controle entram com `ON CONFLICT DO NOTHING` e o pré-voo exige PK ou índice único nelas.
- Os modos `--executar`, `--verify`, `--print-ddl` e `--revert-from-log` são mutuamente exclusivos.
- Antes de escrever: disco do destino com folga de 30% (índice da PK da MSC e WAL), máquina com boa saída de rede, lotes por schema.
