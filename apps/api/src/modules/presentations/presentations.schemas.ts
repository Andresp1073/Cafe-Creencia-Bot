import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

export const presentationCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  weightGrams: z.number().int().min(1).max(100000),
  isActive: z.boolean().optional(),
});

export const presentationUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  weightGrams: z.number().int().min(1).max(100000).optional(),
  isActive: z.boolean().optional(),
});

export const presentationIdParamSchema = z.object({ id: z.string().trim().min(1) });

export const adminPresentationQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type PresentationCreateInput = z.infer<typeof presentationCreateSchema>;
export type PresentationUpdateInput = z.infer<typeof presentationUpdateSchema>;
export type AdminPresentationQuery = z.infer<typeof adminPresentationQuerySchema>;
