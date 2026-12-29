import { describe, expect, it } from "vitest";

import {
  availabilityLabel,
  escapeHtml,
  formatCop,
  formatPriceRange,
  formatWeight,
  isValidImageUrl,
  truncateText,
} from "../../src/utils/format.js";

describe("formatCop", () => {
  it("formatea pesos colombianos sin decimales", () => {
    expect(formatCop(185000)).toBe("$ 1.850 COP");
    expect(formatCop(0)).toBe("$ 0 COP");
  });

  it("conserva centavos cuando existen", () => {
    expect(formatCop(105050)).toBe("$ 1.050,50 COP");
  });

  it("maneja valores invalidos", () => {
    expect(formatCop(Number.NaN)).toBe("Precio no disponible");
    expect(formatCop(1.5)).toBe("Precio no disponible");
  });
});

describe("availabilityLabel", () => {
  it("distingue stock desconocido, agotado y disponible", () => {
    expect(availabilityLabel(null)).toBe("Disponible");
    expect(availabilityLabel(0)).toBe("Agotado");
    expect(availabilityLabel(4)).toBe("Disponible: 4 und.");
  });
});

describe("formatPriceRange", () => {
  it("devuelve un precio unico o un rango", () => {
    expect(formatPriceRange([])).toBe("Precio no disponible");
    expect(formatPriceRange([185000])).toBe("$ 1.850 COP");
    expect(formatPriceRange([185000, 320000])).toBe("$ 1.850 COP - $ 3.200 COP");
  });
});

describe("utilidades de texto", () => {
  it("formatea peso y trunca texto", () => {
    expect(formatWeight(250)).toBe("250 g");
    expect(truncateText("Café Creencia", 20)).toBe("Café Creencia");
    expect(truncateText("Café Creencia", 8)).toBe("Café Cr…");
  });

  it("escapa HTML", () => {
    expect(escapeHtml("<b>Café & Creencia</b>")).toBe("&lt;b&gt;Café &amp; Creencia&lt;/b&gt;");
  });

  it("valida URLs de imagen", () => {
    expect(isValidImageUrl("https://cdn.example.com/a.jpg")).toBe(true);
    expect(isValidImageUrl("http://cdn.example.com/a.jpg")).toBe(true);
    expect(isValidImageUrl("ftp://cdn.example.com/a.jpg")).toBe(false);
    expect(isValidImageUrl("no-es-url")).toBe(false);
    expect(isValidImageUrl(null)).toBe(false);
  });
});
