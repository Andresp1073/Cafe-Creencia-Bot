import { MAX_IMAGE_URL_LENGTH } from "../config/constants.js";

const wholeNumberFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 0,
});

export const formatCop = (priceCents: number | null | undefined): string => {
  if (priceCents === null || priceCents === undefined || !Number.isSafeInteger(priceCents)) {
    return "Precio no disponible";
  }

  const negative = priceCents < 0;
  const absolute = Math.abs(priceCents);
  const whole = Math.trunc(absolute / 100);
  const fraction = absolute % 100;
  const fractionText = fraction === 0 ? "" : `,${String(fraction).padStart(2, "0")}`;

  return `${negative ? "-" : ""}$ ${wholeNumberFormatter.format(whole)}${fractionText} COP`;
};

export const formatWeight = (weightGrams: number): string => `${weightGrams} g`;

export const formatDailyNumber = (value: number | null | undefined): string | null =>
  value === null || value === undefined ? null : String(value).padStart(2, "0");

export const orderReference = (
  dailyNumber: number | null | undefined,
  orderNumber: string,
): string => {
  const daily = formatDailyNumber(dailyNumber);
  return daily ? `#${daily}` : orderNumber;
};

export const availabilityLabel = (stock: number | null): string => {
  if (stock === null) {
    return "Disponible";
  }

  if (stock <= 0) {
    return "Agotado";
  }

  return `Disponible: ${stock} und.`;
};

export const formatPriceRange = (prices: number[]): string => {
  if (prices.length === 0) {
    return "Precio no disponible";
  }

  const minimum = Math.min(...prices);
  const maximum = Math.max(...prices);

  if (minimum === maximum) {
    return formatCop(minimum);
  }

  return `${formatCop(minimum)} - ${formatCop(maximum)}`;
};

export const truncateText = (value: string, maximumLength: number): string => {
  if (value.length <= maximumLength) {
    return value;
  }

  if (maximumLength <= 1) {
    return "…";
  }

  return `${value.slice(0, maximumLength - 1).trimEnd()}…`;
};

export const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const isValidImageUrl = (value: string | null): value is string => {
  if (!value || value.length > MAX_IMAGE_URL_LENGTH) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
};
