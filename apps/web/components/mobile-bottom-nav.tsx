"use client";

import {
  buildNavUrl,
  buildTemasNavItems,
  cn,
  findPortalBySegment,
  type MultiSelectOption,
  type PortalOption,
} from "@transparencia/ui";
import { LayoutDashboard, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import type React from "react";
import { useMobileNav } from "@/components/mobile-nav-context";

export interface PortalTabItem {
  readonly id: string;
  readonly path: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number | string;
  }>;
}

const TEMAS_PRIMARIOS_IDS = ["saude", "educacao", "obras"];

export const PRIMARY_NAV_TABS: readonly PortalTabItem[] = [
  {
    id: "visao-geral",
    path: "/",
    label: "Visão Geral",
    shortLabel: "Início",
    icon: LayoutDashboard,
  },
  ...buildTemasNavItems({ previdencia: { habilitado: false } })
    .filter((tema) => TEMAS_PRIMARIOS_IDS.includes(tema.id))
    .map((tema) => ({
      id: tema.id,
      path: tema.href,
      label: tema.name,
      shortLabel: tema.shortName,
      icon: tema.icon,
    })),
];

export function isTabActive(
  pathname: string | null,
  tabPath: string,
  portalSlug?: string,
): boolean {
  if (!pathname) {
    return tabPath === "/";
  }

  const slugPrefix = portalSlug ? `/${portalSlug}` : "";

  const cleanPath =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  if (tabPath === "/") {
    return cleanPath === "/" || (slugPrefix !== "" && cleanPath === slugPrefix);
  }

  const fullTabPath = `${slugPrefix}${tabPath}`;
  return (
    cleanPath === fullTabPath ||
    cleanPath === tabPath ||
    cleanPath.startsWith(`${fullTabPath}/`) ||
    cleanPath.startsWith(`${tabPath}/`)
  );
}

export function resolveActiveTabIndex(
  pathname: string | null,
  portalSlug?: string,
): number {
  if (!pathname) {
    return 0;
  }

  for (let i = 0; i < PRIMARY_NAV_TABS.length; i++) {
    if (isTabActive(pathname, PRIMARY_NAV_TABS[i].path, portalSlug)) {
      return i;
    }
  }

  // Se a rota ativa não pertencer às abas primárias, retorna 4 ("Mais")
  return PRIMARY_NAV_TABS.length;
}

export interface MobileBottomNavProps {
  portalSlug?: string;
  anoInicial?: number;
  entidades?: MultiSelectOption[] | string[];
  radarAlertCount?: number;
  radarAlertsCountByYear?: Record<number, number>;
  radarAlertsByPortal?: Record<string, Record<number, number>>;
  portais?: PortalOption[];
  previdencia?: {
    habilitado: boolean;
    sigla: string;
    nome?: string;
  };
}

export function MobileBottomNav({
  portalSlug,
  radarAlertCount,
  radarAlertsCountByYear,
  radarAlertsByPortal,
  portais,
  previdencia: _previdencia,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const { isMenuOpen, toggleMenu } = useMobileNav();
  const currentYear = String(new Date().getFullYear());

  const [ano] = useQueryState(
    "ano",
    parseAsString.withDefault(currentYear).withOptions({ shallow: false }),
  );
  const [entidadesParam] = useQueryState(
    "entidades",
    parseAsString.withOptions({ shallow: false }),
  );

  const selectedEntidades = entidadesParam
    ? entidadesParam.split(",").filter(Boolean)
    : [];

  const segments = (pathname || "").split("/").filter(Boolean);
  const activePortalSlug = (() => {
    if (segments.length > 0) {
      const firstSegment = segments[0];
      const match = findPortalBySegment(portais, firstSegment);
      if (match) return match.portalSlug;
    }
    return portalSlug;
  })();

  const activeAlertCount = (() => {
    const alertsMap =
      (activePortalSlug
        ? radarAlertsByPortal?.[activePortalSlug]
        : undefined) ?? radarAlertsCountByYear;
    if (alertsMap) {
      const yearNum = Number.parseInt(ano, 10);
      if (Number.isFinite(yearNum) && alertsMap[yearNum] !== undefined) {
        return alertsMap[yearNum];
      }
      return 0;
    }
    return radarAlertCount ?? 0;
  })();

  const activeIndex = resolveActiveTabIndex(pathname, activePortalSlug);
  const isMoreActive = activeIndex === PRIMARY_NAV_TABS.length || isMenuOpen;

  const isRootPage = !pathname || pathname === "/";
  if (isRootPage) {
    return null;
  }

  return (
    <nav
      aria-label="Navegação móvel"
      className="border-line bg-page/95 fixed right-0 bottom-0 left-0 z-30 border-t px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-1">
        {PRIMARY_NAV_TABS.map((tab, index) => {
          const isActive = !isMenuOpen && activeIndex === index;
          const Icon = tab.icon;
          const href = buildNavUrl({
            path: tab.path,
            slug: activePortalSlug,
            exercice: ano,
            entidades: selectedEntidades,
          });

          return (
            <Link
              key={tab.id}
              href={href}
              aria-label={tab.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-h-[44px] flex-1 touch-manipulation flex-col items-center justify-center rounded-lg px-1 py-1 text-center transition-colors",
                isActive
                  ? "bg-brand/10 text-brand-text font-bold"
                  : "text-mute2 hover:text-ink active:bg-line2 font-medium",
              )}
            >
              <Icon
                className={cn(
                  "h-5 w-5 shrink-0 transition-transform",
                  isActive && "text-brand-text scale-110",
                )}
                strokeWidth={isActive ? 2.2 : 1.8}
              />
              <span className="mt-0.5 block truncate text-[10px] leading-tight font-medium">
                {tab.shortLabel}
              </span>
            </Link>
          );
        })}

        {/* 5ª Aba: Mais / Fechar (abre ou fecha o menu lateral completo) */}
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            toggleMenu();
          }}
          aria-label={
            isMenuOpen ? "Fechar menu de seções" : "Mais opções e seções"
          }
          aria-expanded={isMenuOpen}
          className={cn(
            "flex min-h-[44px] flex-1 touch-manipulation flex-col items-center justify-center rounded-lg px-1 py-1 text-center transition-colors",
            isMoreActive
              ? "bg-brand/10 text-brand-text font-bold"
              : "text-mute2 hover:text-ink active:bg-line2 font-medium",
          )}
        >
          <div className="relative inline-flex items-center justify-center">
            {isMenuOpen ? (
              <X
                className="text-brand-text h-5 w-5 shrink-0 scale-110 transition-transform"
                strokeWidth={2.2}
              />
            ) : (
              <Menu
                className={cn(
                  "h-5 w-5 shrink-0 transition-transform",
                  isMoreActive && "text-brand-text scale-110",
                )}
                strokeWidth={isMoreActive ? 2.2 : 1.8}
              />
            )}
            {activeAlertCount > 0 && !isMenuOpen && (
              <span
                role="status"
                data-testid="radar-alert-dot"
                className="absolute -top-0.5 -right-0.5 flex h-2 w-2"
                aria-label={`${activeAlertCount} alertas críticos no Radar`}
              >
                <span className="bg-danger-fill absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping motion-reduce:animate-none" />
                <span className="bg-danger-fill relative inline-flex h-2 w-2 rounded-full motion-safe:animate-pulse motion-reduce:animate-none" />
              </span>
            )}
          </div>
          <span className="mt-0.5 block truncate text-[10px] leading-tight font-medium">
            {isMenuOpen ? "Fechar" : "Mais"}
          </span>
        </button>
      </div>
    </nav>
  );
}
