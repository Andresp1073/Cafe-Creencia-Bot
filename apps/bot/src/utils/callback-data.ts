import { MAX_CALLBACK_PAGE } from "../config/constants.js";

export const CALLBACK = {
  MENU: "menu:main",
  CATALOG: "menu:catalog",
  FLAVORS: "menu:flavors",
  PRESENTATIONS: "menu:presentations",
  PRICES: "menu:prices",
  HELP: "menu:help",
  CART: "menu:cart",
  ORDERS: "menu:orders",
} as const;

const safePage = (page: number): number => {
  if (!Number.isInteger(page) || page < 1 || page > MAX_CALLBACK_PAGE) {
    return 1;
  }

  return page;
};

const safeId = (id: string): string => {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) {
    throw new Error("Identificador invalido para callback");
  }

  return id;
};

const safeQty = (qty: number): number => {
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) return 1;
  return qty;
};

export const parsePage = (value: string | undefined): number | null => {
  if (!value || !/^\d{1,4}$/.test(value)) {
    return null;
  }

  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= MAX_CALLBACK_PAGE ? page : null;
};

export const parseQty = (value: string | undefined): number | null => {
  if (!value || !/^\d{1,2}$/.test(value)) return null;
  const qty = Number(value);
  return Number.isInteger(qty) && qty >= 1 && qty <= 99 ? qty : null;
};

export const catalogPageCallback = (page: number): string => `cat:page:${safePage(page)}`;

export const productCallback = (page: number, id: string): string =>
  `prod:${safePage(page)}:${safeId(id)}`;

export const productVariantCallback = (
  page: number,
  productId: string,
  variantId: string,
  qty = 1,
): string => `pv:${safePage(page)}:${safeId(productId)}:${safeId(variantId)}:${safeQty(qty)}`;

export const productQuantityCallback = (
  page: number,
  productId: string,
  variantId: string,
  qty: number,
  action: "inc" | "dec" | "stay",
): string =>
  `pq:${safePage(page)}:${safeId(productId)}:${safeId(variantId)}:${safeQty(qty)}:${
    action === "inc" ? "i" : action === "dec" ? "d" : "s"
  }`;

export const flavorsPageCallback = (page: number): string => `flav:page:${safePage(page)}`;

export const flavorCallback = (page: number, id: string): string =>
  `flav:${safePage(page)}:${safeId(id)}`;

export const presentationsPageCallback = (page: number): string => `pres:page:${safePage(page)}`;

export const presentationCallback = (page: number, id: string): string =>
  `pres:${safePage(page)}:${safeId(id)}`;

export const pricesPageCallback = (page: number): string => `prices:${safePage(page)}`;

export const cartCallback = (): string => "cart:view";
export const cartAddCallback = (id: string, qty = 1): string =>
  `cart:add:${safeId(id)}:${safeQty(qty)}`;
export const cartIncreaseCallback = (id: string): string => `cart:inc:${safeId(id)}`;
export const cartDecreaseCallback = (id: string): string => `cart:dec:${safeId(id)}`;
export const cartRemoveCallback = (id: string): string => `cart:del:${safeId(id)}`;
export const cartClearCallback = (): string => "cart:clear";
export const cartClearConfirmCallback = (): string => "cart:clear:yes";
export const checkoutStartCallback = (): string => "checkout:start";
export const checkoutMethodCallback = (method: "PICKUP" | "DELIVERY"): string =>
  `checkout:method:${method}`;
export const checkoutConsentCallback = (accepted: boolean): string =>
  `checkout:consent:${accepted ? "yes" : "no"}`;
export const checkoutPaymentCallback = (code: string): string => `checkout:pay:${safeId(code)}`;
export const checkoutConfirmCallback = (): string => "checkout:confirm";
export const checkoutEditCallback = (): string => "checkout:edit";
export const checkoutCancelCallback = (): string => "checkout:cancel";
export const ordersPageCallback = (page: number): string => `orders:page:${safePage(page)}`;
export const orderDetailCallback = (page: number, id: string): string =>
  `order:${safePage(page)}:${safeId(id)}`;
export const orderCancelCallback = (page: number, id: string): string =>
  `order:cancel:${safePage(page)}:${safeId(id)}`;
export const orderCancelConfirmCallback = (page: number, id: string): string =>
  `order:cancel:yes:${safePage(page)}:${safeId(id)}`;

export const adminReadyCallback = (id: string): string => `admin:ready:${safeId(id)}`;

export const parseAdminReadyCallback = (value: string): string | null => {
  const match = /^admin:ready:([A-Za-z0-9_-]{1,40})$/.exec(value);
  return match?.[1] ?? null;
};

export const ADMIN_STATUS_ACTIONS = {
  confirm: "c",
  ready: "r",
  outForDelivery: "o",
  delivered: "d",
  reject: "x",
  cancel: "n",
} as const;

export type AdminStatusAction = keyof typeof ADMIN_STATUS_ACTIONS;

export const adminStatusCallback = (id: string, action: AdminStatusAction): string =>
  `as:${safeId(id)}:${ADMIN_STATUS_ACTIONS[action]}`;

export const adminStatusActionFromCode = (code: string): AdminStatusAction | null => {
  const entry = Object.entries(ADMIN_STATUS_ACTIONS).find(([, value]) => value === code);
  return (entry?.[0] as AdminStatusAction | undefined) ?? null;
};
