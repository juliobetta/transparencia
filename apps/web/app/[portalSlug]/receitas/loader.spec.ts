import { describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  getEntidades: vi.fn(),
}));

vi.mock("@transparencia/db", () => dbMocks);

const { loadReceitasData } = await import("./loader");

describe("loadReceitasData", () => {
  it("dá 404 quando o portal não tem entidades (sem provedor municipal)", async () => {
    dbMocks.getEntidades.mockResolvedValue([]);

    await expect(
      loadReceitasData("portal_sem_entidades", {}),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });
});
