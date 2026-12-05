import { describe, expect, it } from "vitest";
import { requirePortalSlug } from "../cli-portal";

describe("requirePortalSlug", () => {
  it("devolve o slug informado sem espaços", () => {
    expect(requirePortalSlug(" cidade-exemplo-zz ", "x")).toBe(
      "cidade-exemplo-zz",
    );
  });

  it.each([undefined, "", "   "])(
    "falha com uso claro quando vem %j",
    (value) => {
      expect(() =>
        requirePortalSlug(value, "digest:send --portal <slug>"),
      ).toThrow(/--portal é obrigatório.*digest:send --portal <slug>/);
    },
  );
});
