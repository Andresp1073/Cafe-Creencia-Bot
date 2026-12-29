import { describe, expect, it } from "vitest";

import {
  catalogPageCallback,
  flavorCallback,
  flavorsPageCallback,
  parsePage,
  presentationCallback,
  presentationsPageCallback,
  pricesPageCallback,
  productCallback,
  productQuantityCallback,
} from "../../src/utils/callback-data.js";

describe("parsePage", () => {
  it("acepta paginas validas", () => {
    expect(parsePage("1")).toBe(1);
    expect(parsePage("1000")).toBe(1000);
    expect(parsePage("001")).toBe(1);
  });

  it("rechaza paginas invalidas", () => {
    expect(parsePage(undefined)).toBeNull();
    expect(parsePage("")).toBeNull();
    expect(parsePage("0")).toBeNull();
    expect(parsePage("1001")).toBeNull();
    expect(parsePage("abc")).toBeNull();
    expect(parsePage("-1")).toBeNull();
  });
});

describe("constructores de callback", () => {
  it("generan datos estables para productos", () => {
    expect(catalogPageCallback(2)).toBe("cat:page:2");
    expect(productCallback(1, "prod_clasico")).toBe("prod:1:prod_clasico");
  });

  it("generan datos estables para sabores y presentaciones", () => {
    expect(flavorsPageCallback(1)).toBe("flav:page:1");
    expect(flavorCallback(3, "flv_chocolate")).toBe("flav:3:flv_chocolate");
    expect(presentationsPageCallback(2)).toBe("pres:page:2");
    expect(presentationCallback(1, "prs_250")).toBe("pres:1:prs_250");
    expect(pricesPageCallback(4)).toBe("prices:4");
  });

  it("normaliza paginas fuera de rango y valida identificadores", () => {
    expect(catalogPageCallback(0)).toBe("cat:page:1");
    expect(catalogPageCallback(5000)).toBe("cat:page:1");
    expect(() => productCallback(1, "id con espacios")).toThrow(/Identificador invalido/);
  });

  it("mantiene los callbacks de cantidad dentro del limite de Telegram", () => {
    const cuid = "a".repeat(25);
    const callback = productQuantityCallback(1000, cuid, cuid, 99, "stay");

    expect(callback).toBe(`pq:1000:${cuid}:${cuid}:99:s`);
    expect(new TextEncoder().encode(callback).length).toBeLessThanOrEqual(64);
  });
});
