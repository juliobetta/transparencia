"use client";

import { Button } from "@transparencia/ui";
import Link from "next/link";
import posthog from "posthog-js";
import { useState } from "react";

export interface AvisoDadosCidadeFormProps {
  portalSlug: string;
}

type Estado = "inicial" | "enviando" | "enviado" | "erro";

const MENSAGEM_FALHA = "Não deu certo agora. Tente de novo em instantes.";
const MENSAGEM_ENVIADO =
  "Se este e-mail ainda não estava inscrito, enviamos um pedido de confirmação. Veja a caixa de entrada e o spam.";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Inscrição na newsletter da cidade (double opt-in) para ser avisado quando os dados do portal municipal chegarem. */
export function AvisoDadosCidadeForm({
  portalSlug,
}: AvisoDadosCidadeFormProps) {
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [renderTime] = useState(() => Date.now());
  const [estado, setEstado] = useState<Estado>("inicial");
  const [mensagemErro, setMensagemErro] = useState("");

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!EMAIL_REGEX.test(email.trim())) {
      setEstado("erro");
      setMensagemErro("Digite um e-mail válido.");
      return;
    }
    setEstado("enviando");
    try {
      const resposta = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          portalSlug,
          b_empresa_url: honeypot,
          clientRenderTime: renderTime,
        }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        setEstado("erro");
        // Só o limite de tentativas tem texto próprio e seguro; o resto nunca mostra a mensagem crua da rota.
        setMensagemErro(
          resposta.status === 429 && typeof dados.error === "string"
            ? dados.error
            : MENSAGEM_FALHA,
        );
        return;
      }
      setEstado("enviado");
      try {
        posthog.capture("aviso_dados_cidade_inscrito", {
          portal_slug: portalSlug,
        });
      } catch {
        // Telemetria nunca bloqueia a inscrição
      }
    } catch {
      setEstado("erro");
      setMensagemErro(MENSAGEM_FALHA);
    }
  };

  if (estado === "enviado") {
    return <p role="status">{MENSAGEM_ENVIADO}</p>;
  }

  return (
    <form onSubmit={enviar} className="space-y-3" noValidate>
      <input
        type="text"
        name="b_empresa_url"
        value={honeypot}
        onChange={(evento) => setHoneypot(evento.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      <div className="space-y-1">
        <label htmlFor="aviso-dados-cidade-email" className="caption block">
          Seu e-mail
        </label>
        <input
          id="aviso-dados-cidade-email"
          type="email"
          required
          autoComplete="email"
          placeholder="seu.email@exemplo.com"
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          disabled={estado === "enviando"}
          className="border-line bg-page text-ink placeholder:text-mute2 focus-visible:outline-focus-ring min-h-11 w-full max-w-md rounded-md border px-3 py-2 text-sm focus-visible:outline-2 disabled:opacity-50"
        />
      </div>
      {estado === "erro" ? (
        <p role="alert" className="text-danger-text">
          {mensagemErro}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={estado === "enviando"}>
        {estado === "enviando" ? "Enviando..." : "Avise-me quando chegar"}
      </Button>
      <p className="caption">
        Só usamos seu e-mail para este aviso e para o boletim desta cidade.{" "}
        <Link href="/privacidade">Política de privacidade</Link>
      </p>
    </form>
  );
}
