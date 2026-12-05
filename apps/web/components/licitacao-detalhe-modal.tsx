"use client";

import { ModalDialog } from "@transparencia/ui";
import type { ReactNode } from "react";
import {
  LicitacaoCartoesValor,
  type LicitacaoCartoesValorProps,
  type LicitacaoMetadadoItem,
  LicitacaoMetadados,
  LicitacaoObjetoIntegral,
  LicitacaoValoresEmpenhados,
  type LicitacaoValoresEmpenhadosProps,
} from "@/components/licitacao-detalhe-blocos";

export interface LicitacaoDetalheModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  backLabel?: string;
  zIndex?: string;
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  footer?: ReactNode;
  /** Aviso acima da faixa de metadados (ex.: exercício diferente do painel). */
  notice?: ReactNode;
  metadados: LicitacaoMetadadoItem[];
  /** Bloco entre a faixa de metadados e o objeto (ex.: fonte de recursos). */
  beforeObject?: ReactNode;
  objeto: string | null | undefined;
  complemento?: string | null;
  cartoes: LicitacaoCartoesValorProps;
  /** Licitação derivada dos empenhos: no lugar dos cartões de estimado e homologado, que ela não tem. */
  valoresEmpenhados?: LicitacaoValoresEmpenhadosProps;
  /** Bloco de itens, ou a frase que aponta o PNCP quando a compra não tem itens. */
  children?: ReactNode;
}

/** Modal único de detalhe de licitação/compra: provedor municipal e PNCP usam o mesmo visual. */
export function LicitacaoDetalheModal({
  isOpen,
  onClose,
  onBack,
  backLabel,
  zIndex,
  title,
  subtitle,
  badge,
  footer,
  notice,
  metadados,
  beforeObject,
  objeto,
  complemento,
  cartoes,
  valoresEmpenhados,
  children,
}: LicitacaoDetalheModalProps) {
  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      onBack={onBack}
      backLabel={backLabel}
      zIndex={zIndex}
      title={title}
      subtitle={subtitle}
      badge={badge}
      maxWidth="5xl"
      footer={footer}
    >
      <div className="space-y-6 py-2">
        {notice}
        <LicitacaoMetadados itens={metadados} />
        {beforeObject}
        <LicitacaoObjetoIntegral objeto={objeto} complemento={complemento} />
        {valoresEmpenhados ? (
          <LicitacaoValoresEmpenhados {...valoresEmpenhados} />
        ) : (
          <LicitacaoCartoesValor {...cartoes} />
        )}
        {children}
      </div>
    </ModalDialog>
  );
}
