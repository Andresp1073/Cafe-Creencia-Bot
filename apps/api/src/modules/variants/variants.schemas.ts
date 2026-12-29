import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

const idSchema = z.string().trim().min(1);

export const variantCreateSchema = z.object({
  productId: idSchema,
  flavorId: idSchema,
  presentationId: idSchema,
  sku: z.string().trim().max(64).optional(),
  priceCents: z.number().int().min(0),
  stock: z.number().int().min(0).nullable().optional(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const variantUpdateSchema = z.object({
  productId: idSchema.optional(),
  flavorId: idSchema.optional(),
  presentationId: idSchema.optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  priceCents: z.number().int().min(0).optional(),
  stock: z.number().int().min(0).nullable().optional(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const variantIdParamSchema = z.object({ id: idSchema });

export const publicVariantQuerySchema = paginationQuerySchema.extend({
  productId: idSchema.optional(),
  flavorId: idSchema.optional(),
  presentationId: idSchema.optional(),
});

export const adminVariantQuerySchema = publicVariantQuerySchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  isAvailable: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type VariantCreateInput = z.infer<typeof variantCreateSchema>;
export type VariantUpdateInput = z.infer<typeof variantUpdateSchema>;
export type PublicVariantQuery = z.infer<typeof publicVariantQuerySchema>;
export type AdminVariantQuery = z.infer<typeof adminVariantQuerySchema>;
