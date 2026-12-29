import type { Request, Response } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import { parseBody, parseParams, parseQuery } from "../../utils/validation.js";
import {
  adminVariantQuerySchema,
  publicVariantQuerySchema,
  variantCreateSchema,
  variantIdParamSchema,
  variantUpdateSchema,
} from "./variants.schemas.js";
import {
  createVariant,
  getAdminVariant,
  listAdminVariants,
  listPublicVariants,
  updateVariant,
} from "./variants.service.js";

export const listPublicVariantsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(publicVariantQuerySchema, req);
  const result = await listPublicVariants(query);
  res.status(200).json(result);
});

export const listAdminVariantsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(adminVariantQuerySchema, req);
  const result = await listAdminVariants(query);
  res.status(200).json(result);
});

export const getAdminVariantHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(variantIdParamSchema, req);
  const variant = await getAdminVariant(id);
  res.status(200).json({ data: variant });
});

export const createVariantHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(variantCreateSchema, req);
  const variant = await createVariant(input, { userId: req.user!.id, name: req.user!.name });
  res.status(201).json({ data: variant });
});

export const updateVariantHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(variantIdParamSchema, req);
  const input = parseBody(variantUpdateSchema, req);
  const variant = await updateVariant(id, input, {
    userId: req.user!.id,
    name: req.user!.name,
  });
  res.status(200).json({ data: variant });
});
