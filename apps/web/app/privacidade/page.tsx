import { AlertBox } from "@transparencia/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalPagesLinks } from "@/components/portal-pages-links";
import { env } from "@/env";
import { urlLegislacao } from "@/lib/constants/legislacao";

const baseUrl = env.NEXT_PUBLIC_APP_URL ?? "https://maistransparencia.com";

const LGPD_URL = urlLegislacao("lgpd");
const CONTACT_EMAIL = "privacidade@maistransparencia.com";

export const metadata: Metadata = {
  title: "Política de Privacidade | MaisTransparencia",
  description:
    "Política de Privacidade do MaisTransparencia: coleta mínima de dados (apenas e-mail com double opt-in), telemetria anônima, não-comercialização e direitos do titular conforme a LGPD (Lei 13.709/2018).",
  alternates: { canonical: `${baseUrl}/privacidade` },
};

export const dynamic = "force-static";

const sections = [
  { id: "dados-coletados", title: "Dados coletados" },
  { id: "finalidade", title: "Finalidade e base legal" },
  { id: "telemetria", title: "Telemetria anônima" },
  { id: "nao-comercializacao", title: "Não-comercialização" },
  { id: "direitos", title: "Direitos do titular" },
  { id: "contato", title: "Contato" },
] as const;

const commitments = [
  "Coletamos apenas seu e-mail, e só se você se inscrever no boletim ou no aviso de dados da cidade.",
  "Inscrição confirmada por link enviado a você (double opt-in).",
  "Telemetria anônima, sem rastreamento entre sites.",
  "Seus dados nunca são vendidos, alugados ou compartilhados.",
];

function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}

function Section({ index, children }: { index: number; children: ReactNode }) {
  const { id, title } = sections[index];
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="border-line scroll-mt-24 border-t pt-10 first:border-t-0 first:pt-0"
    >
      <h2 id={`${id}-title`} className="flex items-baseline gap-3">
        <span className="text-brand-text text-base font-medium tabular-nums">
          {index + 1}.
        </span>
        {title}
      </h2>
      <div className="space-y-4 pt-3">{children}</div>
    </section>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="text-brand-text mt-0.5 h-5 w-5 flex-none"
    >
      <path
        fillRule="evenodd"
        d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.5 7.57a1 1 0 0 1-1.42.002l-3.5-3.5a1 1 0 1 1 1.414-1.414l2.79 2.79 6.796-6.856a1 1 0 0 1 1.414-.006Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export default function PrivacidadePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-20">
      {/* Cabeçalho */}
      <header className="max-w-3xl">
        <h1>Política de Privacidade</h1>
        <p className="text-mute2 mt-4 text-sm">
          Última atualização: <time dateTime="2026-09">setembro de 2026</time>
        </p>
        <p className="text-mute mt-6 text-lg leading-8">
          O{" "}
          <strong className="text-ink font-semibold">MaisTransparencia</strong>{" "}
          tem compromisso firme com a privacidade dos cidadãos que utilizam a
          plataforma. Esta política descreve quais dados são coletados, com qual
          finalidade e como são protegidos, em conformidade com a{" "}
          <a
            href={LGPD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-text decoration-brand/40 hover:decoration-brand font-medium underline underline-offset-4"
          >
            Lei Geral de Proteção de Dados Pessoais (Lei 13.709/2018)
          </a>
          .
        </p>
        <div className="mt-4">
          <PortalPagesLinks />
        </div>
      </header>

      {/* Resumo */}
      <aside
        aria-labelledby="resumo-title"
        className="panel panel-brand mt-10 max-w-3xl"
      >
        <h2 id="resumo-title">Em resumo</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {commitments.map((item) => (
            <li key={item} className="text-ink flex gap-3 text-sm leading-6">
              <CheckIcon />
              {item}
            </li>
          ))}
        </ul>
      </aside>

      <div className="mt-14 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16">
        {/* Sumário */}
        <nav aria-label="Seções desta política" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-ink text-sm font-semibold">Nesta página</p>
            <ol className="border-line mt-4 space-y-1 border-l">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="text-mute hover:border-brand hover:text-ink focus-visible:ring-focus-ring -ml-px flex gap-2 border-l border-transparent py-1.5 pl-4 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className="text-mute3 tabular-nums">{i + 1}.</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        {/* Conteúdo */}
        <article className="max-w-3xl space-y-10">
          <Section index={0}>
            <p>
              O MaisTransparencia adota o princípio da{" "}
              <strong>coleta mínima</strong>: apenas os dados estritamente
              necessários para as funcionalidades oferecidas são solicitados.
            </p>
            <ul className="list-text">
              <li>
                <strong>Endereço de e-mail (voluntário):</strong> coletado
                exclusivamente quando o cidadão opta por se inscrever no boletim
                cívico informativo ou no aviso de que os dados de uma cidade
                chegaram ao portal. O cadastro exige confirmação individual por
                meio de link exclusivo enviado à caixa postal do solicitante (
                <strong>double opt-in</strong>), impedindo inscrições indevidas
                por terceiros.
              </li>
              <li>
                <strong>Dados de navegação anônimos:</strong> métricas agregadas
                de uso para melhoria contínua da plataforma (detalhadas em{" "}
                <a href="#telemetria">Telemetria anônima</a>). Nenhum dado
                pessoal identificável é retido neste processo.
              </li>
            </ul>
            <AlertBox type="info" title="Não são coletados">
              nome completo, CPF, endereço físico, telefone, dados bancários ou
              qualquer outra informação pessoal sensível.
            </AlertBox>
          </Section>

          <Section index={1}>
            <p>
              O tratamento dos dados pessoais coletados (endereço de e-mail) tem
              finalidade exclusiva e declarada:
            </p>
            <dl className="divide-line border-line mt-6 divide-y border-y">
              <div className="grid gap-1 px-5 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
                <dt className="text-ink text-sm font-semibold">Finalidade</dt>
                <dd className="text-mute text-sm leading-6">
                  Envio de boletins informativos cívicos sobre a execução
                  orçamentária, alertas fiscais e atualizações do portal
                  MaisTransparencia, e aviso de quando uma cidade que ainda não
                  tem os dados do portal da Prefeitura passar a tê-los. A
                  inscrição é por cidade, e o cancelamento vale para os dois
                  usos.
                </dd>
              </div>
              <div className="grid gap-1 px-5 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
                <dt className="text-ink text-sm font-semibold">
                  Base legal
                  <span className="text-mute2 block font-normal">
                    LGPD, Art. 7.º, I
                  </span>
                </dt>
                <dd className="text-mute text-sm leading-6">
                  Consentimento expresso e inequívoco do titular dos dados,
                  obtido por meio do processo de double opt-in.
                </dd>
              </div>
            </dl>
          </Section>

          <Section index={2}>
            <p>
              Para medir o impacto cívico e aprimorar a experiência do portal,
              utilizamos telemetria anônima por meio do{" "}
              <ExternalLink href="https://posthog.com">PostHog</ExternalLink>,
              configurado com as seguintes salvaguardas de privacidade:
            </p>
            <ul className="list-text">
              <li>
                <strong>Sem identificação pessoal:</strong> nenhum dado
                nominativo é coletado.
              </li>
              <li>
                <strong>Sem rastreamento entre sites:</strong> a telemetria é
                restrita ao domínio do portal.
              </li>
              <li>
                <strong>Dados agregados:</strong> apenas métricas de fluxo de
                navegação entre seções (por exemplo, visitas à página de
                licitações e compartilhamentos cívicos).
              </li>
              <li>
                <strong>Sem comercialização</strong> ou repasse a anunciantes.
              </li>
              <li>
                <strong>Relatos de erro ou sugestão:</strong> o texto que você
                escreve, o e-mail (só se você informar) e o endereço da página
                ficam guardados no banco de dados do portal, não no PostHog. Não
                guardamos seu IP nem dados do navegador nesse relato. O PostHog
                só registra, de forma anônima, que o formulário foi aberto, sem
                o conteúdo do relato. Guardamos o relato enquanto for necessário
                para analisá-lo; para pedir a exclusão, veja Direitos do titular
                e Contato. Não escreva CPF ou outros dados pessoais no texto.
              </li>
            </ul>
          </Section>

          <Section index={3}>
            <p>
              O MaisTransparencia <strong>jamais</strong>:
            </p>
            <ul className="list-text">
              <li>vende, aluga ou cede endereços de e-mail a terceiros;</li>
              <li>
                utiliza dados de contato para fins político-partidários,
                comerciais ou de marketing não relacionado à transparência
                pública;
              </li>
              <li>
                compartilha informações dos titulares com parceiros,
                patrocinadores ou quaisquer outras entidades.
              </li>
            </ul>
          </Section>

          <Section index={4}>
            <p>
              Em conformidade com o{" "}
              <ExternalLink href={`${LGPD_URL}#art18`}>
                Art. 18 da LGPD
              </ExternalLink>
              , o titular dos dados tem garantidos os seguintes direitos:
            </p>
            <ul className="list-text">
              <li>
                <strong>Cancelamento com 1 clique:</strong> o descadastramento
                do boletim pode ser feito a qualquer momento, pelo link presente
                em cada mensagem enviada (RFC 8058, List-Unsubscribe).
              </li>
              <li>
                <strong>Acesso:</strong> confirmação da existência de tratamento
                e acesso aos dados pessoais armazenados.
              </li>
              <li>
                <strong>Correção:</strong> atualização de dados incompletos ou
                desatualizados.
              </li>
              <li>
                <strong>Eliminação:</strong> exclusão dos dados pessoais
                tratados com base no consentimento, mediante solicitação.
              </li>
              <li>
                <strong>Revogação do consentimento:</strong> a qualquer momento,
                por procedimento simplificado e gratuito.
              </li>
            </ul>
          </Section>

          <Section index={5}>
            <p>
              Para exercer seus direitos como titular, esclarecer dúvidas ou
              solicitar a exclusão de dados pessoais, escreva para o e-mail
              oficial de privacidade.
            </p>
            <div className="mt-6">
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Enviar email para ${CONTACT_EMAIL}`}
                className="bg-brand-fill text-onink focus-visible:outline-focus-ring inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold shadow-sm transition-colors hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-4 w-4"
                >
                  <path d="M3 4a2 2 0 0 0-2 2v.217l9 5.4 9-5.4V6a2 2 0 0 0-2-2H3Z" />
                  <path d="m19 8.549-8.486 5.092a1 1 0 0 1-1.028 0L1 8.549V14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.549Z" />
                </svg>
                {CONTACT_EMAIL}
              </a>
            </div>
          </Section>
        </article>
      </div>
    </main>
  );
}
