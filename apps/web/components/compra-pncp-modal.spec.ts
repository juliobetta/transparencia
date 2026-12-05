import { describe, expect, it } from "vitest";
import { pncpSearchUrlByProcess } from "./compra-pncp-modal";

describe("pncpSearchUrlByProcess", () => {
  const municipio = { uf: "UF", codIbge: 1234567 };

  it("leva número com zeros, ano, UF e código IBGE do município", () => {
    expect(pncpSearchUrlByProcess("000020", 2026, municipio)).toBe(
      "https://pncp.gov.br/app/editais?q=000020%2F2026&ufs=UF&municipios=1234567&pagina=1&status=todos",
    );
  });

  it("sem código IBGE, busca só pelo número", () => {
    expect(pncpSearchUrlByProcess("000020", 2026, { uf: "UF" })).toBe(
      "https://pncp.gov.br/app/editais?q=000020%2F2026&pagina=1&status=todos",
    );
    expect(pncpSearchUrlByProcess("000020", 2026)).toBe(
      "https://pncp.gov.br/app/editais?q=000020%2F2026&pagina=1&status=todos",
    );
  });

  it("mantém número que não é só dígitos", () => {
    expect(pncpSearchUrlByProcess("PE 099", 2025)).toBe(
      "https://pncp.gov.br/app/editais?q=PE%20099%2F2025&pagina=1&status=todos",
    );
  });
});
