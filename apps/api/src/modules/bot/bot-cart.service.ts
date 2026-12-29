import type { DeliveryMethod } from "@cafe-creencia/database";

import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { AppError, badRequest, notFound } from "../../utils/app-error.js";
import { requireCustomerByTelegramId } from "./bot-customers.service.js";

const cartItemInclude = {
  variant: {
    include: {
      product: true,
      flavor: true,
      presentation: true,
    },
  },
} as const;

const outOfStock = (available: number | null) =>
  new AppError(
    available === null
      ? "No hay unidades suficientes de esta variante"
      : `Solo hay ${available} unidad(es) disponibles de esta variante`,
    409,
    "INSUFFICIENT_STOCK",
    { available },
  );

const assertVariantSellable = (variant: {
  isActive: boolean;
  isAvailable: boolean;
  stock: number | null;
  product: { isActive: boolean };
  flavor: { isActive: boolean };
  presentation: { isActive: boolean };
}) => {
  if (
    !variant.isActive ||
    !variant.isAvailable ||
    !variant.product.isActive ||
    !variant.flavor.isActive ||
    !variant.presentation.isActive
  ) {
    throw badRequest("Esta variante ya no esta disponible");
  }
};

const getOrCreateCart = (customerId: string) =>
  prisma.cart.upsert({
    where: { customerId },
    create: { customerId },
    update: {},
    select: { id: true, customerId: true },
  });

const findCartWithItems = (customerId: string) =>
  prisma.cart.findUnique({
    where: { customerId },
    include: {
      items: {
        include: cartItemInclude,
        orderBy: { createdAt: "asc" },
      },
    },
  });

const buildCartResponse = (
  cart: Awaited<ReturnType<typeof findCartWithItems>>,
  deliveryMethod: DeliveryMethod,
) => {
  const items = (cart?.items ?? []).map((item) => {
    const variant = item.variant;
    const available =
      variant.isActive &&
      variant.isAvailable &&
      variant.product.isActive &&
      variant.flavor.isActive &&
      variant.presentation.isActive &&
      (variant.stock === null || variant.stock > 0);

    return {
      variantId: variant.id,
      quantity: item.quantity,
      productName: variant.product.name,
      flavorName: variant.flavor.name,
      presentationName: variant.presentation.name,
      presentationWeightGrams: variant.presentation.weightGrams,
      unitPriceCents: variant.priceCents,
      lineTotalCents: variant.priceCents * item.quantity,
      stock: variant.stock,
      available,
    };
  });

  const subtotalCents = items.reduce((total, item) => total + item.lineTotalCents, 0);
  const deliveryFeeConfigured = env.DELIVERY_FEE_CENTS !== undefined;
  const deliveryFeeCents =
    deliveryMethod === "DELIVERY" ? (deliveryFeeConfigured ? env.DELIVERY_FEE_CENTS! : null) : 0;

  return {
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalCents,
    deliveryMethod,
    deliveryFeeCents,
    deliveryFeeConfigured,
    totalCents: deliveryFeeCents === null ? null : subtotalCents + deliveryFeeCents,
  };
};

export const getCart = async (telegramId: string, deliveryMethod: DeliveryMethod = "PICKUP") => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const cart = await findCartWithItems(customer.id);

  return buildCartResponse(cart, deliveryMethod);
};

export const addCartItem = async (telegramId: string, variantId: string, quantity: number) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: { product: true, flavor: true, presentation: true },
  });

  if (!variant) {
    throw notFound("Variante no encontrada");
  }

  assertVariantSellable(variant);

  const cart = await getOrCreateCart(customer.id);
  const current = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    select: { quantity: true },
  });
  const nextQuantity = (current?.quantity ?? 0) + quantity;

  if (variant.stock !== null && nextQuantity > variant.stock) {
    throw outOfStock(variant.stock);
  }

  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    create: { cartId: cart.id, variantId, quantity },
    update: { quantity: { increment: quantity } },
  });

  return getCart(telegramId);
};

export const changeCartItem = async (telegramId: string, variantId: string, delta: 1 | -1) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const cart = await getOrCreateCart(customer.id);
  const item = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    include: cartItemInclude,
  });

  if (!item) {
    throw notFound("La variante no esta en el carrito");
  }

  const nextQuantity = item.quantity + delta;

  if (nextQuantity <= 0) {
    await prisma.cartItem.delete({ where: { id: item.id } });
    return getCart(telegramId);
  }

  assertVariantSellable(item.variant);

  if (item.variant.stock !== null && nextQuantity > item.variant.stock) {
    throw outOfStock(item.variant.stock);
  }

  await prisma.cartItem.update({ where: { id: item.id }, data: { quantity: nextQuantity } });

  return getCart(telegramId);
};

export const removeCartItem = async (telegramId: string, variantId: string) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const cart = await getOrCreateCart(customer.id);

  await prisma.cartItem.deleteMany({ where: { cartId: cart.id, variantId } });

  return getCart(telegramId);
};

export const clearCart = async (telegramId: string) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const cart = await getOrCreateCart(customer.id);

  await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

  return getCart(telegramId);
};
