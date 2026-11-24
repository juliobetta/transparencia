import { redirect } from "next/navigation";
import { resolverAnoDaSecao, urlDaSecaoNoAno } from "@/lib/ano-padrao-secao";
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
  outrosParametros,
  caminho,
  titulo,
  mensagem,
}: {
  portalSlug: string;
  anos: number[];
  anoPedido?: string;
  /** Demais parâmetros da URL, preservados no redirect. */
  outrosParametros?: Record<string, string | string[] | undefined>;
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
    redirect(
      urlDaSecaoNoAno({
        portalSlug,
        caminho,
        ano: escolha.ano,
        searchParams: outrosParametros,
      }),
    );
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
