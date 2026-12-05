import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { SectionWithHeader } from "./section-with-header";

export interface DetailShortcut {
  label: string;
  title: string;
  url: string;
}

export interface MaisDetalhesSectionProps {
  shortcuts: DetailShortcut[];
  /** Cidade sem portal municipal: página que explica o que falta e oferece o aviso de chegada. */
  avisoPortalMunicipalHref?: string;
}

/** Shortcuts para as páginas de detalhe; os números ficam nas próprias páginas. */
export function MaisDetalhesSection({
  shortcuts,
  avisoPortalMunicipalHref,
}: MaisDetalhesSectionProps) {
  // Três colunas só quando a lista fecha a grade; com 4 itens, duas colunas evitam o buraco.
  const colunas =
    shortcuts.length % 3 === 0 ? "md:grid-cols-3" : "md:grid-cols-2";
  return (
    <SectionWithHeader id="mais-detalhes" title="Mais detalhes">
      <ul className={`grid ${colunas} md:gap-x-8`}>
        {shortcuts.map((shortcut) => (
          <li
            key={shortcut.url}
            className="border-line border-b first:border-t md:border-t"
          >
            <Link
              href={shortcut.url}
              className="group text-ink flex min-h-16 items-center justify-between gap-3 py-3 no-underline"
            >
              <span className="flex min-w-0 flex-col">
                <span className="group-hover:text-brand font-semibold group-hover:underline">
                  {shortcut.label}
                </span>
                <span className="caption">{shortcut.title}</span>
              </span>
              <ChevronRight
                className="text-mute h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      {avisoPortalMunicipalHref ? (
        <p className="caption">
          Receitas e Despesas vêm do portal da Prefeitura, que ainda não está
          neste site.{" "}
          <Link href={avisoPortalMunicipalHref}>Quer ser avisado?</Link>
        </p>
      ) : null}
    </SectionWithHeader>
  );
}
