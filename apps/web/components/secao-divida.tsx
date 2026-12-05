import { CollapsibleSection, SectionHeader } from "@transparencia/ui";
import {
  type DetalhesDividaModel,
  type LrfDividaEntrada,
  montarSecaoDivida,
  TEXTOS_DIVIDA,
} from "@/lib/divida-lrf";
import {
  CLASSE_LINK_LEI,
  MedidorLimite,
  TextoComDestaque,
} from "./medidor-limite";

function DetalhesDivida({ detalhes }: { detalhes: DetalhesDividaModel }) {
  return (
    <CollapsibleSection
      id="divida-detalhes"
      title={TEXTOS_DIVIDA.detalhes.titulo}
    >
      <p>{detalhes.explicacao}</p>
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <th scope="col" className="w-1/2 whitespace-normal">
              {TEXTOS_DIVIDA.detalhes.colunaItem}
            </th>
            <th scope="col" className="numeric w-1/2 whitespace-normal">
              {detalhes.periodoRotulo}
            </th>
          </tr>
        </thead>
        <tbody>
          {detalhes.linhas.map((linha) => (
            <tr key={linha.rotulo}>
              <th scope="row" className="whitespace-normal">
                {linha.rotulo}
              </th>
              <td className="numeric wrap-break-word whitespace-normal">
                {linha.valorTexto}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {detalhes.percentualReceitaTexto && (
        <p className="caption">{detalhes.percentualReceitaTexto}</p>
      )}
      {detalhes.linkDefinicao && (
        <a
          href={detalhes.linkDefinicao.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`caption ${CLASSE_LINK_LEI}`}
        >
          {detalhes.linkDefinicao.texto}
        </a>
      )}
    </CollapsibleSection>
  );
}

/**
 * Seção "A Prefeitura deve mais do que tem?" de `/orcamento`: o percentual do limite em destaque, a régua com a base
 * legal e, fora do demonstrativo simplificado, a composição em "Ver detalhes". Sem dívida publicada no ano, não
 * aparece (nunca presume "dentro do limite").
 */
export function SecaoDivida({ divida }: { divida: LrfDividaEntrada | null }) {
  const secao = montarSecaoDivida(divida);
  if (!secao) return null;
  return (
    <section className="space-y-4" data-testid="secao-divida">
      <SectionHeader
        title={TEXTOS_DIVIDA.pergunta}
        description={TEXTOS_DIVIDA.descricao}
      />
      <div className="space-y-2">
        <p
          className={`stat-value ${secao.emAlerta ? "text-warn-text" : ""}`}
          data-testid="divida-manchete"
        >
          {secao.manchete}
        </p>
        {secao.linhaReais && (
          <p data-testid="divida-linha-reais">
            <TextoComDestaque segmentos={secao.linhaReais} />
          </p>
        )}
      </div>
      {secao.medidor && <MedidorLimite medidor={secao.medidor} />}
      {secao.notaPercentual && (
        <p className="caption">{secao.notaPercentual}</p>
      )}
      {secao.notas.map((nota) => (
        <p key={nota} className="caption">
          {nota}
        </p>
      ))}
      {secao.links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`caption block ${CLASSE_LINK_LEI}`}
        >
          {link.texto}
        </a>
      ))}
      {secao.detalhes && <DetalhesDivida detalhes={secao.detalhes} />}
    </section>
  );
}
