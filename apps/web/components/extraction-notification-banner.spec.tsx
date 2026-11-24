import { fireEvent, render, screen } from "@testing-library/react";
import posthog from "posthog-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExtractionNotificationBanner } from "./extraction-notification-banner";

let mockPathname = "/cidade-exemplo-zz";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("posthog-js", () => ({
  default: {
    capture: vi.fn(),
  },
}));

const mockSubscribe = vi.fn();
const mockPushState = {
  isSupported: true,
  isSubscribed: false,
  permission: "default" as NotificationPermission | "unsupported",
  isLoading: false,
  error: null as string | null,
  subscribe: mockSubscribe,
  unsubscribe: vi.fn(),
};

vi.mock("@/hooks/use-push-notifications", () => ({
  usePushNotifications: () => mockPushState,
}));

const portais = [
  {
    portalSlug: "cidade-exemplo-zz",
    displayName: "Prefeitura de Cidade Exemplo",
  },
];
const storageKey = "last_seen_extraction_cidade-exemplo-zz";

describe("ExtractionNotificationBanner Component", () => {
  beforeEach(() => {
    mockPathname = "/cidade-exemplo-zz";
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("silently saves extraction date and does not render banner on first ever visit (when localStorage is empty)", () => {
    const { container } = render(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(localStorage.getItem(storageKey)).toBe("2026-08-19");
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("does not render when lastExtractionDate is missing or matches localStorage", () => {
    localStorage.setItem(storageKey, "2026-08-19");

    const { container } = render(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders notification banner and captures view event when lastExtractionDate is newer than stored value", () => {
    localStorage.setItem(storageKey, "2026-08-01");

    render(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );

    expect(screen.getByText(/Novos dados disponíveis!/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Prefeitura de Cidade Exemplo/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/19\/08\/2026/)).toBeInTheDocument();
    expect(posthog.capture).toHaveBeenCalledWith("extraction_banner_viewed", {
      last_extraction_date: "2026-08-19",
      portal_name: "Prefeitura de Cidade Exemplo",
    });
  });

  it("saves new extraction date to localStorage and captures dismiss event on dismiss", () => {
    localStorage.setItem(storageKey, "2026-08-01");

    render(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );

    const dismissButton = screen.getByRole("button", { name: "Entendido" });
    fireEvent.click(dismissButton);

    expect(localStorage.getItem(storageKey)).toBe("2026-08-19");
    expect(
      screen.queryByText(/Novos dados disponíveis!/i),
    ).not.toBeInTheDocument();
    expect(posthog.capture).toHaveBeenCalledWith(
      "extraction_banner_dismissed",
      {
        last_extraction_date: "2026-08-19",
        portal_name: "Prefeitura de Cidade Exemplo",
      },
    );
  });

  it("does not render and does not touch localStorage when on root page ('/')", () => {
    mockPathname = "/";
    localStorage.setItem(storageKey, "2026-08-01");

    const { container } = render(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );

    expect(container).toBeEmptyDOMElement();
    expect(localStorage.getItem(storageKey)).toBe("2026-08-01");
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it("transitions seamlessly from root ('/') to portal ('/porciuncula_prefeitura') without hook errors", () => {
    mockPathname = "/";
    localStorage.setItem(storageKey, "2026-08-01");

    const { rerender } = render(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );

    expect(
      screen.queryByText(/Novos dados disponíveis!/i),
    ).not.toBeInTheDocument();

    // Now transition to municipal route
    mockPathname = "/cidade-exemplo-zz";
    rerender(
      <ExtractionNotificationBanner
        lastExtractionDate="2026-08-19"
        portais={portais}
      />,
    );

    expect(screen.getByText(/Novos dados disponíveis!/i)).toBeInTheDocument();
    expect(posthog.capture).toHaveBeenCalledWith("extraction_banner_viewed", {
      last_extraction_date: "2026-08-19",
      portal_name: "Prefeitura de Cidade Exemplo",
    });
  });
});
