import type {
  CaminhoContratacaoSaudeDTO,
  LicitacaoEmAndamentoDTO,
  LicitacaoItemDTO,
} from "@transparencia/db";
import { fmtCompact, fmtPercent } from "@transparencia/ui";
import Link from "next/link";
import type React from "react";
import { LicitacoesEmAndamentoSection } from "@/components/licitacoes-em-andamento-section";
import { SectionWithHeader } from "@/components/section-with-header";
import { pickTense, tituloDoExercicio } from "@/lib/escopo-bloco";

export interface SaudeContratacaoLicitacoesProps {
  caminhos: CaminhoContratacaoSaudeDTO[];
}

export interface SaudeContratacaoOrcamentoProps {
  empenhado: number;
  contratosVinculadosCount: number;
  fornecedoresAtivosCount: number;
}

export interface SaudeContratacaoSectionProps {
  portalSlug: string;
  ano?: number;
  isCurrentYear?: boolean;
  orcamento: SaudeContratacaoOrcamentoProps;
  licitacoesSaude: SaudeContratacaoLicitacoesProps;
  licitacoesEmAndamento?: LicitacaoEmAndamentoDTO[];
  itensByLicitacao?: Record<string, LicitacaoItemDTO[]>;
  /** Município do portal ativo; leva o filtro da cidade ao link do PNCP. */
  municipio?: { nome: string; uf: string; codIbge?: number };
  /** Resumo numérico visível com a seção recolhida. */
  resumo?: React.ReactNode;
  /** Abre a seção quando a URL aponta para uma licitação (`?numero=`). */
  defaultOpen?: boolean;
}

const CAMINHOS_CONTRATACAO = [
  {
    tipoContratacao: "licitacao_propria",
    nome: "Licitação própria",
    unidade: "licitações",
    semEmpenho:
      "O portal não liga essas licitações às notas de empenho, por isso não há valor empenhado para mostrar.",
  },
  {
    tipoContratacao: "adesao_ata_interna",
    nome: "Adesão a ata (carona)",
    unidade: "contratos",
    nota: "Contratos cadastrados como adesão a uma ata de registro de preços.",
  },
  {
    tipoContratacao: "adesao_ata_externa",
    nome: "Empenhos que citam ata de registro de preços",
    unidade: "empenhos",
    nota: "Identificados pelo texto da descrição do empenho.",
  },
  {
    tipoContratacao: "gap_licitacao",
    nome: "Contratos sem licitação identificada",
    unidade: "contratos",
    nota: "O cadastro não mostra a licitação desses contratos; vale consultar o processo.",
  },
] as const;

const percentualEntre0e100 = (valor: number, total: number) =>
  total > 0 ? Math.min(100, Math.max(0, (valor / total) * 100)) : 0;

export function SaudeContratacaoSection({
  portalSlug,
  ano,
  isCurrentYear = true,
  orcamento,
  licitacoesSaude,
  licitacoesEmAndamento = [],
  itensByLicitacao,
  municipio,
  resumo,
  defaultOpen,
}: SaudeContratacaoSectionProps) {
  const caminhos = CAMINHOS_CONTRATACAO.map((definicao) => {
    const encontrado = licitacoesSaude.caminhos.find(
      (caminho) => caminho.tipoContratacao === definicao.tipoContratacao,
    );
    return {
      ...definicao,
      quantidade: encontrado?.quantidade ?? 0,
      valorEmpenhado: encontrado?.valorEmpenhado ?? 0,
    };
  });

  return (
    <SectionWithHeader
      id="contratacao-saude"
      title={tituloDoExercicio(
        pickTense(
          isCurrentYear,
          "Como o Fundo contrata",
          "Como o Fundo contratou",
        ),
        ano,
      )}
      description="Por qual caminho o Fundo comprou: licitou, aderiu a uma ata de registro de preços ou contratou sem licitação identificada. Os caminhos podem se sobrepor e não se somam."
      summary={resumo}
      defaultOpen={defaultOpen}
    >
      <ul className="space-y-6">
        {caminhos.map((caminho) => {
          const temEmpenho = caminho.valorEmpenhado > 0;
          return (
            <li key={caminho.tipoContratacao} className="space-y-2">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-ink font-semibold">{caminho.nome}</span>
                <span className="caption shrink-0">
                  {caminho.quantidade} {caminho.unidade}
                </span>
              </div>
              {temEmpenho ? (
                <>
                  <div className="bg-track h-3 w-full">
                    <div
                      className="bg-brand-fill h-full"
                      style={{
                        width: `${percentualEntre0e100(caminho.valorEmpenhado, orcamento.empenhado)}%`,
                      }}
                    />
                  </div>
                  <p className="caption">
                    <strong className="text-ink">
                      {fmtCompact(caminho.valorEmpenhado)}
                    </strong>{" "}
                    empenhados (
                    {fmtPercent(
                      percentualEntre0e100(
                        caminho.valorEmpenhado,
                        orcamento.empenhado,
                      ),
                    )}{" "}
                    do total reservado pelo Fundo).{" "}
                    {"nota" in caminho ? caminho.nota : ""}
                  </p>
                </>
              ) : (
                <p className="caption">
                  {"semEmpenho" in caminho
                    ? caminho.semEmpenho
                    : "Nenhum valor empenhado ligado a este caminho."}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <p className="caption">
        <Link href={`/${portalSlug}/licitacoes`}>
          Ver todas as licitações &rarr;
        </Link>
      </p>

      {/* Bloco Dedicado: Compras e Licitações da Saúde em Andamento */}
      <div className="border-line space-y-4 border-t pt-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="eyebrow text-brand-text! mb-1.5">Em aberto</p>
            <h3>Compras e Licitações da Saúde em Andamento</h3>
            <p className="text-mute mt-0.5 text-xs leading-relaxed">
              Processos licitatórios abertos da pasta de saúde (medicamentos,
              insumos hospitalares e equipamentos).
            </p>
          </div>
          <Link
            href={
              ano
                ? `/${portalSlug}/licitacoes?ano=${ano}#licitacoes-em-andamento`
                : `/${portalSlug}/licitacoes#licitacoes-em-andamento`
            }
            className="text-brand-text inline-flex items-center gap-1 text-xs font-semibold hover:underline"
          >
            Ver radar geral &rarr;
          </Link>
        </div>

        {licitacoesEmAndamento.length > 0 ? (
          <LicitacoesEmAndamentoSection
            licitacoes={licitacoesEmAndamento}
            itensByLicitacao={itensByLicitacao}
            portalSlug={portalSlug}
            ano={ano}
            municipio={municipio}
            hideHeader
            hideSearch={false}
          />
        ) : (
          <div className="border-line bg-line2 text-mute border-y p-4 text-center text-xs">
            Nenhuma licitação da Saúde em andamento ou aberta no momento para
            este exercício.
          </div>
        )}
      </div>
    </SectionWithHeader>
  );
}
