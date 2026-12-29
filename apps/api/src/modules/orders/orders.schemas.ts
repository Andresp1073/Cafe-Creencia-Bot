import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

export const orderStatusValues = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "REJECTED",
  "CANCELLED",
] as const;

export const orderQuerySchema = paginationQuerySchema.extend({
  status: z.enum(orderStatusValues).optional(),
  customerId: z.string().trim().min(1).optional(),
  q: z.string().trim().max(120).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const orderIdParamSchema = z.object({ id: z.string().trim().min(1) });

export const adminOrderStatusUpdateSchema = z.object({
  status: z.enum(["CONFIRMED", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "REJECTED", "CANCELLED"]),
  reason: z.string().trim().max(300).optional(),
});

export type OrderQuery = z.infer<typeof orderQuerySchema>;
export type AdminOrderStatusUpdateInput = z.infer<typeof adminOrderStatusUpdateSchema>;
