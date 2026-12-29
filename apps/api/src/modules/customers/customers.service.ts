import { prisma } from "../../lib/prisma.js";
import { badRequest, notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import type { CustomerQuery } from "./customers.schemas.js";

// No fusionar clientes por teléfono. Cualquier unión de cuentas requiere verificación explícita (fase futura).

export const normalizeCustomerPhone = (phone: string): string => {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  return `${trimmed.startsWith("+") ? "+" : ""}${digits}`;
};

export interface WebCustomerInput {
  phone: string;
  name?: string | null;
  email?: string | null;
}

export const findOrCreateWebCustomer = async (input: WebCustomerInput) => {
  const normalizedPhone = normalizeCustomerPhone(input.phone);
  if (normalizedPhone.replace(/\D/g, "").length === 0) {
    throw badRequest("El telefono es obligatorio");
  }

  const existing = await prisma.customer.findFirst({
    where: { telegramId: null, phone: normalizedPhone },
    orderBy: { createdAt: "asc" },
  });

  if (existing) {
    return existing;
  }

  return prisma.customer.create({
    data: {
      telegramId: null,
      phone: normalizedPhone,
      name: input.name?.trim() || null,
      email: input.email?.trim() || null,
    },
  });
};

export const listAdminCustomers = async (query: CustomerQuery) => {
  const where = {
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" as const } },
            { phone: { contains: query.q, mode: "insensitive" as const } },
            { email: { contains: query.q, mode: "insensitive" as const } },
            { telegramUsername: { contains: query.q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, customers] = await prisma.$transaction([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      ...skipTake(query),
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { orders: true, addresses: true } } },
    }),
  ]);

  return { data: customers, meta: paginationMeta(total, query) };
};

export const getAdminCustomer = async (id: string) => {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      addresses: { orderBy: { createdAt: "desc" } },
      orders: {
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { _count: { select: { items: true } } },
      },
    },
  });

  if (!customer) {
    throw notFound("Cliente no encontrado");
  }

  return customer;
};
