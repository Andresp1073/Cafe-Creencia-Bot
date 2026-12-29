import { MAX_BUTTON_TEXT_LENGTH } from "../../config/constants.js";
import type { InlineKeyboardMarkup, Product } from "../../types/bot.js";
import {
  cartAddCallback,
  cartCallback,
  catalogPageCallback,
  productCallback,
  productQuantityCallback,
  productVariantCallback,
} from "../../utils/callback-data.js";
import { formatWeight, truncateText } from "../../utils/format.js";
import { menuRow, navigationRow } from "./common.keyboard.js";

export const catalogKeyboard = (
  products: Product[],
  page: number,
  totalPages: number,
): InlineKeyboardMarkup => {
  const rows = products.map((product) => [
    {
      text: truncateText(`Ver ${product.name}`, MAX_BUTTON_TEXT_LENGTH),
      callback_data: productCallback(page, product.id),
    },
  ]);

  const navigation = navigationRow(page, totalPages, catalogPageCallback);
  if (navigation.length > 0) {
    rows.push(navigation);
  }

  rows.push(menuRow());
  return { inline_keyboard: rows };
};

export const catalogUnavailableKeyboard = (): InlineKeyboardMarkup => ({
  inline_keyboard: [[{ text: "Ver catálogo", callback_data: catalogPageCallback(1) }], menuRow()],
});

export const productBackKeyboard = (
  page: number,
  product?: Product,
  selectedVariantId?: string,
  qty = 1,
): InlineKeyboardMarkup => {
  const variants = (product?.variants ?? []).filter(
    (variant) => variant.stock === null || variant.stock > 0,
  );
  const rows: InlineKeyboardMarkup["inline_keyboard"] = variants.slice(0, 8).map((variant) => {
    const selected = variant.id === selectedVariantId;
    const weightLabel = ` (${formatWeight(variant.presentation.weightGrams)})`;
    const variantLabel = `${selected ? "✓ " : ""}${variant.flavor.name} · ${variant.presentation.name}`;
    return [
      {
        text: `${truncateText(variantLabel, MAX_BUTTON_TEXT_LENGTH - weightLabel.length)}${weightLabel}`,
        callback_data: productVariantCallback(page, product!.id, variant.id, qty),
      },
    ];
  });

  const selected = variants.find((v) => v.id === selectedVariantId);
  if (selected && product) {
    rows.push([
      {
        text: "−",
        callback_data: productQuantityCallback(page, product.id, selected.id, qty, "dec"),
      },
      {
        text: `Cantidad: ${qty}`,
        callback_data: productQuantityCallback(page, product.id, selected.id, qty, "stay"),
      },
      {
        text: "+",
        callback_data: productQuantityCallback(page, product.id, selected.id, qty, "inc"),
      },
    ]);
    rows.push([
      { text: `Agregar al carrito (${qty})`, callback_data: cartAddCallback(selected.id, qty) },
    ]);
  }

  rows.push([
    { text: "Volver al catálogo", callback_data: catalogPageCallback(page) },
    { text: "Mi carrito", callback_data: cartCallback() },
  ]);
  rows.push(menuRow());
  return { inline_keyboard: rows };
};
