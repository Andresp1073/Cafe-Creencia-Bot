import { Prisma, type DeliveryMethod, type OrderStatus } from "@cafe-creencia/database";

import { env } from "../../config/env.js";
import { orderEvents } from "../../lib/order-events.js";
import { prisma } from "../../lib/prisma.js";
import { AppError, badRequest, conflict, notFound } from "../../utils/app-error.js";
import { calculateOrderTotals, generateOrderNumber, getOrderDate } from "../../utils/order.js";
import { paginationMeta, skipTake, type PaginationQuery } from "../../utils/pagination.js";
import {
  decrementVariantStockForOrder,
  restoreOrderStock,
} from "../inventory/inventory.helpers.js";
import {
  CURRENT_DATA_CONSENT_VERSION,
  requireCustomerByTelegramId,
} from "./bot-customers.service.js";
import { resolvePaymentMethod } from "./payment-methods.js";

const orderInclude = {
  customer: {
    select: {
      id: true,
      telegramId: true,
      name: true,
      phone: true,
      telegramUsername: true,
      deliveryAddress: true,
      deliveryCity: true,
      dataConsentAcceptedAt: true,
    },
  },
  items: { orderBy: { createdAt: "asc" as const } },
} as const;

const insufficientStock = (available: number | null) =>
  new AppError(
    available === null
      ? "No hay unidades suficientes de esta variante"
      : `Solo hay ${available} unidad(es) disponibles de esta variante`,
    409,
    "INSUFFICIENT_STOCK",
    { available },
  );

const findIdempotentOrder = (customerId: string, idempotencyKey: string) =>
  prisma.order.findFirst({
    where: { customerId, idempotencyKey },
    include: orderInclude,
  });

type CartLine = {
  variantId: string;
  productName: string;
  flavorName: string;
  presentationName: string;
  presentationWeightGrams: number;
  sku: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  stock: number | null;
  sellable: boolean;
};

const getSellableCart = async (customerId: string) => {
  const cart = await prisma.cart.findUnique({
    where: { customerId },
    include: {
      items: {
        include: { variant: { include: { product: true, flavor: true, presentation: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    throw badRequest("El carrito esta vacio");
  }

  const lines: CartLine[] = cart.items.map((item) => {
    const variant = item.variant;
    const sellable =
      variant.isActive &&
      variant.isAvailable &&
      variant.product.isActive &&
      variant.flavor.isActive &&
      variant.presentation.isActive;
    return {
      variantId: variant.id,
      productName: variant.product.name,
      flavorName: variant.flavor.name,
      presentationName: variant.presentation.name,
      presentationWeightGrams: variant.presentation.weightGrams,
      sku: variant.sku,
      unitPriceCents: variant.priceCents,
      quantity: item.quantity,
      lineTotalCents: variant.priceCents * item.quantity,
      stock: variant.stock,
      sellable,
    };
  });

  return { cart, lines };
};

const assertLinesSellable = (lines: CartLine[]) => {
  for (const line of lines) {
    if (!line.sellable) {
      throw badRequest(`La variante ${line.productName} ya no esta disponible`);
    }
    if (line.stock !== null && line.quantity > line.stock) {
      throw insufficientStock(line.stock);
    }
  }
};

const deliveryFeeFor = (deliveryMethod: DeliveryMethod) => {
  if (deliveryMethod === "DELIVERY") {
    if (env.DELIVERY_FEE_CENTS === undefined) {
      throw badRequest(
        "El costo de envio no esta configurado. Selecciona recoger en tienda o contacta al administrador.",
      );
    }
    return env.DELIVERY_FEE_CENTS;
  }
  return 0;
};

const assertDeliveryFields = (input: {
  deliveryMethod: DeliveryMethod;
  deliveryAddress?: string;
  deliveryCity?: string;
}) => {
  if (input.deliveryMethod === "DELIVERY") {
    if (!input.deliveryAddress || !input.deliveryCity) {
      throw badRequest("La direccion y la ciudad son obligatorias para entrega a domicilio");
    }
  }
};

const orderNotificationPayload = (order: {
  id: string;
  orderNumber: string;
  orderDate?: string | null;
  dailyNumber?: number | null;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  deliveryName: string | null;
  deliveryPhone: string | null;
  deliveryAddress: string | null;
  deliveryCity: string | null;
  deliveryNotes: string | null;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  paymentMethodLabel?: string | null;
  items: Array<{
    productName: string;
    flavorName: string;
    presentationName: string;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }>;
  customer?: { telegramUsername?: string | null; telegramId?: string | null } | null;
}) => ({
  orderId: order.id,
  orderNumber: order.orderNumber,
  orderDate: order.orderDate ?? null,
  dailyNumber: order.dailyNumber ?? null,
  status: order.status,
  customerName: order.deliveryName ?? "",
  customerPhone: order.deliveryPhone ?? "",
  telegramUsername: order.customer?.telegramUsername ?? null,
  customerTelegramId: order.customer?.telegramId ?? null,
  deliveryMethod: order.deliveryMethod,
  deliveryAddress: order.deliveryAddress ?? null,
  deliveryCity: order.deliveryCity ?? null,
  deliveryNotes: order.deliveryNotes ?? null,
  subtotalCents: order.subtotalCents,
  deliveryFeeCents: order.deliveryFeeCents,
  totalCents: order.totalCents,
  paymentMethodLabel: order.paymentMethodLabel ?? null,
  items: order.items.map((line) => ({
    productName: line.productName,
    flavorName: line.flavorName,
    presentationName: line.presentationName,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    lineTotalCents: line.lineTotalCents,
  })),
});

export const previewCustomerOrder = async (input: {
  telegramId: string;
  deliveryMethod: DeliveryMethod;
}) => {
  const customer = await requireCustomerByTelegramId(input.telegramId);
  const { lines } = await getSellableCart(customer.id);
  const deliveryFeeCents = deliveryFeeFor(input.deliveryMethod);
  const totals = calculateOrderTotals(lines, { deliveryFeeCents });
  const unavailable = lines.filter(
    (l) => !l.sellable || (l.stock !== null && l.quantity > l.stock),
  );
  return {
    customer: {
      name: customer.name,
      phone: customer.phone,
      deliveryAddress: customer.deliveryAddress,
      deliveryCity: customer.deliveryCity,
      dataConsentAcceptedAt: customer.dataConsentAcceptedAt,
    },
    deliveryMethod: input.deliveryMethod,
    items: lines.map((line) => ({
      ...line,
      available: line.sellable && (line.stock === null || line.quantity <= line.stock),
    })),
    unavailable: unavailable.map((line) => ({
      ...line,
      available: false,
    })),
    ...totals,
    canConfirm: unavailable.length === 0,
  };
};

export const createCustomerOrder = async (input: {
  telegramId: string;
  idempotencyKey: string;
  deliveryMethod: DeliveryMethod;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  deliveryCity?: string;
  deliveryNotes?: string;
  paymentMethodCode?: string;
  acceptDataConsent?: boolean;
}) => {
  const customer = await requireCustomerByTelegramId(input.telegramId);
  const existing = await findIdempotentOrder(customer.id, input.idempotencyKey);
  if (existing) {
    return { order: existing, reused: true };
  }

  const hasStoredConsent = customer.dataConsentAcceptedAt !== null;
  if (!hasStoredConsent && input.acceptDataConsent !== true) {
    throw badRequest("Debes aceptar el tratamiento de datos personales para confirmar el pedido");
  }
  const shouldStoreConsent = !hasStoredConsent;

  const { cart, lines } = await getSellableCart(customer.id);
  assertLinesSellable(lines);
  assertDeliveryFields(input);

  const deliveryFeeCents = deliveryFeeFor(input.deliveryMethod);
  const totals = calculateOrderTotals(lines, { deliveryFeeCents });
  const payment = resolvePaymentMethod(
    input.paymentMethodCode ?? env.PAYMENT_METHODS[0]?.code ?? "cash",
  );
  const orderNumber = generateOrderNumber();
  const orderDate = getOrderDate();

  try {
    const order = await prisma.$transaction(async (tx) => {
      const stockLines = lines
        .filter((line) => line.stock !== null)
        .sort((left, right) => left.variantId.localeCompare(right.variantId));
      const stockChanges = new Map<string, { previousStock: number; newStock: number }>();

      for (const line of stockLines) {
        const change = await decrementVariantStockForOrder(tx, line.variantId, line.quantity);
        if (!change) throw insufficientStock(line.stock);
        stockChanges.set(line.variantId, change);
      }

      const counter = await tx.orderDailyCounter.upsert({
        where: { orderDate },
        create: { orderDate, lastNumber: 1 },
        update: { lastNumber: { increment: 1 } },
      });

      const created = await tx.order.create({
        data: {
          orderNumber,
          orderDate,
          dailyNumber: counter.lastNumber,
          idempotencyKey: input.idempotencyKey,
          customerId: customer.id,
          status: "PENDING",
          deliveryMethod: input.deliveryMethod,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          deliveryFeeCents: totals.deliveryFeeCents,
          totalCents: totals.totalCents,
          paymentMethodCode: payment.code,
          paymentMethodLabel: payment.label,
          deliveryName: input.customerName,
          deliveryPhone: input.customerPhone,
          deliveryAddress: input.deliveryAddress ?? null,
          deliveryCity: input.deliveryCity ?? null,
          deliveryNotes: input.deliveryNotes ?? null,
          items: {
            create: lines.map((line) => ({
              variantId: line.variantId,
              productName: line.productName,
              flavorName: line.flavorName,
              presentationName: line.presentationName,
              sku: line.sku,
              unitPriceCents: line.unitPriceCents,
              quantity: line.quantity,
              lineTotalCents: line.lineTotalCents,
            })),
          },
        },
        include: orderInclude,
      });

      const itemsByVariant = new Map(created.items.map((item) => [item.variantId, item]));
      const orderMovements = stockLines.flatMap((line) => {
        const change = stockChanges.get(line.variantId);
        const item = itemsByVariant.get(line.variantId);
        if (!change || !item) return [];
        return [
          {
            variantId: line.variantId,
            orderId: created.id,
            orderItemId: item.id,
            type: "ORDER" as const,
            quantity: -line.quantity,
            previousStock: change.previousStock,
            newStock: change.newStock,
            reason: `Venta en pedido ${created.orderNumber}`,
            createdByName: "Sistema (bot)",
          },
        ];
      });
      if (orderMovements.length > 0) {
        await tx.stockMovement.createMany({ data: orderMovements });
      }

      await tx.notification.create({
        data: {
          orderId: created.id,
          channel: "TELEGRAM",
          type: "ORDER_CREATED",
          status: "PENDING",
          payload: orderNotificationPayload(created),
          dedupeKey: `order:${created.id}:created`,
        },
      });

      await tx.customer.update({
        where: { id: customer.id },
        data: {
          name: input.customerName,
          phone: input.customerPhone,
          ...(input.deliveryAddress ? { deliveryAddress: input.deliveryAddress } : {}),
          ...(input.deliveryCity ? { deliveryCity: input.deliveryCity } : {}),
        },
      });
      if (shouldStoreConsent) {
        await tx.customer.updateMany({
          where: { id: customer.id, dataConsentAcceptedAt: null },
          data: {
            dataConsentAcceptedAt: new Date(),
            dataConsentSource: "telegram_bot_checkout",
            dataConsentVersion: CURRENT_DATA_CONSENT_VERSION,
          },
        });
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return created;
    });

    orderEvents.publish({
      type: "order.created",
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
    });
    return { order, reused: false };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const replay = await findIdempotentOrder(customer.id, input.idempotencyKey);
      if (replay) return { order: replay, reused: true };
    }
    throw error;
  }
};

export const listCustomerOrders = async (telegramId: string, query: PaginationQuery) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const where = { customerId: customer.id };
  const [total, orders] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
      include: { items: { orderBy: { createdAt: "asc" } } },
    }),
  ]);
  return { data: orders, meta: paginationMeta(total, query) };
};

export const getCustomerOrder = async (telegramId: string, id: string) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const order = await prisma.order.findFirst({
    where: { id, customerId: customer.id },
    include: orderInclude,
  });
  if (!order) throw notFound("Pedido no encontrado");
  return order;
};

type AdminStatus =
  "CONFIRMED" | "READY" | "OUT_FOR_DELIVERY" | "DELIVERED" | "REJECTED" | "CANCELLED";

const allowedTransitions: Record<string, readonly AdminStatus[]> = {
  "PENDING:PICKUP": ["CONFIRMED", "REJECTED", "CANCELLED"],
  "PENDING:DELIVERY": ["CONFIRMED", "REJECTED", "CANCELLED"],
  "CONFIRMED:PICKUP": ["READY", "CANCELLED"],
  "CONFIRMED:DELIVERY": ["OUT_FOR_DELIVERY", "CANCELLED"],
  "PROCESSING:PICKUP": ["READY", "CANCELLED"],
  "PROCESSING:DELIVERY": ["OUT_FOR_DELIVERY", "CANCELLED"],
  "READY:PICKUP": ["DELIVERED"],
  "OUT_FOR_DELIVERY:DELIVERY": ["DELIVERED"],
};

export const isAllowedOrderTransition = (
  status: OrderStatus,
  deliveryMethod: DeliveryMethod,
  nextStatus: AdminStatus,
): boolean => allowedTransitions[`${status}:${deliveryMethod}`]?.includes(nextStatus) ?? false;

export const updateOrderStatusByAdmin = async (
  id: string,
  nextStatus: AdminStatus,
  actor?: { userId?: string; telegramId?: string; name?: string; reason?: string },
) => {
  const order = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw notFound("Pedido no encontrado");

  if (order.status === nextStatus) {
    return { order, changed: false };
  }

  if (!isAllowedOrderTransition(order.status, order.deliveryMethod, nextStatus)) {
    throw conflict("No se puede cambiar el pedido a ese estado");
  }

  const now = new Date();
  const data: Prisma.OrderUpdateManyMutationInput = {
    status: nextStatus,
    statusUpdatedByTelegramId: actor?.telegramId ?? null,
    statusUpdatedByName: actor?.name ?? null,
  };
  if (nextStatus === "CONFIRMED") data.confirmedAt = now;
  if (nextStatus === "READY") data.readyAt = now;
  if (nextStatus === "OUT_FOR_DELIVERY") data.outForDeliveryAt = now;
  if (nextStatus === "DELIVERED") data.deliveredAt = now;
  if (nextStatus === "REJECTED") data.rejectedAt = now;
  if (nextStatus === "CANCELLED") {
    data.cancelledAt = now;
    data.cancelledBy = "ADMIN";
    data.cancelReason = actor?.reason ?? null;
  }

  const result = await prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id, status: order.status },
      data,
    });
    if (result.count === 0) {
      const fresh = await tx.order.findUnique({ where: { id }, include: orderInclude });
      if (!fresh) throw notFound("Pedido no encontrado");
      if (fresh.status === nextStatus) return { order: fresh, changed: false };
      throw conflict("El pedido cambio de estado. Actualiza el mensaje e intenta de nuevo.");
    }

    const fresh = await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    if (nextStatus === "CANCELLED" || nextStatus === "REJECTED") {
      const prefix = nextStatus === "CANCELLED" ? "Pedido cancelado" : "Pedido rechazado";
      await restoreOrderStock(tx, {
        orderId: fresh.id,
        reason: actor?.reason ? `${prefix}: ${actor.reason}` : prefix,
        actor: {
          userId: actor?.userId ?? null,
          name: actor?.name ?? "Administracion",
        },
      });
    }

    const dedupeKey = `order:${fresh.id}:status:${fresh.status}:${fresh.updatedAt.toISOString()}`;
    await tx.notification.create({
      data: {
        orderId: fresh.id,
        channel: "TELEGRAM",
        type: "ORDER_STATUS_CHANGED",
        status: "PENDING",
        recipientTelegramId: fresh.customer?.telegramId ?? null,
        payload: {
          ...orderNotificationPayload(fresh),
          previousStatus: order.status,
          actorName: actor?.name ?? null,
        },
        dedupeKey,
      },
    });
    return { order: fresh, changed: true };
  });

  if (result.changed) {
    orderEvents.publish({
      type: "order.updated",
      orderId: result.order.id,
      orderNumber: result.order.orderNumber,
      status: result.order.status,
    });
  }
  return result;
};

export const markCustomerOrderReady = async (
  id: string,
  options: { notifyCustomer?: boolean } = {},
) => {
  const order = await prisma.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw notFound("Pedido no encontrado");
  if (order.status === "READY") return { order, alreadyReady: true };
  if (!isAllowedOrderTransition(order.status, order.deliveryMethod, "READY")) {
    throw conflict("El pedido no se puede marcar como listo desde su estado actual");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: {
        id,
        status: order.status,
        deliveryMethod: order.deliveryMethod,
      },
      data: {
        status: "READY",
        readyAt: now,
        ...(order.confirmedAt === null ? { confirmedAt: now } : {}),
      },
    });

    if (updated.count === 0) {
      const fresh = await tx.order.findUnique({ where: { id }, include: orderInclude });
      if (!fresh) throw notFound("Pedido no encontrado");
      if (fresh.status === "READY") {
        return { order: fresh, alreadyReady: true, changed: false };
      }
      throw conflict("El pedido cambio de estado. Actualiza el mensaje e intenta de nuevo.");
    }

    const fresh = await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude });

    if (options.notifyCustomer !== false) {
      await tx.notification.create({
        data: {
          orderId: fresh.id,
          channel: "TELEGRAM",
          type: "ORDER_STATUS_CHANGED",
          status: "PENDING",
          recipientTelegramId: fresh.customer?.telegramId ?? null,
          payload: {
            ...orderNotificationPayload(fresh),
            previousStatus: order.status,
          },
          dedupeKey: `order:${fresh.id}:status:${fresh.status}:${fresh.updatedAt.toISOString()}`,
        },
      });
    }

    return { order: fresh, alreadyReady: false, changed: true };
  });

  if (result.changed) {
    orderEvents.publish({
      type: "order.updated",
      orderId: result.order.id,
      orderNumber: result.order.orderNumber,
      status: result.order.status,
    });
  }

  return { order: result.order, alreadyReady: result.alreadyReady };
};

export const cancelCustomerOrder = async (telegramId: string, id: string, reason?: string) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  const order = await prisma.order.findFirst({
    where: { id, customerId: customer.id },
    include: orderInclude,
  });
  if (!order) throw notFound("Pedido no encontrado");
  if (order.status === "CANCELLED") return { order, changed: false };
  if (order.status !== "PENDING") {
    throw conflict("Solo puedes cancelar el pedido mientras esta en estado Recibido");
  }
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id, status: "PENDING", customerId: customer.id },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelledBy: "CUSTOMER",
        cancelReason: reason ?? null,
      },
    });
    if (result.count === 0) {
      const fresh = await tx.order.findUnique({ where: { id }, include: orderInclude });
      if (!fresh) throw notFound("Pedido no encontrado");
      if (fresh.status === "CANCELLED") return { order: fresh, changed: false };
      throw conflict("El pedido ya no se puede cancelar");
    }
    const fresh = await tx.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
    const customerActorName =
      order.customer?.name?.trim() ||
      (order.customer?.telegramUsername
        ? `@${order.customer.telegramUsername}`
        : order.customer?.telegramId
          ? `Telegram ${order.customer.telegramId}`
          : "Cliente (Telegram)");
    await restoreOrderStock(tx, {
      orderId: fresh.id,
      reason: reason ? `Cancelacion del cliente: ${reason}` : "Cancelacion del cliente",
      actor: { name: customerActorName },
    });

    await tx.notification.create({
      data: {
        orderId: fresh.id,
        channel: "TELEGRAM",
        type: "ORDER_STATUS_CHANGED",
        status: "PENDING",
        recipientTelegramId: null,
        payload: {
          ...orderNotificationPayload(fresh),
          previousStatus: "PENDING",
          cancelledBy: "CUSTOMER",
        },
        dedupeKey: `order:${fresh.id}:cancelled:customer`,
      },
    });
    // Also notify admin chat(s) via existing worker? worker currently sends only to adminChatIds.
    return { order: fresh, changed: true };
  });

  if (result.changed) {
    orderEvents.publish({
      type: "order.updated",
      orderId: result.order.id,
      orderNumber: result.order.orderNumber,
      status: result.order.status,
    });
  }
  return result;
};
