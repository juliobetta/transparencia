"use client";

import { findPortalBySegment, type PortalOption } from "@transparencia/ui";
import { Bell, X } from "lucide-react";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { urlLegislacao } from "@/lib/constants/legislacao";

export interface PushNotificationPromptProps {
  portalSlug?: string;
  /** Cadastro de portais: sem `portalSlug`, o município ativo vem do primeiro segmento da URL. */
  portais?: PortalOption[];
  cooldownDays?: number;
  minPageViews?: number;
  delayMs?: number;
}

const DEFAULT_COOLDOWN_DAYS = 30;

function getDismissedStorageKey(portalSlug: string): string {
  return `push_prompt_dismissed_at_${portalSlug}`;
}

function safeGetLocalStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetLocalStorage(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or security errors
  }
}

function safeGetSessionStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetSessionStorage(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or security errors
  }
}

export function PushNotificationPrompt({
  portais,
  portalSlug: explicitPortalSlug,
  ...props
}: PushNotificationPromptProps) {
  const pathname = usePathname();
  const portalSlug =
    explicitPortalSlug ??
    findPortalBySegment(portais, (pathname || "").split("/").filter(Boolean)[0])
      ?.portalSlug;
  // Sem portal ativo (ex.: página raiz) não há a quem associar a inscrição.
  if (!portalSlug) return null;
  return <PushNotificationPromptContent portalSlug={portalSlug} {...props} />;
}

function PushNotificationPromptContent({
  portalSlug,
  cooldownDays = DEFAULT_COOLDOWN_DAYS,
  minPageViews = 0,
  delayMs = 0,
}: Omit<PushNotificationPromptProps, "portais" | "portalSlug"> & {
  portalSlug: string;
}) {
  const pathname = usePathname();
  const { isSupported, isSubscribed, permission, isLoading, subscribe } =
    usePushNotifications({ portalSlug });

  const [isDismissed, setIsDismissed] = useState(true);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const impressionCapturedRef = useRef(false);
  const storageKey = getDismissedStorageKey(portalSlug);

  useEffect(() => {
    if (typeof window === "undefined" || !pathname) return;
    const rawViews = safeGetSessionStorage("session_page_views");
    const nextViews = (rawViews ? Number(rawViews) : 0) + 1;
    safeSetSessionStorage("session_page_views", String(nextViews));
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined" || !pathname) return;

    if (!isSupported || isLoading) {
      setIsDismissed(true);
      return;
    }

    // Se já inscrito ou permissão negada/concedida, não exibe
    if (isSubscribed || permission === "denied" || permission === "granted") {
      setIsDismissed(true);
      return;
    }

    const dismissedTimestamp =
      safeGetLocalStorage(storageKey) ??
      safeGetLocalStorage("push_prompt_dismissed_at");
    if (dismissedTimestamp) {
      const dismissedAt = Number(dismissedTimestamp);
      const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
      if (Date.now() - dismissedAt < cooldownMs) {
        setIsDismissed(true);
        return;
      }
    }

    // Se minPageViews estiver configurado, exige que o usuário tenha navegado o mínimo de páginas
    if (minPageViews > 0) {
      const currentViews = Number(
        safeGetSessionStorage("session_page_views") ?? "0",
      );
      if (currentViews < minPageViews) {
        setIsDismissed(true);
        return;
      }
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const showPrompt = () => {
      setIsDismissed(false);
      safeSetSessionStorage("is_push_prompt_open", "true");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("push-prompt:state", { detail: { isOpen: true } }),
        );
      }
      if (!impressionCapturedRef.current) {
        impressionCapturedRef.current = true;
        posthog.capture("push_prompt_impression", {
          portal_slug: portalSlug,
        });
      }
    };

    if (delayMs > 0) {
      timer = setTimeout(showPrompt, delayMs);
      return () => {
        if (timer) clearTimeout(timer);
        safeSetSessionStorage("is_push_prompt_open", "false");
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("push-prompt:state", { detail: { isOpen: false } }),
          );
        }
      };
    }

    showPrompt();
    return () => {
      safeSetSessionStorage("is_push_prompt_open", "false");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("push-prompt:state", { detail: { isOpen: false } }),
        );
      }
    };
  }, [
    isSupported,
    isSubscribed,
    permission,
    isLoading,
    cooldownDays,
    minPageViews,
    delayMs,
    pathname,
    portalSlug,
    storageKey,
  ]);

  const handleDismiss = useCallback(() => {
    safeSetLocalStorage(storageKey, String(Date.now()));
    safeSetSessionStorage("is_push_prompt_open", "false");
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("push-prompt:state", { detail: { isOpen: false } }),
      );
    }
    setIsDismissed(true);
    posthog.capture("push_prompt_dismissed", {
      portal_slug: portalSlug,
    });
  }, [portalSlug, storageKey]);

  const handleAccept = useCallback(async () => {
    setIsSubscribing(true);
    try {
      posthog.capture("push_prompt_accepted", {
        portal_slug: portalSlug,
      });

      const success = await subscribe();
      safeSetSessionStorage("is_push_prompt_open", "false");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("push-prompt:state", { detail: { isOpen: false } }),
        );
      }
      if (success) {
        setIsDismissed(true);
      } else {
        // Se a permissão foi negada no diálogo nativo ou houve erro, aplica cooldown e fecha o prompt
        safeSetLocalStorage(storageKey, String(Date.now()));
        setIsDismissed(true);
      }
    } finally {
      setIsSubscribing(false);
    }
  }, [subscribe, portalSlug, storageKey]);

  useEffect(() => {
    if (isDismissed) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleDismiss();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDismissed, handleDismiss]);

  if (isDismissed) {
    return null;
  }

  return (
    <section
      aria-label="Consentimento de Notificações Cívicas"
      className="border-line bg-page text-ink ring-ink/5 fixed right-4 bottom-24 z-50 max-w-md rounded-lg border p-4 shadow-2xl ring-1 sm:right-6 md:bottom-6"
    >
      <div className="flex items-start gap-3.5">
        <div className="bg-brand/10 text-brand-text flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
          <Bell className="h-5 w-5" aria-hidden="true" />
        </div>

        <div className="flex-1 space-y-1.5">
          <div className="flex items-center justify-between">
            <h3>Notificações de Contas Públicas</h3>
            <button
              type="button"
              onClick={handleDismiss}
              className="text-mute3 hover:bg-line2 hover:text-mute focus:ring-focus-ring rounded-md p-1 transition-colors focus:ring-2 focus:outline-none"
              aria-label="Fechar aviso de notificações"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-mute text-xs leading-relaxed">
            Acompanhe em tempo real novos gastos, empenhos e liquidações da
            prefeitura com a frequência exigida pelo{" "}
            <a
              href={urlLegislacao("lrf", "art48a")}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-text font-medium underline transition-colors hover:opacity-80"
            >
              Art. 48-A da LC 101/2000 (LRF)
            </a>
            .
          </p>

          <div className="flex items-center gap-2 pt-1.5">
            <button
              type="button"
              onClick={handleAccept}
              disabled={isSubscribing || isLoading}
              className="bg-brand-fill text-onink cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold shadow-sm transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubscribing ? "Ativando..." : "Ativar Notificações"}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="border-line bg-page text-mute hover:bg-line2 hover:text-ink cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors"
            >
              Agora não
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
