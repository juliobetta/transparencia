/** Texto no lugar do objeto quando ele pode identificar uma pessoa. */
export const TEXTO_OBJETO_NAO_EXIBIDO =
  "Descrição não exibida para proteger dados pessoais";

const PALAVRAS_APOS_PACIENTE =
  "(?:a|ao|aos|as|com|da|das|de|do|dos|e|em|na|nas|no|nos|o|os|para|por|que|se|sob|seu|sua|atendid\\w*|internad\\w*|usuari\\w*|cadastrad\\w*|acamad\\w*|portador\\w*|cronic\\w*|ambulatori\\w*|hospitalizad\\w*|assistid\\w*|adult\\w*|pediatric\\w*|oncologic\\w*|renais?|psiquiatric\\w*)";

/**
 * REGRA DEFINITIVA (LGPD): o texto livre do `objeto` de contratos e licitações pode citar beneficiário
 * de programa social, processo judicial ou paciente (infante, genitora, representante, mandado, home care,
 * aluguel social, CPF, paciente seguido de nome, iniciais de nome). Não use "judicial" nem "paciente" soltos:
 * pegariam farmácia judicial, pacientes internados, CAPS e gases medicinais.
 * Casa sem acento e sem diferença de caixa. A tela oculta o texto do `objeto`, nunca a contratação.
 *
 * Fundamento (revisão do jurista-fiscal, não substitui advogado): dado pessoal e dado de saúde sensível
 * (LGPD art. 5º e 7º) e informação pessoal de acesso restrito (LAI art. 31). Esta lista é mantida como
 * definitiva por decisão do Julio, com RISCO ACEITO de falso negativo: um objeto que identifique
 * beneficiário fora da lista continua visível, e o endereço de beneficiário não tem regra. Não verificado:
 * o art. 23 da LGPD (tratamento pelo poder público) e orientação da ANPD sobre transparência ativa.
 */
export const PADRAO_OBJETO_COM_DADO_PESSOAL = new RegExp(
  [
    "infante",
    "genitor",
    "represent",
    "processo judicial",
    "mandado",
    "home care",
    "alugu(?:el|e)? social",
    "beneficio eventual",
    "\\bcpf\\b",
    // Número de CPF digitado no texto, com ou sem pontuação: 11 dígitos exatos, sem dígito colado antes ou depois
    // (CNPJ de 14 dígitos, número de processo e empenho maiores não casam).
    "(?<!\\d)\\d{3}\\.?\\d{3}\\.?\\d{3}-?\\d{2}(?!\\d)",
    // "paciente(s)" só quando o que vem depois pode ser nome ou inicial; palavra comum, artigo, preposição e
    // situação ("pacientes internados", "pacientes do CAPS") seguem visíveis.
    `\\bpacientes? (?!${PALAVRAS_APOS_PACIENTE}\\b)[a-z]`,
    // Sequência de três ou mais iniciais de nome (E.G.LE, S.M.A); duas só pegariam siglas como "P.U".
    "\\b[a-z]\\.[a-z]{1,2}\\.[a-z]{1,2}\\b",
  ].join("|"),
);

const semAcentoEmMinusculas = (texto: string): string =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export const objetoCasaPadraoPessoal = (objeto: string | null): boolean =>
  objeto !== null &&
  PADRAO_OBJETO_COM_DADO_PESSOAL.test(semAcentoEmMinusculas(objeto));
