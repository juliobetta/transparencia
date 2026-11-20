import { AlertBox } from "@transparencia/ui";

/** Avisa, no topo, que a cidade não tem portal municipal integrado; a lacuna fica visível, não escondida. */
export function FaixaCobertura() {
  return (
    <AlertBox type="info" title="De onde vêm os dados desta cidade">
      Os dados vêm de órgãos federais e estaduais. Este site ainda não tem os
      dados da própria Prefeitura; o que fica de fora está em{" "}
      <a href="#cobertura">O que este portal cobre</a>.
    </AlertBox>
  );
}
