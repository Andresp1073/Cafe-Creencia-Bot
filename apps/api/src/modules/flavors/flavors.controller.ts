import type { Request, Response } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import { parseBody, parseParams, parseQuery } from "../../utils/validation.js";
import {
  adminFlavorQuerySchema,
  flavorCreateSchema,
  flavorIdParamSchema,
  flavorUpdateSchema,
} from "./flavors.schemas.js";
import {
  createFlavor,
  getAdminFlavor,
  listAdminFlavors,
  listPublicFlavors,
  updateFlavor,
} from "./flavors.service.js";

export const listPublicFlavorsHandler = asyncHandler(async (_req: Request, res: Response) => {
  const flavors = await listPublicFlavors();
  res.status(200).json({ data: flavors });
});

export const listAdminFlavorsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(adminFlavorQuerySchema, req);
  const result = await listAdminFlavors(query);
  res.status(200).json(result);
});

export const getAdminFlavorHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(flavorIdParamSchema, req);
  const flavor = await getAdminFlavor(id);
  res.status(200).json({ data: flavor });
});

export const createFlavorHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(flavorCreateSchema, req);
  const flavor = await createFlavor(input);
  res.status(201).json({ data: flavor });
});

export const updateFlavorHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(flavorIdParamSchema, req);
  const input = parseBody(flavorUpdateSchema, req);
  const flavor = await updateFlavor(id, input);
  res.status(200).json({ data: flavor });
});
