import { describe, expect, it } from "vitest";
import {
  getAnosComSiope,
  getAnosComSiops,
} from "../anos-com-indicadores-nacionais";

describe("anos com indicadores nacionais", () => {
  it("portal vazio devolve lista vazia sem consultar o banco", async () => {
    expect(await getAnosComSiops("")).toEqual([]);
    expect(await getAnosComSiope("")).toEqual([]);
  });
});
