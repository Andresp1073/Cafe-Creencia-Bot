import type { Request } from "express";
import type { z, ZodTypeAny } from "zod";

export const parseBody = <T extends ZodTypeAny>(schema: T, req: Request): z.infer<T> =>
  schema.parse(req.body);

export const parseParams = <T extends ZodTypeAny>(schema: T, req: Request): z.infer<T> =>
  schema.parse(req.params);

export const parseQuery = <T extends ZodTypeAny>(schema: T, req: Request): z.infer<T> =>
  schema.parse(req.query);
