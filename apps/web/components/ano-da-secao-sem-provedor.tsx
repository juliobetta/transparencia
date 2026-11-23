import { redirect } from "next/navigation";
import { resolverAnoDaSecao } from "@/lib/ano-padrao-secao";
import { SecaoSemDadoNoAno } from "./secao-indisponivel";

/**
 * Cidade sem provedor numa seção cujo dado vem de fonte nacional por ano: sem `?ano=` redireciona para o ano mais
 * recente com dado; `?ano=` sem dado mostra a mensagem do ano. Devolve `null` quando a página segue normal
 * (ano com dado, ou cidade sem dado em nenhum ano, caso em que a página já trata a ausência).
 */
export function respostaDoAnoSemProvedor({
  portalSlug,
  anos,
  anoPedido,
  caminho,
  titulo,
  mensagem,
}: {
  portalSlug: string;
  anos: number[];
  anoPedido?: string;
  caminho: string;
  titulo: string;
  mensagem: (ano: number) => string;
}) {
  const escolha = resolverAnoDaSecao({
    anoPedido,
    anos,
    anoCorrente: new Date().getFullYear(),
  });
  if (escolha.tipo === "redirecionar") {
    redirect(`/${portalSlug}/${caminho}?ano=${escolha.ano}`);
  }
  if (escolha.tipo === "sem_dado_no_ano") {
    return (
      <SecaoSemDadoNoAno
        portalSlug={portalSlug}
        titulo={titulo}
        mensagem={mensagem(escolha.ano)}
        ultimoAno={escolha.ultimoAno}
        caminho={caminho}
      />
    );
  }
  return null;
}
