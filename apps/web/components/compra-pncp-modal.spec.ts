import { describe, expect, it } from "vitest";
import { pncpSearchUrlByProcess } from "./compra-pncp-modal";

describe("pncpSearchUrlByProcess", () => {
  it("busca pelo número sem zeros à esquerda e pelo ano", () => {
    expect(pncpSearchUrlByProcess("000145", 2026)).toBe(
      "https://pncp.gov.br/app/editais?q=145%2F2026",
    );
  });

  it("mantém número que não é só dígitos e o zero isolado", () => {
    expect(pncpSearchUrlByProcess("PE 099", 2025)).toBe(
      "https://pncp.gov.br/app/editais?q=PE%20099%2F2025",
    );
    expect(pncpSearchUrlByProcess("0", 2025)).toBe(
      "https://pncp.gov.br/app/editais?q=0%2F2025",
    );
  });
});
