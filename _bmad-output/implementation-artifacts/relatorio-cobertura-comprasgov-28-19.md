# Relatório interno: cobertura do ComprasGov (28.19)

Uso interno. Não vira número para o cidadão (sem denominador confiável).

## Carga real em banco local (5544), mês 2026/10

| Cidade (cod_ibge) | Compras no raw | Composição | Conferência |
|---|---|---|---|
| Macaé (3302403) | 111 | Município 95, Fundo Municipal de Saúde 11, Câmara 5 | esperado 111; as 95 do Município batem por `numero_controle_pncp` com o `raw_pncp` (API); itens 779, resultados 274 |
| Magé (3302502) | 0 | | esperado 0 (a API traz 3 no mês: cobertura ~0%) |

- Segunda execução sem mudança na fonte: 0 downloads, 0 escritas (`sem_mudanca: 1`).
- Município novo no filtro reabre o mês (assinatura do filtro na tabela de controle); carga restrita a um município não apaga as outras cidades do mesmo mês.

## Cobertura medida no planejamento (mês fechado, só Prefeitura vs API)

Itaboraí 93% (14 vs 15), São Gonçalo ~100%, Macaé 100% (95 vs 95), Belford Roxo ~67%, Petrópolis ~12%, São João de Meriti 0, Magé 0, Cabo Frio 0.

## Rio e cidades grandes

Entram pelo mesmo caminho (cadastro com `cod_ibge`); sem corte mínimo. A carga completa (≈70 meses) ainda não foi rodada: fica para depois do fechamento da epic (nada em produção).

## Limitações registradas

- Consórcios (esfera `N`) e `unidade_subrogada` ficam fora; não são do município.
- Órgão municipal de outra cidade com o mesmo código IBGE não existe; órgão sediado em outra cidade mas com unidade neste município entra neste município.
- `empresa_id` das compras do repositório é o `empresa_padrao` do portal (só usado para ligar ao mart de licitações; fundos e Câmara aparecem com a própria razão social).
- Métricas e alertas de licitação usam só compras da API (`int_licitacoes`): o repositório é subconjunto e não sustenta comparação.
