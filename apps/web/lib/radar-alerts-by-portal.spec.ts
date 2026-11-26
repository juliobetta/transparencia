import { describe, expect, it } from "vitest";
import { buildRadarAlertsByPortal } from "./radar-alerts-by-portal";

describe("buildRadarAlertsByPortal", () => {
  const portais = [
    { portalSlug: "cidade-com-provedor", baseHost: "portal.exemplo.gov.br" },
    { portalSlug: "cidade-sem-provedor", baseHost: "" },
    { portalSlug: "cidade-host-em-branco", baseHost: "   " },
  ];
  const contagens: Array<Record<number, number>> = [
    { 2025: 4 },
    { 2025: 2, 2026: 1 },
    { 2024: 3 },
  ];

  it("mantém a contagem das cidades com portal municipal", () => {
    expect(
      buildRadarAlertsByPortal(portais, contagens)["cidade-com-provedor"],
    ).toEqual({
      2025: 4,
    });
  });

  it("deixa sem contagem as cidades sem portal municipal, mesmo com alertas no mart", () => {
    const resultado = buildRadarAlertsByPortal(portais, contagens);

    expect(resultado["cidade-sem-provedor"]).toEqual({});
    expect(resultado["cidade-host-em-branco"]).toEqual({});
  });

  it("contagem ausente vira objeto vazio", () => {
    expect(
      buildRadarAlertsByPortal(portais.slice(0, 1), [undefined])[
        "cidade-com-provedor"
      ],
    ).toEqual({});
  });
});
