# Diretriz de design: licitações do PNCP nas cidades sem provedor (Sally, 2026-11-24)

Régua: `DESIGN.md`, `EXPERIENCE.md`, regra web §24 (reuso do design system, vocabulário padrão), diretrizes 28.9 e 28.10. Decisão do Julio: o PNCP das cidades sem provedor usa **os mesmos componentes e o mesmo visual** da licitação que já existe (cidades com provedor); nada de componente paralelo.

## O que existe e onde
- **Referência (correta):** modal de itens licitados em `components/licitacoes-em-andamento-section.tsx:858-1060` (título "Processo N/AAAA", selo de situação, faixa cinza de metadados, objeto integral, três cartões de valor, bloco "Itens Licitados" em `:1050`, "Abrir Sala de Disputa no PNCP" em `:903`). Blocos já extraídos e reaproveitáveis em `components/licitacao-detalhe-blocos.tsx`: `LicitacaoMetadados` (`:12`), `LicitacaoObjetoIntegral` (`:41`) e `LicitacaoCartoesValor` (`:66`, com "Economia Obtida" em `:86`).
- **Paralelo a eliminar:** `components/compras-pncp-table.tsx` (tabela `:26-77`, modal `:123-181` com título "Detalhes da Compra", seis estatísticas em serifa grande, "Ver no sistema de origem") e a seção `components/licitacoes-pncp-section.tsx:25-48`.
- **Dado (já existe para as cidades novas, verificado no 5544):** `analytics.fct_licitacoes_itens` tem itens, valor estimado e homologado, desconto e **fornecedor vencedor com CNPJ** para 9 cidades (Aperibé 4.777 linhas, Itaocara 4.971, Itaperuna 2.974, Miracema 2.896, Pádua 1.703, Varre-Sai 3.924, Ubá 9, mais Natividade e Porciúncula). É a mesma fonte que alimenta o modal de Porciúncula. `fct_pncp_compras` tem as compras (cabeçalho).

## 1. Mapa campo a campo (modal e tabela existentes ← PNCP)
| Elemento | Origem PNCP | Se faltar |
|---|---|---|
| Título "Processo N/AAAA" + selo de situação | `processo` ou `numeroCompra`/`ano`; `situacaoCompra` | cai para `numeroCompra`; selo some sem situação |
| Subtítulo (órgão) | `orgaoEntidade.razaoSocial` (não está no DTO: acrescentar ao mart) | omitir a linha |
| Modalidade | `modalidade` | "—" |
| **Data de abertura** | `dataAberturaProposta` | **`data_abertura_proposta` está nula em 100% das compras no mart (0 de 1.082):** conferir o campo na origem; enquanto nulo, usar `dataPublicacao` com o rótulo "Publicação" |
| Exercício | `ano` | — |
| Objeto integral | `objeto` | caixa some (sem "não informado") |
| Valor estimado / homologado | `valorEstimado`, `valorHomologado` | cartão "—" sem a unidade |
| Economia obtida | calculada = estimado − homologado, só com os dois | cartão e % somem |
| Itens licitados | `fct_licitacoes_itens` por (portal_slug, ano, licitacao_numero) | bloco some; texto "Os itens desta compra ainda não estão disponíveis no PNCP." |
| Fornecedor vencedor + CNPJ | `fornecedor_nome`, `fornecedor_cpf_cnpj` | item sem resultado: "Sem vencedor registrado" (40% dos itens não têm resultado) |
| Sala de Disputa / origem | `linkSistemaOrigem` ou URL do PNCP por `numeroControlePncp` | link some |

## 2. O que a Amelia reaproveita
- **Um modal só.** Extrair o modal de `licitacoes-em-andamento-section.tsx:858-1060` para um componente próprio (`LicitacaoDetalheModal`), que recebe um DTO de apresentação único; a seção de provedor e a do PNCP passam a chamá-lo.
- **Adaptador na camada de dados** (Regra 2): `@transparencia/db` entrega `CompraPncpDTO` já com órgão, itens e vencedor no formato do DTO da licitação existente; a UI não monta nada (nem calcula economia).
- **Uma tabela só.** A tabela do PNCP usa as colunas e a linha expandida da referência: Processo, Objeto, Modalidade, Abertura, Valor est. (ordenáveis); expandida com objeto, faixa Modalidade/Abertura/Situação (selo)/Homologação (com % de economia), linha "ÓRGÃO · PNCP", links "Ver detalhes" e "Sala de Disputa". A coluna "Valor homologado" e "Situação" saem das colunas e vão para a expansão, como na referência.

## 3. Rótulos
- **Processo**, não "Compra": é o termo do portal e do cidadão; `numeroCompra` só quando não há `processo`.
- **Abertura** enquanto houver dado; sem abertura, **Publicação** (rótulo e data juntos, nunca misturados na mesma coluna).
- Título do modal "Processo N/AAAA", e `Ver detalhes` (regra §24); fora "Detalhes da Compra", "Registro de preços" em destaque e "Ver no sistema de origem" (vira "Sala de Disputa").
- "Registro de preços" vira um selo discreto só quando verdadeiro (não é estatística de topo).

## 4. Nota de fonte
`caption` no rodapé da seção, uma vez: "Dados declarados pela Prefeitura no Portal Nacional de Contratações Públicas (PNCP); este site não os confere." Link para o PNCP (regra §20). Sem repetir no modal.

## 5. Estados
- **Cidade que ainda não publica no PNCP** (4 cidades voltaram sem compras): **a seção não aparece**. Uma linha curta no fim da página de licitações: "Esta Prefeitura ainda não publicou compras no Portal Nacional de Contratações Públicas." Sem sugestão de omissão.
- **Sem compras no ano escolhido, mas com em outros anos:** `SecaoSemDadoNoAno` (padrão da 28.7), com link para o último ano com dado.
- **Compra sem itens** (cidade pequena, só cabeçalho): o modal mostra faixa, objeto e cartões; o bloco de itens é a frase da tabela acima, sem buraco.
- **Mobile:** faixa de metadados e cartões empilham; a tabela de itens rola na horizontal com o "Navegar colunas" já existente.

## 6. Não repetir
Nada de percentual de economia ou veredito sem os dois valores (regra da 28.9). Sem texto acusatório para campo ausente: omitir é melhor que "não informado".

## Fora do escopo desta diretriz
O campo de abertura nulo no mart (0 de 1.082) precisa de uma verificação na origem pela Amelia; se a API só traz `dataPublicacao`, o rótulo "Publicação" fica definitivo.
