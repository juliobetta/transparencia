import { fmtCurrency } from "@transparencia/ui";
import type { ReactNode } from "react";

export interface LicitacaoMetadadoItem {
  rotulo: string;
  valor: ReactNode;
  /** Destaca o valor em negrito (ex.: órgão licitante). */
  destaque?: boolean;
}

/** Bloco de metadados da licitação (órgão, modalidade, datas) usado no modal de licitação. */
export function LicitacaoMetadados({
  itens,
}: {
  itens: LicitacaoMetadadoItem[];
}) {
  return (
    <div className="border-line bg-line2 grid grid-cols-1 gap-4 rounded-md border p-3.5 sm:grid-cols-2 sm:gap-6 sm:p-4 lg:grid-cols-4">
      {itens.map((item) => (
        <div key={item.rotulo} className="min-w-0">
          <span className="eyebrow">{item.rotulo}</span>
          <p
            className={`text-ink mt-0.5 text-sm [overflow-wrap:anywhere] break-words [word-break:break-word] ${item.destaque ? "font-semibold" : "font-medium"}`}
          >
            {item.valor}
          </p>
        </div>
      ))}
    </div>
  );
}

export interface LicitacaoCartoesValorProps {
  /** Texto já formatado (ou "Não divulgado" / "Orçamento sigiloso"). */
  /** `null` omite o cartão (valor ausente ou zerado não é dado medido). */
  valorEstimado: string | null;
  valorHomologado: string | null;
  economia: { valor: number; percentual: number } | null;
  /**
   * Situação do valor homologado vinda da camada de dados (compras do PNCP). Sem ela, vale o
   * comportamento original (terceiro cartão sempre presente, "—" sem economia).
   */
  economiaSituacao?:
    | "com_economia"
    | "sem_economia"
    | "sem_contratacao_registrada"
    | "acima_do_estimado"
    | "nao_informado";
}

/** Objeto integral da licitação em caixa própria, com o rótulo no papel `eyebrow`. */
export function LicitacaoObjetoIntegral({
  objeto,
  complemento,
}: {
  objeto: string | null | undefined;
  /** Detalhamento complementar, quando difere do objeto. */
  complemento?: string | null;
}) {
  return (
    <div className="min-w-0">
      <span className="eyebrow">Objeto Integral da Licitação</span>
      <div className="border-line bg-page text-ink mt-1.5 rounded-md border p-3.5 text-sm leading-relaxed [overflow-wrap:anywhere] break-words [word-break:break-word] whitespace-pre-wrap sm:p-4">
        {objeto || "Objeto não informado."}
      </div>
      {complemento && complemento !== objeto && (
        <p className="caption mt-2 [overflow-wrap:anywhere] break-words">
          <strong>Detalhamento complementar: </strong>
          {complemento}
        </p>
      )}
    </div>
  );
}

const CLASSE_COLUNAS: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
};

/** Terceiro cartão: economia obtida, ou o resultado da compra quando não há economia a mostrar. */
function ConteudoEconomia({
  economia,
  economiaSituacao,
}: Pick<LicitacaoCartoesValorProps, "economia" | "economiaSituacao">) {
  if (economiaSituacao === "sem_economia") {
    return (
      <>
        <span className="caption">Economia Obtida</span>
        <p className="numeric text-ink mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
          R$ 0 <span className="font-sans text-xs">(0%)</span>
        </p>
        <p className="caption mt-1">O valor final ficou igual ao estimado.</p>
      </>
    );
  }
  if (economiaSituacao === undefined || economia) {
    return (
      <>
        <span className="caption">Economia Obtida</span>
        {economia ? (
          <p className="numeric text-ok-text mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
            {fmtCurrency(economia.valor)}{" "}
            <span className="font-sans text-xs">
              (-{economia.percentual.toFixed(1)}%)
            </span>
          </p>
        ) : (
          <p className="text-mute3 mt-1 text-sm font-semibold">—</p>
        )}
      </>
    );
  }
  return (
    <>
      <span className="caption">Resultado da compra</span>
      <p className="text-ink mt-1 text-sm font-semibold">
        {economiaSituacao === "sem_contratacao_registrada"
          ? "Sem contratação registrada"
          : "Acima do valor estimado"}
      </p>
    </>
  );
}

/** Até três cartões de valor da licitação: estimado, homologado e economia obtida (cartão sem valor é omitido). */
export function LicitacaoCartoesValor({
  valorEstimado,
  valorHomologado,
  economia,
  economiaSituacao,
}: LicitacaoCartoesValorProps) {
  const semTerceiroCartao = economiaSituacao === "nao_informado";
  const quantidadeCartoes = [
    valorEstimado !== null,
    valorHomologado !== null,
    !semTerceiroCartao,
  ].filter(Boolean).length;
  return (
    <div
      className={`grid grid-cols-1 gap-3 sm:gap-4 ${CLASSE_COLUNAS[quantidadeCartoes] ?? ""}`}
    >
      {valorEstimado !== null && (
        <div className="border-line bg-page min-w-0 rounded-md border p-3.5">
          <span className="caption">Valor Estimado</span>
          <p className="numeric text-ink mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
            {valorEstimado}
          </p>
        </div>
      )}
      {valorHomologado !== null && (
        <div className="border-line bg-page rounded-md border p-3.5">
          <span className="caption">Valor Homologado</span>
          <p className="numeric text-ink mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
            {valorHomologado}
          </p>
        </div>
      )}
      {!semTerceiroCartao && (
        <div className="border-line bg-page rounded-md border p-3.5">
          <ConteudoEconomia
            economia={economia}
            economiaSituacao={economiaSituacao}
          />
        </div>
      )}
    </div>
  );
}

export interface LicitacaoValoresEmpenhadosProps {
  valorEmpenhado: number | null;
  valorLiquidado: number | null;
  valorPago: number | null;
}

/** Valores da licitação derivada dos empenhos: o que foi reservado, entregue e conferido, e pago. */
export function LicitacaoValoresEmpenhados({
  valorEmpenhado,
  valorLiquidado,
  valorPago,
}: LicitacaoValoresEmpenhadosProps) {
  const cartoes = [
    {
      rotulo: "Empenhado",
      explicacao: "Reservado para a compra, já descontados os cancelamentos.",
      valor: valorEmpenhado,
    },
    {
      rotulo: "Liquidado",
      explicacao: "Entregue e conferido.",
      valor: valorLiquidado,
    },
    { rotulo: "Pago", explicacao: "Já saiu do caixa.", valor: valorPago },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      {cartoes.map((cartao) => (
        <div
          key={cartao.rotulo}
          className="border-line bg-page min-w-0 rounded-md border p-3.5"
        >
          <span className="caption">{cartao.rotulo}</span>
          <p className="numeric text-ink mt-1 text-left text-base font-semibold tabular-nums sm:text-lg">
            {fmtCurrency(cartao.valor ?? 0)}
          </p>
          <p className="caption mt-1">{cartao.explicacao}</p>
        </div>
      ))}
    </div>
  );
}
