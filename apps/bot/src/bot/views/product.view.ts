import type { Product, ProductView } from "../../types/bot.js";
import {
  escapeHtml,
  formatCop,
  formatWeight,
  isValidImageUrl,
} from "../../utils/format.js";
import { productBackKeyboard } from "../keyboards/catalog.keyboard.js";

const variantLine = (
  product: Product,
  selectedVariantId: string | undefined,
  index: number,
): string => {
  const variant = product.variants[index];
  if (!variant) {
    return "";
  }

  const selected = variant.id === selectedVariantId ? "✅ " : "• ";
  const price = formatCop(variant.priceCents).replace("$ ", "$");
  const availability =
    variant.stock === null
      ? "Disponibilidad: Disponible"
      : variant.stock <= 0
        ? "Disponibilidad: Agotado"
        : `Disponibles: ${variant.stock} unidades`;

  return `${selected}<b>${formatWeight(variant.presentation.weightGrams)} — ${escapeHtml(
    price,
  )}</b>\n${availability}`;
};

export const buildProductView = (
  product: Product,
  page: number,
  selectedVariantId?: string,
  qty = 1,
): ProductView => {
  const available = product.variants.filter((v) => v.stock === null || v.stock > 0);
  const selected = available.find((v) => v.id === selectedVariantId);
  const variantLines = product.variants.map((_variant, index) =>
    variantLine(product, selected?.id, index),
  );

  const lines = [
    `<b>☕ ${escapeHtml(product.name)}</b>`,
    "",
    "<b>Presentaciones disponibles</b>",
    "",
    ...(variantLines.length > 0
      ? [variantLines.join("\n\n")]
      : ["No hay variantes disponibles por el momento."]),
  ];

  if (selected) {
    lines.push("");
    lines.push(
      `Seleccionado: <b>${escapeHtml(selected.flavor.name)} - ${escapeHtml(selected.presentation.name)}</b>`,
    );
    lines.push(`Cantidad: <b>${qty}</b>`);
  } else if (available.length > 0) {
    lines.push("");
    lines.push("Selecciona una presentación para continuar.");
  } else {
    lines.push("");
    lines.push("Este producto no tiene variantes disponibles por ahora.");
  }

  return {
    text: lines.join("\n"),
    shortCaption: `<b>${escapeHtml(product.name)}</b>\n\nSelecciona sabor, presentación y cantidad.`,
    ...(isValidImageUrl(product.imageUrl) ? { photoUrl: product.imageUrl } : {}),
    keyboard: productBackKeyboard(page, product, selected?.id, qty),
  };
};

export const buildProductUnavailableView = (page: number): ProductView => ({
  text: [
    "Este producto ya no está disponible en el catálogo.",
    "",
    "Puedes volver al catálogo para consultar otras opciones.",
  ].join("\n"),
  shortCaption: "Este producto ya no está disponible.",
  keyboard: productBackKeyboard(page),
});
