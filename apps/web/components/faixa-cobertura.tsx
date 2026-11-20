import { AlertBox } from "@transparencia/ui";

export interface FaixaCoberturaProps {
  /** Só linka o bloco quando ele existe na página. */
  linksToCoverage: boolean;
}

/** Avisa, no topo, que a cidade não tem portal municipal incluído; a lacuna fica visível, não escondida. */
export function FaixaCobertura({ linksToCoverage }: FaixaCoberturaProps) {
  return (
    <div role="note">
      <AlertBox type="info" title="De onde vêm os dados desta cidade">
        Os dados vêm de órgãos federais e estaduais. Este site ainda não tem os
        dados da própria Prefeitura
        {linksToCoverage ? (
          <>
            ; o que fica de fora está em{" "}
            <a href="#cobertura">O que este portal cobre</a>
          </>
        ) : null}
        .
      </AlertBox>
    </div>
  );
}
