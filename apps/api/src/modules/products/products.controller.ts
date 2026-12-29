import type { Request, Response } from "express";

import { asyncHandler } from "../../utils/async-handler.js";
import { parseBody, parseParams, parseQuery } from "../../utils/validation.js";
import {
  adminProductQuerySchema,
  productCreateSchema,
  productIdParamSchema,
  productStatusSchema,
  productUpdateSchema,
  publicProductQuerySchema,
} from "./products.schemas.js";
import {
  createProduct,
  getAdminProduct,
  getPublicProduct,
  listAdminProducts,
  listPublicProducts,
  setProductStatus,
  updateProduct,
} from "./products.service.js";

export const listPublicProductsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(publicProductQuerySchema, req);
  const result = await listPublicProducts(query);
  res.status(200).json(result);
});

export const getPublicProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(productIdParamSchema, req);
  const product = await getPublicProduct(id);
  res.status(200).json({ data: product });
});

export const listAdminProductsHandler = asyncHandler(async (req: Request, res: Response) => {
  const query = parseQuery(adminProductQuerySchema, req);
  const result = await listAdminProducts(query);
  res.status(200).json(result);
});

export const getAdminProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(productIdParamSchema, req);
  const product = await getAdminProduct(id);
  res.status(200).json({ data: product });
});

export const createProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const input = parseBody(productCreateSchema, req);
  const product = await createProduct(input);
  res.status(201).json({ data: product });
});

export const updateProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(productIdParamSchema, req);
  const input = parseBody(productUpdateSchema, req);
  const product = await updateProduct(id, input);
  res.status(200).json({ data: product });
});

export const setProductStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const { id } = parseParams(productIdParamSchema, req);
  const { isActive } = parseBody(productStatusSchema, req);
  const product = await setProductStatus(id, isActive);
  res.status(200).json({ data: product });
});
