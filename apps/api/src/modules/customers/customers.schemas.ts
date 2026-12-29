import { z } from "zod";

import { paginationQuerySchema } from "../../utils/pagination.js";

export const customerQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const customerIdParamSchema = z.object({ id: z.string().trim().min(1) });

export type CustomerQuery = z.infer<typeof customerQuerySchema>;
