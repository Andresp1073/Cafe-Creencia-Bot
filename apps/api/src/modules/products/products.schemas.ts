import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

const imageUrlSchema = z.string().trim().url("imageUrl debe ser una URL valida").max(2000);

export const productCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  imageUrl: imageUrlSchema.optional(),
  isActive: z.boolean().optional(),
});

export const productUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  imageUrl: imageUrlSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

export const productStatusSchema = z.object({
  isActive: z.boolean(),
});

export const productIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const publicProductQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
});

export const adminProductQuerySchema = publicProductQuerySchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type PublicProductQuery = z.infer<typeof publicProductQuerySchema>;
export type AdminProductQuery = z.infer<typeof adminProductQuerySchema>;
