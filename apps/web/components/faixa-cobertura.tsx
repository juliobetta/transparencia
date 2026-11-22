import { AlertBox } from "@transparencia/ui";

/** Avisa, no topo, que a cidade não tem portal municipal incluído; a lacuna fica visível, não escondida. */
export function FaixaCobertura() {
  return (
    <div role="note">
      <AlertBox type="info" title="De onde vêm os dados desta cidade">
        Os dados vêm de órgãos federais e estaduais. Este site ainda não tem os
        dados da própria Prefeitura.
      </AlertBox>
    </div>
  );
}
