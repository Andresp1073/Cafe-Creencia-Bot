import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import { updateOrderStatusByAdmin } from "../bot/bot-orders.service.js";
import {
  orderStatusValues,
  type AdminOrderStatusUpdateInput,
  type OrderQuery,
} from "./orders.schemas.js";

const customerSummary = {
  select: {
    id: true,
    name: true,
    phone: true,
    email: true,
    telegramUsername: true,
  },
} as const;

export const listAdminOrders = async (query: OrderQuery) => {
  const where = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.q ? { orderNumber: { contains: query.q, mode: "insensitive" as const } } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {}),
          },
        }
      : {}),
  };

  const [total, orders] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
      include: {
        customer: customerSummary,
        _count: { select: { items: true } },
      },
    }),
  ]);

  return { data: orders, meta: paginationMeta(total, query) };
};

export const getAdminOrder = async (id: string) => {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      customer: customerSummary,
      address: true,
      items: { orderBy: { createdAt: "asc" } },
      notifications: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!order) {
    throw notFound("Pedido no encontrado");
  }

  return order;
};

export const updateAdminOrderStatus = async (
  id: string,
  input: AdminOrderStatusUpdateInput,
  actor: { id: string; name: string },
) => {
  const result = await updateOrderStatusByAdmin(id, input.status, {
    userId: actor.id,
    name: actor.name,
    ...(input.reason ? { reason: input.reason } : {}),
  });
  const order = await getAdminOrder(id);
  return { order, changed: result.changed };
};

const LOW_STOCK_THRESHOLD = 5;

export const getAdminOrdersSummary = async () => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    statusGroups,
    ordersToday,
    activeProducts,
    activeVariants,
    lowStockVariants,
    totalCustomers,
  ] = await Promise.all([
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.count({ where: { createdAt: { gte: startOfToday } } }),
    prisma.product.count({ where: { isActive: true } }),
    prisma.productVariant.count({ where: { isActive: true } }),
    prisma.productVariant.count({
      where: { isActive: true, stock: { not: null, lte: LOW_STOCK_THRESHOLD } },
    }),
    prisma.customer.count(),
  ]);

  const countByStatus = new Map(statusGroups.map((group) => [group.status, group._count._all]));
  const ordersByStatus = Object.fromEntries(
    orderStatusValues.map((status) => [status, countByStatus.get(status) ?? 0]),
  );
  const totalOrders = statusGroups.reduce((total, group) => total + group._count._all, 0);

  return {
    totalOrders,
    ordersToday,
    ordersByStatus,
    activeProducts,
    activeVariants,
    lowStockVariants,
    totalCustomers,
  };
};
