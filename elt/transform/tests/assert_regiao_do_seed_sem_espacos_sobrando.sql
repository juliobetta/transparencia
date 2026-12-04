-- Contrato do cadastro: regiao preenchida não tem espaços no começo ou no fim (o seletor agrupa por texto exato).
select portal_slug, regiao
from {{ ref('seed_portais') }}
where regiao is not null and regiao <> trim(regiao)
