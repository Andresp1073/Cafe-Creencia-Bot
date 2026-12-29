import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

export const flavorCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().optional(),
});

export const flavorUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const flavorIdParamSchema = z.object({ id: z.string().trim().min(1) });

export const adminFlavorQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type FlavorCreateInput = z.infer<typeof flavorCreateSchema>;
export type FlavorUpdateInput = z.infer<typeof flavorUpdateSchema>;
export type AdminFlavorQuery = z.infer<typeof adminFlavorQuerySchema>;
