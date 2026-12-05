import { beforeEach, describe, expect, it, vi } from "vitest";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));

vi.mock("kysely", async (importOriginal) => {
  const actual = await importOriginal<typeof import("kysely")>();
  return {
    ...actual,
    sql: Object.assign(() => ({ execute }), actual.sql),
  };
});

vi.mock("../../client", () => ({ db: {} }));

import { getPortalSlugs } from "../metadata";

describe("getPortalSlugs", () => {
  beforeEach(() => {
    execute.mockReset();
  });

  it("devolve os slugs do cadastro", async () => {
    execute.mockResolvedValue({
      rows: [{ portal_slug: "cidade-a-zz" }, { portal_slug: "cidade-b-zz" }],
    });

    await expect(getPortalSlugs()).resolves.toEqual([
      "cidade-a-zz",
      "cidade-b-zz",
    ]);
  });

  it("cadastro vazio devolve lista vazia, sem inventar município", async () => {
    execute.mockResolvedValue({ rows: [] });

    await expect(getPortalSlugs()).resolves.toEqual([]);
  });

  it("falha da consulta propaga em vez de virar lista vazia", async () => {
    execute.mockRejectedValue(new Error("conexão recusada"));

    await expect(getPortalSlugs()).rejects.toThrow("conexão recusada");
  });
});
