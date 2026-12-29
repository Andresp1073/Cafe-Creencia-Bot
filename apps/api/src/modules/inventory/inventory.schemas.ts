import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

const idSchema = z.string().trim().min(1).max(64);

export const stockMovementTypeValues = [
  "INITIAL",
  "RESTOCK",
  "ADJUSTMENT",
  "ORDER",
  "ORDER_CANCEL",
] as const;

export const stockMovementQuerySchema = paginationQuerySchema.extend({
  variantId: idSchema.optional(),
  orderId: idSchema.optional(),
  type: z.enum(stockMovementTypeValues).optional(),
});

export const createStockMovementSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("RESTOCK"),
    variantId: idSchema,
    quantity: z.number().int().min(1).max(1_000_000),
    reason: z.string().trim().min(1).max(300).optional(),
  }),
  z.object({
    type: z.literal("ADJUSTMENT"),
    variantId: idSchema,
    newStock: z.number().int().min(0).max(1_000_000),
    reason: z.string().trim().min(3).max(300),
  }),
]);

export type StockMovementQuery = z.infer<typeof stockMovementQuerySchema>;
export type CreateStockMovementInput = z.infer<typeof createStockMovementSchema>;
