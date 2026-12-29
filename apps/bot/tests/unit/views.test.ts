import { describe, expect, it } from "vitest";

import { buildCatalogView } from "../../src/bot/views/catalog.view.js";
import {
  buildFlavorDetailView,
  buildFlavorUnavailableView,
  buildFlavorsView,
} from "../../src/bot/views/flavors.view.js";
import { buildWelcomeView } from "../../src/bot/views/main.view.js";
import { buildOrderNotification } from "../../src/bot/views/notification.view.js";
import {
  buildPresentationDetailView,
  buildPresentationUnavailableView,
  buildPresentationsView,
} from "../../src/bot/views/presentations.view.js";
import { buildPricesView } from "../../src/bot/views/prices.view.js";
import { buildProductUnavailableView, buildProductView } from "../../src/bot/views/product.view.js";
import {
  chocolateFlavor,
  classicProduct,
  largePresentation,
  makeProductsPage,
  makeVariantsPage,
  pricedVariant,
  smallPresentation,
  specialProduct,
} from "../fixtures/catalog.js";

const allCallbacks = (keyboard: { inline_keyboard: { callback_data: string }[][] }) =>
  keyboard.inline_keyboard.flat().map((button) => button.callback_data);

describe("vistas de catalogo y producto", () => {
  it("muestra el titulo y deja los productos y la paginacion en los botones", () => {
    const view = buildCatalogView(makeProductsPage(), 1);
    const buttonLabels = view.keyboard.inline_keyboard.flat().map((button) => button.text);

    expect(view.text).toBe("☕ <b>Nuestro catálogo</b>");
    expect(view.text).not.toContain("Página");
    expect(view.text).not.toContain("Selecciona un producto");
    expect(view.text).not.toContain("Café Creencia Clásico");
    expect(buttonLabels).toContain("Ver Café Creencia Clásico");
    expect(view.text).not.toContain("$ 1.850 COP");
    expect(view.text).not.toContain("2 variantes disponibles");
    expect(view.text).not.toContain("Mezcla de la casa");
    expect(allCallbacks(view.keyboard)).toContain("prod:1:prod_clasico");
    expect(allCallbacks(view.keyboard)).toContain("menu:main");
  });

  it("maneja catalogo vacio y paginas fuera de rango", () => {
    const empty = buildCatalogView(makeProductsPage([], { total: 0, totalPages: 0 }), 1);
    const outOfRange = buildCatalogView(makeProductsPage(), 5);

    expect(empty.text).toContain("se está preparando");
    expect(outOfRange.text).toContain("ya no está disponible");
    expect(allCallbacks(outOfRange.keyboard)).toContain("cat:page:1");
  });

  it("muestra el detalle del producto sin preseleccionar una presentación", () => {
    const view = buildProductView(classicProduct, 2);

    expect(view.photoUrl).toBe("https://cdn.example.com/products/clasico.jpg");
    expect(view.text).toBe(
      [
        "<b>☕ Café Creencia Clásico</b>",
        "",
        "<b>Presentaciones disponibles</b>",
        "",
        "• <b>250 g — $1.850 COP</b>",
        "Disponibilidad: Disponible",
        "",
        "• <b>500 g — $3.200 COP</b>",
        "Disponibles: 3 unidades",
        "",
        "Selecciona una presentación para continuar.",
      ].join("\n"),
    );
    expect(view.text).not.toContain("Mezcla de la casa");
    expect(view.text).not.toContain("Sabores / presentaciones");
    expect(view.text).not.toContain("✅");
    expect(view.text).not.toContain("Seleccionado:");
    const buttons = view.keyboard.inline_keyboard.flat();
    expect(buttons.map((button) => button.text).join("\n")).not.toContain("✓");
    expect(buttons.map((button) => button.text)).toContain("Chocolate · Bolsa pequeña (250 g)");
    expect(allCallbacks(view.keyboard)).toContain("cat:page:2");
    expect(allCallbacks(view.keyboard)).toContain("pv:2:prod_clasico:var_clasico_250:1");
    expect(allCallbacks(view.keyboard)).not.toContain("pq:2:prod_clasico:var_clasico_250:1:i");
  });

  it("usa peso, precio y existencias actuales y escapa el nombre del producto", () => {
    const variant = classicProduct.variants[0];
    if (!variant) {
      throw new Error("Se requiere una variante para esta prueba.");
    }

    const view = buildProductView(
      {
        ...classicProduct,
        name: "<Café & especial>",
        variants: [
          {
            ...variant,
            priceCents: 512300,
            stock: 7,
            presentation: { ...variant.presentation, weightGrams: 125 },
          },
        ],
      },
      1,
    );

    expect(view.text).toContain("<b>☕ &lt;Café &amp; especial&gt;</b>");
    expect(view.text).toContain("125 g — $5.123 COP");
    expect(view.text).toContain("Disponibles: 7 unidades");
    expect(view.keyboard.inline_keyboard.flat().map((button) => button.text)).toContain(
      "Chocolate · Bolsa pequeña (125 g)",
    );
  });

  it("marca solo la presentación elegida y muestra cantidad y carrito", () => {
    const view = buildProductView(classicProduct, 2, "var_clasico_500", 2);

    expect(view.text).toContain("✅ <b>500 g — $3.200 COP</b>");
    expect(view.text).toContain("Seleccionado: <b>Vainilla - Bolsa grande</b>");
    expect(view.text).toContain("Cantidad: <b>2</b>");
    expect(view.text).not.toContain("✅ <b>250 g — $1.850 COP</b>");
    expect(JSON.stringify(view.keyboard)).toContain("✓ Vainilla · Bolsa grande (500 g)");
    expect(allCallbacks(view.keyboard)).toContain("pq:2:prod_clasico:var_clasico_500:2:i");
    expect(allCallbacks(view.keyboard)).toContain("cart:add:var_clasico_500:2");
  });

  it("muestra agotado y omite imagenes invalidas", () => {
    const view = buildProductView(specialProduct, 1);

    expect(view.photoUrl).toBeUndefined();
    expect(view.text).toContain("Disponibilidad: Agotado");
    expect(view.text).not.toContain("Sin descripción disponible");
  });

  it("maneja producto no disponible", () => {
    const view = buildProductUnavailableView(3);

    expect(view.text).toContain("ya no está disponible");
    expect(allCallbacks(view.keyboard)).toContain("cat:page:3");
  });
});

describe("vistas de sabores", () => {
  const manyFlavors = Array.from({ length: 9 }, (_value, index) => ({
    ...chocolateFlavor,
    id: `flv_${index + 1}`,
    name: `Sabor ${index + 1}`,
  }));

  it("pagina sabores en bloques de ocho", () => {
    const firstPage = buildFlavorsView(manyFlavors, 1);
    const secondPage = buildFlavorsView(manyFlavors, 2);

    expect(firstPage.text).toContain("Página 1 de 2");
    expect(allCallbacks(firstPage.keyboard)).toContain("flav:page:2");
    expect(secondPage.text).toContain("Página 2 de 2");
    expect(allCallbacks(secondPage.keyboard)).toContain("flav:page:1");
  });

  it("maneja sabores vacios y detalle", () => {
    const empty = buildFlavorsView([], 1);
    const detail = buildFlavorDetailView(chocolateFlavor, 2);
    const missing = buildFlavorUnavailableView(2);

    expect(empty.text).toContain("no hay sabores");
    expect(detail.text).toContain("Notas de cacao colombiano");
    expect(allCallbacks(detail.keyboard)).toContain("flav:page:2");
    expect(missing.text).toContain("ya no está disponible");
  });
});

describe("vistas de presentaciones", () => {
  it("pagina presentaciones y muestra el detalle con variantes", () => {
    const page = buildPresentationsView([smallPresentation, largePresentation], 1);
    const detail = buildPresentationDetailView(
      largePresentation,
      makeVariantsPage([pricedVariant], {
        page: 1,
        limit: 8,
        total: 9,
        totalPages: 2,
      }),
      2,
    );

    expect(page.text).toContain("Página 1 de 1");
    expect(allCallbacks(page.keyboard)).toContain("pres:1:prs_500");
    expect(detail.text).toContain("Peso: 500 g");
    expect(detail.text).toContain("Café Creencia Clásico");
    expect(detail.text).toContain("Mostrando 1 de 9 variantes");
    expect(allCallbacks(detail.keyboard)).toContain("pres:page:2");
  });

  it("maneja presentaciones vacias y no disponibles", () => {
    const empty = buildPresentationsView([], 1);
    const missing = buildPresentationUnavailableView(1);

    expect(empty.text).toContain("no hay presentaciones");
    expect(missing.text).toContain("ya no está disponible");
  });
});

describe("vistas de precios y bienvenida", () => {
  it("lista precios y maneja vacio o pagina invalida", () => {
    const list = buildPricesView(makeVariantsPage(), 1);
    const empty = buildPricesView(makeVariantsPage([], { total: 0, totalPages: 0 }), 1);
    const invalid = buildPricesView(makeVariantsPage(), 4);

    expect(list.text).toContain("$ 1.850 COP");
    expect(list.text).toContain("Chocolate");
    expect(empty.text).toContain("no hay precios");
    expect(invalid.text).toContain("ya no está disponible");
  });

  it("escapa el nombre del cliente en la bienvenida", () => {
    const view = buildWelcomeView("<Ana & Luis>");

    expect(view.text).toContain("&lt;Ana &amp; Luis&gt;");
  });

  it("muestra el telefono como contacto de Telegram si no hay usuario", () => {
    const text = buildOrderNotification({
      id: "ord_001",
      orderNumber: "PED-0001",
      dailyNumber: 1,
      status: "DELIVERED",
      customerName: "Ana Perez",
      customerPhone: "+57 300 123 4567",
      telegramUsername: null,
      deliveryMethod: "PICKUP",
      subtotalCents: 185000,
      deliveryFeeCents: 0,
      totalCents: 185000,
      items: [
        {
          quantity: 1,
          productName: "Cafe Clasico",
          flavorName: "Chocolate",
          presentationName: "250 g",
          lineTotalCents: 185000,
        },
      ],
    });

    expect(text).toContain("Telegram: +57 300 123 4567");
    expect(text).not.toContain("Telegram: no disponible");
  });
});
