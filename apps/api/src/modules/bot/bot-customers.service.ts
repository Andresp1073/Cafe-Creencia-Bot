import { prisma } from "../../lib/prisma.js";
import { forbidden, notFound } from "../../utils/app-error.js";
import type { IdentifyCustomerInput } from "./bot.schemas.js";

const normalizeUsername = (value: string | null | undefined): string | null => {
  if (!value) {
    return null;
  }

  const normalized = value.trim().replace(/^@+/, "").slice(0, 64);
  return normalized.length > 0 ? normalized : null;
};

export const CURRENT_DATA_CONSENT_VERSION = "2026-12";

export const customerPublicSelect = {
  id: true,
  telegramId: true,
  telegramUsername: true,
  name: true,
  phone: true,
  email: true,
  deliveryAddress: true,
  deliveryCity: true,
  isActive: true,
  dataConsentAcceptedAt: true,
  dataConsentSource: true,
  dataConsentVersion: true,
  createdAt: true,
  updatedAt: true,
} as const;

// No fusionar clientes por teléfono. Cualquier unión de cuentas requiere verificación explícita (fase futura).

export const identifyCustomer = async (input: IdentifyCustomerInput) => {
  const telegramUsername = normalizeUsername(input.telegramUsername);
  const displayName = input.displayName?.trim() || null;

  const existing = await prisma.customer.findUnique({
    where: { telegramId: input.telegramId },
    select: customerPublicSelect,
  });

  if (existing) {
    if (!existing.isActive) {
      throw forbidden("El cliente esta inactivo");
    }

    return prisma.customer.update({
      where: { id: existing.id },
      data: {
        ...(telegramUsername !== null ? { telegramUsername } : {}),
        ...(existing.name === null && displayName !== null ? { name: displayName } : {}),
      },
      select: customerPublicSelect,
    });
  }

  return prisma.customer.create({
    data: {
      telegramId: input.telegramId,
      telegramUsername,
      name: displayName,
    },
    select: customerPublicSelect,
  });
};

export const requireCustomerByTelegramId = async (telegramId: string) => {
  const customer = await prisma.customer.findUnique({
    where: { telegramId },
    select: customerPublicSelect,
  });

  if (!customer) {
    throw notFound("Cliente no identificado. Inicia el bot con /start.");
  }

  if (!customer.isActive) {
    throw forbidden("El cliente esta inactivo");
  }

  return customer;
};

export const getCustomerProfile = async (telegramId: string) =>
  requireCustomerByTelegramId(telegramId);

export const saveCustomerConsent = async (telegramId: string, source: string) => {
  const customer = await requireCustomerByTelegramId(telegramId);
  return prisma.customer.update({
    where: { id: customer.id },
    data: {
      dataConsentAcceptedAt: new Date(),
      dataConsentSource: source,
      dataConsentVersion: CURRENT_DATA_CONSENT_VERSION,
    },
    select: customerPublicSelect,
  });
};
