import type { Prisma } from "@cafe-creencia/database";

type TransactionClient = Prisma.TransactionClient;

export interface InventoryActor {
  userId?: string | null;
  name?: string | null;
}

export const lockVariantStock = async (tx: TransactionClient, variantId: string) => {
  const rows = await tx.$queryRaw<Array<{ id: string; stock: number | null }>>`
    SELECT "id", "stock"
    FROM "ProductVariant"
    WHERE "id" = ${variantId}
    FOR UPDATE
  `;

  return rows[0] ?? null;
};

export const decrementVariantStockForOrder = async (
  tx: TransactionClient,
  variantId: string,
  quantity: number,
) => {
  const rows = await tx.$queryRaw<Array<{ stock: number | null }>>`
    UPDATE "ProductVariant"
    SET "stock" = "stock" - ${quantity}, "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = ${variantId}
      AND "isActive" = true
      AND "isAvailable" = true
      AND "stock" IS NOT NULL
      AND "stock" >= ${quantity}
    RETURNING "stock"
  `;

  const row = rows[0];
  if (!row || row.stock === null) return null;

  return { previousStock: row.stock + quantity, newStock: row.stock };
};

export const restoreOrderStock = async (
  tx: TransactionClient,
  input: {
    orderId: string;
    reason: string;
    actor?: InventoryActor;
  },
) => {
  const [orderMovements, cancelMovements] = await Promise.all([
    tx.stockMovement.findMany({
      where: { orderId: input.orderId, type: "ORDER" },
      orderBy: [{ variantId: "asc" }, { createdAt: "asc" }],
    }),
    tx.stockMovement.findMany({
      where: { orderId: input.orderId, type: "ORDER_CANCEL" },
      select: { orderItemId: true },
    }),
  ]);

  const alreadyRestored = new Set(
    cancelMovements
      .map((movement) => movement.orderItemId)
      .filter((id): id is string => Boolean(id)),
  );
  const restoredByItem = new Map<string, boolean>();

  for (const movement of orderMovements) {
    if (!movement.orderItemId) continue;
    if (alreadyRestored.has(movement.orderItemId) || restoredByItem.has(movement.orderItemId)) {
      continue;
    }

    const quantity = -movement.quantity;
    if (quantity <= 0) continue;

    const variant = await lockVariantStock(tx, movement.variantId);
    if (!variant || variant.stock === null) {
      restoredByItem.set(movement.orderItemId, false);
      continue;
    }

    const previousStock = variant.stock;
    const newStock = previousStock + quantity;
    await tx.productVariant.update({
      where: { id: movement.variantId },
      data: { stock: newStock },
    });
    await tx.stockMovement.create({
      data: {
        variantId: movement.variantId,
        orderId: input.orderId,
        orderItemId: movement.orderItemId,
        type: "ORDER_CANCEL",
        quantity,
        previousStock,
        newStock,
        reason: input.reason,
        createdByUserId: input.actor?.userId ?? null,
        createdByName: input.actor?.name ?? null,
      },
    });
    restoredByItem.set(movement.orderItemId, true);
  }

  return Array.from(restoredByItem.values()).filter(Boolean).length;
};
