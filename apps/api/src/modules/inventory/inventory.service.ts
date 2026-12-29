import type { Prisma } from "@cafe-creencia/database";

import { prisma } from "../../lib/prisma.js";
import { badRequest, notFound } from "../../utils/app-error.js";
import { paginationMeta, skipTake } from "../../utils/pagination.js";
import { lockVariantStock, type InventoryActor } from "./inventory.helpers.js";
import type { CreateStockMovementInput, StockMovementQuery } from "./inventory.schemas.js";

const variantInclude = {
  product: true,
  flavor: true,
  presentation: true,
} as const;

const movementInclude = {
  variant: {
    select: {
      id: true,
      sku: true,
      stock: true,
      isActive: true,
      isAvailable: true,
      product: { select: { id: true, name: true } },
      flavor: { select: { id: true, name: true } },
      presentation: { select: { id: true, name: true } },
    },
  },
  order: { select: { id: true, orderNumber: true } },
  createdBy: { select: { id: true, name: true } },
} as const;

export const listStockMovements = async (query: StockMovementQuery) => {
  const where: Prisma.StockMovementWhereInput = {
    ...(query.variantId ? { variantId: query.variantId } : {}),
    ...(query.orderId ? { orderId: query.orderId } : {}),
    ...(query.type ? { type: query.type } : {}),
  };

  const [total, movements] = await prisma.$transaction([
    prisma.stockMovement.count({ where }),
    prisma.stockMovement.findMany({
      where,
      ...skipTake(query),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: movementInclude,
    }),
  ]);

  return { data: movements, meta: paginationMeta(total, query) };
};

export const createStockMovement = async (
  input: CreateStockMovementInput,
  actor: InventoryActor,
) => {
  return prisma.$transaction(async (tx) => {
    const variant = await lockVariantStock(tx, input.variantId);
    if (!variant) {
      throw notFound("Variante no encontrada");
    }
    if (variant.stock === null) {
      throw badRequest(
        "La variante no tiene control de stock. Activa el control desde la edicion de la variante.",
      );
    }

    const previousStock = variant.stock;
    let newStock: number;
    let reason: string;

    if (input.type === "RESTOCK") {
      newStock = previousStock + input.quantity;
      reason = input.reason ?? "Entrada de stock";
    } else {
      newStock = input.newStock;
      if (newStock === previousStock) {
        throw badRequest("El nuevo stock coincide con el stock actual");
      }
      reason = input.reason;
    }

    const quantity = newStock - previousStock;

    await tx.productVariant.update({
      where: { id: input.variantId },
      data: { stock: newStock },
    });

    const movement = await tx.stockMovement.create({
      data: {
        variantId: input.variantId,
        type: input.type,
        quantity,
        previousStock,
        newStock,
        reason,
        createdByUserId: actor.userId ?? null,
        createdByName: actor.name ?? null,
      },
      include: movementInclude,
    });

    const updatedVariant = await tx.productVariant.findUniqueOrThrow({
      where: { id: input.variantId },
      include: variantInclude,
    });

    return { variant: updatedVariant, movement };
  });
};
