/** Rótulos sem número de lei (um número na tela exigiria link oficial, Regra 20). Códigos snake_case das fontes de contratos e compras traduzidos para o cidadão (Regra 10). */
const ROTULO_MODALIDADE: Record<string, string> = {
  nao_informada: "Não informada",
  pregao_presencial: "Pregão presencial",
  pregao_eletronico: "Pregão eletrônico",
  chamamento_publico: "Chamamento público",
  tomada_de_precos: "Tomada de preços",
  convite: "Convite",
  concorrencia_lei_8666_93: "Concorrência",
  concorrencia_eletronica_lei_14133: "Concorrência eletrônica",
  concorrencia_presencial_lei_14133: "Concorrência presencial",
  menor_preco: "Menor preço",
  nao_se_aplica: "Não se aplica",
};

const ROTULO_SITUACAO_COMPRA: Record<string, string> = {
  nao_informada: "Não informada",
  divulgada_no_pncp: "Divulgada no PNCP",
  homologado: "Homologada",
  em_andamento: "Em andamento",
  fracassado: "Fracassada",
  deserto: "Deserta",
  anulado_revogado_cancelado: "Anulada, revogada ou cancelada",
};

/** Código sem rótulo cadastrado vira o código em palavras, com a inicial maiúscula. */
const codigoEmPalavras = (codigo: string): string => {
  const palavras = codigo.replaceAll("_", " ");
  return palavras.charAt(0).toUpperCase() + palavras.slice(1);
};

export const rotuloModalidade = (codigo: string): string =>
  ROTULO_MODALIDADE[codigo] ?? codigoEmPalavras(codigo);

export const rotuloSituacaoCompra = (codigo: string): string =>
  ROTULO_SITUACAO_COMPRA[codigo] ?? codigoEmPalavras(codigo);

export const rotuloTipoContrato = (codigo: string): string =>
  codigoEmPalavras(codigo);
