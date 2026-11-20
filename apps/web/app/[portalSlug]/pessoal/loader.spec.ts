import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  getEntidades: vi.fn(),
}));

vi.mock("@transparencia/db", () => dbMocks);

const { loadPessoalData } = await import("./loader");

describe("loadPessoalData", () => {
  it("dá 404 quando o portal não tem entidades (sem provedor municipal)", async () => {
    dbMocks.getEntidades.mockResolvedValue([]);

    await expect(
      loadPessoalData("portal_sem_entidades", {}),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });
});
