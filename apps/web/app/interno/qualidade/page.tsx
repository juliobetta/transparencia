import { getQualidadePorCidade } from "@transparencia/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { env } from "@/env";

export const dynamic = "force-dynamic";

// Painel interno da equipe: sem link no menu e fora dos buscadores.
export const metadata: Metadata = {
  title: "Qualidade dos dados por cidade",
  robots: { index: false, follow: false },
};

export default async function QualidadePorCidadePage() {
  // Sem a variável ligada o painel não existe: a rota responde 404, sem login e sem pista de que há uma página aqui.
  if (env.QUALIDADE_INTERNA_HABILITADA !== "true") notFound();

  const cidades = await getQualidadePorCidade();

  return (
    <div className="bg-page space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Uso interno</p>
        <h1>Qualidade dos dados por cidade</h1>
        <p>
          Contagens do que o pipeline marcou como dado a conferir. Marcar é
          indício de erro de lançamento na fonte, não prova: o número oficial
          continua publicado, sem veredito.
        </p>
      </header>

      {cidades.length === 0 ? (
        <p>Nenhuma cidade cadastrada.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Cidade</th>
              <th>Pessoal a conferir</th>
              <th>Dívida a conferir</th>
              <th>Séries de pessoal curtas</th>
              <th>Fontes sem coleta</th>
            </tr>
          </thead>
          <tbody>
            {cidades.map((cidade) => (
              <tr key={cidade.portalSlug}>
                <td>{cidade.nomeCidade}</td>
                <td className="numeric">
                  {cidade.periodosPessoalAConferir} de{" "}
                  {cidade.periodosPessoalTotal}
                </td>
                <td className="numeric">
                  {cidade.periodosDividaAConferir} de{" "}
                  {cidade.periodosDividaTotal}
                </td>
                <td className="numeric">{cidade.seriesPessoalCurtas}</td>
                <td>
                  {cidade.fontesAusentes.length === 0
                    ? "Nenhuma"
                    : `${cidade.fontesAusentes.length} de ${cidade.fontesTotal}: ${cidade.fontesAusentes.join(", ")}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
