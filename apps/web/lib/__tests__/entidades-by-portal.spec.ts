import { describe, expect, it, vi } from "vitest";
import { loadEntidadesByPortal } from "../entidades-by-portal";

describe("loadEntidadesByPortal", () => {
  it("falha de um portal degrada só o dele e não derruba os outros", async () => {
    const reportError = vi.fn();
    const fetchEntidades = vi.fn(async (slug: string) => {
      if (slug === "cidade-b-zz") throw new Error("coluna ausente");
      return [{ id: `${slug}-1` }];
    });

    const result = await loadEntidadesByPortal(
      ["cidade-a-zz", "cidade-b-zz", "cidade-c-zz"],
      fetchEntidades,
      reportError,
    );

    expect(result).toEqual({
      "cidade-a-zz": [{ id: "cidade-a-zz-1" }],
      "cidade-b-zz": [],
      "cidade-c-zz": [{ id: "cidade-c-zz-1" }],
    });
    expect(reportError).toHaveBeenCalledOnce();
    expect(reportError).toHaveBeenCalledWith("cidade-b-zz", expect.any(Error));
  });

  it("sem portais devolve objeto vazio", async () => {
    expect(await loadEntidadesByPortal([], vi.fn(), vi.fn())).toEqual({});
  });

  it("reportError que lança também não derruba o layout: só aquele portal fica com []", async () => {
    const reportError = vi.fn(() => {
      throw new Error("telemetria quebrada");
    });
    const fetchEntidades = vi.fn(async (slug: string) => {
      if (slug === "cidade-b-zz") throw new Error("timeout");
      return [{ id: `${slug}-1` }];
    });

    const result = await loadEntidadesByPortal(
      ["cidade-a-zz", "cidade-b-zz"],
      fetchEntidades,
      reportError,
    );

    expect(result).toEqual({
      "cidade-a-zz": [{ id: "cidade-a-zz-1" }],
      "cidade-b-zz": [],
    });
  });
});
